package com.fourgcar.app.model

enum class RelayMode(val label: String) {
    SELF_LOCK("自锁"),
    MOMENTARY("点动"),
    INTERLOCK("互锁"),
    SMART_MOMENTARY("智能点动"),
    HIDDEN("隐藏");

    companion object {
        @JvmStatic
        fun fromVendorName(value: String?): RelayMode {
            return when (value) {
                "点动" -> MOMENTARY
                "互锁" -> INTERLOCK
                "智能点动" -> SMART_MOMENTARY
                "隐藏" -> HIDDEN
                else -> SELF_LOCK
            }
        }
    }
}
