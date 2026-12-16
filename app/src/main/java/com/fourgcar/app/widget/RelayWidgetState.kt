package com.fourgcar.app.widget

import android.content.Context

data class RelayWidgetSnapshot(
    val deviceName: String = "未绑定设备",
    val online: Boolean? = null,
    val locked: Boolean? = null,
    val voltage: String = "--",
    val message: String = ""
)

object RelayWidgetStateStore {
    private const val PREFS = "relay_widget_state"
    private const val KEY_NAME = "device_name"
    private const val KEY_ONLINE = "online"
    private const val KEY_LOCKED = "locked"
    private const val KEY_VOLTAGE = "voltage"
    private const val KEY_MESSAGE = "message"

    @JvmStatic
    fun load(context: Context): RelayWidgetSnapshot {
        val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val online = if (prefs.contains(KEY_ONLINE)) prefs.getBoolean(KEY_ONLINE, false) else null
        val locked = if (prefs.contains(KEY_LOCKED)) prefs.getBoolean(KEY_LOCKED, false) else null
        return RelayWidgetSnapshot(
            prefs.getString(KEY_NAME, null)?.takeIf { it.isNotBlank() } ?: "未绑定设备",
            online,
            locked,
            prefs.getString(KEY_VOLTAGE, null)?.takeIf { it.isNotBlank() } ?: "--",
            prefs.getString(KEY_MESSAGE, null).orEmpty()
        )
    }

    @JvmStatic
    fun save(context: Context, snapshot: RelayWidgetSnapshot) {
        val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val editor = prefs.edit()
        editor.putString(KEY_NAME, snapshot.deviceName)
        if (snapshot.online == null) {
            editor.remove(KEY_ONLINE)
        } else {
            editor.putBoolean(KEY_ONLINE, snapshot.online)
        }
        if (snapshot.locked == null) {
            editor.remove(KEY_LOCKED)
        } else {
            editor.putBoolean(KEY_LOCKED, snapshot.locked)
        }
        editor.putString(KEY_VOLTAGE, snapshot.voltage)
        editor.putString(KEY_MESSAGE, snapshot.message)
        editor.apply()
    }
}
