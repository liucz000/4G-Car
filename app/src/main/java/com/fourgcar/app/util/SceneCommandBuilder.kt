package com.fourgcar.app.util

import com.google.gson.JsonArray
import com.google.gson.JsonObject

/**
 * 按 lida 首页（pagesA/device/dev-car.vue）的规则，把 scnConf 里的步骤拼装成
 * /scn/handle 需要的 va13 场景数组：每项为 [通道, 通断, 开始时间, 结束时间]，时间单位为 100ms。
 */
object SceneCommandBuilder {

    class SceneCommand(val va13: String, val count: Int? = null)

    fun buildEngineScene(root: JsonObject): SceneCommand? {
        val startArray = root.get("qidongList")?.takeIf { it.isJsonArray }?.asJsonArray
            ?: return null
        val entries = ArrayList<List<Int>>()
        appendSteps(entries, startArray)
        val count = entries.size
        if (count == 0) {
            return null
        }
        val stopArray = root.get("stop")?.takeIf { it.isJsonArray }?.asJsonArray
        if (stopArray != null) {
            appendSteps(entries, stopArray)
        }
        return SceneCommand(toJson(entries), count)
    }

    /**
     * 原 APK 锁车/解锁流程（通道固定：2=钥匙电源，0=开锁，1=关锁）：
     * - 解锁：先给钥匙通道通电（[2,1,0,0]），再触发解锁通道 [0,1,2,10*open.val0]
     * - 锁车：先触发锁车通道 [1,1,0,10*close.val0]；仅当“关锁断电”开启时，
     *   才追加 val0+3 秒后的钥匙断电步骤 [2,0,0,10*(close.val0+3)]
     * 配置缺失时返回 null，不做兜底下发。
     */
    fun buildLockScene(
        root: JsonObject?,
        unlock: Boolean,
        lockPowerCutEnabled: Boolean = isLockPowerCutEnabled(root)
    ): SceneCommand? {
        if (root == null) {
            return null
        }
        val sectionKey = if (unlock) "open" else "close"
        val section = root.get(sectionKey)?.takeIf { it.isJsonObject }?.asJsonObject ?: return null
        val val0 = parsePositiveFloat(section.get("val0")) ?: return null
        val entries = ArrayList<List<Int>>()
        if (unlock) {
            entries.add(listOf(KEY_POWER_CHANNEL, 1, 0, 0))
            entries.add(listOf(UNLOCK_CHANNEL, 1, 2, (val0 * 10f).toInt()))
        } else {
            entries.add(listOf(LOCK_CHANNEL, 1, 0, (val0 * 10f).toInt()))
            if (lockPowerCutEnabled) {
                entries.add(listOf(KEY_POWER_CHANNEL, 0, 0, ((val0 + POWER_CUT_DELAY_SECONDS) * 10f).toInt()))
            }
        }
        return SceneCommand(toJson(entries))
    }

    /**
     * 读取设置里的“关锁断电”开关（scnConf.blelong），缺省与 lida 一致默认为开启。
     */
    fun isLockPowerCutEnabled(root: JsonObject?): Boolean {
        val element = root?.get("blelong") ?: return true
        if (element.isJsonNull) {
            return true
        }
        return try {
            when {
                element.asJsonPrimitive.isBoolean -> element.asBoolean
                element.asJsonPrimitive.isNumber -> element.asInt != 0
                element.asJsonPrimitive.isString -> {
                    val text = element.asString.trim().lowercase()
                    when (text) {
                        "false", "0", "off", "no" -> false
                        "true", "1", "on", "yes" -> true
                        else -> true
                    }
                }
                else -> true
            }
        } catch (ignored: Exception) {
            true
        }
    }

    /**
     * 原 APK 多功能里的开窗/关窗（open2/close2）：
     * - open2=开窗=降窗：使用 open 配置、通道 0；
     * - close2=关窗=升窗：使用 close 配置、通道 1；
     * - mod=0：单段 [0/1,1,0,10*val1]
     * - mod=1：短按两段 [0/1,1,0,10*val0] + [0/1,1,10*(val0+0.8),10*(val0+0.8+val1)]
     * 必须已配置 open.sta / close.sta，否则返回 null 提示不支持或未设置。
     */
    fun buildWindowScene(root: JsonObject?, up: Boolean): SceneCommand? {
        if (root == null) {
            return null
        }
        // 升窗对应关窗 close2，降窗对应开窗 open2
        val sectionKey = if (up) "close" else "open"
        val section = root.get(sectionKey)?.takeIf { it.isJsonObject }?.asJsonObject ?: return null
        val sta = section.get("sta")?.takeIf { it.isJsonArray }?.asJsonArray ?: return null
        if (sta.size() == 0) {
            return null
        }
        val val1 = parsePositiveFloat(section.get("val1")) ?: return null
        val mod = try {
            section.get("mod")?.takeIf { !it.isJsonNull }?.asInt ?: 0
        } catch (ignored: Exception) {
            0
        }
        val channel = if (up) 1 else 0
        val entries = ArrayList<List<Int>>()
        if (mod == 0) {
            entries.add(listOf(channel, 1, 0, (val1 * 10f).toInt()))
        } else {
            val val0 = parsePositiveFloat(section.get("val0")) ?: return null
            val firstEnd = (val0 * 10f).toInt()
            val secondStart = ((val0 + WINDOW_TWO_STAGE_GAP_SECONDS) * 10f).toInt()
            val secondEnd = ((val0 + WINDOW_TWO_STAGE_GAP_SECONDS + val1) * 10f).toInt()
            entries.add(listOf(channel, 1, 0, firstEnd))
            entries.add(listOf(channel, 1, secondStart, secondEnd))
        }
        return SceneCommand(toJson(entries))
    }

    /**
     * 原 APK 洗车模式：categoryId=xiche，va13=[[0,0,0,0]]
     */
    fun buildWashScene(): SceneCommand {
        return SceneCommand("[[0,0,0,0]]")
    }

    private fun toJson(entries: List<List<Int>>): String {
        val array = JsonArray()
        for (entry in entries) {
            val item = JsonArray()
            for (value in entry) {
                item.add(value)
            }
            array.add(item)
        }
        return array.toString()
    }

    private fun parsePositiveFloat(element: com.google.gson.JsonElement?): Float? {
        if (element == null || element.isJsonNull) {
            return null
        }
        return try {
            val value = element.asFloat
            if (value > 0f) value else null
        } catch (ignored: Exception) {
            null
        }
    }

    private fun appendSteps(target: MutableList<List<Int>>, steps: JsonArray) {
        var elapsed = 0f
        var pulseEnd = 0f
        var onValue = 1
        for (element in steps) {
            if (!element.isJsonObject) {
                continue
            }
            val obj = element.asJsonObject
            val type = try {
                obj.get("type")?.takeIf { !it.isJsonNull }?.asInt ?: continue
            } catch (ignored: Exception) {
                continue
            }
            val delay = try {
                obj.get("delay")?.takeIf { !it.isJsonNull }?.asFloat ?: 0f
            } catch (ignored: Exception) {
                0f
            }
            val offTime = try {
                obj.get("offtime")?.takeIf { !it.isJsonNull }?.asFloat ?: 0f
            } catch (ignored: Exception) {
                0f
            }
            if (delay > 0f) {
                elapsed += delay
            }
            if (offTime > 0f) {
                pulseEnd = elapsed + offTime
            }
            val ud = obj.get("ud")
            if (ud != null && ud.isJsonArray && ud.asJsonArray.size() > 0) {
                onValue = 0
            }
            val start = (elapsed * 10f).toInt()
            when {
                onValue == 0 -> target.add(listOf(type, 0, 0, start))
                offTime > 0f -> target.add(listOf(type, 1, start, (pulseEnd * 10f).toInt()))
                else -> target.add(listOf(type, 1, start, 0))
            }
        }
    }

    private const val UNLOCK_CHANNEL = 0
    private const val LOCK_CHANNEL = 1
    private const val KEY_POWER_CHANNEL = 2
    private const val POWER_CUT_DELAY_SECONDS = 3f
    private const val WINDOW_TWO_STAGE_GAP_SECONDS = 0.8f
}
