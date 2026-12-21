package com.fourgcar.app.model

import java.util.Locale

class VoltageConfig(
    val freq: Int?,
    val value: Int?,
    val gt: Int?,
    val type: Int?,
    val ud: Int?,
    val sav: String?,
    val fat: Int?,
    val fix: Int?
) {
    companion object {
        private const val DEFAULT_FAT = 34
        private const val DEFAULT_FIX = 0

        /**
         * 把设备原始采样值换算成实际电压；0 表示未采集到电压，返回 null。
         * 启动状态判断与界面电压显示共用同一套换算，避免 fix/fat 配置不同导致两者不一致。
         */
        @JvmStatic
        fun numericVoltage(rawValue: String?, config: VoltageConfig?): Double? {
            val value = rawValue?.trim().orEmpty()
            if (value.isEmpty()) {
                return null
            }
            return try {
                val numeric = value.toDouble()
                if (numeric == 0.0) {
                    return null
                }
                val fat = config?.fat?.takeIf { it != 0 } ?: DEFAULT_FAT
                val fix = config?.fix ?: DEFAULT_FIX
                (numeric + fix) / fat
            } catch (ignored: Exception) {
                null
            }
        }

        @JvmStatic
        fun formatVoltage(rawValue: String?, config: VoltageConfig?): String {
            val voltage = numericVoltage(rawValue, config) ?: return "-"
            return String.format(Locale.US, "%.2f V", voltage)
        }
    }
}
