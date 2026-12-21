package com.fourgcar.app.widget

import android.content.Context
import com.fourgcar.app.api.ApiClient
import com.fourgcar.app.api.RelayApiService
import com.fourgcar.app.model.ApiEnvelope
import com.fourgcar.app.model.ConfScnQuery
import com.fourgcar.app.model.DeviceInfo
import com.fourgcar.app.model.DeviceListByAppQuery
import com.fourgcar.app.model.DeviceListPayload
import com.fourgcar.app.model.DeviceQuery
import com.fourgcar.app.model.LoginPayload
import com.fourgcar.app.model.OAuthToken
import com.fourgcar.app.model.RelayRuntime
import com.fourgcar.app.model.SceneHandleRequest
import com.fourgcar.app.model.UserInfo
import com.fourgcar.app.mqtt.MqttManager
import com.fourgcar.app.mqtt.RelayController
import com.fourgcar.app.util.RelayRuntimeFactory
import com.fourgcar.app.util.SceneCommandBuilder
import com.fourgcar.app.util.TokenStore
import com.fourgcar.app.util.TopicResolver
import com.fourgcar.app.util.VendorConfig
import com.google.gson.JsonParser
import retrofit2.Call

class RelayWidgetCommandExecutor(context: Context) {
    private val appContext = context.applicationContext
    private val tokenStore = TokenStore(context.applicationContext)
    private val api: RelayApiService = ApiClient.create(tokenStore)

    @Throws(Exception::class)
    fun execute(action: String?): CommandResult {
        val resolvedAction = sanitizeAction(action)
            ?: return CommandResult.failure("不支持的小组件动作")

        ensureVendorConfigReadyForApi()
        ensureVendorConfigReadyForMqtt()
        ensureLoginSession()

        val devId = resolveDeviceId()
        val device = queryDeviceConfigFromApi(devId)
        populateDeviceStatusIfMissing(devId, device)
        if (isDeviceOffline(device)) {
            return CommandResult.failure(
                "设备不在线",
                RelayWidgetSnapshot(
                    deviceName = device?.devName?.trim().orEmpty().ifBlank { "未绑定设备" },
                    online = false,
                    locked = resolveSavedLockedState(),
                    voltage = "--",
                    message = "设备不在线"
                )
            )
        }

        val userCode = resolveUserCode()
        val runtime = RelayRuntimeFactory.build(device, userCode, VendorConfig.DEFAULT_SID)
        val deviceName = device?.devName?.trim().orEmpty().ifBlank { "未绑定设备" }
        val snapshot = RelayWidgetSnapshot(
            deviceName = deviceName,
            online = true,
            locked = resolveLockedState(runtime),
            voltage = runtime.voltageText,
            message = ""
        )

        if (RelayWidgetActions.ACTION_START == resolvedAction) {
            return executeStartStop(
                runtime,
                snapshot,
                starting = !tokenStore.isCenterActionActive(),
                deviceCode = device?.code?.trim().orEmpty()
            )
        }

        return executeLockScene(
            runtime,
            snapshot,
            unlock = RelayWidgetActions.ACTION_UNLOCK == resolvedAction,
            deviceCode = device?.code?.trim().orEmpty()
        )
    }

    @Throws(Exception::class)
    private fun executeStartStop(
        runtime: RelayRuntime,
        snapshot: RelayWidgetSnapshot,
        starting: Boolean,
        deviceCode: String
    ): CommandResult {
        val devId = tokenStore.loadSavedDeviceId().trim()
        if (devId.isEmpty()) {
            return CommandResult.failure("未绑定设备", snapshot)
        }
        val payload = api.getConfScn(ConfScnQuery(devId, VendorConfig.SHOP_ID)).execute().body()?.data
        val scnConf = payload?.scnConf ?: return CommandResult.failure("读取设备配置失败", snapshot)
        val root = JsonParser.parseString(scnConf)
            .takeIf { it.isJsonObject }?.asJsonObject
            ?: return CommandResult.failure("读取设备配置失败", snapshot)
        if (root.get("open")?.isJsonObject != true) {
            return CommandResult.failure("请点击设置", snapshot)
        }
        val command = SceneCommandBuilder.buildEngineScene(root)
            ?: return CommandResult.failure("不支持或未设置", snapshot)
        val code = deviceCode.trim().ifBlank { payload.dev?.code?.trim().orEmpty() }
        if (code.isEmpty()) {
            return CommandResult.failure("设备缺少 code，无法下发场景", snapshot)
        }
        TopicResolver.mergeTpsTopics(runtime, payload.tps, code)

        val categoryId = if (starting) "qidong" else "xihuo"
        val response = api.sceneHandle(
            SceneHandleRequest(code, command.va13, categoryId, VendorConfig.SHOP_ID, command.count)
        ).execute()
        val envelope = response.body()
        if (envelope?.code != "200") {
            return CommandResult.failure(
                envelope?.msg?.trim()?.takeIf { it.isNotEmpty() } ?: "场景下发失败",
                snapshot
            )
        }

        if (starting) {
            val unlockChannel = runtime.channels.getOrNull(0)
            val lockChannel = runtime.channels.getOrNull(1)
            if (unlockChannel != null) {
                unlockChannel.sta = 1
            }
            if (lockChannel != null && lockChannel !== unlockChannel) {
                lockChannel.sta = 0
            }
            tokenStore.savePrimaryLockSelection(0)
            tokenStore.saveCenterActionActive(true)
            tokenStore.saveVehiclePowerState(true)
        } else {
            tokenStore.clearCenterActionActive()
            tokenStore.saveVehiclePowerState(false)
        }
        // 启动/熄火接口成功后立刻刷新小组件按钮，不等待后面的 MQTT 同步
        val updatedSnapshot = snapshot.copy(
            locked = resolveLockedState(runtime),
            voltage = runtime.voltageText,
            message = if (starting) "启动指令已下发" else "熄火指令已下发"
        )
        RelayControlWidgetProvider.updateAllWidgets(
            appContext,
            updatedSnapshot
        )

        val mqtt = MqttManager(
            VendorConfig.MQTT_URL,
            VendorConfig.MQTT_USERNAME,
            VendorConfig.MQTT_PASSWORD
        )
        val controller = RelayController(mqtt, runtime, null)
        try {
            mqtt.connect { _, incoming -> controller.applyIncoming(incoming) }
            mqtt.subscribe(runtime.subscribeTopics)
            Thread.sleep(MQTT_SETTLE_DELAY_MS)
            controller.initAfterSubscribe()
            Thread.sleep(ACTION_SETTLE_DELAY_MS)
            // 小组件独立连 MQTT 时，只有收到与本次命令目标一致的回传才更新缓存，
            // 避免熄火后旧的 13V 高电压把“熄火”状态又改回“启动”。
            if (runtime.engineRunning == starting) {
                if (starting) tokenStore.saveCenterActionActive(true)
                else tokenStore.clearCenterActionActive()
            }
            return CommandResult.success(
                if (starting) "启动指令已下发" else "熄火指令已下发",
                snapshot.copy(
                    locked = resolveLockedState(runtime),
                    voltage = runtime.voltageText
                )
            )
        } finally {
            mqtt.disconnect()
        }
    }

    @Throws(Exception::class)
    private fun executeLockScene(
        runtime: RelayRuntime,
        snapshot: RelayWidgetSnapshot,
        unlock: Boolean,
        deviceCode: String
    ): CommandResult {
        val devId = tokenStore.loadSavedDeviceId().trim()
        if (devId.isEmpty()) {
            return CommandResult.failure("未绑定设备", snapshot)
        }
        val payload = api.getConfScn(ConfScnQuery(devId, VendorConfig.SHOP_ID)).execute().body()?.data
        val scnConf = payload?.scnConf ?: return CommandResult.failure("读取设备配置失败", snapshot)
        val root = JsonParser.parseString(scnConf)
            .takeIf { it.isJsonObject }?.asJsonObject
            ?: return CommandResult.failure("读取设备配置失败", snapshot)
        if (root.get("open")?.isJsonObject != true ||
            (!unlock && root.get("close")?.isJsonObject != true)
        ) {
            return CommandResult.failure("请点击设置", snapshot)
        }
        val code = deviceCode.trim().ifBlank { payload.dev?.code?.trim().orEmpty() }
        if (code.isEmpty()) {
            return CommandResult.failure("设备缺少 code，无法下发场景", snapshot)
        }
        TopicResolver.mergeTpsTopics(runtime, payload.tps, code)

        val lockPowerCutEnabled = tokenStore.loadLockPowerCutEnabled()
            ?: SceneCommandBuilder.isLockPowerCutEnabled(root)
        val command = SceneCommandBuilder.buildLockScene(root, unlock, lockPowerCutEnabled)
            ?: return CommandResult.failure("请点击设置", snapshot)
        val categoryId = if (unlock) "open" else "close"
        val response = api.sceneHandle(
            SceneHandleRequest(code, command.va13, categoryId, VendorConfig.SHOP_ID, command.count)
        ).execute()
        val envelope = response.body()
        if (envelope?.code != "200") {
            return CommandResult.failure(
                envelope?.msg?.trim()?.takeIf { it.isNotEmpty() } ?: "场景下发失败",
                snapshot
            )
        }

        tokenStore.savePrimaryLockSelection(if (unlock) 0 else 1)
        val unlockChannel = runtime.channels.getOrNull(0)
        val lockChannel = runtime.channels.getOrNull(1)
        if (unlock) {
            unlockChannel?.sta = 1
            if (lockChannel != null && lockChannel !== unlockChannel) {
                lockChannel.sta = 0
            }
        } else {
            lockChannel?.sta = 1
            if (unlockChannel != null && unlockChannel !== lockChannel) {
                unlockChannel.sta = 0
            }
        }

        val mqtt = MqttManager(
            VendorConfig.MQTT_URL,
            VendorConfig.MQTT_USERNAME,
            VendorConfig.MQTT_PASSWORD
        )
        val controller = RelayController(mqtt, runtime, null)
        try {
            mqtt.connect { _, incoming -> controller.applyIncoming(incoming) }
            mqtt.subscribe(runtime.subscribeTopics)
            Thread.sleep(MQTT_SETTLE_DELAY_MS)
            if (!unlock) {
                Thread.sleep(LOCK_POWER_CUT_WAIT_MS)
            }
            controller.initAfterSubscribe()
            Thread.sleep(ACTION_SETTLE_DELAY_MS)
            return CommandResult.success(
                if (unlock) "已解锁" else "已锁车",
                snapshot.copy(
                    locked = !unlock,
                    voltage = runtime.voltageText
                )
            )
        } finally {
            mqtt.disconnect()
        }
    }

    private fun resolveLockedState(runtime: RelayRuntime): Boolean? {
        val channels = runtime.channels
        val lockChannel = channels.getOrNull(1)
        if (lockChannel != null && lockChannel.sta == 1) {
            return true
        }
        val unlockChannel = channels.getOrNull(0)
        if (unlockChannel != null && unlockChannel.sta == 1) {
            return false
        }
        return resolveSavedLockedState()
    }

    private fun resolveSavedLockedState(): Boolean? {
        return when (tokenStore.loadPrimaryLockSelection()) {
            1 -> true
            0 -> false
            else -> null
        }
    }

    @Throws(Exception::class)
    private fun ensureLoginSession() {
        val phone = tokenStore.loadSavedPhone().trim()
        val password = tokenStore.loadSavedPassword()
        if (phone.isNotEmpty() && password.isNotEmpty()) {
            doLogin(phone, password)
            return
        }

        val token = tokenStore.loadToken()
        val user = tokenStore.loadUser()
        val accessToken = token?.access_token
        if (!accessToken.isNullOrBlank() && user != null) {
            return
        }
        throw IllegalStateException("请先打开 App 登录账号")
    }

    @Throws(Exception::class)
    private fun doLogin(phone: String, password: String) {
        if (phone.isEmpty()) {
            throw IllegalArgumentException("手机号不能为空")
        }
        if (password.isEmpty()) {
            throw IllegalArgumentException("密码不能为空")
        }

        val call: Call<ApiEnvelope<LoginPayload>> = api.login(
            phone,
            password,
            VendorConfig.CLIENT_ID,
            VendorConfig.CLIENT_SECRET,
            "password",
            VendorConfig.SHOP_ID
        )
        val response = call.execute()
        val body = response.body()
        val data = body?.data
        val token = data?.token
        val user = data?.user
        if (!response.isSuccessful || data == null || token == null || user == null || body?.code != "200") {
            throw IllegalStateException(body?.msg ?: "登录失败")
        }

        tokenStore.saveToken(token)
        tokenStore.saveUser(user)
        tokenStore.saveLoginCredentials(true, phone, password)
    }

    @Throws(Exception::class)
    private fun resolveDeviceId(): String {
        val savedDeviceId = tokenStore.loadSavedDeviceId().trim()
        if (savedDeviceId.isNotEmpty()) {
            return savedDeviceId
        }

        val firstDevice = queryFirstDeviceFromList()
        val devId = firstDevice.devId?.trim().orEmpty()
        if (devId.isEmpty()) {
            throw IllegalStateException("设备列表接口未返回 devId")
        }
        tokenStore.saveDeviceId(devId)
        return devId
    }

    @Throws(Exception::class)
    private fun queryFirstDeviceFromList(): DeviceInfo {
        val devices = queryDeviceListFromApi()
        return devices.first()
    }

    @Throws(Exception::class)
    private fun queryDeviceConfigFromApi(devId: String): DeviceInfo {
        val call = api.getDevsConf(DeviceQuery(VendorConfig.SHOP_ID, devId))
        val response = call.execute()
        val body = response.body()
        val list = body?.data?.list
        if (!response.isSuccessful || body?.code != "200" || list == null || list.isEmpty()) {
            throw IllegalStateException(body?.msg ?: "查询设备失败")
        }
        return list[0]
    }

    @Throws(Exception::class)
    private fun queryDeviceListFromApi(): List<DeviceInfo> {
        val call = api.listDevicesByApp(DeviceListByAppQuery(VendorConfig.SHOP_ID))
        val response = call.execute()
        val body = response.body()
        val devices = body?.data
        if (!response.isSuccessful || body?.code != "200" || devices == null || devices.isEmpty()) {
            throw IllegalStateException(body?.msg ?: "查询设备列表失败")
        }
        return devices
    }

    @Throws(Exception::class)
    private fun populateDeviceStatusIfMissing(devId: String?, device: DeviceInfo?) {
        val targetDevice = device ?: return
        if (targetDevice.status != null || devId.isNullOrBlank()) {
            return
        }

        val targetDevId = devId.trim()
        val devices = queryDeviceListFromApi()
        for (item in devices) {
            val itemDevId = item.devId ?: continue
            if (targetDevId != itemDevId.trim()) {
                continue
            }
            targetDevice.status = item.status
            if (targetDevice.devName.isNullOrBlank() && item.devName != null) {
                targetDevice.devName = item.devName
            }
            if (targetDevice.code.isNullOrBlank() && item.code != null) {
                targetDevice.code = item.code
            }
            return
        }
    }

    private fun isDeviceOffline(device: DeviceInfo?): Boolean {
        val status = device?.status ?: return false
        return status != 1
    }

    private fun resolveUserCode(): String {
        return tokenStore.loadUser()?.code?.trim().orEmpty()
    }

    private fun sanitizeAction(action: String?): String? {
        if (RelayWidgetActions.ACTION_UNLOCK == action ||
            RelayWidgetActions.ACTION_LOCK == action ||
            RelayWidgetActions.ACTION_START == action
        ) {
            return action
        }
        return null
    }

    private fun ensureVendorConfigReadyForApi() {
        requireConfigured(VendorConfig.BASE_URL, "YOUR_HOST", "服务地址 BASE_URL")
        requireConfigured(VendorConfig.SHOP_ID, "YOUR_SHOP_ID", "店铺 ID")
        requireConfigured(VendorConfig.CLIENT_ID, "YOUR_CLIENT_ID", "CLIENT_ID")
        requireConfigured(VendorConfig.CLIENT_SECRET, "YOUR_CLIENT_SECRET", "CLIENT_SECRET")
    }

    private fun ensureVendorConfigReadyForMqtt() {
        requireConfigured(VendorConfig.MQTT_URL, "YOUR_HOST", "MQTT 地址")
        requireConfigured(VendorConfig.MQTT_USERNAME, "YOUR_MQTT_USERNAME", "MQTT 用户名")
        requireConfigured(VendorConfig.MQTT_PASSWORD, "YOUR_MQTT_PASSWORD", "MQTT 密码")
        requireConfigured(VendorConfig.DEFAULT_SID, "YOUR_DEFAULT_SID", "默认 SID")
    }

    private fun requireConfigured(value: String?, placeholder: String, label: String) {
        if (value.isNullOrBlank() || value.contains(placeholder) || value.startsWith("YOUR_")) {
            throw IllegalStateException("请先在 VendorConfig 中配置$label")
        }
    }

    class CommandResult private constructor(
        val success: Boolean,
        val message: String,
        val snapshot: RelayWidgetSnapshot? = null
    ) {
        fun copy(
            success: Boolean = this.success,
            message: String = this.message,
            snapshot: RelayWidgetSnapshot? = this.snapshot
        ): CommandResult {
            return CommandResult(success, message, snapshot)
        }

        companion object {
            @JvmStatic
            fun success(message: String, snapshot: RelayWidgetSnapshot? = null): CommandResult {
                return CommandResult(true, message, snapshot)
            }

            @JvmStatic
            fun failure(message: String, snapshot: RelayWidgetSnapshot? = null): CommandResult {
                return CommandResult(false, message, snapshot)
            }
        }
    }

    companion object {
        private const val MQTT_SETTLE_DELAY_MS = 600L
        private const val ACTION_SETTLE_DELAY_MS = 1500L
        private const val LOCK_POWER_CUT_WAIT_MS = 5000L
    }
}
