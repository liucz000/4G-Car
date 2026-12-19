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

        @JvmStatic
        fun formatVoltage(rawValue: String?, config: VoltageConfig?): String {
            val value = rawValue?.trim().orEmpty()
            if (value.isEmpty()) {
                return "-"
            }

            return try {
                var numeric = value.toDouble()
                // 与原 APK 一致：0 表示未采集到电压，直接不显示
                if (numeric == 0.0) {
                    return "-"
                }
                val fat = config?.fat?.takeIf { it != 0 } ?: DEFAULT_FAT
                val fix = config?.fix ?: DEFAULT_FIX
                numeric = (numeric + fix) / fat
                String.format(Locale.US, "%.2f V", numeric)
            } catch (ignored: Exception) {
                "-"
            }
        }
    }
}
