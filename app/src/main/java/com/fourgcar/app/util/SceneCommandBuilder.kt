package com.fourgcar.app.util

import com.google.gson.JsonArray
import com.google.gson.JsonObject

/**
 * 按 lida 首页（pagesA/device/dev-car.vue）的规则，把 scnConf 里的启动/熄火步骤拼装成
 * /scn/handle 需要的 va13 场景数组：每项为 [通道, 通断, 开始时间, 结束时间]，时间单位为 100ms。
 */
object SceneCommandBuilder {

    class SceneCommand(val va13: String, val count: Int)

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
        val array = JsonArray()
        for (entry in entries) {
            val item = JsonArray()
            for (value in entry) {
                item.add(value)
            }
            array.add(item)
        }
        return SceneCommand(array.toString(), count)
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
}
