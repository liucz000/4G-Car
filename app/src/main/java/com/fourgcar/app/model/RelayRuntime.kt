package com.fourgcar.app.model

class RelayRuntime(
    val deviceCode: String?,
    val deviceVersion: String?,
    val controlSid: String,
    val userCode: String,
    val publishTopic: String,
    val subscribeTopics: MutableSet<String>,
    val channels: MutableList<RelayChannel>,
    val voltageConfig: VoltageConfig?,
    var interlockDelay: Float? = null,
    var powerFailureMemory: Boolean = false,
    var rememberMomentaryState: Boolean = false
) {
    var voltageText: String = "-"
    var rawVoltageValue: String? = null
    var keyPowerState: Int? = null
    var engineRunning: Boolean? = null
    var washActive: Boolean? = null
    var onlineState: Int? = null
    var rssiValue: Int? = null
    var rssiPercent: Int? = null

    fun isMomentaryNewFirmware(): Boolean {
        if (deviceVersion == null) {
            return true
        }

        var normalized = deviceVersion.trim()
        if (normalized.startsWith("v") || normalized.startsWith("V")) {
            normalized = normalized.substring(1)
        }

        val digits = StringBuilder()
        for (ch in normalized) {
            if (ch.isDigit()) {
                digits.append(ch)
                continue
            }
            if (digits.isNotEmpty()) {
                break
            }
        }

        if (digits.isEmpty()) {
            return true
        }

        return try {
            digits.toString().toInt() >= 106
        } catch (ignored: Exception) {
            true
        }
    }
}
