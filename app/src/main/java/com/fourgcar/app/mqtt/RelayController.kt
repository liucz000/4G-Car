package com.fourgcar.app.mqtt

import com.fourgcar.app.model.DevicePush
import com.fourgcar.app.model.RelayChannel
import com.fourgcar.app.model.RelayMode
import com.fourgcar.app.model.RelayRuntime
import com.fourgcar.app.model.VoltageConfig
import com.fourgcar.app.util.VendorConfig
import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonObject

class RelayController(
    private val mqtt: MqttManager,
    private val runtime: RelayRuntime,
    private val logger: Logger?
) {
    fun interface Logger {
        fun log(message: String)
    }

    private val gson = Gson()

    /**
     * 与原 APK 首页一致：订阅/连接成功后先发 op=10 ctr=2 (initSw)，
     * 200ms 后再发固定 op=6 采样配置 (combJson)。
     */
    @Throws(Exception::class)
    fun initAfterSubscribe() {
        requestSwitchSnapshot()
        Thread.sleep(COMB_CONFIG_DELAY_MS)
        publishHomeConfig()
    }

    @Throws(Exception::class)
    fun queryStatus() {
        initAfterSubscribe()
    }

    @Throws(Exception::class)
    fun resetDevice() {
        val data = JsonObject()
        data.addProperty("op", 14)
        publishManagement(data)
    }

    @Throws(Exception::class)
    fun applyDeviceConfig(powerFailureMemory: Boolean, rememberMomentaryState: Boolean) {
        val data = JsonObject()
        data.addProperty("op", 7)
        data.addProperty("jy", if (powerFailureMemory) 1 else 0)
        data.addProperty("cat", if (rememberMomentaryState) "1" else "0")
        publishManagement(data)
    }

    @Throws(Exception::class)
    fun applyChannelOffTime(channels: List<RelayChannel>) {
        val off0 = channels.getOrNull(0)?.offTime ?: 0f
        val off1 = channels.getOrNull(1)?.offTime ?: 0f
        if (off0 <= 0f && off1 <= 0f) {
            return
        }

        val data = JsonObject()
        data.addProperty("op", 24)
        data.addProperty("off0", if (off0 > 0f) off0 else 0f)
        data.addProperty("off1", if (off1 > 0f) off1 else 0f)
        publishManagement(data)
    }

    @Throws(Exception::class)
    fun reboot() {
        val data = JsonObject()
        data.addProperty("op", 33)
        publish(VendorConfig.DEFAULT_SID, data)
    }

    @Throws(Exception::class)
    fun pulseChannel(channel: RelayChannel, seconds: Float) {
        val data = baseControl(channel)
        data.addProperty("op", if (channel.mode == RelayMode.MOMENTARY) 3 else 2)
        data.addProperty("ud", 1)
        data.addProperty("offtime", seconds)
        publish(data)
    }

    @Throws(Exception::class)
    fun setKeyPowerCut(enabled: Boolean) {
        val data = JsonObject()
        data.addProperty("op", 16)
        data.addProperty("inf", if (enabled) 4 else 5)
        publishManagement(data)
    }

    @Throws(Exception::class)
    fun onChannelTap(channel: RelayChannel) {
        when (channel.mode) {
            RelayMode.SELF_LOCK -> toggleSelfLock(channel)
            RelayMode.MOMENTARY -> if (runtime.isMomentaryNewFirmware()) {
                pulseMomentary(channel)
            }
            RelayMode.INTERLOCK -> triggerInterlock(channel)
            RelayMode.SMART_MOMENTARY -> smartMomentary(channel)
            RelayMode.HIDDEN -> {
            }
        }
    }

    @Throws(Exception::class)
    fun executeDesiredState(channel: RelayChannel, desiredState: Int) {
        val turnOn = desiredState == 1
        when (channel.mode) {
            RelayMode.SELF_LOCK -> setSelfLockState(channel, turnOn)
            RelayMode.MOMENTARY -> {
                if (turnOn) {
                    if (runtime.isMomentaryNewFirmware()) {
                        pulseMomentary(channel)
                    } else {
                        pressDown(channel)
                        Thread.sleep(200L)
                        pressUp(channel)
                    }
                } else {
                    pressUp(channel)
                }
            }
            RelayMode.INTERLOCK -> {
                if (turnOn) {
                    triggerInterlock(channel)
                } else {
                    setSelfLockState(channel, false)
                }
            }
            RelayMode.SMART_MOMENTARY -> {
                if (turnOn) {
                    smartMomentary(channel)
                } else {
                    setSelfLockState(channel, false)
                }
            }
            RelayMode.HIDDEN -> {
            }
        }
    }

    @Throws(Exception::class)
    fun pressDown(channel: RelayChannel) {
        val data = baseControl(channel)
        data.addProperty("ud", 1)
        publish(data)
    }

    @Throws(Exception::class)
    fun pressUp(channel: RelayChannel) {
        val data = baseControl(channel)
        data.addProperty("ud", 0)
        publish(data)
    }

    fun applyIncoming(raw: String): Boolean {
        val push = parsePush(raw) ?: return false
        val onlineChanged = applyOnlineState(push)
        val changed = applyIncomingPayload(push)
        return onlineChanged || changed
    }

    private fun applyOnlineState(push: DevicePush): Boolean {
        if (push.data != null) {
            return false
        }
        val sta = push.sta ?: return false
        val nextState = if (sta == 1) 1 else 0
        if (runtime.onlineState == nextState) {
            return false
        }
        runtime.onlineState = nextState
        return true
    }

    private fun applyIncomingPayload(push: DevicePush?): Boolean {
        if (push == null) {
            return false
        }

        if (isVoltageFeedback(push)) {
            val data = push.data ?: return false
            runtime.rawVoltageValue = data.val0
            var changed = false
            val voltageText = VoltageConfig.formatVoltage(data.val0, runtime.voltageConfig)
            if (voltageText != runtime.voltageText) {
                runtime.voltageText = voltageText
                changed = true
            }
            val rawValue = data.val0?.trim()?.toFloatOrNull()
            if (rawValue != null && rawValue != 0f) {
                val running = rawValue >= ENGINE_RUNNING_RAW_THRESHOLD
                if (runtime.engineRunning != running) {
                    runtime.engineRunning = running
                    changed = true
                }
            }
            if (changed) {
                return true
            }
        }

        if (isChannelSwitchFeedback(push)) {
            val data = push.data ?: return false
            val type = data.type ?: return false
            if (type !in runtime.channels.indices) {
                return false
            }
            runtime.channels[type].sta = if (data.ud == 1) 1 else 0
            if (type == KEY_POWER_CHANNEL_TYPE) {
                runtime.keyPowerState = if (data.ud == 1) 1 else 0
            }
            return true
        }

        if (isInterlockFeedback(push)) {
            val data = push.data ?: return false
            val type = data.type ?: return false
            if (type !in runtime.channels.indices) {
                return false
            }
            for (channel in runtime.channels) {
                if (channel.mode == RelayMode.INTERLOCK) {
                    channel.sta = 0
                }
            }
            runtime.channels[type].sta = 1
            return true
        }

        if (isChannelSnapshotFeedback(push)) {
            val lu = push.lu ?: return false
            val count = minOf(lu.size, runtime.channels.size)
            for (i in 0 until count) {
                if (i == KEY_POWER_CHANNEL_TYPE && runtime.keyPowerState != null) {
                    continue
                }
                runtime.channels[i].sta = if (lu[i] == 1) 1 else 0
            }
            return true
        }

        if (isSceneCategoryFeedback(push)) {
            return applySceneCategory(push?.data?.catg, push?.data?.mod)
        }

        if (isDevCarIoFeedback(push)) {
            val cat = push?.data?.cat ?: return false
            var changed = applySceneCategoryMask(cat)
            if (cat.isNotEmpty()) {
                changed = applyKeyPowerBit(push?.data?.io) || changed
            }
            return changed
        }

        if (isIoSnapshotFeedback(push)) {
            val changedIo = applyIoSnapshot(push?.data?.io)
            val changedSwitch = applySwitchInputs(push?.data?.sw)
            return changedIo || changedSwitch
        }

        if (isSwitchInputFeedback(push)) {
            return applySwitchInputs(push?.data?.sw)
        }

        return false
    }

    fun isStatusFeedback(raw: String): Boolean {
        val push = parsePush(raw) ?: return false
        return isVoltageFeedback(push) ||
            isChannelSwitchFeedback(push) ||
            isInterlockFeedback(push) ||
            isSceneCategoryFeedback(push) ||
            isChannelSnapshotFeedback(push) ||
            isDevCarIoFeedback(push) ||
            isIoSnapshotFeedback(push) ||
            isSwitchInputFeedback(push) ||
            isAnyChannelOperationFeedback(push)
    }

    fun getFeedbackChannelTypes(raw: String): Set<Int> {
        val push = parsePush(raw) ?: return emptySet()
        if (isChannelSwitchFeedback(push) || isInterlockFeedback(push) || isAnyChannelOperationFeedback(push)) {
            val type = push?.data?.type ?: return emptySet()
            return setOf(type)
        }
        if (isChannelSnapshotFeedback(push)) {
            val lu = push.lu ?: return emptySet()
            val types = HashSet<Int>()
            val count = minOf(lu.size, runtime.channels.size)
            for (i in 0 until count) {
                types.add(i)
            }
            return types
        }
        if (isSceneCategoryFeedback(push)) {
            val types = HashSet<Int>()
            resolveUnlockChannel()?.let { types.add(it.type) }
            resolveLockChannel()?.let { types.add(it.type) }
            return types
        }
        if (isDevCarIoFeedback(push)) {
            val types = HashSet<Int>()
            resolveUnlockChannel()?.let { types.add(it.type) }
            resolveLockChannel()?.let { types.add(it.type) }
            val io = push?.data?.io
            if (io != null && io.length > KEY_POWER_CHANNEL_TYPE) {
                types.add(KEY_POWER_CHANNEL_TYPE)
            }
            if (isSwitchInputFeedback(push)) {
                types.add(KEY_POWER_CHANNEL_TYPE)
            }
            return types
        }
        if (isIoSnapshotFeedback(push)) {
            val types = HashSet(collectIoSnapshotChannelTypes(push?.data?.io))
            if (isSwitchInputFeedback(push)) {
                types.add(KEY_POWER_CHANNEL_TYPE)
            }
            return types
        }
        if (isSwitchInputFeedback(push)) {
            return setOf(KEY_POWER_CHANNEL_TYPE)
        }
        return emptySet()
    }

    fun resolveFeedbackChannelType(raw: String): Int? {
        val push = parsePush(raw) ?: return null
        if (push?.data?.type == null) {
            return null
        }
        if (isChannelSwitchFeedback(push) || isInterlockFeedback(push)) {
            return push?.data?.type
        }
        return null
    }

    private fun parsePush(raw: String): DevicePush? {
        val push = try {
            gson.fromJson(raw.replace("\u0000", ""), DevicePush::class.java)
        } catch (ignored: Exception) {
            null
        } ?: return null

        val deviceCode = runtime.deviceCode ?: return null
        if (deviceCode != push.code) {
            return null
        }
        return push
    }

    private fun isVoltageFeedback(push: DevicePush?): Boolean {
        return push?.data?.op == 62 && push?.data?.val0 != null
    }

    private fun isChannelSwitchFeedback(push: DevicePush?): Boolean {
        return push?.data?.type != null &&
            isBinaryChannelStateValue(push?.data?.ud) &&
            push?.data?.op == 21
    }

    private fun isBinaryChannelStateValue(value: Int?): Boolean {
        return value == 0 || value == 1
    }

    private fun isInterlockFeedback(push: DevicePush?): Boolean {
        return push?.data?.type != null && push?.data?.op == 41
    }

    private fun isChannelSnapshotFeedback(push: DevicePush?): Boolean {
        return push?.lu != null
    }

    private fun isSceneCategoryFeedback(push: DevicePush?): Boolean {
        val catg = push?.data?.catg
        return push?.data?.op == 51 && !catg.isNullOrBlank()
    }

    private fun isDevCarIoFeedback(push: DevicePush?): Boolean {
        return push?.data?.op == 102 && !push?.data?.cat.isNullOrEmpty()
    }

    private fun isIoSnapshotFeedback(push: DevicePush?): Boolean {
        return push?.data?.op == 101 && push?.data?.io != null
    }

    private fun isSwitchInputFeedback(push: DevicePush?): Boolean {
        return push?.data?.op != null &&
            push?.data?.sw != null &&
            (push?.data?.op == 101 || push?.data?.op == 102)
    }

    /**
     * 与原 APK 首页一致：op=101/102 的 sw 字符串第 3 位（index 2）表示钥匙供电状态。
     */
    private fun applySwitchInputs(sw: String?): Boolean {
        if (sw == null || sw.length <= KEY_POWER_CHANNEL_TYPE) {
            return false
        }
        val value = sw[KEY_POWER_CHANNEL_TYPE]
        if (value != '0' && value != '1') {
            return false
        }
        val nextState = if (value == '1') 1 else 0
        var changed = runtime.keyPowerState != nextState
        runtime.keyPowerState = nextState
        if (KEY_POWER_CHANNEL_TYPE in runtime.channels.indices) {
            val channel = runtime.channels[KEY_POWER_CHANNEL_TYPE]
            if (channel.sta != nextState) {
                channel.sta = nextState
                changed = true
            }
        }
        return changed
    }

    /**
     * op=51 catg=open/close：原 APK 首页的场景状态回传，用于在 lida App 操作后立即同步锁车/解锁状态
     */
    private fun applySceneCategory(catg: String?, mod: Int?): Boolean {
        return when (catg?.trim()?.lowercase(java.util.Locale.ROOT)) {
            "open", "unlock" -> setLockStates(true)
            "close", "lock" -> setLockStates(false)
            "xiche" -> applyWashState(mod == 1)
            else -> false
        }
    }

    /**
     * op=102 的 cat 字段：第 1 位开锁、第 2 位关锁、第 8 位洗车
     */
    private fun applySceneCategoryMask(cat: String?): Boolean {
        if (cat.isNullOrEmpty()) {
            return false
        }
        var changed = false
        val unlockChannel = resolveUnlockChannel()
        val lockChannel = resolveLockChannel()
        if (unlockChannel != null) {
            val next = if (cat.getOrNull(0) == '1') 1 else 0
            if (unlockChannel.sta != next) {
                unlockChannel.sta = next
                changed = true
            }
        }
        if (lockChannel != null) {
            val next = if (cat.getOrNull(1) == '1') 1 else 0
            if (lockChannel.sta != next) {
                lockChannel.sta = next
                changed = true
            }
        }
        changed = applyWashState(cat.getOrNull(7) == '1') || changed
        return changed
    }

    private fun applyWashState(active: Boolean): Boolean {
        if (runtime.washActive == active) {
            return false
        }
        runtime.washActive = active
        return true
    }

    private fun applyKeyPowerBit(io: String?): Boolean {
        if (io == null || io.length <= KEY_POWER_CHANNEL_TYPE) {
            return false
        }
        val value = io[KEY_POWER_CHANNEL_TYPE]
        if (value != '0' && value != '1') {
            return false
        }
        return applyKeyPowerState(if (value == '1') 1 else 0)
    }

    private fun applyKeyPowerState(nextState: Int): Boolean {
        var changed = runtime.keyPowerState != nextState
        runtime.keyPowerState = nextState
        if (KEY_POWER_CHANNEL_TYPE in runtime.channels.indices) {
            val channel = runtime.channels[KEY_POWER_CHANNEL_TYPE]
            if (channel.sta != nextState) {
                channel.sta = nextState
                changed = true
            }
        }
        return changed
    }

    private fun setLockStates(unlocked: Boolean): Boolean {
        var changed = false
        val unlockChannel = resolveUnlockChannel()
        val lockChannel = resolveLockChannel()
        if (unlockChannel != null) {
            val next = if (unlocked) 1 else 0
            if (unlockChannel.sta != next) {
                unlockChannel.sta = next
                changed = true
            }
        }
        if (lockChannel != null) {
            val next = if (unlocked) 0 else 1
            if (lockChannel.sta != next) {
                lockChannel.sta = next
                changed = true
            }
        }
        return changed
    }

    private fun resolveUnlockChannel(): RelayChannel? {
        return runtime.channels.firstOrNull { matchesChannelAction(it.name, "unlock") }
            ?: runtime.channels.getOrNull(0)
    }

    private fun resolveLockChannel(): RelayChannel? {
        return runtime.channels.firstOrNull { matchesChannelAction(it.name, "lock") }
            ?: runtime.channels.getOrNull(1)
    }

    private fun matchesChannelAction(rawName: String?, action: String): Boolean {
        val name = normalizeChannelName(rawName)
        if (action == "unlock") {
            return name.contains("开锁") ||
                name.contains("解锁") ||
                name.contains("开门") ||
                name.contains("unlock")
        }
        return name.contains("关锁") ||
            name.contains("闭锁") ||
            name.contains("锁车") ||
            name.contains("上锁") ||
            (name.contains("lock") && !name.contains("unlock"))
    }

    private fun normalizeChannelName(value: String?): String {
        return value?.trim()?.lowercase(java.util.Locale.ROOT)
            ?.replace(" ", "")
            ?.replace("-", "")
            ?.replace("_", "")
            ?.replace("/", "")
            ?.replace(".", "")
            ?.replace("·", "")
            .orEmpty()
    }

    private fun applyIoSnapshot(io: String?): Boolean {
        if (io == null) {
            return false
        }
        var changed = false
        val count = minOf(io.length, runtime.channels.size)
        for (i in 0 until count) {
            val value = io[i]
            if (value != '0' && value != '1') {
                continue
            }
            val channel = runtime.channels[i]
            val nextState = if (value == '1') 1 else 0
            if (channel.sta != nextState) {
                channel.sta = nextState
                changed = true
            }
        }
        return changed
    }

    private fun collectIoSnapshotChannelTypes(io: String?): Set<Int> {
        if (io == null) {
            return emptySet()
        }
        val types = HashSet<Int>()
        val count = minOf(io.length, runtime.channels.size)
        for (i in 0 until count) {
            val value = io[i]
            if (value == '0' || value == '1') {
                types.add(i)
            }
        }
        return types
    }

    private fun isAnyChannelOperationFeedback(push: DevicePush?): Boolean {
        return push?.data?.type != null && push?.data?.op != null && push?.data?.ud != null
    }

    /**
     * 与原 APK 首页 combJson 一致：固定 op=6 采样/上报配置
     */
    @Throws(Exception::class)
    private fun publishHomeConfig() {
        val data = JsonObject()
        data.addProperty("op", 6)
        data.addProperty("freq", 4320)
        data.addProperty("val", 210)
        data.addProperty("gt", 2)
        data.addProperty("type", 1)
        data.addProperty("ud", 2)
        publishManagement(data)
    }

    /**
     * 与原 APK 首页一致：op=10 ctr=2 请求一次全部通道开关状态
     */
    @Throws(Exception::class)
    fun requestSwitchSnapshot() {
        publishManagement(jsonWithData(10, 2))
    }

    @Throws(Exception::class)
    private fun setSelfLockState(channel: RelayChannel, turnOn: Boolean) {
        val data = baseControl(channel)
        data.addProperty("ud", if (turnOn) 1 else 0)
        if (turnOn && channel.offTime != null) {
            data.addProperty("offtime", channel.offTime)
        }
        publish(data)
    }

    @Throws(Exception::class)
    private fun toggleSelfLock(channel: RelayChannel) {
        val data = baseControl(channel)
        data.addProperty("ud", if (channel.sta == 1) 0 else 1)
        if (channel.offTime != null) {
            data.addProperty("offtime", channel.offTime)
        }
        publish(data)
    }

    @Throws(Exception::class)
    private fun pulseMomentary(channel: RelayChannel) {
        val data = baseControl(channel)
        data.addProperty("op", 3)
        data.addProperty("ud", 1)
        if (channel.offTime != null) {
            data.addProperty("offtime", channel.offTime)
        }
        publish(data)
    }

    @Throws(Exception::class)
    private fun triggerInterlock(channel: RelayChannel) {
        val data = baseControl(channel)
        data.addProperty("op", 4)
        val suo = JsonArray()
        for (ch in runtime.channels) {
            if (ch.mode == RelayMode.INTERLOCK) {
                suo.add(ch.type)
            }
        }
        data.add("suo", suo)
        publish(data)
    }

    @Throws(Exception::class)
    private fun smartMomentary(channel: RelayChannel) {
        val count = channel.ddcs?.let { maxOf(it * 2, 0) } ?: 0
        val delayMs = channel.delay?.let { (it * 1000L).toLong() } ?: 0L
        val intervalMs = channel.interval?.let { (it * 1000L).toLong() } ?: 1000L

        Thread.sleep(delayMs)
        var on = true
        for (i in 0 until count) {
            val data = baseControl(channel)
            data.addProperty("ud", if (on) 1 else 0)
            publish(data)
            on = !on
            Thread.sleep(intervalMs)
        }
    }

    private fun baseControl(channel: RelayChannel): JsonObject {
        val data = JsonObject()
        data.addProperty("op", 2)
        data.addProperty("type", channel.type)
        data.addProperty("ur", runtime.userCode)
        return data
    }

    private fun jsonWithData(op: Int, ctr: Int): JsonObject {
        val data = JsonObject()
        data.addProperty("op", op)
        data.addProperty("ctr", ctr)
        return data
    }

    @Throws(Exception::class)
    private fun publish(data: JsonObject) {
        publish(runtime.controlSid, data)
    }

    @Throws(Exception::class)
    private fun publishManagement(data: JsonObject) {
        publish(VendorConfig.DEFAULT_SID, data)
    }

    @Throws(Exception::class)
    private fun publish(sid: String, data: JsonObject) {
        val root = JsonObject()
        root.addProperty("sid", sid)
        root.addProperty("code", runtime.deviceCode)
        root.add("data", data)
        val payload = gson.toJson(root)
        mqtt.publish(runtime.publishTopic, payload)
        logger?.log("发送 [$sid] $payload")
    }

    companion object {
        private const val KEY_POWER_CHANNEL_TYPE = 2
        private const val COMB_CONFIG_DELAY_MS = 200L
        private const val ENGINE_RUNNING_RAW_THRESHOLD = 410f
    }
}
