package com.fourgcar.app.util

import android.Manifest
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

object DeviceLicenseManager {

    private const val PREFS_NAME = "device_license"
    private const val KEY_ACTIVATED_CODE = "activated_code"
    private const val KEY_ACTIVATED_DEVICE = "activated_device"
    private const val KEY_ACTIVATED_TYPE = "activated_type"
    private const val KEY_FALLBACK_DEVICE = "fallback_device"
    private const val LICENSE_SECRET = "605f799b3a6be4faabec52c72d4e8960e1ae30565d6fd933ec2f996adecac223"
    private const val SIGN_PREFIX = "fgc-android-v1|"
    private const val CODE_LENGTH = 16
    private const val HEX_CHARS = "0123456789ABCDEF"

    data class DeviceIdentity(
        val value: String,
        val type: String
    )

    fun resolveIdentity(context: Context): DeviceIdentity {
        val appContext = context.applicationContext
        tryReadImei(appContext)?.let { imei ->
            val normalizedImei = normalizeDeviceId(imei)
            if (normalizedImei.isNotEmpty()) {
                return DeviceIdentity(normalizedImei, "IMEI")
            }
        }

        val rawAndroidId = try {
            Settings.Secure.getString(appContext.contentResolver, Settings.Secure.ANDROID_ID)
        } catch (e: Exception) {
            null
        }
        val androidId = rawAndroidId
            ?.let(::normalizeDeviceId)
            ?.takeIf { it.isNotEmpty() && it != "9774d56d682e549c" }
        if (androidId != null) {
            return DeviceIdentity(androidId, "Android ID")
        }

        val prefs = preferences(appContext)
        val storedFallback = prefs.getString(KEY_FALLBACK_DEVICE, null)?.takeIf { it.isNotBlank() }
        val fallback = if (storedFallback != null) {
            storedFallback
        } else {
            val generated = UUID.randomUUID().toString().replace("-", "")
            prefs.edit().putString(KEY_FALLBACK_DEVICE, generated).commit()
            generated
        }
        return DeviceIdentity(fallback, "设备标识")
    }

    fun isActivated(context: Context): Boolean {
        val identity = resolveIdentity(context)
        val prefs = preferences(context.applicationContext)
        val savedCode = prefs.getString(KEY_ACTIVATED_CODE, "").orEmpty().uppercase(Locale.ROOT)
        val savedDevice = normalizeDeviceId(prefs.getString(KEY_ACTIVATED_DEVICE, "").orEmpty())
        if (savedCode.length != CODE_LENGTH || savedDevice != identity.value) {
            return false
        }
        val expected = computeAuthorizationCode(identity.value)
        return MessageDigest.isEqual(
            expected.toByteArray(Charsets.UTF_8),
            savedCode.toByteArray(Charsets.UTF_8)
        )
    }

    fun activate(context: Context, input: CharSequence?): String? {
        val code = normalizeLicenseCode(input)
            ?: return "授权码格式不正确，请输入 16 位授权码"
        val identity = resolveIdentity(context)
        val expected = computeAuthorizationCode(identity.value)
        if (!MessageDigest.isEqual(
                expected.toByteArray(Charsets.UTF_8),
                code.toByteArray(Charsets.UTF_8)
            )
        ) {
            return "授权码与本机不匹配"
        }
        val saved = preferences(context.applicationContext).edit()
            .putString(KEY_ACTIVATED_CODE, code)
            .putString(KEY_ACTIVATED_DEVICE, identity.value)
            .putString(KEY_ACTIVATED_TYPE, identity.type)
            .commit()
        if (!saved) {
            return "无法保存授权状态"
        }
        return if (isActivated(context)) null else "无法保存授权状态"
    }

    fun normalizeLicenseCode(input: CharSequence?): String? {
        val cleaned = input?.toString().orEmpty()
            .trim()
            .uppercase(Locale.ROOT)
            .filter { !it.isWhitespace() && it != '-' }
        if (cleaned.length != CODE_LENGTH) {
            return null
        }
        if (cleaned.any { !(it in '0'..'9' || it in 'A'..'F') }) {
            return null
        }
        return cleaned
    }

    fun formatLicenseCode(code: String): String {
        return code.chunked(4).joinToString("-")
    }

    private fun normalizeDeviceId(raw: String): String {
        return raw.trim()
            .lowercase(Locale.ROOT)
            .filter { it in 'a'..'z' || it in '0'..'9' }
    }

    private fun computeAuthorizationCode(normalizedDeviceId: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(
            SecretKeySpec(
                LICENSE_SECRET.toByteArray(Charsets.UTF_8),
                "HmacSHA256"
            )
        )
        val digest = mac.doFinal(
            (SIGN_PREFIX + normalizedDeviceId).toByteArray(Charsets.UTF_8)
        )
        val builder = StringBuilder(CODE_LENGTH)
        for (index in 0 until CODE_LENGTH / 2) {
            val value = digest[index].toInt() and 0xFF
            builder.append(HEX_CHARS[value ushr 4])
            builder.append(HEX_CHARS[value and 0x0F])
        }
        return builder.toString()
    }

    @Suppress("DEPRECATION")
    private fun tryReadImei(context: Context): String? {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_PHONE_STATE
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            return null
        }
        val telephonyManager =
            context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
                ?: return null
        return try {
            val imei = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                telephonyManager.imei
            } else {
                telephonyManager.deviceId
            }
            imei?.trim()?.takeIf { it.isNotEmpty() }
        } catch (e: SecurityException) {
            null
        } catch (e: Exception) {
            null
        }
    }

    private fun preferences(context: Context): SharedPreferences {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }
}
