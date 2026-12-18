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
import com.fourgcar.app.model.RelayChannel
import com.fourgcar.app.model.RelayMode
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
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class RelayWidgetCommandExecutor(context: Context) {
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

        val channel = resolveActionChannel(runtime.channels, resolvedAction)
            ?: return CommandResult.failure(
                RelayWidgetActions.resolveActionLabel(resolvedAction) + "通道未配置",
                snapshot
            )
        return executeLockScene(
            runtime,
            snapshot,
            unlock = RelayWidgetActions.ACTION_UNLOCK == resolvedAction,
            unlockChannel = channel,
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
        val command = SceneCommandBuilder.buildEngineScene(root)
            ?: return CommandResult.failure("请先在设备设置中配置启动通道", snapshot)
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
            tokenStore.savePrimaryLockSelection(0)
            tokenStore.saveCenterActionActive(true)
            tokenStore.saveVehiclePowerState(true)
        } else {
            tokenStore.clearCenterActionActive()
            tokenStore.saveVehiclePowerState(false)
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
            controller.requestSwitchSnapshot()
            controller.requestVoltageNow()
            Thread.sleep(ACTION_SETTLE_DELAY_MS)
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
        unlockChannel: RelayChannel,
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
        val code = deviceCode.trim().ifBlank { payload.dev?.code?.trim().orEmpty() }
        if (code.isEmpty()) {
            return CommandResult.failure("设备缺少 code，无法下发场景", snapshot)
        }
        TopicResolver.mergeTpsTopics(runtime, payload.tps, code)

        val lockChannel = resolveLockChannel(runtime.channels)
        val action = if (unlock) RelayWidgetActions.ACTION_UNLOCK else RelayWidgetActions.ACTION_LOCK
        val resolvedUnlockChannel = if (unlock) unlockChannel else (resolveUnlockChannel(runtime.channels) ?: unlockChannel)
        val resolvedLockChannel = lockChannel ?: resolveActionChannel(runtime.channels, action)
        val powerChannel = resolvePowerChannel(runtime.channels)
        val command = SceneCommandBuilder.buildLockScene(
            root,
            unlock,
            resolvedUnlockChannel?.type ?: 0,
            resolvedLockChannel?.type ?: 1,
            powerChannel?.type ?: 2
        )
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
        if (unlock) {
            resolvedUnlockChannel?.sta = 1
            if (resolvedLockChannel != null && resolvedLockChannel !== resolvedUnlockChannel) {
                resolvedLockChannel.sta = 0
            }
            powerChannel?.sta = 1
            runtime.keyPowerState = 1
            tokenStore.saveVehiclePowerState(true)
        } else {
            resolvedLockChannel?.sta = 1
            if (resolvedUnlockChannel != null && resolvedUnlockChannel !== resolvedLockChannel) {
                resolvedUnlockChannel.sta = 0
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
            controller.requestSwitchSnapshot()
            controller.requestVoltageNow()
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

    private fun resolveUnlockChannel(channels: List<RelayChannel>): RelayChannel? {
        return findChannelByAction(channels, RelayWidgetActions.ACTION_UNLOCK)
            ?: channelAt(channels, 0)
    }

    private fun resolveLockChannel(channels: List<RelayChannel>): RelayChannel? {
        return findChannelByAction(channels, RelayWidgetActions.ACTION_LOCK)
            ?: channelAt(channels, 1)
    }

    private fun resolvePowerChannel(channels: List<RelayChannel>): RelayChannel? {
        for (channel in channels) {
            val name = normalizeChannelName(channel.name)
            if (name.contains("钥匙") ||
                name.contains("通电") ||
                name.contains("供电") ||
                name.contains("上电") ||
                name.contains("acc") ||
                name.contains("电源") ||
                name.contains("power")
            ) {
                return channel
            }
        }
        return channelAt(channels, 2)
    }

    private fun resolveLockedState(runtime: RelayRuntime): Boolean? {
        val channels = runtime.channels
        val lockChannel = findChannelByAction(channels, RelayWidgetActions.ACTION_LOCK)
        if (lockChannel != null && lockChannel.sta == 1) {
            return true
        }
        val unlockChannel = findChannelByAction(channels, RelayWidgetActions.ACTION_UNLOCK)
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
    private fun executeOverMqtt(
        runtime: RelayRuntime,
        channel: RelayChannel,
        action: String
    ): CommandResult {
        val mqtt = MqttManager(
            VendorConfig.MQTT_URL,
            VendorConfig.MQTT_USERNAME,
            VendorConfig.MQTT_PASSWORD
        )
        val controller = RelayController(mqtt, runtime, null)
        val expectedState = resolveExpectedStateForTap(channel)
        val awaiter = ActionAwaiter(
            controller,
            runtime,
            channel.type,
            expectedState,
            RelayWidgetActions.resolveActionLabel(action)
        )

        try {
            mqtt.connect { _, payload -> awaiter.onMessage(payload) }
            mqtt.subscribe(runtime.subscribeTopics)
            Thread.sleep(MQTT_SETTLE_DELAY_MS)
            controller.requestVoltageNow()
            performChannelAction(controller, runtime, channel)
            val result = awaiter.await()
            return result.copy(
                snapshot = RelayWidgetSnapshot(
                    online = true,
                    locked = when {
                        !result.success -> null
                        RelayWidgetActions.ACTION_LOCK == action -> true
                        RelayWidgetActions.ACTION_UNLOCK == action -> false
                        else -> null
                    },
                    voltage = runtime.voltageText,
                    message = result.message
                )
            )
        } finally {
            mqtt.disconnect()
        }
    }

    @Throws(Exception::class)
    private fun performChannelAction(
        controller: RelayController,
        runtime: RelayRuntime,
        channel: RelayChannel
    ) {
        if (channel.mode == RelayMode.MOMENTARY && !runtime.isMomentaryNewFirmware()) {
            controller.pressDown(channel)
            Thread.sleep(LEGACY_MOMENTARY_PRESS_MS)
            controller.pressUp(channel)
            return
        }
        controller.onChannelTap(channel)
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

    private fun saveLastLockSelection(action: String) {
        if (RelayWidgetActions.ACTION_UNLOCK == action) {
            tokenStore.savePrimaryLockSelection(0)
            return
        }
        if (RelayWidgetActions.ACTION_LOCK == action) {
            tokenStore.savePrimaryLockSelection(1)
        }
    }

    private fun resolveActionChannel(channels: List<RelayChannel>, action: String): RelayChannel? {
        val slot = when (action) {
            RelayWidgetActions.ACTION_UNLOCK -> HOME_SLOT_UNLOCK
            RelayWidgetActions.ACTION_LOCK -> HOME_SLOT_LOCK
            else -> -1
        }
        if (slot >= 0) {
            val boundType = tokenStore.loadHomeButtonBinding(slot)
            if (boundType >= 0) {
                channels.firstOrNull { it.type == boundType }?.let { return it }
            }
        }
        val matched = findChannelByAction(channels, action)
        if (matched != null) {
            return matched
        }
        if (RelayWidgetActions.ACTION_UNLOCK == action) {
            return channelAt(channels, 0)
        }
        if (RelayWidgetActions.ACTION_LOCK == action) {
            return channelAt(channels, 1)
        }
        return null
    }

    private fun findChannelByAction(channels: List<RelayChannel>?, action: String): RelayChannel? {
        if (channels == null) {
            return null
        }
        for (channel in channels) {
            if (matchesChannelAction(channel.name, action)) {
                return channel
            }
        }
        return null
    }

    private fun channelAt(channels: List<RelayChannel>?, index: Int): RelayChannel? {
        if (channels == null || index < 0 || index >= channels.size) {
            return null
        }
        return channels[index]
    }

    private fun matchesChannelAction(rawName: String?, action: String): Boolean {
        val name = normalizeChannelName(rawName)
        if (RelayWidgetActions.ACTION_UNLOCK == action) {
            return name.contains("开锁") ||
                name.contains("解锁") ||
                name.contains("开门") ||
                name.contains("unlock")
        }
        if (RelayWidgetActions.ACTION_LOCK == action) {
            return name.contains("关锁") ||
                name.contains("闭锁") ||
                name.contains("锁车") ||
                name.contains("上锁") ||
                (name.contains("lock") && !name.contains("unlock"))
        }
        return false
    }

    private fun normalizeChannelName(value: String?): String {
        return value?.trim()?.lowercase(Locale.ROOT)
            ?.replace(" ", "")
            ?.replace("-", "")
            ?.replace("_", "")
            ?.replace("/", "")
            ?.replace(".", "")
            ?.replace("·", "")
            .orEmpty()
    }

    private fun resolveExpectedStateForTap(channel: RelayChannel?): Int? {
        if (channel == null) {
            return null
        }
        if (channel.mode == RelayMode.SELF_LOCK) {
            return if (channel.sta == 1) 0 else 1
        }
        if (channel.mode == RelayMode.INTERLOCK) {
            return 1
        }
        return null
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

    private class ActionAwaiter(
        private val controller: RelayController,
        private val runtime: RelayRuntime,
        private val channelType: Int,
        private val expectedState: Int?,
        private val actionLabel: String
    ) {
        private val latch = CountDownLatch(1)

        @Volatile
        private var result: CommandResult? = null

        fun onMessage(payload: String) {
            if (result != null || payload.isBlank()) {
                return
            }
            if (!controller.isStatusFeedback(payload)) {
                return
            }
            val feedbackChannelTypes = controller.getFeedbackChannelTypes(payload)
            controller.applyIncoming(payload)
            if (!feedbackChannelTypes.contains(channelType)) {
                return
            }
            val state = resolveCurrentChannelState()
            result = buildResult(state)
            latch.countDown()
        }

        fun await(): CommandResult {
            if (expectedState == null) {
                return CommandResult.success(actionLabel + "指令已发送")
            }
            return if (latch.await(RelayWidgetCommandExecutor.ACTION_FEEDBACK_TIMEOUT_MS, TimeUnit.MILLISECONDS) && result != null) {
                result!!
            } else {
                CommandResult.warning(actionLabel + "状态未确认")
            }
        }

        private fun resolveCurrentChannelState(): Int {
            return runtime.channels.getOrNull(channelType)?.sta ?: 0
        }

        private fun buildResult(newState: Int): CommandResult {
            if (expectedState == null) {
                return CommandResult.success(actionLabel + "执行成功")
            }
            if (expectedState == newState) {
                return CommandResult.success(actionLabel + "成功")
            }
            return CommandResult.warning(
                actionLabel + "状态异常，当前已" + if (newState == 1) "开启" else "关闭"
            )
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
            fun warning(message: String, snapshot: RelayWidgetSnapshot? = null): CommandResult {
                return CommandResult(false, message, snapshot)
            }

            @JvmStatic
            fun failure(message: String, snapshot: RelayWidgetSnapshot? = null): CommandResult {
                return CommandResult(false, message, snapshot)
            }
        }
    }

    companion object {
        private const val ACTION_FEEDBACK_TIMEOUT_MS = 6000L
        private const val LEGACY_MOMENTARY_PRESS_MS = 200L
        private const val MQTT_SETTLE_DELAY_MS = 600L
        private const val ACTION_SETTLE_DELAY_MS = 1500L
        private const val LOCK_POWER_CUT_WAIT_MS = 4500L
        private const val HOME_SLOT_UNLOCK = 0
        private const val HOME_SLOT_LOCK = 1
    }
}
