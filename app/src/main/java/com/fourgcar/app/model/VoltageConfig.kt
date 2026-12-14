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
        @JvmStatic
        fun formatVoltage(rawValue: String?, config: VoltageConfig?): String {
            val value = rawValue?.trim().orEmpty()
            if (value.isEmpty()) {
                return "-"
            }

            return try {
                var numeric = value.toDouble()
                val fat = config?.fat
                val fix = config?.fix
                if (fat != null && fix != null && fat != 0) {
                    numeric = (numeric + fix) / fat
                } else if (!value.contains(".") && kotlin.math.abs(numeric) >= 100.0) {
                    numeric /= 100.0
                }
                String.format(Locale.US, "%.2f V", numeric)
            } catch (ignored: Exception) {
                "$value V"
            }
        }
    }
}
