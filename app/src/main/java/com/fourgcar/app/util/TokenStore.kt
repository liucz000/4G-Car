package com.fourgcar.app.util

import android.content.Context
import android.content.SharedPreferences
import com.fourgcar.app.model.OAuthToken
import com.fourgcar.app.model.UserInfo
import com.google.gson.Gson

class TokenStore(context: Context) {
    private val preferences: SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val gson = Gson()

    fun saveToken(token: OAuthToken?) {
        preferences.edit().putString(KEY_TOKEN, gson.toJson(token)).apply()
    }

    fun loadToken(): OAuthToken? {
        val json = preferences.getString(KEY_TOKEN, null)
        if (json.isNullOrEmpty()) {
            return null
        }
        return try {
            gson.fromJson(json, OAuthToken::class.java)
        } catch (ignored: Exception) {
            null
        }
    }

    fun saveUser(user: UserInfo?) {
        preferences.edit().putString(KEY_USER, gson.toJson(user)).apply()
    }

    fun loadUser(): UserInfo? {
        val json = preferences.getString(KEY_USER, null)
        if (json.isNullOrEmpty()) {
            return null
        }
        return try {
            gson.fromJson(json, UserInfo::class.java)
        } catch (ignored: Exception) {
            null
        }
    }

    fun saveLoginCredentials(remember: Boolean, phone: String, password: String) {
        val editor = preferences.edit()
        editor.putBoolean(KEY_REMEMBER_LOGIN, remember)
        if (remember) {
            editor.putString(KEY_SAVED_PHONE, phone)
            editor.putString(KEY_SAVED_PASSWORD, password)
        } else {
            editor.remove(KEY_SAVED_PHONE)
            editor.remove(KEY_SAVED_PASSWORD)
        }
        editor.apply()
    }

    fun isRememberLoginEnabled(): Boolean {
        return preferences.getBoolean(KEY_REMEMBER_LOGIN, false)
    }

    fun loadSavedPhone(): String {
        return preferences.getString(KEY_SAVED_PHONE, "") ?: ""
    }

    fun loadSavedPassword(): String {
        return preferences.getString(KEY_SAVED_PASSWORD, "") ?: ""
    }

    fun saveDeviceId(deviceId: String?) {
        if (deviceId.isNullOrBlank()) {
            preferences.edit().remove(KEY_SAVED_DEVICE_ID).apply()
            return
        }
        preferences.edit().putString(KEY_SAVED_DEVICE_ID, deviceId.trim()).apply()
    }

    fun loadSavedDeviceId(): String {
        return preferences.getString(KEY_SAVED_DEVICE_ID, "") ?: ""
    }

    fun clearSavedDeviceId() {
        preferences.edit().remove(KEY_SAVED_DEVICE_ID).apply()
    }

    fun saveCenterActionActive(active: Boolean) {
        val editor = preferences.edit()
        if (active) {
            editor.putBoolean(KEY_CENTER_ACTION_ACTIVE, true)
        } else {
            editor.remove(KEY_CENTER_ACTION_ACTIVE)
        }
        editor.putLong(KEY_ENGINE_RUNNING_UPDATED_AT, System.currentTimeMillis())
        editor.apply()
    }

    fun isCenterActionActive(): Boolean {
        return preferences.getBoolean(KEY_CENTER_ACTION_ACTIVE, false)
    }

    fun clearCenterActionActive() {
        preferences.edit()
            .remove(KEY_CENTER_ACTION_ACTIVE)
            .remove(KEY_ENGINE_RUNNING_UPDATED_AT)
            .apply()
    }

    fun saveEngineRunning(running: Boolean) {
        saveCenterActionActive(running)
    }

    fun loadEngineRunning(): Boolean {
        return isCenterActionActive()
    }

    fun loadEngineRunningUpdatedAt(): Long {
        return preferences.getLong(KEY_ENGINE_RUNNING_UPDATED_AT, 0L)
    }

    fun clearEngineRunning() {
        clearCenterActionActive()
    }

    fun saveLockPowerCutEnabled(enabled: Boolean) {
        preferences.edit().putBoolean(KEY_LOCK_POWER_CUT_ENABLED, enabled).apply()
    }

    fun loadLockPowerCutEnabled(): Boolean? {
        if (!preferences.contains(KEY_LOCK_POWER_CUT_ENABLED)) {
            return null
        }
        return preferences.getBoolean(KEY_LOCK_POWER_CUT_ENABLED, true)
    }

    fun savePrimaryLockSelection(selection: Int) {
        if (selection < 0) {
            clearPrimaryLockSelection()
            return
        }
        preferences.edit().putInt(KEY_PRIMARY_LOCK_SELECTION, selection).apply()
    }

    fun loadPrimaryLockSelection(): Int {
        return preferences.getInt(KEY_PRIMARY_LOCK_SELECTION, -1)
    }

    fun clearPrimaryLockSelection() {
        preferences.edit().remove(KEY_PRIMARY_LOCK_SELECTION).apply()
    }

    fun saveVehiclePowerState(active: Boolean) {
        preferences.edit().putBoolean(KEY_VEHICLE_POWER_STATE, active).apply()
    }

    fun loadVehiclePowerState(): Boolean? {
        if (!preferences.contains(KEY_VEHICLE_POWER_STATE)) {
            return null
        }
        return preferences.getBoolean(KEY_VEHICLE_POWER_STATE, false)
    }

    fun saveHomeButtonBinding(slot: Int, channelType: Int) {
        val key = KEY_HOME_BUTTON_BINDING_PREFIX + slot
        if (channelType < 0) {
            preferences.edit().remove(key).apply()
            return
        }
        preferences.edit().putInt(key, channelType).apply()
    }

    fun loadHomeButtonBinding(slot: Int): Int {
        return preferences.getInt(KEY_HOME_BUTTON_BINDING_PREFIX + slot, -1)
    }

    fun clearLoginSession() {
        preferences.edit()
            .remove(KEY_TOKEN)
            .remove(KEY_USER)
            .remove(KEY_REMEMBER_LOGIN)
            .remove(KEY_SAVED_PHONE)
            .remove(KEY_SAVED_PASSWORD)
            .remove(KEY_SAVED_DEVICE_ID)
            .apply()
    }

    companion object {
        private const val PREFS_NAME = "relay_demo"
        private const val KEY_TOKEN = "token_json"
        private const val KEY_USER = "user_json"
        private const val KEY_REMEMBER_LOGIN = "remember_login"
        private const val KEY_SAVED_PHONE = "saved_phone"
        private const val KEY_SAVED_PASSWORD = "saved_password"
        private const val KEY_SAVED_DEVICE_ID = "saved_device_id"
        private const val KEY_CENTER_ACTION_ACTIVE = "center_action_active"
        private const val KEY_ENGINE_RUNNING_UPDATED_AT = "engine_running_updated_at"
        private const val KEY_PRIMARY_LOCK_SELECTION = "primary_lock_selection"
        private const val KEY_LOCK_POWER_CUT_ENABLED = "lock_power_cut_enabled"
        private const val KEY_VEHICLE_POWER_STATE = "vehicle_power_state"
        private const val KEY_HOME_BUTTON_BINDING_PREFIX = "home_button_binding_"
    }
}
