package com.fourgcar.app.util

import com.fourgcar.app.model.DeviceInfo
import com.fourgcar.app.model.DeviceTopic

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
        if (prdKey != null) {
            subs.add("/" + prdKey + "/tp_event/ack/fd/" + device.code)
        }

        return ResolvedTopics(publish, subs)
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

    class ResolvedTopics(val publish: String, val subscribe: Set<String>)
}
