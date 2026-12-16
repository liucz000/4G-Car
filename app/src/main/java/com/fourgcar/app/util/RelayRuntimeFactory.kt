package com.fourgcar.app.util

import com.fourgcar.app.model.DeviceInfo
import com.fourgcar.app.model.RelayChannel
import com.fourgcar.app.model.RelayMode
import com.fourgcar.app.model.RelayRuntime
import com.fourgcar.app.model.VoltageConfig
import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser

object RelayRuntimeFactory {
    private const val DEFAULT_CHANNEL_COUNT = 7

    @JvmStatic
    fun build(device: DeviceInfo, userCode: String?, defaultSid: String): RelayRuntime {
        val topics = TopicResolver.resolve(device)

        val confJson = device.conf
        val conf: JsonObject? = if (!confJson.isNullOrBlank()) {
            try {
                JsonParser.parseString(confJson).asJsonObject
            } catch (ignored: Exception) {
                null
            }
        } else {
            null
        }

        val lu: JsonArray? = conf?.get("lu")?.takeIf { it.isJsonArray }?.asJsonArray
        val gjConf: JsonObject? = conf?.get("gjConf")?.takeIf { it.isJsonObject }?.asJsonObject

        var controlSid = defaultSid
        val prdKey = device.topic?.getOrNull(0)?.prdKey
        if (!prdKey.isNullOrBlank()) {
            controlSid = prdKey
        }

        val voltageConfig = buildVoltageConfig(gjConf)
        val interlockDelay = getFloatObject(conf, "delaygj")

        val channelCount = if (lu != null && lu.size() > 0) lu.size() else DEFAULT_CHANNEL_COUNT
        val channels = ArrayList<RelayChannel>()
        for (i in 0 until channelCount) {
            val item = safeObject(lu, i)
            channels.add(
                RelayChannel(
                    i,
                    resolveChannelName(item, i),
                    // 与原 APK 首页一致：启动时状态未知按关闭处理，全部依赖设备实时回传
                    0,
                    RelayMode.fromVendorName(getString(item, "keyMode", null)),
                    getFloatObject(item, "offtime"),
                    getFloatObject(item, "delay"),
                    getFloatObject(item, "interval"),
                    getIntObject(item, "ddcs")
                )
            )
        }

        return RelayRuntime(
            device.code,
            device.version,
            controlSid,
            userCode ?: "",
            topics.publish,
            topics.subscribe,
            channels,
            voltageConfig,
            interlockDelay,
            resolveConfFlag(conf, "jy"),
            resolveConfFlag(conf, "cat")
        )
    }

    private fun resolveConfFlag(conf: JsonObject?, name: String): Boolean {
        val element = conf?.get(name) ?: return false
        try {
            if (element.isJsonArray) {
                return element.asJsonArray.size() > 0
            }
            if (element.isJsonPrimitive) {
                val primitive = element.asJsonPrimitive
                if (primitive.isBoolean) {
                    return primitive.asBoolean
                }
                if (primitive.isNumber) {
                    return primitive.asInt == 1
                }
                val text = primitive.asString.trim()
                return text == "1" || text == "断电记忆"
            }
        } catch (ignored: Exception) {
        }
        return false
    }

    private fun buildVoltageConfig(gjConf: JsonObject?): VoltageConfig? {
        if (gjConf == null) {
            return null
        }

        val freq = getIntObject(gjConf, "freq") ?: return null
        val value = getIntObject(gjConf, "val") ?: return null
        val gt = getIntObject(gjConf, "gt") ?: return null
        val type = getIntObject(gjConf, "type") ?: return null
        val ud = getIntObject(gjConf, "ud") ?: return null

        var sav = getString(gjConf, "sav", "0")
        if (sav.isNullOrBlank()) {
            sav = "0"
        }
        val fat = getIntObject(gjConf, "fat")
        var fix = getIntObject(gjConf, "fix")
        // 旧版本保存设置时误把 12V 的偏移写成 66，按厂商说明 12V 应为 55
        val bat = getFloatObject(gjConf, "bat")
        if (fix == 66 && bat != null && bat >= 10f && bat <= 14f) {
            fix = 55
        }
        return VoltageConfig(freq, value, gt, type, ud, sav, fat, fix)
    }

    private fun safeObject(array: JsonArray?, index: Int): JsonObject? {
        if (array == null || index < 0 || index >= array.size()) {
            return null
        }
        val element: JsonElement = array.get(index)
        return if (element.isJsonObject) element.asJsonObject else null
    }

    private fun resolveChannelName(obj: JsonObject?, index: Int): String {
        val value = getString(obj, "name", null)
        if (value.isNullOrBlank()) {
            return "通道" + (index + 1)
        }
        return value.trim()
    }

    private fun getString(obj: JsonObject?, name: String, defaultValue: String?): String? {
        try {
            if (obj != null && obj.has(name) && !obj.get(name).isJsonNull) {
                return obj.get(name).asString
            }
        } catch (ignored: Exception) {
        }
        return defaultValue
    }

    private fun getInt(obj: JsonObject?, name: String, defaultValue: Int): Int {
        try {
            if (obj != null && obj.has(name) && !obj.get(name).isJsonNull) {
                return obj.get(name).asInt
            }
        } catch (ignored: Exception) {
        }
        return defaultValue
    }

    private fun getFloatObject(obj: JsonObject?, name: String): Float? {
        try {
            if (obj != null && obj.has(name) && !obj.get(name).isJsonNull) {
                return obj.get(name).asFloat
            }
        } catch (ignored: Exception) {
        }
        return null
    }

    private fun getIntObject(obj: JsonObject?, name: String): Int? {
        try {
            if (obj != null && obj.has(name) && !obj.get(name).isJsonNull) {
                return obj.get(name).asInt
            }
        } catch (ignored: Exception) {
        }
        return null
    }
}
