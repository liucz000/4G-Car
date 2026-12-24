package com.fourgcar.app

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.text.InputFilter
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.fourgcar.app.util.DeviceLicenseManager

class LicenseActivity : AppCompatActivity() {

    private lateinit var tvDeviceCode: TextView
    private lateinit var tvDeviceType: TextView
    private lateinit var tvHint: TextView
    private lateinit var etLicenseCode: EditText
    private lateinit var tvError: TextView
    private lateinit var btnActivate: Button
    private lateinit var btnCopy: TextView

    private var currentDeviceCode: String = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (DeviceLicenseManager.isActivated(this)) {
            openMain()
            return
        }
        setContentView(R.layout.activity_license)

        tvDeviceCode = findViewById(R.id.tvLicenseDeviceCode)
        tvDeviceType = findViewById(R.id.tvLicenseDeviceType)
        tvHint = findViewById(R.id.tvLicenseHint)
        etLicenseCode = findViewById(R.id.etLicenseCode)
        tvError = findViewById(R.id.tvLicenseError)
        btnActivate = findViewById(R.id.btnLicenseActivate)
        btnCopy = findViewById(R.id.tvLicenseCopy)

        setupWindow()
        etLicenseCode.filters = arrayOf(
            InputFilter.AllCaps(),
            InputFilter.LengthFilter(19)
        )
        btnCopy.setOnClickListener { copyDeviceCode() }
        btnActivate.setOnClickListener { activate() }
        etLicenseCode.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_DONE) {
                activate()
                true
            } else {
                false
            }
        }

        refreshDeviceIdentity()
        requestPhonePermissionIfNeeded()
    }

    private fun setupWindow() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.parseColor("#F4F6FA")
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller?.isAppearanceLightStatusBars = true
        controller?.isAppearanceLightNavigationBars = true

        val root = findViewById<View>(R.id.licenseRoot)
        val baseLeft = root.paddingLeft
        val baseTop = root.paddingTop
        val baseRight = root.paddingRight
        val baseBottom = root.paddingBottom
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars: Insets = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(baseLeft, baseTop + bars.top, baseRight, baseBottom + bars.bottom)
            insets
        }
    }

    private fun refreshDeviceIdentity() {
        val identity = DeviceLicenseManager.resolveIdentity(this)
        currentDeviceCode = identity.value
        tvDeviceCode.text = identity.value
        tvDeviceType.text = "设备标识类型：" + identity.type
        tvHint.text = when (identity.type) {
            "IMEI" -> "请将设备码提供给管理员生成专属授权码，一机一码"
            "Android ID" -> "Android 10 及以上系统限制普通应用读取 IMEI，已自动使用系统设备标识；请将设备码提供给管理员生成专属授权码"
            else -> "请将设备码提供给管理员生成专属授权码"
        }
    }

    private fun requestPhonePermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return
        }
        if (ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.READ_PHONE_STATE
            ) == PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        ActivityCompat.requestPermissions(
            this,
            arrayOf(Manifest.permission.READ_PHONE_STATE),
            REQUEST_PHONE_STATE
        )
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_PHONE_STATE) {
            refreshDeviceIdentity()
        }
    }

    private fun copyDeviceCode() {
        if (currentDeviceCode.isBlank()) {
            return
        }
        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        if (clipboard == null) {
            Toast.makeText(this, "复制失败", Toast.LENGTH_SHORT).show()
            return
        }
        clipboard.setPrimaryClip(ClipData.newPlainText("设备码", currentDeviceCode))
        Toast.makeText(this, "设备码已复制", Toast.LENGTH_SHORT).show()
    }

    private fun activate() {
        tvError.visibility = View.GONE
        val error = DeviceLicenseManager.activate(this, etLicenseCode.text)
        if (error != null) {
            tvError.text = error
            tvError.visibility = View.VISIBLE
            return
        }
        Toast.makeText(this, "激活成功", Toast.LENGTH_SHORT).show()
        openMain()
    }

    private fun openMain() {
        startActivity(Intent(this, MainActivity::class.java))
        finish()
    }

    companion object {
        private const val REQUEST_PHONE_STATE = 2001
    }
}
