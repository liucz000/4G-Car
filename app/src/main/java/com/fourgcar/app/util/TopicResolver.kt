package com.fourgcar.app.util

import com.fourgcar.app.model.DeviceInfo
import com.fourgcar.app.model.DeviceTopic
import com.fourgcar.app.model.RelayRuntime
import com.fourgcar.app.model.TpsInfo

object TopicResolver {
    @JvmStatic
    fun resolve(device: DeviceInfo): ResolvedTopics {
        val topicList = requireNotNull(device.topic) { "设备主题配置不完整" }
        require(topicList.size >= 2) { "设备主题配置不完整" }

        val pubTopic: DeviceTopic = topicList[0]
        val subTopic: DeviceTopic = topicList[1]

        val prdKey = subTopic.prdKey?.takeIf { it.trim().isNotEmpty() }
        val appendCode = subTopic.sig == 1

        val publish = decorate(pubTopic.topic, prdKey, appendCode, device.code)
        val dynamicSub = decorate(subTopic.topic, prdKey, appendCode, device.code)

        val subs = LinkedHashSet<String>()
        subs.add(dynamicSub)
        subs.add("/tpcs/ack/event/0000/" + device.code)
        // 丽达 dev-jdq 里还会订阅原始事件分支（不带 code），prdKey 非空时设备会往这条共享分支发事件
        subTopic.topic?.takeIf { it.isNotBlank() }?.let { subs.add(it) }
        if (prdKey != null) {
            subs.add("/" + prdKey + "/tp_event/ack/fd/" + device.code)
        }

        return ResolvedTopics(publish, subs)
    }

    @JvmStatic
    fun mergeTpsTopics(runtime: RelayRuntime, tps: TpsInfo?, code: String?) {
        val deviceCode = code?.trim().orEmpty()
        val topics = runtime.subscribeTopics
        if (deviceCode.isNotEmpty()) {
            topics.add("/tpcs/ack/event/0000/" + deviceCode)
            val sid = tps?.sid?.trim().orEmpty()
            if (sid.isNotEmpty()) {
                topics.add("/" + sid + "/tp_event/ack/fd/" + deviceCode)
            }
        }
        tps?.sub?.trim()?.takeIf { it.isNotEmpty() }?.let { topics.add(it) }
    }

    private fun decorate(raw: String?, prdKey: String?, appendCode: Boolean, code: String?): String {
        var out = raw ?: ""
        if (prdKey != null) {
            out = "/" + prdKey + out
        }
        if (appendCode) {
            out = out + "/" + code
        }
        return out
    }

    class ResolvedTopics(val publish: String, val subscribe: MutableSet<String>)
}
