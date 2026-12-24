package com.fourgcar.app

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.net.Uri
import android.view.ContextThemeWrapper
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.SpannableString
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.RelativeSizeSpan
import android.text.style.StyleSpan
import android.view.LayoutInflater
import android.view.Menu
import android.view.MenuItem
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.GridLayout
import android.widget.ImageView
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.PopupMenu
import androidx.core.content.ContextCompat
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.fourgcar.app.api.ApiClient
import com.fourgcar.app.api.RelayApiService
import com.fourgcar.app.model.ApiEnvelope
import com.fourgcar.app.model.CarModel
import com.fourgcar.app.model.ConfScnQuery
import com.fourgcar.app.model.DeviceInfo
import com.fourgcar.app.model.DeviceListByAppQuery
import com.fourgcar.app.model.DeviceListPayload
import com.fourgcar.app.model.DeviceQuery
import com.fourgcar.app.model.LoginPayload
import com.fourgcar.app.model.RelayChannel
import com.fourgcar.app.model.RelayMode
import com.fourgcar.app.model.RelayRuntime
import com.fourgcar.app.model.SaveDeviceConfigRequest
import com.fourgcar.app.model.SceneHandleRequest
import com.fourgcar.app.mqtt.MqttManager
import com.fourgcar.app.mqtt.RelayController
import com.fourgcar.app.util.CarImageProcessor
import com.fourgcar.app.util.CarModelStore
import com.fourgcar.app.util.DeviceLicenseManager
import com.fourgcar.app.util.RelayRuntimeFactory
import com.fourgcar.app.util.SceneCommandBuilder
import com.fourgcar.app.util.TokenStore
import com.fourgcar.app.util.TopicResolver
import com.fourgcar.app.util.VendorConfig
import com.fourgcar.app.widget.RelayControlWidgetProvider
import com.fourgcar.app.widget.RelayWidgetActions
import com.fourgcar.app.widget.RelayWidgetSnapshot
import com.fourgcar.app.widget.RelayWidgetStateStore
import com.google.android.material.button.MaterialButton
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.util.HashSet
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.max

class MainActivity : AppCompatActivity() {

    private lateinit var tvDeviceName: TextView
    private lateinit var tvOnlineStatus: TextView
    private lateinit var viewOnlineDot: View
    private lateinit var btnMenuOverflow: View
    private lateinit var tvVoltage: TextView
    private lateinit var tvSignal: TextView
    private lateinit var heroContainer: View
    private lateinit var ivHeroCar: ImageView
    private lateinit var btnStartStop: View
    private lateinit var tvStartStopLabel: TextView
    private lateinit var tvStartStopSubLabel: TextView
    private lateinit var tvDoorLockStatus: TextView
    private lateinit var tvPowerStatus: TextView
    private lateinit var viewStartStopDivider: View
    private lateinit var relayButtons: List<Button>
    private lateinit var btnWash: Button

    private val ioExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val carExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val pendingChannelActions = HashMap<Int, PendingChannelAction>()
    private val serverConfirmedChannelTypes = HashSet<Int>()
    private var refreshTimeoutRunnable: Runnable? = null
    private var refreshPending = false
    private var refreshServerApplied = false

    private lateinit var tokenStore: TokenStore
    private lateinit var carStore: CarModelStore
    private lateinit var api: RelayApiService

    private var runtime: RelayRuntime? = null
    private var mqtt: MqttManager? = null
    private var controller: RelayController? = null
    private var devicePromptShowing = false
    private var deviceOfflineDialogShowing = false
    private var centerActionActive = false
    private var centerActionRunning = false
    private var centerCommandTarget: Boolean? = null
    private var centerCommandAt = 0L
    private var lockActionRunning = false
    private var primaryLockSelection = PRIMARY_LOCK_SELECTION_NONE
    private var currentDeviceId = ""
    private var currentDeviceName = ""
    private var currentProductId = ""
    private var currentDeviceStatus: Int? = null
    private var serverConfigChannelStates: IntArray = IntArray(0)
    private var pendingWidgetAction: String? = null
    private var pendingConfigSync = false
    private val homeButtonBindings = HashMap<Int, Int>()
    private val customCars = ArrayList<CarModel>()
    private var activeCarId = ""
    private var carPickerDialog: AlertDialog? = null
    private var carPickerGrid: GridLayout? = null
    private var uploadingCar = false
    private var lastCarLongPressAt = 0L
    private var heroCarBitmap: Bitmap? = null
    private var redirectedToLicense = false
    @Volatile
    private var scnRoot: JsonObject? = null
    @Volatile
    private var vehicleCode = ""
    @Volatile
    private var functionNames: Map<String, String> = emptyMap()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (!DeviceLicenseManager.isActivated(this)) {
            redirectedToLicense = true
            startActivity(Intent(this, LicenseActivity::class.java))
            finish()
            return
        }
        setContentView(R.layout.activity_main)

        tvDeviceName = findViewById(R.id.tvDeviceName)
        tvOnlineStatus = findViewById(R.id.tvOnlineStatus)
        viewOnlineDot = findViewById(R.id.viewOnlineDot)
        btnMenuOverflow = findViewById(R.id.btnMenuOverflow)
        tvVoltage = findViewById<TextView>(R.id.tvVoltage)
        tvSignal = findViewById<TextView>(R.id.tvSignal)
        heroContainer = findViewById(R.id.heroContainer)
        ivHeroCar = findViewById<ImageView>(R.id.ivHeroCar)
        btnStartStop = findViewById<View>(R.id.btnStartStop)
        tvStartStopLabel = findViewById<TextView>(R.id.tvStartStopLabel)
        tvStartStopSubLabel = findViewById<TextView>(R.id.tvStartStopSubLabel)
        tvDoorLockStatus = findViewById<TextView>(R.id.tvDoorLockStatus)
        tvPowerStatus = findViewById<TextView>(R.id.tvPowerStatus)
        viewStartStopDivider = findViewById<View>(R.id.viewStartStopDivider)

        relayButtons = listOf(
            findViewById<Button>(R.id.btnRelay1),
            findViewById<Button>(R.id.btnRelay2),
            findViewById<Button>(R.id.btnRelay3),
            findViewById<Button>(R.id.btnRelay4),
            findViewById<Button>(R.id.btnRelay5),
            findViewById<Button>(R.id.btnRelay6),
            findViewById<Button>(R.id.btnRelay7)
        )
        btnWash = findViewById(R.id.btnWash)
        setupToolbar()

        tokenStore = TokenStore(applicationContext)
        api = ApiClient.create(tokenStore)
        loadHomeButtonBindings()
        setupHomeButtonLongPress()
        primaryLockSelection = sanitizePrimaryLockSelection(tokenStore.loadPrimaryLockSelection())
        pendingWidgetAction = savedInstanceState
            ?.getString(STATE_PENDING_WIDGET_ACTION)
            ?.let { sanitizeWidgetAction(it) }
        mergeWidgetActionFromIntent(intent)

        setupHeroImage()
        setupCenterActionButton()
        bindRelayButtons()
        maybeShowDevicePrompt()
        runPendingWidgetActionIfReady()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (redirectedToLicense) {
            return
        }
        setIntent(intent)
        mergeWidgetActionFromIntent(intent)
        runPendingWidgetActionIfReady()
    }

    override fun onResume() {
        super.onResume()
        if (redirectedToLicense) {
            return
        }
        syncFromSharedState()
        mainHandler.removeCallbacks(widgetStateSyncRunnable)
        for (delay in WIDGET_STATE_SYNC_DELAYS_MS) {
            mainHandler.postDelayed(widgetStateSyncRunnable, delay)
        }
    }

    override fun onPause() {
        super.onPause()
        mainHandler.removeCallbacks(widgetStateSyncRunnable)
    }

    private val widgetStateSyncRunnable = Runnable { syncFromSharedState() }

    private fun syncFromSharedState() {
        val selection = sanitizePrimaryLockSelection(tokenStore.loadPrimaryLockSelection())
        val active = currentCenterActionActive()
        val changed = selection != primaryLockSelection || active != centerActionActive
        primaryLockSelection = selection
        centerActionActive = active
        if (changed) {
            applyCenterActionState()
            updateVehicleStatusViews(resolvePowerChannel())
            if (runtime != null) {
                bindRelayButtons()
            }
        }
    }

    private fun isCenterCommandGuardActive(): Boolean {
        val target = centerCommandTarget ?: return false
        if (SystemClock.elapsedRealtime() - centerCommandAt >= CENTER_COMMAND_GUARD_MS) {
            centerCommandTarget = null
            return false
        }
        return true
    }

    private fun currentCenterActionActive(): Boolean {
        if (isCenterCommandGuardActive()) {
            return centerCommandTarget == true
        }
        return runtime?.engineRunning ?: tokenStore.isCenterActionActive()
    }

    private fun markCenterCommand(start: Boolean) {
        centerActionActive = start
        runtime?.engineRunning = start
        centerCommandTarget = start
        centerCommandAt = SystemClock.elapsedRealtime()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        val action = pendingWidgetAction
        if (!action.isNullOrEmpty()) {
            outState.putString(STATE_PENDING_WIDGET_ACTION, action)
        }
    }

    override fun onDestroy() {
        clearPendingChannelActions()
        cancelRefreshFeedback()
        disconnectMqttQuietly()
        if (!redirectedToLicense) {
            carPickerDialog?.dismiss()
            carPickerDialog = null
            carPickerGrid = null
            recycleHeroBitmap()
        }
        carExecutor.shutdownNow()
        super.onDestroy()
        ioExecutor.shutdownNow()
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.main_actions, menu)
        applyToolbarMenuColors(menu)
        return true
    }

    override fun onPrepareOptionsMenu(menu: Menu): Boolean {
        applyToolbarMenuColors(menu)
        return super.onPrepareOptionsMenu(menu)
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        when (item.itemId) {
            R.id.menu_refresh_data -> {
                requestRefreshData()
                return true
            }
            R.id.menu_switch_device -> {
                requestDeviceSelection()
                return true
            }
            R.id.menu_channel_settings -> {
                openChannelSettings()
                return true
            }
            R.id.menu_reset_device -> {
                confirmResetDevice()
                return true
            }
            R.id.menu_logout -> {
                logoutAccount()
                return true
            }
        }
        return super.onOptionsItemSelected(item)
    }

    private fun requestRefreshData() {
        startRefreshFeedback()
        ioExecutor.execute {
            try {
                appendLog("执行：刷新数据")
                val serverApplied = refreshAirconStateFromServer()
                runOnUiThread {
                    refreshServerApplied = true
                    if (serverApplied) {
                        bindRelayButtons()
                    }
                }
                if (controller != null) {
                    requireController().queryStatus()
                } else {
                    completeRefreshFeedback()
                }
            } catch (e: Exception) {
                cancelRefreshFeedback()
                val message = formatErrorMessage(e)
                appendLog("错误：$message")
                showToastOnUiThread(message)
            }
        }
    }

    private fun startRefreshFeedback() {
        cancelRefreshFeedback()
        refreshPending = true
        refreshServerApplied = false
        refreshTimeoutRunnable = Runnable {
            if (refreshPending) {
                refreshPending = false
                refreshTimeoutRunnable = null
                showToastOnUiThread(
                    if (refreshServerApplied) "已同步服务器状态，MQTT 未收到反馈" else "刷新数据未收到反馈"
                )
            }
        }
        mainHandler.postDelayed(refreshTimeoutRunnable!!, REFRESH_RESULT_TIMEOUT_MS)
    }

    private fun completeRefreshFeedback() {
        if (!refreshPending) {
            return
        }
        refreshPending = false
        refreshTimeoutRunnable?.let { mainHandler.removeCallbacks(it) }
        refreshTimeoutRunnable = null
        showToastOnUiThread("刷新数据成功")
    }

    private fun cancelRefreshFeedback() {
        refreshPending = false
        refreshServerApplied = false
        refreshTimeoutRunnable?.let { mainHandler.removeCallbacks(it) }
        refreshTimeoutRunnable = null
    }

    private fun setupToolbar() {
        val headerBar = findViewById<View>(R.id.headerBar)
        val contentContainer = findViewById<View>(R.id.contentContainer)
        btnMenuOverflow.setOnClickListener { anchor -> showMainMenu(anchor) }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.parseColor("#F4F6FA")

        val insetsController =
            WindowCompat.getInsetsController(window, window.decorView)
        if (insetsController != null) {
            insetsController.isAppearanceLightStatusBars = true
            insetsController.isAppearanceLightNavigationBars = true
        }

        val headerLeft = headerBar.paddingLeft
        val headerTop = headerBar.paddingTop
        val headerRight = headerBar.paddingRight
        val headerBottom = headerBar.paddingBottom
        ViewCompat.setOnApplyWindowInsetsListener(headerBar) { view, insets ->
            val bars: Insets = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(headerLeft, headerTop + bars.top, headerRight, headerBottom)
            insets
        }

        if (contentContainer != null) {
            val contentLeft = contentContainer.paddingLeft
            val contentTop = contentContainer.paddingTop
            val contentRight = contentContainer.paddingRight
            val contentBottom = contentContainer.paddingBottom
            ViewCompat.setOnApplyWindowInsetsListener(contentContainer) { view, insets ->
                val bars: Insets = insets.getInsets(WindowInsetsCompat.Type.systemBars())
                view.setPadding(contentLeft, contentTop, contentRight, contentBottom + bars.bottom)
                insets
            }
        }
        updateToolbarTitle(getString(R.string.label_device_placeholder))
    }

    private fun showMainMenu(anchor: View) {
        val popupContext = ContextThemeWrapper(this, R.style.ThemeOverlay_RelayDemo_ToolbarPopup)
        val popup = PopupMenu(popupContext, anchor)
        popup.menuInflater.inflate(R.menu.main_actions, popup.menu)
        applyToolbarMenuColors(popup.menu)
        popup.setOnMenuItemClickListener { item -> onOptionsItemSelected(item) }
        popup.show()
    }

    private fun applyToolbarMenuColors(menu: Menu?) {
        if (menu == null) {
            return
        }
        for (i in 0 until menu.size()) {
            val item = menu.getItem(i)
            val title = item.title ?: continue
            if (title.isEmpty()) {
                continue
            }
            val styledTitle = SpannableString(title)
            styledTitle.setSpan(
                ForegroundColorSpan(COLOR_RELAY_TEXT_MUTED),
                0,
                styledTitle.length,
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
            )
            item.title = styledTitle
        }
    }

    private fun updateToolbarTitle(title: String) {
        runOnUiThread {
            val text = title.trim()
            val onlineSuffix = "（在线）"
            val offlineSuffix = "（离线）"
            val name: String
            val status: String
            val dotColor: Int
            when {
                text.endsWith(onlineSuffix) -> {
                    name = text.removeSuffix(onlineSuffix).trim()
                    status = "在线"
                    dotColor = COLOR_STATUS_ON
                }
                text.endsWith(offlineSuffix) -> {
                    name = text.removeSuffix(offlineSuffix).trim()
                    status = "离线"
                    dotColor = COLOR_STATUS_OFF
                }
                else -> {
                    name = text
                    status = ""
                    dotColor = COLOR_STATUS_OFF
                }
            }
            tvDeviceName.text = name.ifEmpty { getString(R.string.label_device_placeholder) }
            tvOnlineStatus.text = status
            val badgeVisibility = if (status.isEmpty()) View.GONE else View.VISIBLE
            tvOnlineStatus.visibility = badgeVisibility
            viewOnlineDot.visibility = badgeVisibility
            if (status.isNotEmpty()) {
                viewOnlineDot.setBackgroundResource(R.drawable.bg_status_dot)
                viewOnlineDot.backgroundTintList = ColorStateList.valueOf(dotColor)
            }
        }
    }

    private fun resolveDeviceName(device: DeviceInfo?): String {
        val name = device?.devName?.trim()
        if (name.isNullOrEmpty()) {
            return getString(R.string.title_device_uninitialized)
        }
        return name
    }

    private fun showLoginDialog(fetchDeviceAfterLogin: Boolean) {
        devicePromptShowing = fetchDeviceAfterLogin

        val container = LayoutInflater.from(this)
            .inflate(R.layout.dialog_login_account, null, false)
        val phoneInput = container.findViewById<EditText>(R.id.etDialogPhone)
        val passwordInput = container.findViewById<EditText>(R.id.etDialogPassword)
        val confirmButton = container.findViewById<Button>(R.id.btnDialogConfirm)

        phoneInput.setText(tokenStore.loadSavedPhone())
        passwordInput.setText(tokenStore.loadSavedPassword())

        val padding = (20 * resources.displayMetrics.density).toInt()
        val dialog = AlertDialog.Builder(this)
            .setView(container)
            .create()
        dialog.setCancelable(false)
        dialog.setCanceledOnTouchOutside(false)

        dialog.setOnShowListener {
            confirmButton.setOnClickListener {
                val phone = phoneInput.text.toString().trim()
                val password = passwordInput.text.toString()
                if (phone.isEmpty()) {
                    phoneInput.error = "手机号不能为空"
                    return@setOnClickListener
                }
                if (password.isEmpty()) {
                    passwordInput.error = "密码不能为空"
                    return@setOnClickListener
                }

                val tag = if (fetchDeviceAfterLogin) "login" else "登录"
                runTask(tag) {
                    doLogin(phone, password)
                    if (fetchDeviceAfterLogin) {
                        val devices = queryDeviceListFromApi()
                        appendLog("设备列表查询成功，共 " + devices.size + " 台")
                        runOnUiThread {
                            dialog.dismiss()
                            devicePromptShowing = false
                            showDeviceSelectionDialog(devices)
                        }
                    } else {
                        runOnUiThread { dialog.dismiss() }
                    }
                }
            }
        }
        dialog.setOnDismissListener {
            if (fetchDeviceAfterLogin) {
                devicePromptShowing = false
            }
        }
        dialog.show()
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.decorView?.setPadding(padding, 0, padding, 0)
    }

    private fun doLogin(phone: String, password: String) {
        ensureVendorConfigReadyForApi()
        if (phone.isEmpty()) {
            throw IllegalArgumentException("手机号不能为空")
        }
        if (password.isEmpty()) {
            throw IllegalArgumentException("密码不能为空")
        }

        val call = api.login(
            phone,
            password,
            VendorConfig.CLIENT_ID,
            VendorConfig.CLIENT_SECRET,
            "password",
            VendorConfig.SHOP_ID
        )
        val response = call.execute()
        val body = response.body()
        val data = body?.data
        if (!response.isSuccessful || data == null || body?.code != "200") {
            throw IllegalStateException(body?.msg ?: "登录失败")
        }

        tokenStore.saveToken(data.token)
        tokenStore.saveUser(data.user)
        tokenStore.saveLoginCredentials(true, phone, password)
        appendLog("登录成功")
    }

    private fun requestDeviceSelection() {
        val token = tokenStore.loadToken()
        if (token?.access_token.isNullOrEmpty()) {
            showLoginDialog(true)
            return
        }

        runTask("获取设备列表") {
            val devices = queryDeviceListFromApi()
            appendLog("设备列表查询成功，共 " + devices.size + " 台")
            runOnUiThread { showDeviceSelectionDialog(devices) }
        }
    }

    private fun showDeviceSelectionDialog(devices: List<DeviceInfo>) {
        if (isFinishing || isDestroyed) {
            return
        }
        if (devices.isEmpty()) {
            showToastOnUiThread("账号下没有可用设备")
            return
        }

        val container = LayoutInflater.from(this)
            .inflate(R.layout.dialog_device_list, null, false)
        val hint = container.findViewById<TextView>(R.id.tvDeviceListHint)
        val listView = container.findViewById<ListView>(R.id.lvDeviceList)
        val cancelButton = container.findViewById<Button>(R.id.btnDeviceListCancel)

        hint.text = "共 " + devices.size + " 台设备，请选择一台绑定"
        val labels = ArrayList<String>()
        for (device in devices) {
            labels.add(describeDeviceForSelection(device))
        }
        listView.adapter = ArrayAdapter(this, R.layout.item_dialog_option, labels)

        val dialog = AlertDialog.Builder(this)
            .setView(container)
            .create()
        dialog.setCancelable(false)
        dialog.setCanceledOnTouchOutside(false)

        listView.setOnItemClickListener { _, _, position, _ ->
            val device = devices.getOrNull(position) ?: return@setOnItemClickListener
            val deviceId = device.devId?.trim().orEmpty()
            if (deviceId.isEmpty()) {
                showToastOnUiThread("该设备缺少 devId")
                return@setOnItemClickListener
            }
            dialog.dismiss()
            tokenStore.saveDeviceId(deviceId)
            appendLog("已绑定设备：" + describeDevice(device))
            runTask("加载设备") { loadDevice() }
        }

        cancelButton.setOnClickListener {
            dialog.dismiss()
            if (tokenStore.loadSavedDeviceId().trim().isEmpty()) {
                showToastOnUiThread("未绑定设备，可通过菜单“切换设备”重新选择")
            }
        }

        dialog.setOnDismissListener { devicePromptShowing = false }
        dialog.show()
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
    }

    private fun describeDeviceForSelection(device: DeviceInfo): String {
        val name = device.devName?.trim()?.takeIf { it.isNotEmpty() } ?: "未命名设备"
        val deviceId = device.devId?.trim()?.takeIf { it.isNotEmpty() } ?: "-"
        return name + "（" + deviceId + "，" + deviceStatusText(device) + "）"
    }

    private fun logoutAccount() {
        clearPendingWidgetAction()
        resetDeviceSession()
        tokenStore.clearLoginSession()
        tokenStore.clearCenterActionActive()
        clearWidgetStateAfterLogout()
        appendLog("已退出账号")
        devicePromptShowing = false
        updateToolbarTitle(getString(R.string.label_device_placeholder))
        runOnUiThread {
            updateVoltageText()
            bindRelayButtons()
            showToastOnUiThread("已退出账号")
            showLoginDialog(true)
        }
    }

    private fun clearWidgetStateAfterLogout() {
        RelayControlWidgetProvider.updateAllWidgets(
            applicationContext,
            RelayWidgetSnapshot(
                deviceName = "未绑定设备",
                online = null,
                locked = null,
                voltage = "--",
                message = ""
            )
        )
    }

    private fun loadDevice() {
        ensureVendorConfigReadyForApi()
        val devId = resolveDeviceIdForLoad()
        tokenStore.saveDeviceId(devId)

        val device = queryDeviceConfigFromApi(devId)
        populateDeviceStatusIfMissing(devId, device)
        if (!isDeviceOnline(device)) {
            resetDeviceSession()
            appendLog("设备离线，已停止后续操作：" + describeDevice(device))
            val deviceName = resolveDeviceName(device)
            val locked = when (tokenStore.loadPrimaryLockSelection()) {
                1 -> true
                0 -> false
                else -> null
            }
            RelayControlWidgetProvider.updateAllWidgets(
                applicationContext,
                RelayWidgetSnapshot(
                    deviceName = deviceName.trim().ifBlank { "未绑定设备" },
                    online = false,
                    locked = locked,
                    voltage = "--",
                    message = "设备不在线"
                )
            )
            runOnUiThread {
                updateToolbarTitle(getString(R.string.title_device_offline, deviceName))
                updateVoltageText()
                bindRelayButtons()
                showDeviceOfflineDialog()
            }
            clearPendingWidgetAction()
            return
        }

        val userCode = tokenStore.loadUser()?.code ?: ""

        resetDeviceSession()
        bindActiveDeviceMetadata(device, devId)
        vehicleCode = device?.code?.trim().orEmpty()
        captureServerConfigSnapshot(device)
        runtime = RelayRuntimeFactory.build(device, userCode, VendorConfig.DEFAULT_SID)
        loadWindowTimings(devId)
        syncInitialAirconStateFromConfig()

        runOnUiThread {
            val deviceName = resolveDeviceName(device)
            updateToolbarTitle(getString(R.string.title_device_online, deviceName))
            updateVoltageText()
            bindRelayButtons()
        }

        appendLog("发布主题：" + runtime?.publishTopic)
        appendLog("订阅主题：" + runtime?.subscribeTopics)
        logChannelConfigs()
        appendLog("设备在线，开始自动连接 MQTT")
        connectMqtt()
    }

    private fun connectMqtt() {
        ensureVendorConfigReadyForMqtt()
        val activeRuntime = runtime ?: throw IllegalStateException("请先加载设备")

        val manager = MqttManager(
            VendorConfig.MQTT_URL,
            VendorConfig.MQTT_USERNAME,
            VendorConfig.MQTT_PASSWORD
        )
        mqtt = manager
        val activeController = RelayController(manager, activeRuntime, RelayController.Logger { message ->
            appendLog(message)
        })
        controller = activeController

        manager.connect(
            { topic, payload -> handleIncomingMqttMessage(topic, payload) },
            object : MqttManager.ConnectionStateListener {
                override fun onConnected(reconnect: Boolean) {
                    handleMqttConnected(reconnect)
                }

                override fun onConnectionLost(cause: Throwable?) {
                    handleMqttConnectionLost(cause)
                }
            }
        )

        manager.subscribe(activeRuntime.subscribeTopics)
        activeController.initAfterSubscribe()

        if (pendingConfigSync) {
            pendingConfigSync = false
            activeController.applyDeviceConfig(
                activeRuntime.powerFailureMemory,
                activeRuntime.rememberMomentaryState
            )
            Thread.sleep(300L)
            activeController.applyChannelOffTime(activeRuntime.channels)
            appendLog("已下发按钮设置")
        }

        runOnUiThread {
            updateVoltageText()
            bindRelayButtons()
        }
        runPendingWidgetActionIfReady()
    }

    private fun handleIncomingMqttMessage(topic: String, payload: String) {
        appendLog("收到 [$topic] $payload")
        val activeController = controller ?: return

        val previousStates = snapshotChannelStates()
        val feedbackReceived = activeController.isStatusFeedback(payload)
        val feedbackChannelTypes = activeController.getFeedbackChannelTypes(payload)
        val changed = activeController.applyIncoming(payload)
        val onlineState = runtime?.onlineState
        val onlineChanged = onlineState != null && currentDeviceStatus != onlineState
        if (!changed && !feedbackReceived && !onlineChanged) {
            return
        }

        val stateChanges: List<ChannelStateChange> =
            if (changed) collectChannelStateChanges(previousStates) else emptyList()
        runOnUiThread {
            if (onlineChanged) {
                currentDeviceStatus = onlineState
                val title = getString(
                    if (onlineState == 1) R.string.title_device_online else R.string.title_device_offline,
                    currentDeviceName.trim().ifBlank { "设备" }
                )
                updateToolbarTitle(title)
            }
            if (feedbackChannelTypes.isNotEmpty()) {
                serverConfirmedChannelTypes.addAll(feedbackChannelTypes)
            }
            syncCenterStateFromRuntime()
            updateVoltageText()
            bindRelayButtons()
            if (changed) {
                handleChannelStateChanges(stateChanges)
            }
            if (feedbackChannelTypes.isNotEmpty()) {
                handleChannelFeedbackAcknowledgements(feedbackChannelTypes)
            }
            if (feedbackReceived) {
                completeRefreshFeedback()
            }
        }
    }

    private fun handleMqttConnected(reconnect: Boolean) {
        appendLog(if (reconnect) "MQTT 已重连" else "MQTT 已连接")
        if (!reconnect) {
            return
        }

        ioExecutor.execute {
            val activeController = controller
            if (activeController != null) {
                try {
                    appendLog("MQTT 重连成功，开始同步设备状态")
                    activeController.queryStatus()
                } catch (e: Exception) {
                    appendLog("MQTT 重连后同步失败：" + formatErrorMessage(e))
                }
            }
        }
    }

    private fun handleMqttConnectionLost(cause: Throwable?) {
        val message = if (cause is Exception) {
            formatErrorMessage(cause)
        } else {
            cause?.message?.trim()?.takeIf { it.isNotEmpty() } ?: "未知错误"
        }
        appendLog("MQTT 已断开，正在自动重连：$message")
    }

    private fun setupHeroImage() {
        ivHeroCar.scaleType = ImageView.ScaleType.FIT_CENTER
        carStore = CarModelStore(applicationContext)
        loadCarGarage()
        heroContainer.isClickable = true
        heroContainer.isFocusable = true
        heroContainer.contentDescription = "车模，点击或长按管理"
        heroContainer.setOnClickListener { onHeroCarClick() }
        heroContainer.setOnLongClickListener {
            lastCarLongPressAt = SystemClock.elapsedRealtime()
            showCarPickerDialog()
            true
        }
    }

    private fun loadCarGarage() {
        customCars.clear()
        customCars.addAll(carStore.loadCars())
        val savedActiveId = carStore.loadActiveCarId()
        activeCarId = if (customCars.any { it.id == savedActiveId }) savedActiveId else ""
        if (activeCarId != savedActiveId) {
            carStore.saveActiveCarId(activeCarId)
        }
        refreshHeroCar()
    }

    private fun refreshHeroCar() {
        val active = customCars.firstOrNull { it.id == activeCarId }
        if (active != null) {
            val bitmap = try {
                BitmapFactory.decodeFile(active.filePath)
            } catch (e: Throwable) {
                null
            }
            if (bitmap != null) {
                showCustomHeroCar(bitmap)
                return
            }
            customCars.removeAll { it.id == active.id }
            carStore.deleteFile(active.filePath)
            carStore.saveCars(customCars)
            activeCarId = ""
            carStore.saveActiveCarId("")
        }
        showCustomHeroCar(null)
    }

    private fun showCustomHeroCar(bitmap: Bitmap?) {
        val previous = heroCarBitmap
        heroCarBitmap = bitmap
        if (bitmap != null) {
            ivHeroCar.setImageBitmap(bitmap)
        } else {
            ivHeroCar.setImageResource(R.drawable.hero_car)
        }
        if (previous != null && previous !== bitmap && !previous.isRecycled) {
            previous.recycle()
        }
    }

    private fun recycleHeroBitmap() {
        val bitmap = heroCarBitmap
        heroCarBitmap = null
        ivHeroCar.setImageDrawable(null)
        if (bitmap != null && !bitmap.isRecycled) {
            bitmap.recycle()
        }
    }

    private fun onHeroCarClick() {
        if (SystemClock.elapsedRealtime() - lastCarLongPressAt < HOME_BUTTON_LONG_PRESS_MS) {
            return
        }
        val hasActiveCustomCar = customCars.any { it.id == activeCarId }
        if (customCars.isEmpty() || !hasActiveCustomCar) {
            showCarPickerDialog()
        } else {
            showToastOnUiThread("长按车模可管理或切换")
        }
    }

    private fun showCarPickerDialog() {
        if (isFinishing || isDestroyed) {
            return
        }
        carPickerDialog?.dismiss()
        val dialogView = LayoutInflater.from(this)
            .inflate(R.layout.dialog_car_picker, null, false)
        val promptRow = dialogView.findViewById<View>(R.id.llCarPrompt)
        val grid = dialogView.findViewById<GridLayout>(R.id.gridCars)
        val doneButton = dialogView.findViewById<Button>(R.id.btnCarDone)

        val dialog = AlertDialog.Builder(this)
            .setView(dialogView)
            .create()
        dialog.setCanceledOnTouchOutside(true)
        promptRow.setOnClickListener { copyCarPrompt() }
        doneButton.setOnClickListener { dialog.dismiss() }
        dialog.setOnDismissListener {
            if (carPickerDialog === dialog) {
                carPickerDialog = null
                carPickerGrid = null
            }
        }
        carPickerDialog = dialog
        carPickerGrid = grid
        renderCarGrid(grid, dialog)
        dialog.show()
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
    }

    private fun renderCarGrid(grid: GridLayout, dialog: AlertDialog) {
        grid.removeAllViews()
        val inflater = LayoutInflater.from(this)
        val gap = dp(4)

        val uploadView = inflater.inflate(R.layout.item_car_option, grid, false)
        val uploadImage = uploadView.findViewById<ImageView>(R.id.ivCarOption)
        val uploadAdd = uploadView.findViewById<TextView>(R.id.tvCarAddIcon)
        val uploadName = uploadView.findViewById<TextView>(R.id.tvCarName)
        val uploadSub = uploadView.findViewById<TextView>(R.id.tvCarSub)
        uploadImage.visibility = View.GONE
        uploadAdd.visibility = View.VISIBLE
        uploadName.text = if (uploadingCar) "处理中…" else "上传车模"
        uploadSub.visibility = View.VISIBLE
        uploadSub.text = "透明 PNG"
        uploadView.alpha = if (uploadingCar) 0.55f else 1f
        uploadView.setOnClickListener { onUploadCarClick() }
        addCarGridItem(grid, uploadView, gap)

        val builtinView = inflater.inflate(R.layout.item_car_option, grid, false)
        val builtinImage = builtinView.findViewById<ImageView>(R.id.ivCarOption)
        val builtinName = builtinView.findViewById<TextView>(R.id.tvCarName)
        val builtinCheck = builtinView.findViewById<TextView>(R.id.tvCarCheck)
        val builtinActive = activeCarId.isEmpty()
        builtinImage.setImageResource(R.drawable.hero_car)
        builtinName.text = "通用车模"
        builtinCheck.visibility = if (builtinActive) View.VISIBLE else View.GONE
        builtinView.setBackgroundResource(
            if (builtinActive) R.drawable.bg_car_option_active else R.drawable.bg_car_option
        )
        builtinView.setOnClickListener {
            selectCar("")
            dialog.dismiss()
        }
        addCarGridItem(grid, builtinView, gap)

        for (car in customCars) {
            val optionView = inflater.inflate(R.layout.item_car_option, grid, false)
            val optionImage = optionView.findViewById<ImageView>(R.id.ivCarOption)
            val optionName = optionView.findViewById<TextView>(R.id.tvCarName)
            val optionCheck = optionView.findViewById<TextView>(R.id.tvCarCheck)
            val optionDelete = optionView.findViewById<TextView>(R.id.tvCarDelete)
            val isActive = car.id == activeCarId
            optionImage.setImageBitmap(decodeCarThumbnail(car.filePath))
            optionName.text = car.name.ifBlank { "我的车模" }
            optionCheck.visibility = if (isActive) View.VISIBLE else View.GONE
            optionDelete.visibility = View.VISIBLE
            optionView.setBackgroundResource(
                if (isActive) R.drawable.bg_car_option_active else R.drawable.bg_car_option
            )
            optionView.setOnClickListener {
                selectCar(car.id)
                dialog.dismiss()
            }
            optionDelete.setOnClickListener {
                confirmDeleteCar(car, dialog, grid)
            }
            addCarGridItem(grid, optionView, gap)
        }
    }

    private fun addCarGridItem(grid: GridLayout, view: View, gap: Int) {
        val params = GridLayout.LayoutParams().apply {
            width = 0
            height = ViewGroup.LayoutParams.WRAP_CONTENT
            columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
            setMargins(gap, gap, gap, gap)
        }
        grid.addView(view, params)
    }

    private fun selectCar(carId: String) {
        activeCarId = if (carId.isNotEmpty() && customCars.any { it.id == carId }) carId else ""
        carStore.saveActiveCarId(activeCarId)
        refreshHeroCar()
    }

    private fun decodeCarThumbnail(filePath: String): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(filePath, bounds)
        var sampleSize = 1
        val maxEdge = max(bounds.outWidth, bounds.outHeight)
        while (maxEdge > 0 && maxEdge / sampleSize > 360) {
            sampleSize *= 2
        }
        val options = BitmapFactory.Options().apply {
            inSampleSize = sampleSize
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        return try {
            BitmapFactory.decodeFile(filePath, options)
        } catch (e: Throwable) {
            null
        }
    }

    private fun onUploadCarClick() {
        if (uploadingCar) {
            return
        }
        if (customCars.size >= CarModelStore.MAX_CARS) {
            showToastOnUiThread("最多保存 6 个车模")
            return
        }
        val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "image/*"
        }
        try {
            startActivityForResult(Intent.createChooser(intent, "选择车模图片"), REQUEST_CAR_IMAGE)
        } catch (e: Exception) {
            showToastOnUiThread("无法打开图片选择器")
        }
    }

    private fun handleCarImagePicked(uri: Uri) {
        if (uploadingCar) {
            return
        }
        uploadingCar = true
        updateCarPickerGrid()
        carExecutor.execute {
            try {
                val processed = CarImageProcessor.process(
                    applicationContext,
                    uri,
                    carStore.getCarsDir()
                )
                runOnUiThread {
                    if (isFinishing || isDestroyed) {
                        carStore.deleteFile(processed.filePath)
                        uploadingCar = false
                        return@runOnUiThread
                    }
                    val car = CarModel(
                        id = "car_" + System.currentTimeMillis(),
                        name = carStore.nextName(customCars),
                        filePath = processed.filePath,
                        createdAt = System.currentTimeMillis()
                    )
                    customCars.add(0, car)
                    if (customCars.size > CarModelStore.MAX_CARS) {
                        val removed = customCars
                            .subList(CarModelStore.MAX_CARS, customCars.size)
                            .toList()
                        customCars.subList(CarModelStore.MAX_CARS, customCars.size).clear()
                        removed.forEach { carStore.deleteFile(it.filePath) }
                    }
                    carStore.saveCars(customCars)
                    activeCarId = car.id
                    carStore.saveActiveCarId(activeCarId)
                    refreshHeroCar()
                    uploadingCar = false
                    carPickerDialog?.dismiss()
                    showToastOnUiThread("车模已更新")
                }
            } catch (e: Exception) {
                val message = e.message?.trim()?.takeIf { it.isNotEmpty() } ?: "车模处理失败"
                runOnUiThread {
                    uploadingCar = false
                    updateCarPickerGrid()
                    showToastOnUiThread(message)
                }
            }
        }
    }

    private fun updateCarPickerGrid() {
        val grid = carPickerGrid ?: return
        val dialog = carPickerDialog ?: return
        if (!dialog.isShowing) {
            return
        }
        renderCarGrid(grid, dialog)
    }

    private fun confirmDeleteCar(car: CarModel, dialog: AlertDialog, grid: GridLayout) {
        val alert = AlertDialog.Builder(this)
            .setTitle("删除车模")
            .setMessage("确定删除“" + car.name.ifBlank { "我的车模" } + "”吗？")
            .setNegativeButton("取消", null)
            .setPositiveButton("删除") { _, _ ->
                customCars.removeAll { it.id == car.id }
                if (activeCarId == car.id) {
                    activeCarId = ""
                    carStore.saveActiveCarId("")
                }
                carStore.deleteFile(car.filePath)
                carStore.saveCars(customCars)
                refreshHeroCar()
                if (dialog.isShowing) {
                    renderCarGrid(grid, dialog)
                }
                showToastOnUiThread("已删除车模")
            }
            .create()
        alert.setOnShowListener {
            alert.getButton(AlertDialog.BUTTON_POSITIVE)
                ?.setTextColor(ContextCompat.getColor(this, R.color.action_red))
        }
        alert.show()
    }

    private fun copyCarPrompt() {
        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        if (clipboard == null) {
            showToastOnUiThread("复制失败")
            return
        }
        clipboard.setPrimaryClip(ClipData.newPlainText("车模提示词", CAR_PROMPT))
        showToastOnUiThread("车模提示词已复制")
    }

    private fun setupCenterActionButton() {
        centerActionActive = tokenStore.isCenterActionActive()
        applyCenterActionState()
        btnStartStop.setOnClickListener { toggleCenterActionState() }
        btnStartStop.setOnLongClickListener(null)
    }

    private fun toggleCenterActionState() {
        if (centerActionRunning) {
            return
        }
        if (runtime == null) {
            showToastOnUiThread("请先加载设备")
            return
        }
        executeCenterScene(!centerActionActive)
    }

    private fun requireSceneConfig(): JsonObject? {
        val root = scnRoot
        if (root == null || root.get("open")?.isJsonObject != true) {
            showToastOnUiThread("请点击设置")
            return null
        }
        return root
    }

    private fun sendSceneRequest(
        categoryId: String,
        command: SceneCommandBuilder.SceneCommand,
        successText: String,
        failurePrefix: String,
        onSuccess: () -> Unit,
        onFinally: () -> Unit,
        onFailure: () -> Unit = {}
    ) {
        val code = vehicleCode.trim()
        if (code.isEmpty()) {
            showToastOnUiThread("设备缺少 code，无法下发场景")
            onFailure()
            onFinally()
            return
        }
        ioExecutor.execute {
            try {
                val response = api.sceneHandle(
                    SceneHandleRequest(
                        code,
                        command.va13,
                        categoryId,
                        VendorConfig.SHOP_ID,
                        command.count
                    )
                ).execute()
                val envelope = response.body()
                if (envelope?.code != "200") {
                    throw IllegalStateException(
                        envelope?.msg?.trim()?.takeIf { it.isNotEmpty() } ?: "场景下发失败"
                    )
                }
                runOnUiThread {
                    onSuccess()
                    showToastOnUiThread(successText)
                    onFinally()
                }
                scheduleSceneRefresh(categoryId)
            } catch (e: Exception) {
                val message = formatErrorMessage(e)
                appendLog(failurePrefix + "：" + message)
                runOnUiThread {
                    onFailure()
                    onFinally()
                    showToastOnUiThread(failurePrefix + "：" + message)
                }
            }
        }
    }

    /**
     * 与原 APK 一致：操作成功后 300ms 发 initSw（op=10 ctr=2），锁车是 5s 后发。
     */
    private fun scheduleSceneRefresh(categoryId: String) {
        val delay = if (categoryId == "close") LOCK_LOCK_REFRESH_DELAY_MS else SCENE_REFRESH_DELAY_MS
        mainHandler.postDelayed({
            ioExecutor.execute {
                try {
                    controller?.requestSwitchSnapshot()
                } catch (ignored: Exception) {
                }
                runOnUiThread {
                    updateVehicleStatusViews(resolvePowerChannel())
                    bindRelayButtons()
                }
            }
        }, delay)
    }

    private fun executeCenterScene(start: Boolean) {
        val root = requireSceneConfig() ?: return
        val command = SceneCommandBuilder.buildEngineScene(root)
        if (command == null) {
            showToastOnUiThread("不支持或未设置")
            return
        }
        val categoryId = if (start) "qidong" else "xihuo"
        // 点击后立即切换按钮，接口失败时回滚，避免等待网络返回才更新。
        val previousActive = centerActionActive
        val previousRuntimeRunning = runtime?.engineRunning
        val previousGuardTarget = centerCommandTarget
        val previousGuardAt = centerCommandAt
        markCenterCommand(start)
        applyCenterActionState()
        setCenterActionRunning(true)
        sendSceneRequest(
            categoryId = categoryId,
            command = command,
            successText = if (start) "启动指令已下发" else "熄火指令已下发",
            failurePrefix = if (start) "启动失败" else "熄火失败",
            onSuccess = {
                markCenterCommand(start)
                if (start) {
                    if (qidongSceneIncludesUnlock()) {
                        applyChannelStateOptimistically(true)
                    }
                    applyPrimaryLockSelection(PRIMARY_LOCK_SELECTION_UNLOCK)
                    tokenStore.saveCenterActionActive(true)
                    tokenStore.saveVehiclePowerState(true)
                } else {
                    tokenStore.clearCenterActionActive()
                    tokenStore.saveVehiclePowerState(false)
                }
                updateVehicleStatusViews(null)
                bindRelayButtons()
                applyCenterActionState()
                refreshWidgetFromState()
            },
            onFinally = { setCenterActionRunning(false) },
            onFailure = {
                centerActionActive = previousActive
                runtime?.engineRunning = previousRuntimeRunning
                centerCommandTarget = previousGuardTarget
                centerCommandAt = previousGuardAt
                applyCenterActionState()
            }
        )
    }

    /**
     * 启动场景 qidongList 里如果包含解锁通道（type=0 且未勾“关”），
     * 场景接口成功后先把锁状态乐观更新为解锁，避免旧通道状态继续显示“已上锁”。
     */
    private fun qidongSceneIncludesUnlock(): Boolean {
        val list = scnRoot?.get("qidongList")
            ?.takeIf { it.isJsonArray }?.asJsonArray ?: return false
        for (element in list) {
            if (!element.isJsonObject) {
                continue
            }
            val obj = element.asJsonObject
            val type = try {
                obj.get("type")?.takeIf { !it.isJsonNull }?.asInt
            } catch (ignored: Exception) {
                null
            } ?: continue
            val ud = obj.get("ud")
            val isOffAction = ud != null && ud.isJsonArray &&
                ud.asJsonArray.any { it.isJsonPrimitive && it.asString == "关" }
            if (type == 0 && !isOffAction) {
                return true
            }
        }
        return false
    }

    /**
     * 原 APK 锁车/解锁流程（/scn/handle）：
     * 解锁先给钥匙通道通电再触发解锁；锁车先触发锁车再延迟给钥匙通道断电。
     * 通道固定为 0=开锁、1=关锁、2=钥匙电源；钥匙通断电状态只由 MQTT 回传更新。
     */
    private fun executeLockScene(unlock: Boolean) {
        if (lockActionRunning) {
            return
        }
        val root = requireSceneConfig() ?: return
        if (!unlock && root.get("close")?.isJsonObject != true) {
            showToastOnUiThread("请点击设置")
            return
        }
        val lockPowerCutEnabled = tokenStore.loadLockPowerCutEnabled()
            ?: SceneCommandBuilder.isLockPowerCutEnabled(root)
        val command = SceneCommandBuilder.buildLockScene(root, unlock, lockPowerCutEnabled)
        if (command == null) {
            showToastOnUiThread("请点击设置")
            return
        }
        val categoryId = if (unlock) "open" else "close"
        lockActionRunning = true
        sendSceneRequest(
            categoryId = categoryId,
            command = command,
            successText = if (unlock) "已解锁" else "已锁车",
            failurePrefix = if (unlock) "解锁失败" else "锁车失败",
            onSuccess = {
                val selection =
                    if (unlock) PRIMARY_LOCK_SELECTION_UNLOCK else PRIMARY_LOCK_SELECTION_LOCK
                primaryLockSelection = selection
                tokenStore.savePrimaryLockSelection(selection)
                applyChannelStateOptimistically(unlock)
                updateVehicleStatusViews(resolvePowerChannel())
                bindRelayButtons()
                refreshWidgetFromState()
            },
            onFinally = { lockActionRunning = false }
        )
    }

    /**
     * 升窗/降窗对齐原 APK 多功能里的 open2/close2（va13 场景），配置缺失不下发。
     */
    private fun executeWindowScene(up: Boolean) {
        val root = requireSceneConfig() ?: return
        val command = SceneCommandBuilder.buildWindowScene(root, up)
        if (command == null) {
            showToastOnUiThread("不支持或未设置")
            return
        }
        // 升窗=多功能里的关窗 close2，降窗=多功能里的开窗 open2
        val categoryId = if (up) "close2" else "open2"
        val title = windowTitle(if (up) WINDOW_UP else WINDOW_DOWN)
        sendSceneRequest(
            categoryId = categoryId,
            command = command,
            successText = title + " 已执行",
            failurePrefix = title + "失败",
            onSuccess = {},
            onFinally = {}
        )
    }

    /**
     * 洗车模式对齐原 APK：categoryId=xiche，va13=[[0,0,0,0]]
     */
    private fun executeWashScene() {
        requireSceneConfig() ?: return
        val command = SceneCommandBuilder.buildWashScene()
        val title = functionTitle(FUNCTION_WASH)
        sendSceneRequest(
            categoryId = "xiche",
            command = command,
            successText = title + " 已执行",
            failurePrefix = title + "失败",
            onSuccess = {},
            onFinally = {}
        )
    }

    private fun applyChannelStateOptimistically(unlock: Boolean) {
        val channels = runtime?.channels ?: return
        val unlockChannel = channels.getOrNull(0)
        val lockChannel = channels.getOrNull(1)
        if (unlock) {
            unlockChannel?.sta = 1
            if (lockChannel != null && lockChannel !== unlockChannel) {
                lockChannel.sta = 0
            }
        } else {
            lockChannel?.sta = 1
            if (unlockChannel != null && unlockChannel !== lockChannel) {
                unlockChannel.sta = 0
            }
        }
        // 钥匙电源状态与原 APK 一致：不乐观改写，等待 op=21 type=2 或 op=102 io[2] 回传
    }

    private fun resolveLockUnlockAction(channel: RelayChannel?, labelIndex: Int): Boolean? {
        if (labelIndex == PRIMARY_LOCK_SELECTION_UNLOCK) {
            return true
        }
        if (labelIndex == PRIMARY_LOCK_SELECTION_LOCK) {
            return false
        }
        return null
    }

    private fun setCenterActionRunning(running: Boolean) {
        centerActionRunning = running
        btnStartStop.isEnabled = !running
        btnStartStop.alpha = if (running) 0.88f else 1f
    }

    private fun applyCenterActionState() {
        if (centerActionActive) {
            btnStartStop.setBackgroundResource(R.drawable.bg_center_action_active)
            tvStartStopLabel.text = functionTitle(FLOW_STOP)
            tvStartStopSubLabel.text = "STOP"
            tvStartStopLabel.setTextColor(COLOR_CENTER_ACTION_ACTIVE_TEXT)
            tvStartStopSubLabel.setTextColor(COLOR_CENTER_ACTION_ACTIVE_TEXT)
            viewStartStopDivider.setBackgroundColor(COLOR_CENTER_ACTION_DIVIDER_ACTIVE)
            return
        }

        btnStartStop.setBackgroundResource(R.drawable.bg_center_action)
        tvStartStopLabel.text = functionTitle(FLOW_START)
        tvStartStopSubLabel.text = "START"
        tvStartStopLabel.setTextColor(COLOR_CENTER_ACTION_ACTIVE_TEXT)
        tvStartStopSubLabel.setTextColor(COLOR_CENTER_ACTION_ACTIVE_TEXT)
        viewStartStopDivider.setBackgroundColor(COLOR_CENTER_ACTION_DIVIDER)
    }

    private fun syncCenterStateFromRuntime() {
        val running = runtime?.engineRunning ?: return
        if (isCenterCommandGuardActive()) {
            // 刚下发启动/熄火时，设备可能还在回传旧电压；与目标不一致先忽略，等新状态。
            if (running != centerCommandTarget) {
                return
            }
            // 收到与目标一致的反馈，解除保护，后续以设备回传为准。
            centerCommandTarget = null
        }
        if (centerActionActive == running) {
            return
        }
        centerActionActive = running
        if (running) {
            tokenStore.saveCenterActionActive(true)
        } else {
            tokenStore.clearCenterActionActive()
        }
        applyCenterActionState()
    }

    private fun styleRelayButton(
        button: Button,
        channel: RelayChannel?,
        enabled: Boolean,
        labelIndex: Int
    ) {
        val primaryLockButton = isPrimaryLockButton(labelIndex)
        val statelessActionButton = isStatelessActionButton(labelIndex)
        val airconDisplayState =
            if (labelIndex == 6) resolveAirconDisplayState(channel) else AIRCON_DISPLAY_STATE_UNKNOWN
        val waitingServerStatus =
            labelIndex == 6 && airconDisplayState == AIRCON_DISPLAY_STATE_UNKNOWN
        val displayStateWithoutController =
            labelIndex == 6 && airconDisplayState != AIRCON_DISPLAY_STATE_UNKNOWN
        val isOn = channel != null &&
            (if (labelIndex == 6) airconDisplayState == 1 else channel.sta == 1)

        val backgroundColor: Int
        val textColor: Int
        val strokeColor: Int

        if (channel == null) {
            backgroundColor = COLOR_RELAY_DISABLED
            textColor = COLOR_RELAY_TEXT_DISABLED
            strokeColor = Color.TRANSPARENT
        } else if (waitingServerStatus) {
            backgroundColor = COLOR_RELAY_UNKNOWN
            textColor = COLOR_RELAY_TEXT_WARNING
            strokeColor = COLOR_RELAY_STROKE_WARNING
        } else if (!enabled && !displayStateWithoutController) {
            backgroundColor = COLOR_RELAY_DISABLED
            textColor = COLOR_RELAY_TEXT_DISABLED
            strokeColor = Color.TRANSPARENT
        } else if (primaryLockButton || statelessActionButton) {
            backgroundColor = COLOR_RELAY_OFF
            textColor = COLOR_RELAY_TEXT_MUTED
            strokeColor = COLOR_RELAY_STROKE_OFF
        } else if (isOn) {
            backgroundColor = COLOR_RELAY_ON
            textColor = COLOR_RELAY_TEXT_DARK
            strokeColor = COLOR_RELAY_STROKE_ON
        } else {
            backgroundColor = COLOR_RELAY_OFF
            textColor = COLOR_RELAY_TEXT_MUTED
            strokeColor = COLOR_RELAY_STROKE_OFF
        }

        button.isPressed = false
        button.isSelected = false
        button.isActivated = false
        val stateSpecs = arrayOf(intArrayOf(android.R.attr.state_pressed), intArrayOf())
        val backgroundColors = intArrayOf(COLOR_RELAY_PRESSED, backgroundColor)
        val labelColors = intArrayOf(COLOR_RELAY_PRESSED_TEXT, textColor)
        button.backgroundTintList = ColorStateList(stateSpecs, backgroundColors)
        button.setTextColor(ColorStateList(stateSpecs, labelColors))
        button.alpha =
            if (enabled || displayStateWithoutController || waitingServerStatus) 1f else 0.92f
        if (button is MaterialButton) {
            button.strokeWidth = if (strokeColor == Color.TRANSPARENT) 0 else dp(1)
            button.strokeColor = ColorStateList.valueOf(strokeColor)
            button.rippleColor = ColorStateList.valueOf(Color.TRANSPARENT)
            button.iconTint = null
        }
    }

    private fun requireController(): RelayController {
        return controller ?: throw IllegalStateException("请先连接 MQTT")
    }

    private fun bindRelayButtons() {
        val channels = resolveControlChannels()
        bindHomeButton(relayButtons[0], 0, channels.unlock)
        bindHomeButton(relayButtons[1], 1, channels.lock)
        bindHomeButton(relayButtons[2], 2, channels.window)
        bindHomeButton(relayButtons[3], 3, channels.trunk)
        bindHomeButton(relayButtons[4], 4, channels.power)
        bindHomeButton(relayButtons[5], 5, channels.ignition)
        bindCustomButton(relayButtons[6], 6)
        bindCustomButton(btnWash, WASH_BINDING_SLOT, defaultWash = true)
        updateSignalText()
        updateVehicleStatusViews(resolvePowerChannel())
        val fixedChannels = runtime?.channels
        pushWidgetSnapshot(fixedChannels?.getOrNull(0), fixedChannels?.getOrNull(1))
    }

    private fun pushWidgetSnapshot(unlockChannel: RelayChannel?, lockChannel: RelayChannel?) {
        val activeRuntime = runtime ?: return
        val locked = when {
            lockChannel != null && lockChannel.sta == 1 -> true
            unlockChannel != null && unlockChannel.sta == 1 -> false
            else -> when (tokenStore.loadPrimaryLockSelection()) {
                1 -> true
                0 -> false
                else -> null
            }
        }
        RelayControlWidgetProvider.updateAllWidgets(
            applicationContext,
            RelayWidgetSnapshot(
                deviceName = currentDeviceName.trim().ifBlank { "未绑定设备" },
                online = currentDeviceStatus == 1,
                locked = locked,
                voltage = activeRuntime.voltageText,
                message = ""
            )
        )
    }

    private fun refreshWidgetFromState() {
        RelayControlWidgetProvider.updateAllWidgets(
            applicationContext,
            RelayWidgetStateStore.load(applicationContext)
        )
    }

    private fun bindCustomButton(button: Button, slot: Int, defaultWash: Boolean = false) {
        val binding = homeButtonBindings[slot]
        when {
            binding == null -> {
                if (defaultWash) {
                    bindWashButton(button)
                    return
                }
                button.visibility = View.VISIBLE
                button.text = "长按选择功能"
                button.isEnabled = true
                applyButtonIcon(button, R.drawable.ic_action_multi)
                styleRelayButton(button, null, false, slot)
                button.setOnTouchListener(null)
                button.setOnClickListener { showToastOnUiThread("请长按选择功能") }
            }
            binding == WINDOW_UP -> bindWindowButton(button, slot, true)
            binding == WINDOW_DOWN -> bindWindowButton(button, slot, false)
            binding == FLOW_START -> bindFlowButton(button, slot, true)
            binding == FLOW_STOP -> bindFlowButton(button, slot, false)
            binding >= FUNCTION_UNLOCK -> bindFunctionButton(button, binding)
            else -> bindButton(button, channelAt(binding), binding, rawChannelBinding = true, bindingSlot = slot)
        }
    }

    private fun bindHomeButton(button: Button, slot: Int, fallbackChannel: RelayChannel?) {
        val binding = homeButtonBindings[slot]
        when {
            binding == WINDOW_UP -> bindWindowButton(button, slot, true)
            binding == WINDOW_DOWN -> bindWindowButton(button, slot, false)
            binding == FLOW_START -> bindFlowButton(button, slot, true)
            binding == FLOW_STOP -> bindFlowButton(button, slot, false)
            binding == FUNCTION_WASH -> bindWashButton(button)
            binding != null && binding >= FUNCTION_UNLOCK -> bindFunctionButton(button, binding)
            binding != null && binding < WINDOW_UP ->
                bindButton(button, channelAt(binding), binding, rawChannelBinding = true, bindingSlot = slot)
            // 首页默认开锁/关锁直接走 lida 场景，不依赖通道命名或绑定
            binding == null && slot == 0 -> bindLockActionButton(button, unlock = true)
            binding == null && slot == 1 -> bindLockActionButton(button, unlock = false)
            // 首页默认第 3 键为升窗，未显式绑定时走多功能里的关窗关闭场景（close2）
            binding == null && slot == 2 -> bindWindowButton(button, slot, true)
            else -> bindButton(button, fallbackChannel, slot, bindingSlot = slot)
        }
    }

    private fun bindWashButton(button: Button) {
        val title = functionTitle(FUNCTION_WASH)
        val synthetic = RelayChannel(
            SPECIAL_CHANNEL_TYPE_BASE + 2,
            title,
            if (runtime?.washActive == true) 1 else 0,
            RelayMode.SELF_LOCK,
            null,
            null,
            null,
            null
        )
        button.visibility = View.VISIBLE
        button.text = title
        button.isEnabled = true
        applyButtonIcon(button, R.drawable.ic_action_wash)
        styleRelayButton(button, synthetic, runtime != null, WASH_STYLE_INDEX)
        button.setOnTouchListener(null)
        button.setOnClickListener { executeWashScene() }
    }

    private fun bindFlowButton(button: Button, slot: Int, start: Boolean) {
        button.visibility = View.VISIBLE
        button.text = functionTitle(if (start) FLOW_START else FLOW_STOP)
        button.isEnabled = true
        applyButtonIcon(button, R.drawable.ic_action_power)
        styleRelayButton(button, null, controller != null, if (slot >= 6) 2 else slot)
        button.setOnTouchListener(null)
        button.setOnClickListener {
            if (runtime == null) {
                showToastOnUiThread("请先加载设备")
            } else {
                executeCenterScene(start)
            }
        }
    }

    private fun bindFunctionButton(button: Button, binding: Int) {
        if (binding == FUNCTION_WASH) {
            bindWashButton(button)
            return
        }
        if (binding == FUNCTION_UNLOCK || binding == FUNCTION_LOCK) {
            bindLockActionButton(button, binding == FUNCTION_UNLOCK)
            return
        }
        val title = functionTitle(binding)
        val channel = resolveFunctionChannel(binding)
        if (channel == null || channel.mode == RelayMode.HIDDEN) {
            button.visibility = View.VISIBLE
            button.text = title
            button.isEnabled = true
            applyButtonIcon(button, iconForFunction(binding))
            styleRelayButton(button, null, false, functionStyleIndex(binding))
            button.setOnTouchListener(null)
            button.setOnClickListener { showToastOnUiThread("未配置" + title + "通道，长按可选择功能") }
            return
        }
        val labelIndex = when (binding) {
            FUNCTION_UNLOCK -> PRIMARY_LOCK_SELECTION_UNLOCK
            FUNCTION_LOCK -> PRIMARY_LOCK_SELECTION_LOCK
            else -> channel.type
        }
        bindButton(button, channel, labelIndex)
        button.text = title
        applyButtonIcon(button, iconForFunction(binding))
    }

    private fun functionStyleIndex(binding: Int): Int {
        return when (binding) {
            FUNCTION_UNLOCK -> 0
            FUNCTION_LOCK -> 1
            FUNCTION_TRUNK, FUNCTION_MULTI -> 3
            else -> 6
        }
    }

    private fun resolveFunctionChannel(binding: Int): RelayChannel? {
        return when (binding) {
            FUNCTION_UNLOCK -> resolveChannelByAction("unlock", 0)
            FUNCTION_LOCK -> resolveChannelByAction("lock", 1)
            FUNCTION_TRUNK -> resolveChannelByAction("trunk", 3)
            FUNCTION_MULTI -> resolveChannelByAction("mult", -1)
            FUNCTION_AIRCON -> resolveChannelByAction("aircon", 6)
            else -> null
        }
    }

    private fun bindLockActionButton(button: Button, unlock: Boolean) {
        val title = functionTitle(if (unlock) FUNCTION_UNLOCK else FUNCTION_LOCK)
        val labelIndex =
            if (unlock) PRIMARY_LOCK_SELECTION_UNLOCK else PRIMARY_LOCK_SELECTION_LOCK
        val synthetic = RelayChannel(
            if (unlock) 0 else 1,
            title,
            0,
            RelayMode.SELF_LOCK,
            null,
            null,
            null,
            null
        )
        button.visibility = View.VISIBLE
        button.text = title
        button.isEnabled = true
        applyButtonIcon(
            button,
            if (unlock) R.drawable.ic_action_unlock else R.drawable.ic_action_lock
        )
        styleRelayButton(button, synthetic, runtime != null, labelIndex)
        button.setOnTouchListener(null)
        button.setOnClickListener {
            if (runtime == null) {
                showToastOnUiThread("请先加载设备")
            } else {
                executeLockScene(unlock)
            }
        }
    }

    private fun bindWindowButton(button: Button, slot: Int, up: Boolean) {
        val title = windowTitle(if (up) WINDOW_UP else WINDOW_DOWN)
        val synthetic = RelayChannel(
            SPECIAL_CHANNEL_TYPE_BASE + if (up) 0 else 1,
            title,
            0,
            RelayMode.SELF_LOCK,
            null,
            null,
            null,
            null
        )
        button.visibility = View.VISIBLE
        button.text = title
        button.isEnabled = true
        applyButtonIcon(
            button,
            if (up) R.drawable.ic_action_window else R.drawable.ic_action_window_down
        )
        val styleIndex = if (slot >= 6) 2 else slot
        styleRelayButton(button, synthetic, runtime != null, styleIndex)
        button.setOnTouchListener(null)
        button.setOnClickListener {
            if (runtime == null) {
                showToastOnUiThread("请先加载设备")
            } else {
                executeWindowScene(up)
            }
        }
    }

    private fun windowTitle(value: Int): String {
        return functionTitle(value)
    }

    private fun loadHomeButtonBindings() {
        homeButtonBindings.clear()
        for (slot in HOME_BINDING_SLOTS) {
            val value = tokenStore.loadHomeButtonBinding(slot)
            if (value >= 0) {
                homeButtonBindings[slot] = value
            }
        }
    }

    private fun setupHomeButtonLongPress() {
        for (slot in HOME_BINDING_SLOTS) {
            val button = if (slot == WASH_BINDING_SLOT) {
                btnWash
            } else {
                relayButtons.getOrNull(slot) ?: continue
            }
            button.setOnLongClickListener {
                showFunctionChooser(homeButtonBindings[slot]) { value ->
                    applyHomeButtonBinding(slot, value)
                }
                true
            }
        }
    }

    private fun applyButtonIcon(button: Button, resId: Int) {
        if (button !is MaterialButton) {
            return
        }
        if (resId == 0) {
            button.icon = null
            return
        }
        val compact = button.id == R.id.btnRelay7 || button.id == R.id.btnWash
        val tileSize = dp(if (compact) 26 else 40)
        val iconSize = dp(if (compact) 15 else 22)
        val corner = dp(if (compact) 8 else 13).toFloat()
        val tile = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = corner
            setColor(COLOR_ICON_TILE)
            setSize(tileSize, tileSize)
        }
        val icon = ContextCompat.getDrawable(this, resId)?.mutate()
        icon?.setTint(COLOR_RELAY_TEXT_DARK)
        val layer = LayerDrawable(arrayOf(tile, icon)).apply {
            setLayerHeight(0, tileSize)
            setLayerWidth(0, tileSize)
            setLayerHeight(1, iconSize)
            setLayerWidth(1, iconSize)
            setLayerGravity(1, android.view.Gravity.CENTER)
        }
        button.icon = layer
        button.iconSize = tileSize
        button.iconTint = null
    }

    private fun iconForFunction(binding: Int): Int {
        return when (binding) {
            FUNCTION_UNLOCK -> R.drawable.ic_action_unlock
            FUNCTION_LOCK -> R.drawable.ic_action_lock
            FUNCTION_TRUNK -> R.drawable.ic_action_trunk
            FUNCTION_MULTI -> R.drawable.ic_action_multi
            FUNCTION_AIRCON -> R.drawable.ic_action_aircon
            FUNCTION_WASH -> R.drawable.ic_action_wash
            else -> 0
        }
    }

    private fun iconForChannel(channel: RelayChannel?, fallbackIndex: Int): Int {
        if (channel != null) {
            when {
                matchesChannelAction(channel.name, "unlock") -> return R.drawable.ic_action_unlock
                matchesChannelAction(channel.name, "lock") -> return R.drawable.ic_action_lock
                matchesChannelAction(channel.name, "window") -> return R.drawable.ic_action_window
                matchesChannelAction(channel.name, "trunk") -> return R.drawable.ic_action_trunk
                matchesChannelAction(channel.name, "aircon") -> return R.drawable.ic_action_aircon
                matchesChannelAction(channel.name, "power") -> return R.drawable.ic_action_power
                matchesChannelAction(channel.name, "ignition") -> return R.drawable.ic_action_power
            }
        }
        return defaultChannelIcon(fallbackIndex)
    }

    private fun defaultChannelIcon(index: Int): Int {
        return when (index) {
            0 -> R.drawable.ic_action_unlock
            1 -> R.drawable.ic_action_lock
            2 -> R.drawable.ic_action_window
            3 -> R.drawable.ic_action_trunk
            4, 5 -> R.drawable.ic_action_power
            6 -> R.drawable.ic_action_aircon
            else -> 0
        }
    }

    private fun showFunctionChooser(current: Int?, onSelected: (Int?) -> Unit) {
        if (runtime?.channels.isNullOrEmpty()) {
            showToastOnUiThread("请先加载设备")
            return
        }

        val options = listOf(
            FUNCTION_UNLOCK,
            FUNCTION_LOCK,
            FUNCTION_TRUNK,
            FUNCTION_MULTI,
            FLOW_START,
            FLOW_STOP,
            FUNCTION_AIRCON,
            FUNCTION_WASH,
            WINDOW_UP,
            WINDOW_DOWN
        )
        val items = ArrayList<String>()
        for (value in options) {
            items.add(functionItemLabel(functionTitle(value), value, current))
        }
        items.add("其他通道…")
        items.add("恢复默认")

        AlertDialog.Builder(this)
            .setTitle("选择功能")
            .setItems(items.toTypedArray()) { _, which ->
                when {
                    which < options.size -> onSelected(options[which])
                    which == options.size -> showChannelChooser(current, onSelected)
                    else -> onSelected(null)
                }
            }
            .setNegativeButton("取消", null)
            .show()
    }

    private fun showChannelChooser(current: Int?, onSelected: (Int?) -> Unit) {
        val channels = runtime?.channels
        if (channels.isNullOrEmpty()) {
            showToastOnUiThread("请先加载设备")
            return
        }
        val items = channels.map { channel ->
            val label = StringBuilder()
            label.append(channel.type + 1).append("路 · ")
                .append(resolveChannelTitle(channel, channel.type))
            if (channel.mode == RelayMode.HIDDEN) {
                label.append("（隐藏）")
            }
            if (current == channel.type) {
                label.append("（当前）")
            }
            label.toString()
        }
        AlertDialog.Builder(this)
            .setTitle("选择通道")
            .setItems(items.toTypedArray()) { _, which ->
                channels.getOrNull(which)?.let { onSelected(it.type) }
            }
            .setNegativeButton("取消", null)
            .show()
    }

    private fun functionItemLabel(name: String, value: Int, current: Int?): String {
        return if (current == value) name + "（当前）" else name
    }

    private fun functionTitle(value: Int): String {
        return when (value) {
            WINDOW_UP -> functionName("close2", "升窗")
            WINDOW_DOWN -> functionName("open2", "降窗")
            FLOW_START -> functionName("qidong", "启动")
            FLOW_STOP -> functionName("xihuo", "熄火")
            FUNCTION_UNLOCK -> functionName("open", "开锁")
            FUNCTION_LOCK -> functionName("close", "关锁")
            FUNCTION_TRUNK -> functionName("back", "后背箱")
            FUNCTION_MULTI -> functionName("duo", "多功能")
            FUNCTION_AIRCON -> functionName("kong", "空调")
            FUNCTION_WASH -> functionName("xiche", "洗车模式")
            else -> "通道" + (value + 1)
        }
    }

    private fun functionName(key: String, fallback: String): String {
        return functionNames[key]?.takeIf { it.isNotBlank() } ?: fallback
    }

    private fun applyHomeButtonBinding(slot: Int, value: Int?) {
        if (value == null) {
            homeButtonBindings.remove(slot)
            tokenStore.saveHomeButtonBinding(slot, -1)
            bindRelayButtons()
            showToastOnUiThread("已恢复默认功能")
            return
        }

        val duplicates = homeButtonBindings.filterValues { it == value }.keys.toList()
        for (duplicate in duplicates) {
            homeButtonBindings.remove(duplicate)
            tokenStore.saveHomeButtonBinding(duplicate, -1)
        }
        homeButtonBindings[slot] = value
        tokenStore.saveHomeButtonBinding(slot, value)
        bindRelayButtons()
        showToastOnUiThread("已绑定：" + bindingTitle(value))
    }

    private fun bindingTitle(value: Int): String {
        return if (value < WINDOW_UP) {
            resolveChannelTitle(channelAt(value), value)
        } else {
            functionTitle(value)
        }
    }

    private fun channelAt(index: Int): RelayChannel? {
        return runtime?.let { channelAt(it.channels, index) }
    }

    private fun channelAt(channels: List<RelayChannel>?, index: Int): RelayChannel? {
        if (channels == null || index < 0 || index >= channels.size) {
            return null
        }
        return channels[index]
    }

    private fun resolveControlChannels(): ResolvedControlChannels {
        val channels = runtime?.channels
        val occupied = HashSet<Int>()

        fun pick(slot: Int, action: String, fallbackIndex: Int): RelayChannel? {
            val boundType = homeButtonBindings[slot]
            if (boundType != null && boundType < WINDOW_UP) {
                val bound = channelAt(channels, boundType)
                if (bound != null && !occupied.contains(bound.type)) {
                    occupied.add(bound.type)
                    return bound
                }
            }
            return resolveChannelByAction(channels, occupied, action, fallbackIndex)
        }

        val unlockChannel = pick(0, "unlock", 0)
        val lockChannel = pick(1, "lock", 1)
        val windowChannel = pick(2, "window", 2)
        val trunkChannel = pick(3, "trunk", 3)
        val powerChannel = pick(4, "power", 2)
        val ignitionChannel = pick(5, "ignition", 5)
        val airconChannel = pick(6, "aircon", 6)
        return ResolvedControlChannels(
            unlockChannel,
            lockChannel,
            windowChannel,
            trunkChannel,
            powerChannel,
            ignitionChannel,
            airconChannel
        )
    }

    private fun loadWindowTimings(deviceId: String) {
        try {
            val response = api.getConfScn(ConfScnQuery(deviceId, VendorConfig.SHOP_ID)).execute()
            val body = response.body()
            val scnConf = body?.data?.scnConf ?: return
            val root = JsonParser.parseString(scnConf)
                .takeIf { it.isJsonObject }?.asJsonObject ?: return
            scnRoot = root
            val code = body?.data?.dev?.code?.trim().orEmpty()
            if (code.isNotEmpty()) {
                vehicleCode = code
            }
            runtime?.let { activeRuntime ->
                val topicCode = vehicleCode.trim().ifBlank { activeRuntime.deviceCode.orEmpty() }
                TopicResolver.mergeTpsTopics(activeRuntime, body?.data?.tps, topicCode)
            }
            val btns = root.getAsJsonObject("btns")
            if (btns != null) {
                val names = HashMap<String, String>()
                for (key in FUNCTION_NAME_KEYS) {
                    val entry = btns.getAsJsonObject(key) ?: continue
                    val name = entry.get("name")?.takeIf { !it.isJsonNull }?.asString?.trim().orEmpty()
                    if (name.isNotEmpty()) {
                        names[key] = name
                    }
                }
                functionNames = names
            }
        } catch (ignored: Exception) {
        }
    }

    private fun resolvePowerChannel(): RelayChannel? = resolveChannelByAction("power", 2)

    private fun resolveAirconChannel(): RelayChannel? = resolveChannelByAction("aircon", 6)

    private fun resolveAirconChannel(channels: List<RelayChannel>?): RelayChannel? {
        return resolveChannelByAction(channels, HashSet(), "aircon", 6)
    }

    private fun resolveChannelByAction(action: String, fallbackIndex: Int): RelayChannel? {
        val channels = runtime?.channels ?: return null
        return resolveChannelByAction(channels, HashSet(), action, fallbackIndex)
    }

    private fun resolveChannelByAction(
        occupied: MutableSet<Int>,
        action: String,
        fallbackIndex: Int
    ): RelayChannel? {
        val channels = runtime?.channels ?: return null
        return resolveChannelByAction(channels, occupied, action, fallbackIndex)
    }

    private fun resolveChannelByAction(
        channels: List<RelayChannel>?,
        occupied: MutableSet<Int>,
        action: String,
        fallbackIndex: Int
    ): RelayChannel? {
        val matched = findChannelByAction(channels, occupied, action)
        if (matched != null) {
            occupied.add(matched.type)
            return matched
        }

        val fallback = channelAt(channels, fallbackIndex)
        if (fallback != null && !occupied.contains(fallback.type)) {
            occupied.add(fallback.type)
            return fallback
        }
        return null
    }

    private fun findChannelByAction(
        channels: List<RelayChannel>?,
        occupied: Set<Int>,
        action: String
    ): RelayChannel? {
        if (channels == null) {
            return null
        }
        for (channel in channels) {
            if (occupied.contains(channel.type)) {
                continue
            }
            if (matchesChannelAction(channel.name, action)) {
                return channel
            }
        }
        return null
    }

    private fun matchesChannelAction(rawName: String?, action: String): Boolean {
        val name = normalizeChannelName(rawName)
        return when (action) {
            "unlock" -> name.contains("开锁") ||
                name.contains("解锁") ||
                name.contains("开门") ||
                name.contains("unlock")
            "lock" -> name.contains("关锁") ||
                name.contains("闭锁") ||
                name.contains("锁车") ||
                name.contains("上锁") ||
                (name.contains("lock") && !name.contains("unlock"))
            "window" -> name.contains("升窗") ||
                name.contains("关窗") ||
                name.contains("车窗") ||
                name.contains("window")
            "trunk" -> name.contains("尾箱") ||
                name.contains("尾门") ||
                name.contains("后备箱") ||
                name.contains("后背箱") ||
                name.contains("trunk")
            "mult" -> name.contains("多功能") ||
                name.contains("多用途") ||
                name.contains("mult")
            "power" -> name.contains("钥匙") ||
                name.contains("通电") ||
                name.contains("供电") ||
                name.contains("上电") ||
                name.contains("acc") ||
                name.contains("电源") ||
                name.contains("power")
            "ignition" -> name.contains("点火") ||
                name.contains("启动") ||
                name.contains("ignition") ||
                name.contains("start")
            "aircon" -> name.contains("空调") ||
                name.contains("ac") ||
                name.contains("aircondition") ||
                name.contains("airconditioner") ||
                name.contains("制冷") ||
                name.contains("冷风") ||
                name.contains("暖风")
            else -> false
        }
    }

    private fun normalizeChannelName(value: String?): String {
        return value?.trim()?.lowercase(Locale.ROOT)
            ?.replace(" ", "")
            ?.replace("-", "")
            ?.replace("_", "")
            ?.replace("/", "")
            ?.replace(".", "")
            ?.replace("·", "")
            .orEmpty()
    }

    private fun applyPrimaryLockSelection(labelIndex: Int) {
        val nextSelection = sanitizePrimaryLockSelection(labelIndex)
        if (nextSelection == PRIMARY_LOCK_SELECTION_NONE || primaryLockSelection == nextSelection) {
            return
        }
        primaryLockSelection = nextSelection
        tokenStore.savePrimaryLockSelection(primaryLockSelection)
        updateVehicleStatusViews(resolvePowerChannel())
    }

    private fun isPrimaryLockButton(labelIndex: Int): Boolean {
        return labelIndex == PRIMARY_LOCK_SELECTION_UNLOCK || labelIndex == PRIMARY_LOCK_SELECTION_LOCK
    }

    private fun updateVehicleStatusViews(powerChannel: RelayChannel?) {
        val channelLocked = resolveChannelLockedState()
        if (channelLocked != null) {
            val selection =
                if (channelLocked) PRIMARY_LOCK_SELECTION_LOCK else PRIMARY_LOCK_SELECTION_UNLOCK
            if (primaryLockSelection != selection) {
                primaryLockSelection = selection
                tokenStore.savePrimaryLockSelection(selection)
            }
        }
        val unlocked = channelLocked?.let { !it }
            ?: (primaryLockSelection == PRIMARY_LOCK_SELECTION_UNLOCK)
        tvDoorLockStatus.text = if (unlocked) "已解锁" else "已上锁"
        setStatusPillDot(tvDoorLockStatus, if (unlocked) COLOR_STATUS_WARN else COLOR_STATUS_ON)

        val powered = resolveVehiclePowerStatusText(powerChannel) == "开启"
        tvPowerStatus.text = if (powered) "已通电" else "未通电"
        setStatusPillDot(tvPowerStatus, if (powered) COLOR_STATUS_ON else COLOR_STATUS_OFF)
    }

    private fun resolveChannelLockedState(): Boolean? {
        val channels = runtime?.channels ?: return null
        val unlockChannel = channels.getOrNull(0)
        val lockChannel = channels.getOrNull(1)
        val unlockOn = unlockChannel != null && unlockChannel.sta == 1
        val lockOn = lockChannel != null && lockChannel.sta == 1
        return when {
            lockOn && !unlockOn -> true
            unlockOn && !lockOn -> false
            else -> null
        }
    }

    private fun resolveVehiclePowerStatusText(powerChannel: RelayChannel?): String {
        // 与原 APK 首页一致：钥匙通电只看 op=21 type=2 的 ud 或 op=102 的 io 第 3 位，
        // 不再用服务器历史状态兜底，未收到回传前按未通电处理
        val keyState = runtime?.keyPowerState ?: 0
        tokenStore.saveVehiclePowerState(keyState == 1)
        return if (keyState == 1) "开启" else "关闭"
    }

    private fun isStatelessActionButton(labelIndex: Int): Boolean {
        return labelIndex == 2 || labelIndex == 3
    }

    private fun resolveAirconDisplayState(channel: RelayChannel?): Int {
        if (channel == null ||
            !serverConfirmedChannelTypes.contains(channel.type) ||
            !isBinarySwitchState(channel.sta)
        ) {
            return AIRCON_DISPLAY_STATE_UNKNOWN
        }
        return channel.sta
    }

    private fun syncInitialAirconStateFromConfig() {
        val airconChannel = resolveAirconChannel() ?: return
        if (!isBinarySwitchState(airconChannel.sta)) {
            return
        }
        serverConfirmedChannelTypes.add(airconChannel.type)
    }

    private fun isBinarySwitchState(state: Int): Boolean {
        return state == 0 || state == 1
    }

    private fun mergeWidgetActionFromIntent(intent: Intent?) {
        val widgetAction = RelayWidgetActions.resolveAction(intent)
        if (!widgetAction.isNullOrEmpty()) {
            pendingWidgetAction = widgetAction
        }
    }

    private fun runPendingWidgetActionIfReady() {
        val action = pendingWidgetAction
        if (action.isNullOrEmpty() || controller == null || runtime == null) {
            return
        }

        val target = resolveWidgetActionTarget(action)
        clearPendingWidgetAction()
        val targetChannel = target?.channel
        if (target == null || targetChannel == null) {
            showToastOnUiThread("桌面小组件未配置该功能")
            return
        }

        val lockAction = resolveLockUnlockAction(targetChannel, target.labelIndex)
        if (lockAction != null) {
            executeLockScene(lockAction)
            return
        }
        applyPrimaryLockSelection(target.labelIndex)
        val expectedState = resolveExpectedStateForTap(targetChannel)
        runChannelTask(
            targetChannel,
            target.labelIndex,
            "桌面小组件" + target.label,
            expectedState,
            resolveResultActionText(expectedState)
        ) {
            controller?.onChannelTap(targetChannel)
        }
    }

    private fun resolveWidgetActionTarget(widgetAction: String?): WidgetActionTarget? {
        val action = sanitizeWidgetAction(widgetAction) ?: return null
        if (action == RelayWidgetActions.ACTION_UNLOCK) {
            return WidgetActionTarget(resolveChannelByAction("unlock", 0), 0, "开锁")
        }
        if (action == RelayWidgetActions.ACTION_LOCK) {
            return WidgetActionTarget(resolveChannelByAction("lock", 1), 1, "关锁")
        }
        return null
    }

    private fun sanitizeWidgetAction(widgetAction: String?): String? {
        if (widgetAction == RelayWidgetActions.ACTION_UNLOCK ||
            widgetAction == RelayWidgetActions.ACTION_LOCK
        ) {
            return widgetAction
        }
        return null
    }

    private fun clearPendingWidgetAction() {
        pendingWidgetAction = null
        intent?.removeExtra(RelayWidgetActions.EXTRA_WIDGET_ACTION)
    }

    private fun sanitizePrimaryLockSelection(value: Int): Int {
        if (value == PRIMARY_LOCK_SELECTION_UNLOCK || value == PRIMARY_LOCK_SELECTION_LOCK) {
            return value
        }
        return PRIMARY_LOCK_SELECTION_NONE
    }

    private fun bindButton(
        button: Button,
        channel: RelayChannel?,
        labelIndex: Int,
        rawChannelBinding: Boolean = false,
        bindingSlot: Int = labelIndex
    ) {
        val actionIndex = if (rawChannelBinding) RAW_CHANNEL_INDEX else labelIndex
        val displayIndex = if (rawChannelBinding) (channel?.type ?: labelIndex) else labelIndex
        val iconRes = iconForChannel(channel, displayIndex)
        if (channel == null || channel.mode == RelayMode.HIDDEN) {
            button.visibility = if (channel == null) View.VISIBLE else View.GONE
            button.text = buildButtonLabel(null, displayIndex)
            button.isEnabled = true
            applyButtonIcon(button, iconRes)
            styleRelayButton(button, null, false, actionIndex)
            button.setOnTouchListener(null)
            button.setOnClickListener { showToastOnUiThread("通道未配置，长按可选择功能") }
            return
        }

        button.visibility = View.VISIBLE
        button.text = buildButtonLabel(channel, displayIndex)
        button.isEnabled = true
        applyButtonIcon(button, iconRes)
        styleRelayButton(button, channel, controller != null, actionIndex)

        val lockAction = resolveLockUnlockAction(channel, actionIndex)
        if (lockAction != null) {
            button.setOnTouchListener(null)
            button.setOnClickListener { executeLockScene(lockAction) }
            return
        }

        val activeController = controller
        if (activeController == null) {
            button.setOnTouchListener(null)
            button.setOnClickListener { showToastOnUiThread("请先连接 MQTT") }
            return
        }

        if (channel.mode == RelayMode.MOMENTARY && runtime?.isMomentaryNewFirmware() == false) {
            button.setOnClickListener(null)
            val longPressRunnable = Runnable {
                showFunctionChooser(homeButtonBindings[bindingSlot]) { value ->
                    applyHomeButtonBinding(bindingSlot, value)
                }
            }
            button.setOnTouchListener { _, event ->
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        mainHandler.postDelayed(longPressRunnable, HOME_BUTTON_LONG_PRESS_MS)
                        applyPrimaryLockSelection(actionIndex)
                        runChannelTask(
                            channel,
                            displayIndex,
                            "通道" + (channel.type + 1) + " 按下",
                            null,
                            "执行"
                        ) {
                            activeController.pressDown(channel)
                        }
                        true
                    }
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                        mainHandler.removeCallbacks(longPressRunnable)
                        runChannelTask(
                            channel,
                            displayIndex,
                            "通道" + (channel.type + 1) + " 松开",
                            null,
                            "执行"
                        ) {
                            activeController.pressUp(channel)
                        }
                        true
                    }
                    else -> false
                }
            }
            return
        }

        button.setOnTouchListener(null)
        button.setOnClickListener {
            applyPrimaryLockSelection(actionIndex)
            val expectedState = resolveExpectedStateForTap(channel)
            runChannelTask(
                channel,
                displayIndex,
                "操作通道" + (channel.type + 1),
                expectedState,
                resolveResultActionText(expectedState)
            ) {
                activeController.onChannelTap(channel)
            }
        }
    }

    private fun runChannelTask(
        channel: RelayChannel?,
        labelIndex: Int,
        tag: String,
        expectedState: Int?,
        actionText: String,
        action: ThrowingRunnable
    ) {
        val label = resolveChannelTitle(channel, labelIndex)
        val requireServerConfirmation =
            shouldRequireServerConfirmation(channel, labelIndex, expectedState)
        if (requireServerConfirmation) {
            registerPendingChannelAction(channel, label, expectedState, actionText)
        }
        ioExecutor.execute {
            try {
                appendLog("执行：$tag")
                action.run()
                if (!requireServerConfirmation) {
                    showToastOnUiThread("$label 执行成功")
                }
            } catch (e: Exception) {
                val channelType = channel?.type
                if (channelType != null) {
                    runOnUiThread { cancelPendingChannelAction(channelType) }
                }
                val message = formatErrorMessage(e)
                appendLog("错误：$message")
                showToastOnUiThread(message)
            }
        }
    }

    private fun registerPendingChannelAction(
        channel: RelayChannel?,
        label: String,
        expectedState: Int?,
        actionText: String
    ) {
        val channelType = channel?.type ?: return

        cancelPendingChannelAction(channelType)
        val pending = PendingChannelAction(channelType, label, expectedState, actionText)
        pending.timeoutRunnable = Runnable {
            val current = pendingChannelActions[channelType]
            if (current === pending) {
                pendingChannelActions.remove(channelType)
                val message = "$label 状态未确认"
                appendLog(message)
                showToastOnUiThread(message)
            }
        }
        pendingChannelActions[channelType] = pending
        mainHandler.postDelayed(pending.timeoutRunnable!!, CHANNEL_ACTION_TIMEOUT_MS)
    }

    private fun cancelPendingChannelAction(channelType: Int) {
        val pending = pendingChannelActions.remove(channelType)
        pending?.timeoutRunnable?.let { mainHandler.removeCallbacks(it) }
    }

    private fun clearPendingChannelActions() {
        for (pending in pendingChannelActions.values) {
            pending.timeoutRunnable?.let { mainHandler.removeCallbacks(it) }
        }
        pendingChannelActions.clear()
    }

    private fun resolveExpectedStateForTap(channel: RelayChannel?): Int? {
        if (channel == null) {
            return null
        }
        if (channel.mode == RelayMode.SELF_LOCK) {
            return if (channel.sta == 1) 0 else 1
        }
        if (channel.mode == RelayMode.INTERLOCK) {
            return 1
        }
        return null
    }

    private fun resolveResultActionText(expectedState: Int?): String {
        if (expectedState == null) {
            return "执行"
        }
        return if (expectedState == 1) "开启" else "关闭"
    }

    private fun shouldRequireServerConfirmation(
        channel: RelayChannel?,
        labelIndex: Int,
        expectedState: Int?
    ): Boolean {
        if (channel == null) {
            return false
        }
        return expectedState != null || !isStatelessActionButton(labelIndex)
    }

    private fun snapshotChannelStates(): IntArray {
        val channels = runtime?.channels ?: return IntArray(0)
        val states = IntArray(channels.size)
        for (i in channels.indices) {
            states[i] = channels[i].sta
        }
        return states
    }

    private fun collectChannelStateChanges(previousStates: IntArray): List<ChannelStateChange> {
        val changes = ArrayList<ChannelStateChange>()
        val channels = runtime?.channels ?: return changes
        for (i in channels.indices) {
            val channel = channels[i]
            val oldState = if (i < previousStates.size) previousStates[i] else channel.sta
            if (oldState != channel.sta) {
                changes.add(ChannelStateChange(channel.type, oldState, channel.sta))
            }
        }
        return changes
    }

    private fun handleChannelStateChanges(changes: List<ChannelStateChange>) {
        for (change in changes) {
            val pending = pendingChannelActions.remove(change.channelType)
            if (pending == null) {
                maybeSyncAirconStateToServer(change.channelType, change.newState)
                continue
            }
            pending.timeoutRunnable?.let { mainHandler.removeCallbacks(it) }
            val message = buildChannelStatusMessage(pending, change.newState)
            appendLog(message)
            showToastOnUiThread(message)
            maybeSyncAirconStateToServer(change.channelType, change.newState)
        }
    }

    private fun handleChannelFeedbackAcknowledgements(channelTypes: Set<Int>) {
        for (channelType in channelTypes) {
            val pending = pendingChannelActions.remove(channelType) ?: continue
            pending.timeoutRunnable?.let { mainHandler.removeCallbacks(it) }
            val currentState = resolveCurrentChannelState(channelType)
            val message = buildChannelStatusMessage(pending, currentState)
            appendLog(message)
            showToastOnUiThread(message)
            maybeSyncAirconStateToServer(channelType, currentState)
        }
    }

    private fun resolveCurrentChannelState(channelType: Int): Int {
        return channelAt(channelType)?.sta ?: 0
    }

    private fun buildChannelStatusMessage(pending: PendingChannelAction, newState: Int): String {
        val currentStateText = formatChannelStateText(newState)
        if (pending.expectedState == null) {
            return pending.label + " 执行成功"
        }
        if (pending.expectedState == newState) {
            return pending.label + pending.actionText + "成功"
        }
        return pending.label + " 状态异常，当前已" + currentStateText
    }

    private fun formatChannelStateText(state: Int): String {
        return if (state == 1) "开启" else "关闭"
    }

    private fun showToastOnUiThread(message: String) {
        runOnUiThread {
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
        }
    }

    private fun buildButtonLabel(channel: RelayChannel?, index: Int): CharSequence {
        return resolveChannelTitle(channel, index)
    }

    private fun resolveChannelTitle(channel: RelayChannel?, index: Int): String {
        val fallback = defaultChannelTitle(index)
        val channelName = channel?.name ?: return fallback

        val name = channelName.trim()
        if (name.isEmpty() || name == "通道" + (index + 1)) {
            return fallback
        }
        return name
    }

    private fun defaultChannelTitle(index: Int): String {
        if (index < 0 || index >= DEFAULT_CHANNEL_TITLES.size) {
            return "通道" + (index + 1)
        }
        return DEFAULT_CHANNEL_TITLES[index]
    }

    private fun dp(value: Int): Int {
        return Math.round(value * resources.displayMetrics.density)
    }

    private fun setStatusPillDot(textView: TextView, color: Int) {
        val size = dp(8)
        val dot = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(color)
            setSize(size, size)
        }
        textView.setCompoundDrawablesWithIntrinsicBounds(dot, null, null, null)
        textView.compoundDrawablePadding = dp(6)
    }

    private fun updateVoltageText() {
        val voltage = runtime?.voltageText?.takeIf { it.trim().isNotEmpty() } ?: "-"
        tvVoltage.text = "电压：$voltage"
    }

    private fun updateSignalText() {
        val activeRuntime = runtime
        val value = activeRuntime?.rssiValue
        tvSignal.text = "4G"
        val level = resolveSignalLevel(activeRuntime?.rssiPercent)
        tvSignal.setCompoundDrawablesWithIntrinsicBounds(signalIconRes(level), 0, 0, 0)
        tvSignal.compoundDrawablePadding = dp(4)
        tvSignal.contentDescription = if (value == null) {
            "模块信号未知"
        } else {
            "模块信号 $value，最大 31，$level 格"
        }
    }

    private fun resolveSignalLevel(percent: Int?): Int {
        if (percent == null) {
            return 0
        }
        return when {
            percent <= 40 -> 1
            percent <= 55 -> 2
            percent <= 80 -> 3
            else -> 4
        }
    }

    private fun signalIconRes(level: Int): Int {
        return when (level) {
            1 -> R.drawable.ic_signal_1
            2 -> R.drawable.ic_signal_2
            3 -> R.drawable.ic_signal_3
            4 -> R.drawable.ic_signal_4
            else -> R.drawable.ic_signal_0
        }
    }

    private fun logChannelConfigs() {
        val channels = runtime?.channels
        if (channels == null || channels.isEmpty()) {
            appendLog("未解析到模块按钮配置")
            return
        }

        for (i in channels.indices) {
            val channel = channels[i]
            val stateText = if (channel.sta == 1) "开启" else "关闭"
            val extra = if (channel.offTime == null) "" else "，延时=" + channel.offTime + "秒"
            appendLog("按钮[" + (i + 1) + "] " + channel.name + " / " + channel.mode.label + " / " + stateText + extra)
        }
    }

    private fun resolveDeviceIdForLoad(): String {
        val devId = tokenStore.loadSavedDeviceId().trim()
        if (devId.isNotEmpty()) {
            return devId
        }
        runOnUiThread { showLoginDialog(true) }
        throw IllegalStateException("请先通过账号密码获取设备码")
    }

    private fun queryDeviceConfigFromApi(devId: String): DeviceInfo {
        val call = api.getDevsConf(DeviceQuery(VendorConfig.SHOP_ID, devId))
        val response = call.execute()
        val body = response.body()
        val list = body?.data?.list
        if (!response.isSuccessful || body?.code != "200" || list == null || list.isEmpty()) {
            throw IllegalStateException(body?.msg ?: "查询设备失败")
        }
        return list[0]
    }

    private fun queryDeviceListFromApi(): List<DeviceInfo> {
        val call = api.listDevicesByApp(DeviceListByAppQuery(VendorConfig.SHOP_ID))
        val response = call.execute()
        val body = response.body()
        val devices = body?.data
        if (!response.isSuccessful || body?.code != "200" || devices == null || devices.isEmpty()) {
            throw IllegalStateException(body?.msg ?: "查询设备列表失败")
        }
        return devices
    }

    private fun bindActiveDeviceMetadata(device: DeviceInfo?, fallbackDevId: String) {
        currentDeviceId = device?.devId?.trim()?.takeIf { it.isNotEmpty() }
            ?: fallbackDevId.trim()
        currentDeviceName = device?.devName?.trim().orEmpty()
        currentProductId = device?.prodId?.trim() ?: ""
        currentDeviceStatus = device?.status
    }

    private fun captureServerConfigSnapshot(device: DeviceInfo?) {
        if (device == null) {
            serverConfigChannelStates = IntArray(0)
            return
        }

        try {
            val snapshot = RelayRuntimeFactory.build(device, "", VendorConfig.DEFAULT_SID)
            val channels = snapshot.channels
            if (channels.isEmpty()) {
                serverConfigChannelStates = IntArray(0)
                return
            }

            val states = IntArray(channels.size)
            for (i in channels.indices) {
                states[i] = channels[i].sta
            }
            serverConfigChannelStates = states
        } catch (ignored: Exception) {
            serverConfigChannelStates = IntArray(0)
        }
    }

    private fun refreshAirconStateFromServer(): Boolean {
        if (runtime == null) {
            return false
        }

        val devId = if (currentDeviceId.trim().isEmpty()) {
            tokenStore.loadSavedDeviceId().trim()
        } else {
            currentDeviceId.trim()
        }
        if (devId.isEmpty()) {
            return false
        }

        val device = queryDeviceConfigFromApi(devId)
        bindActiveDeviceMetadata(device, devId)
        return applyAirconStateFromServer(device)
    }

    private fun applyAirconStateFromServer(device: DeviceInfo?): Boolean {
        val activeRuntime = runtime ?: return false
        if (device == null) {
            return false
        }

        captureServerConfigSnapshot(device)

        val snapshot = try {
            RelayRuntimeFactory.build(device, activeRuntime.userCode, activeRuntime.controlSid)
        } catch (ignored: Exception) {
            return false
        }

        val serverAircon = resolveAirconChannel(snapshot.channels) ?: return false
        if (!isBinarySwitchState(serverAircon.sta)) {
            return false
        }

        val target = channelAt(serverAircon.type) ?: return false
        val changed = target.sta != serverAircon.sta
        val confirmed = serverConfirmedChannelTypes.add(target.type)
        target.sta = serverAircon.sta
        appendLog("已从服务器刷新空调状态：" + formatChannelStateText(serverAircon.sta))
        return changed || confirmed
    }

    private fun maybeSyncAirconStateToServer(channelType: Int?, newState: Int) {
        if (channelType == null || !isBinarySwitchState(newState) || runtime == null) {
            return
        }

        val airconChannel = resolveAirconChannel() ?: return
        if (airconChannel.type != channelType) {
            return
        }

        val serverState = resolveServerConfigState(channelType)
        if (serverState != null && serverState == newState) {
            return
        }

        ioExecutor.execute {
            try {
                syncAirconStateToServer(channelType, newState)
            } catch (e: Exception) {
                appendLog("同步空调状态到服务器失败：" + formatErrorMessage(e))
            }
        }
    }

    private fun syncAirconStateToServer(channelType: Int, newState: Int) {
        if (runtime == null) {
            return
        }

        val devId = currentDeviceId.trim()
        val prodId = currentProductId.trim()
        if (devId.isEmpty() || prodId.isEmpty()) {
            return
        }

        val states = snapshotServerConfigStates(channelType, newState)
        val call = api.saveDevConf(
            SaveDeviceConfigRequest(
                prodId,
                currentDeviceStatus ?: 1,
                VendorConfig.SHOP_ID,
                devId,
                buildServerConfigPayload(states)
            )
        )
        val response = call.execute()
        val body = response.body()
        if (!response.isSuccessful || body == null || body.code != "200") {
            throw IllegalStateException(body?.msg ?: "同步设备配置失败")
        }

        serverConfigChannelStates = states
        appendLog("已同步空调状态到服务器：" + formatChannelStateText(newState))
    }

    private fun resolveServerConfigState(channelType: Int): Int? {
        if (channelType < 0 || channelType >= serverConfigChannelStates.size) {
            return null
        }
        return serverConfigChannelStates[channelType]
    }

    private fun snapshotServerConfigStates(channelType: Int, newState: Int): IntArray {
        val channels = runtime?.channels
        val size = channels?.size ?: 0
        val states = IntArray(size)
        for (i in 0 until size) {
            states[i] = if (i < serverConfigChannelStates.size) {
                serverConfigChannelStates[i]
            } else {
                channels?.get(i)?.sta ?: 0
            }
        }
        if (channelType in states.indices) {
            states[channelType] = newState
        }
        return states
    }

    private fun buildServerConfigPayload(states: IntArray): String {
        val lu = JsonArray()
        for (state in states) {
            val item = JsonObject()
            item.addProperty("sta", state)
            lu.add(item)
        }
        val conf = JsonObject()
        conf.add("lu", lu)
        return conf.toString()
    }

    private fun confirmResetDevice() {
        if (controller == null) {
            showToastOnUiThread("请先连接 MQTT")
            return
        }
        AlertDialog.Builder(this)
            .setTitle("设备复位")
            .setMessage("确定要复位该设备吗？")
            .setNegativeButton("取消", null)
            .setPositiveButton("确定") { _, _ ->
                ioExecutor.execute {
                    try {
                        requireController().resetDevice()
                        appendLog("已下发设备复位指令")
                        showToastOnUiThread("复位指令已下发")
                    } catch (e: Exception) {
                        val message = formatErrorMessage(e)
                        appendLog("错误：$message")
                        showToastOnUiThread(message)
                    }
                }
            }
            .show()
    }

    private fun openChannelSettings() {
        val deviceId = currentDeviceId.trim().ifEmpty {
            tokenStore.loadSavedDeviceId().trim()
        }
        if (deviceId.isEmpty()) {
            showToastOnUiThread("请先绑定设备")
            return
        }
        startActivityForResult(
            RelaySettingsActivity.createIntent(this, deviceId),
            REQUEST_CHANNEL_SETTINGS
        )
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_CAR_IMAGE) {
            if (resultCode == Activity.RESULT_OK) {
                val imageUri = data?.data
                if (imageUri != null) {
                    handleCarImagePicked(imageUri)
                } else {
                    showToastOnUiThread("未选择图片")
                }
            }
            return
        }
        if (requestCode == REQUEST_CHANNEL_SETTINGS && resultCode == RESULT_OK) {
            pendingConfigSync = true
            runTask("重新加载设备配置") { loadDevice() }
        }
    }

    private fun populateDeviceStatusIfMissing(devId: String?, device: DeviceInfo?) {
        val targetDevice = device ?: return
        if (targetDevice.status != null || devId.isNullOrBlank()) {
            return
        }

        val targetDevId = devId.trim()
        val devices = queryDeviceListFromApi()
        for (item in devices) {
            val itemDevId = item.devId ?: continue
            if (targetDevId != itemDevId.trim()) {
                continue
            }

            targetDevice.status = item.status
            if (targetDevice.devName.isNullOrBlank() && item.devName != null) {
                targetDevice.devName = item.devName
            }
            if (targetDevice.code.isNullOrBlank() && item.code != null) {
                targetDevice.code = item.code
            }
            appendLog("已从设备列表补充设备在线状态：" + deviceStatusText(targetDevice))
            return
        }
    }

    private fun isDeviceOnline(device: DeviceInfo?): Boolean {
        return device?.status == 1
    }

    private fun deviceStatusText(device: DeviceInfo?): String {
        if (device?.status == null) {
            return "未知"
        }
        return if (isDeviceOnline(device)) "在线" else "离线"
    }

    private fun showDeviceOfflineDialog() {
        if (deviceOfflineDialogShowing || isFinishing || isDestroyed) {
            return
        }

        deviceOfflineDialogShowing = true
        AlertDialog.Builder(this)
            .setTitle("提示")
            .setMessage("设备不在线")
            .setCancelable(true)
            .setPositiveButton("确定") { dialog, _ -> dialog.dismiss() }
            .setOnDismissListener { deviceOfflineDialogShowing = false }
            .show()
    }

    private fun resetDeviceSession() {
        clearPendingChannelActions()
        cancelRefreshFeedback()
        serverConfirmedChannelTypes.clear()
        disconnectMqttQuietly()
        controller = null
        runtime = null
        currentDeviceId = ""
        currentDeviceName = ""
        currentProductId = ""
        currentDeviceStatus = null
        serverConfigChannelStates = IntArray(0)
        scnRoot = null
        vehicleCode = ""
    }

    private fun disconnectMqttQuietly() {
        val manager = mqtt ?: return
        try {
            manager.disconnect()
        } catch (ignored: Exception) {
        } finally {
            mqtt = null
        }
    }

    private fun describeDevice(device: DeviceInfo?): String {
        if (device == null) {
            return "-"
        }

        val name = device.devName?.trim()?.takeIf { it.isNotEmpty() } ?: "未命名设备"
        val devId = device.devId?.trim()?.takeIf { it.isNotEmpty() } ?: "-"
        val code = device.code?.trim()?.takeIf { it.isNotEmpty() } ?: "-"
        return "$name（devId=$devId，编码=$code，状态=${deviceStatusText(device)}）"
    }

    private fun runTask(tag: String, action: ThrowingRunnable) {
        ioExecutor.execute {
            try {
                appendLog("执行：$tag")
                action.run()
            } catch (e: Exception) {
                val message = formatErrorMessage(e)
                appendLog("错误：$message")
                runOnUiThread {
                    Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    private fun ensureVendorConfigReadyForApi() {
        requireConfigured(VendorConfig.BASE_URL, "YOUR_HOST", "服务地址 BASE_URL")
        requireConfigured(VendorConfig.SHOP_ID, "YOUR_SHOP_ID", "店铺 ID")
        requireConfigured(VendorConfig.CLIENT_ID, "YOUR_CLIENT_ID", "CLIENT_ID")
        requireConfigured(VendorConfig.CLIENT_SECRET, "YOUR_CLIENT_SECRET", "CLIENT_SECRET")
    }

    private fun ensureVendorConfigReadyForMqtt() {
        requireConfigured(VendorConfig.MQTT_URL, "YOUR_HOST", "MQTT 地址")
        requireConfigured(VendorConfig.MQTT_USERNAME, "YOUR_MQTT_USERNAME", "MQTT 用户名")
        requireConfigured(VendorConfig.MQTT_PASSWORD, "YOUR_MQTT_PASSWORD", "MQTT 密码")
        requireConfigured(VendorConfig.DEFAULT_SID, "YOUR_DEFAULT_SID", "默认 SID")
    }

    private fun requireConfigured(value: String?, placeholder: String, label: String) {
        if (value.isNullOrBlank() || value.contains(placeholder) || value.startsWith("YOUR_")) {
            throw IllegalStateException("请先在 VendorConfig 中配置$label")
        }
    }

    private fun formatErrorMessage(e: Exception): String {
        var cause: Throwable = e
        while (cause.cause != null && cause.cause !== cause) {
            cause = cause.cause!!
        }

        val rawMessage = cause.message
        if (cause is java.net.UnknownHostException ||
            rawMessage?.contains("Unable to resolve host") == true
        ) {
            val host = extractHost(rawMessage)
            if (host.equals("YOUR_HOST", ignoreCase = true)) {
                return "无法解析主机地址：请先在 VendorConfig 中把 YOUR_HOST 替换为真实服务器域名或 IP"
            }
            return if (host.isEmpty()) "无法解析主机地址" else "无法解析主机：$host"
        }

        return if (rawMessage.isNullOrBlank()) "未知错误" else rawMessage
    }

    private fun extractHost(message: String?): String {
        if (message == null) {
            return ""
        }

        val start = message.indexOf('"')
        if (start >= 0) {
            val end = message.indexOf('"', start + 1)
            if (end > start) {
                return message.substring(start + 1, end).trim()
            }
        }

        return message.trim()
    }

    @Suppress("UNUSED_PARAMETER")
    private fun appendLog(msg: String) {
    }

    private fun maybeShowDevicePrompt() {
        if (devicePromptShowing) {
            return
        }
        val savedDeviceId = tokenStore.loadSavedDeviceId().trim()
        if (savedDeviceId.isEmpty()) {
            devicePromptShowing = true
            if (!tokenStore.loadToken()?.access_token.isNullOrEmpty()) {
                requestDeviceSelection()
            } else {
                showLoginDialog(true)
            }
            return
        }
        appendLog("检测到本地设备码，开始自动加载设备")
        runTask("自动加载设备") { loadDevice() }
    }

    private class ResolvedControlChannels(
        val unlock: RelayChannel?,
        val lock: RelayChannel?,
        val window: RelayChannel?,
        val trunk: RelayChannel?,
        val power: RelayChannel?,
        val ignition: RelayChannel?,
        val aircon: RelayChannel?
    )

    private class PendingChannelAction(
        val channelType: Int,
        val label: String,
        val expectedState: Int?,
        val actionText: String
    ) {
        var timeoutRunnable: Runnable? = null
    }

    private class WidgetActionTarget(
        val channel: RelayChannel?,
        val labelIndex: Int,
        val label: String
    )

    private class ChannelStateChange(
        val channelType: Int,
        val oldState: Int,
        val newState: Int
    )

    private fun interface ThrowingRunnable {
        fun run()
    }

    companion object {
        private val COLOR_RELAY_ON = Color.parseColor("#EAF2FF")
        private val COLOR_RELAY_OFF = Color.parseColor("#FFFFFF")
        private val COLOR_RELAY_PRESSED = Color.parseColor("#F0F5FF")
        private val COLOR_RELAY_DISABLED = Color.parseColor("#F2F4F7")
        private val COLOR_RELAY_TEXT_DARK = Color.parseColor("#344054")
        private val COLOR_RELAY_TEXT_MUTED = Color.parseColor("#344054")
        private val COLOR_RELAY_TEXT_DISABLED = Color.parseColor("#667085")
        private val COLOR_RELAY_PRESSED_TEXT = Color.parseColor("#1D4ED8")
        private val COLOR_RELAY_TEXT_WARNING = Color.parseColor("#8A5A00")
        private val COLOR_RELAY_STROKE_ON = Color.parseColor("#BFD3F5")
        private val COLOR_RELAY_STROKE_OFF = Color.parseColor("#E2E8F0")
        private val COLOR_RELAY_UNKNOWN = Color.parseColor("#FFF5E6")
        private val COLOR_RELAY_STROKE_WARNING = Color.parseColor("#F0CE9A")
        private val COLOR_STATUS_ON = Color.parseColor("#067647")
        private val COLOR_STATUS_OFF = Color.parseColor("#667085")
        private val COLOR_STATUS_WARN = Color.parseColor("#B54708")
        private val COLOR_CENTER_ACTION_ACTIVE_TEXT = Color.parseColor("#FFFFFF")
        private val COLOR_CENTER_ACTION_DIVIDER = Color.parseColor("#FFFFFF")
        private val COLOR_ICON_TILE = Color.parseColor("#EAF1FF")
        private val COLOR_CENTER_ACTION_DIVIDER_ACTIVE = Color.parseColor("#E6F0FF")

        private const val CHANNEL_ACTION_TIMEOUT_MS = 6000L
        private const val REFRESH_RESULT_TIMEOUT_MS = 6000L
        private const val CENTER_COMMAND_GUARD_MS = 8000L
        private const val SCENE_REFRESH_DELAY_MS = 300L
        private const val LOCK_LOCK_REFRESH_DELAY_MS = 5000L
        private const val PRIMARY_LOCK_SELECTION_NONE = -1
        private const val PRIMARY_LOCK_SELECTION_UNLOCK = 0
        private const val PRIMARY_LOCK_SELECTION_LOCK = 1
        private const val RAW_CHANNEL_INDEX = -2
        private const val AIRCON_DISPLAY_STATE_UNKNOWN = -1
        private const val STATE_PENDING_WIDGET_ACTION = "pending_widget_action"
        private const val REQUEST_CHANNEL_SETTINGS = 1001
        private const val REQUEST_CAR_IMAGE = 1002
        private const val HOME_BUTTON_LONG_PRESS_MS = 650L
        private const val CAR_PROMPT = "生成一辆xxxx车型的透明背景车模，前左 45° 视角，车头朝画面左侧，整车完整居中，前后车轮完整可见，车身宽度约占画面 90%，横版构图（约 1000×542）。珍珠白车漆，深色车窗，黑色轮胎，银色多辐轮毂，干净精致的半写实 3D 汽车渲染质感，柔和棚拍高光，边缘清晰。背景必须是纯透明 PNG。"
        private const val WINDOW_UP = 1001
        private const val WINDOW_DOWN = 1002
        private const val SPECIAL_CHANNEL_TYPE_BASE = 2000
        private const val WASH_STYLE_INDEX = 9
        private const val FUNCTION_UNLOCK = 3001
        private const val FUNCTION_LOCK = 3002
        private const val FUNCTION_TRUNK = 3003
        private const val FUNCTION_MULTI = 3004
        private const val FUNCTION_AIRCON = 3005
        private const val FLOW_START = 3006
        private const val FLOW_STOP = 3007
        private const val FUNCTION_WASH = 3008
        private const val WASH_BINDING_SLOT = 7
        private val WIDGET_STATE_SYNC_DELAYS_MS = longArrayOf(2500L, 6000L, 12000L, 20000L)

        private val FUNCTION_NAME_KEYS = arrayOf(
            "qidong", "xihuo", "open", "close", "back", "duo", "kong", "xiche", "open2", "close2"
        )

        private val HOME_BINDING_SLOTS = intArrayOf(0, 1, 2, 3, 4, 5, 6, 7)

        private val DEFAULT_CHANNEL_TITLES = arrayOf(
            "开锁", "关锁", "升窗", "尾箱", "通电", "点火", "空调"
        )
    }
}
