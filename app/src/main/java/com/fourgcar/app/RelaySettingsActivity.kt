package com.fourgcar.app

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.LayoutInflater
import android.view.View
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.Toolbar
import androidx.core.text.HtmlCompat
import com.fourgcar.app.api.ApiClient
import com.fourgcar.app.api.RelayApiService
import com.fourgcar.app.model.ArticleQuery
import com.fourgcar.app.model.ConfScnQuery
import com.fourgcar.app.model.DeviceInfo
import com.fourgcar.app.model.RelayRuntime
import com.fourgcar.app.model.SaveDeviceConfigRequest
import com.fourgcar.app.model.SaveScnConfRequest
import com.fourgcar.app.mqtt.MqttManager
import com.fourgcar.app.mqtt.RelayController
import com.fourgcar.app.util.TokenStore
import com.fourgcar.app.util.VendorConfig
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max

class RelaySettingsActivity : AppCompatActivity() {

    private val ioExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    private lateinit var tokenStore: TokenStore
    private lateinit var api: RelayApiService

    private lateinit var tvStatus: TextView
    private lateinit var etDeviceName: EditText
    private lateinit var etDeviceCode: EditText
    private lateinit var cbDirect: CheckBox

    private lateinit var etQidongName: EditText
    private lateinit var llQidongRows: LinearLayout
    private lateinit var etXihuoName: EditText
    private lateinit var llStopRows: LinearLayout

    private lateinit var etOpenName: EditText
    private lateinit var etOpenVal0: EditText
    private lateinit var cbOpenWindow: CheckBox
    private lateinit var rgOpenMode: RadioGroup
    private lateinit var rbOpenLong: RadioButton
    private lateinit var rbOpenShort: RadioButton
    private lateinit var etOpenVal1: EditText
    private lateinit var tvOpenVal1Unit: TextView

    private lateinit var etCloseName: EditText
    private lateinit var etCloseVal0: EditText
    private lateinit var cbCloseWindow: CheckBox
    private lateinit var rgCloseMode: RadioGroup
    private lateinit var rbCloseLong: RadioButton
    private lateinit var rbCloseShort: RadioButton
    private lateinit var etCloseVal1: EditText
    private lateinit var tvCloseVal1Unit: TextView

    private lateinit var swBleLong: Switch

    private lateinit var etBackName: EditText
    private lateinit var etBackChannel: EditText
    private lateinit var etBackOfftime: EditText
    private lateinit var etDuoName: EditText
    private lateinit var etDuoChannel: EditText
    private lateinit var etDuoOfftime: EditText

    private lateinit var etKongName: EditText
    private lateinit var llKongRows: LinearLayout

    private lateinit var etBat: EditText
    private lateinit var llRemote: LinearLayout
    private lateinit var btnSaveSettings: Button

    private var device: DeviceInfo? = null
    private var deviceStatus: Int = 0
    private var publishTopic: String? = null
    private var deviceConf: JsonObject? = null

    private var devConf: JsonObject = JsonObject()
    private var btns: JsonObject = JsonObject()
    private val channelEntries = ArrayList<ChannelEntry>()

    private val qidongRows = ArrayList<ActionRow>()
    private val stopRows = ArrayList<ActionRow>()
    private val kongRows = ArrayList<ActionRow>()

    private var suppressBleLong = false
    private var saving = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_relay_settings)

        tokenStore = TokenStore(applicationContext)
        api = ApiClient.create(tokenStore)

        val toolbar = findViewById<Toolbar>(R.id.toolbar)
        setSupportActionBar(toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        toolbar.setNavigationOnClickListener { finish() }

        tvStatus = findViewById(R.id.tvSettingsStatus)
        etDeviceName = findViewById(R.id.etDeviceName)
        etDeviceCode = findViewById(R.id.etDeviceCode)
        cbDirect = findViewById(R.id.cbDirect)

        etQidongName = findViewById(R.id.etQidongName)
        llQidongRows = findViewById(R.id.llQidongRows)
        etXihuoName = findViewById(R.id.etXihuoName)
        llStopRows = findViewById(R.id.llStopRows)

        etOpenName = findViewById(R.id.etOpenName)
        etOpenVal0 = findViewById(R.id.etOpenVal0)
        cbOpenWindow = findViewById(R.id.cbOpenWindow)
        rgOpenMode = findViewById(R.id.rgOpenMode)
        rbOpenLong = findViewById(R.id.rbOpenLong)
        rbOpenShort = findViewById(R.id.rbOpenShort)
        etOpenVal1 = findViewById(R.id.etOpenVal1)
        tvOpenVal1Unit = findViewById(R.id.tvOpenVal1Unit)

        etCloseName = findViewById(R.id.etCloseName)
        etCloseVal0 = findViewById(R.id.etCloseVal0)
        cbCloseWindow = findViewById(R.id.cbCloseWindow)
        rgCloseMode = findViewById(R.id.rgCloseMode)
        rbCloseLong = findViewById(R.id.rbCloseLong)
        rbCloseShort = findViewById(R.id.rbCloseShort)
        etCloseVal1 = findViewById(R.id.etCloseVal1)
        tvCloseVal1Unit = findViewById(R.id.tvCloseVal1Unit)

        swBleLong = findViewById(R.id.swBleLong)

        etBackName = findViewById(R.id.etBackName)
        etBackChannel = findViewById(R.id.etBackChannel)
        etBackOfftime = findViewById(R.id.etBackOfftime)
        etDuoName = findViewById(R.id.etDuoName)
        etDuoChannel = findViewById(R.id.etDuoChannel)
        etDuoOfftime = findViewById(R.id.etDuoOfftime)

        etKongName = findViewById(R.id.etKongName)
        llKongRows = findViewById(R.id.llKongRows)

        etBat = findViewById(R.id.etBat)
        llRemote = findViewById(R.id.llRemote)
        btnSaveSettings = findViewById(R.id.btnSaveSettings)

        findViewById<TextView>(R.id.tvAddQidong).setOnClickListener {
            addActionItem("qidongList", qidongRows, llQidongRows, guanFromFirst = false, defaultOfftime = null)
        }
        findViewById<TextView>(R.id.tvAddXihuo).setOnClickListener {
            addActionItem("stop", stopRows, llStopRows, guanFromFirst = true, defaultOfftime = null)
        }
        findViewById<TextView>(R.id.tvAddKong).setOnClickListener {
            addActionItem("kong", kongRows, llKongRows, guanFromFirst = false, defaultOfftime = 1f)
        }

        findViewById<TextView>(R.id.tvPickBack).setOnClickListener { pickChannel("选择后背箱通道") { setSpecialChannel("back", it) } }
        findViewById<TextView>(R.id.tvClearBack).setOnClickListener { clearSpecialChannel("back") }
        findViewById<TextView>(R.id.tvPickDuo).setOnClickListener { pickChannel("选择多功能通道") { setSpecialChannel("duo", it) } }
        findViewById<TextView>(R.id.tvClearDuo).setOnClickListener { clearSpecialChannel("duo") }

        findViewById<TextView>(R.id.tvChannelNames).setOnClickListener { showChannelNamesDialog() }
        findViewById<TextView>(R.id.tvGuide).setOnClickListener { showGuide() }

        findViewById<Button>(R.id.btnRemoteReset).setOnClickListener { confirmRemote(true) }
        findViewById<Button>(R.id.btnRemoteReboot).setOnClickListener { confirmRemote(false) }

        cbOpenWindow.setOnCheckedChangeListener { _, _ -> updateLockExtras(true) }
        cbCloseWindow.setOnCheckedChangeListener { _, _ -> updateLockExtras(false) }
        swBleLong.setOnCheckedChangeListener { _, isChecked ->
            if (!suppressBleLong) {
                applyKeyPowerCut(isChecked)
            }
        }

        btnSaveSettings.setOnClickListener { saveSettings() }

        loadConfig()
    }

    override fun onDestroy() {
        super.onDestroy()
        ioExecutor.shutdownNow()
    }

    private fun loadConfig() {
        val deviceId = intent.getStringExtra(EXTRA_DEVICE_ID)?.trim().orEmpty()
        if (deviceId.isEmpty()) {
            toast("缺少设备信息")
            finish()
            return
        }

        tvStatus.text = "正在加载设备配置…"
        btnSaveSettings.isEnabled = false

        ioExecutor.execute {
            try {
                val response = api.getConfScn(ConfScnQuery(deviceId, VendorConfig.SHOP_ID)).execute()
                val body = response.body()
                val data = body?.data
                val loadedDevice = data?.dev
                if (!response.isSuccessful || body?.code != "200" || loadedDevice == null) {
                    throw IllegalStateException(body?.msg ?: "查询设备失败")
                }

                val loadedConf = parseObject(loadedDevice.conf)
                val loadedScn = parseObject(data?.scnConf)
                val loadedPub = data?.tps?.pub

                mainHandler.post {
                    device = loadedDevice
                    deviceStatus = loadedDevice.status ?: 0
                    publishTopic = loadedPub
                    deviceConf = loadedConf
                    tvStatus.text = ""
                    btnSaveSettings.isEnabled = true
                    bindLoaded(loadedDevice, loadedScn)
                }
            } catch (e: Exception) {
                val message = e.message ?: "未知错误"
                mainHandler.post {
                    tvStatus.text = "加载失败：" + message
                    toast(message)
                }
            }
        }
    }

    private fun bindLoaded(loadedDevice: DeviceInfo, loadedScn: JsonObject?) {
        supportActionBar?.title = "设备设置"

        val deviceName = loadedDevice.devName?.trim().orEmpty()
        etDeviceName.setText(deviceName)

        val code = loadedDevice.code?.trim().orEmpty()
        etDeviceCode.setText(if (code.length > 6) "**" + code.substring(code.length - 6) else code)
        cbDirect.isChecked = false

        loadChannels(loadedDevice)

        devConf = normalizeScnConf(loadedScn)
        btns = mergeBtns(devConf.objectOrNull("btns"))

        etQidongName.setText(buttonName("qidong", "启动"))
        etXihuoName.setText(buttonName("xihuo", "熄火"))
        etOpenName.setText(buttonName("open", "解锁"))
        etCloseName.setText(buttonName("close", "关锁"))
        etBackName.setText(buttonName("back", "后背箱"))
        etDuoName.setText(buttonName("duo", "多功能"))
        etKongName.setText(buttonName("kong", "空调"))

        val open = devConf.ensureObject("open")
        val close = devConf.ensureObject("close")
        etOpenVal0.setText(formatNumber(open.floatValue("val0", 0.8f)))
        etOpenVal1.setText(formatNumber(open.floatValue("val1", 3f)))
        etCloseVal0.setText(formatNumber(close.floatValue("val0", 0.8f)))
        etCloseVal1.setText(formatNumber(close.floatValue("val1", 3f)))
        cbOpenWindow.isChecked = open.arrayContainsName("sta", "开窗")
        cbCloseWindow.isChecked = close.arrayContainsName("sta", "关窗")
        if (open.intValue("mod", 0) == 0) rbOpenLong.isChecked = true else rbOpenShort.isChecked = true
        if (close.intValue("mod", 0) == 0) rbCloseLong.isChecked = true else rbCloseShort.isChecked = true
        updateLockExtras(true)
        updateLockExtras(false)

        renderSpecialChannel("back", etBackChannel, etBackOfftime)
        renderSpecialChannel("duo", etDuoChannel, etDuoOfftime)
        etBat.setText(formatNumber(devConf.floatValue("bat", 12f)))

        renderActionRows(llQidongRows, "qidongList", qidongRows, guanFromFirst = false)
        renderActionRows(llStopRows, "stop", stopRows, guanFromFirst = true)
        renderActionRows(llKongRows, "kong", kongRows, guanFromFirst = false)

        suppressBleLong = true
        val lockPowerCutEnabled = devConf.booleanValue("blelong", true)
        swBleLong.isChecked = lockPowerCutEnabled
        tokenStore.saveLockPowerCutEnabled(lockPowerCutEnabled)
        suppressBleLong = false

        val currentUserId = tokenStore.loadUser()?.userId
        val ownerId = loadedDevice.userId
        val isMaster = ownerId.isNullOrBlank() || currentUserId.isNullOrBlank() || ownerId == currentUserId
        llRemote.visibility = if (isMaster) View.VISIBLE else View.GONE
    }

    private fun loadChannels(loadedDevice: DeviceInfo) {
        channelEntries.clear()
        val conf = parseObject(loadedDevice.conf)
        val lu = conf?.arrayOrNull("lu")
        val count = resolveChannelCount(loadedDevice.prodCode, lu)
        for (i in 0 until count) {
            val item = safeObject(lu, i)
            val name = item?.stringValue("name", "")?.takeIf { it.isNotBlank() } ?: defaultChannelName(i)
            channelEntries.add(ChannelEntry(i, name))
        }
    }

    /**
     * 对齐 lida dev-car-sets：通道数量按产品型号决定，未知型号再回退到 conf.lu 长度。
     */
    private fun resolveChannelCount(prodCode: String?, lu: JsonArray?): Int {
        return when (prodCode?.trim()) {
            "4g_ble_t8" -> 9
            "4g_ble_n6" -> 7
            "4g_ble_n5" -> 5
            "4g_ble_n3" -> 3
            else -> lu?.size()?.takeIf { it > 0 } ?: 7
        }
    }

    private fun defaultChannelName(index: Int): String {
        return when (index) {
            0 -> "1开锁"
            1 -> "2关锁"
            2 -> "3V供电"
            3 -> "后背箱"
            4 -> "寻车"
            else -> (index + 1).toString() + "路"
        }
    }

    private fun updateLockExtras(open: Boolean) {
        val hasWindow = if (open) cbOpenWindow.isChecked else cbCloseWindow.isChecked
        val visibility = if (hasWindow) View.VISIBLE else View.GONE
        if (open) {
            rgOpenMode.visibility = visibility
            etOpenVal1.visibility = visibility
            tvOpenVal1Unit.visibility = visibility
        } else {
            rgCloseMode.visibility = visibility
            etCloseVal1.visibility = visibility
            tvCloseVal1Unit.visibility = visibility
        }
    }

    private fun renderSpecialChannel(section: String, channelInput: EditText, offTimeInput: EditText) {
        val obj = devConf.ensureObject(section)
        val type = obj.intValue("type", 0)
        channelInput.setText(if (type > 0) obj.stringValue("name", "") else "")
        val offTime = obj.get("offtime")
        offTimeInput.setText(if (offTime == null || offTime.isJsonNull) "" else formatNumber(obj.floatValue("offtime", 0.5f)))
    }

    private fun setSpecialChannel(section: String, entry: ChannelEntry) {
        val obj = devConf.ensureObject(section)
        obj.addProperty("name", entry.name)
        obj.addProperty("type", entry.type)
        if (section == "back") {
            renderSpecialChannel("back", etBackChannel, etBackOfftime)
        } else {
            renderSpecialChannel("duo", etDuoChannel, etDuoOfftime)
        }
    }

    private fun clearSpecialChannel(section: String) {
        val obj = devConf.ensureObject(section)
        obj.addProperty("name", "")
        obj.addProperty("type", 0)
        obj.remove("offtime")
        if (section == "back") {
            renderSpecialChannel("back", etBackChannel, etBackOfftime)
        } else {
            renderSpecialChannel("duo", etDuoChannel, etDuoOfftime)
        }
    }

    private fun pickChannel(title: String, onPicked: (ChannelEntry) -> Unit) {
        if (channelEntries.isEmpty()) {
            toast("未读取到通道")
            return
        }
        val names = channelEntries.map { it.name }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle(title)
            .setItems(names) { _, which ->
                channelEntries.getOrNull(which)?.let(onPicked)
            }
            .setNegativeButton("取消", null)
            .show()
    }

    private fun addActionItem(
        section: String,
        rows: MutableList<ActionRow>,
        container: LinearLayout,
        guanFromFirst: Boolean,
        defaultOfftime: Float?
    ) {
        collectSection(section, rows)
        pickChannel("选择通道") { entry ->
            val item = JsonObject()
            item.addProperty("name", entry.name)
            item.addProperty("type", entry.type)
            if (defaultOfftime != null) {
                item.addProperty("offtime", defaultOfftime)
            }
            devConf.ensureArray(section).add(item)
            renderActionRows(container, section, rows, guanFromFirst)
        }
    }

    private fun renderActionRows(
        container: LinearLayout,
        section: String,
        rows: MutableList<ActionRow>,
        guanFromFirst: Boolean
    ) {
        container.removeAllViews()
        rows.clear()

        val array = devConf.ensureArray(section)
        for (i in array.size() - 1 downTo 0) {
            if (!array.get(i).isJsonObject) {
                array.remove(i)
            }
        }

        for (index in 0 until array.size()) {
            val item = array.get(index).asJsonObject
            val view = LayoutInflater.from(this)
                .inflate(R.layout.item_relay_action_row, container, false)

            val nameInput = view.findViewById<EditText>(R.id.etActionName)
            val delayBlock = view.findViewById<View>(R.id.llActionDelay)
            val delayInput = view.findViewById<EditText>(R.id.etActionDelay)
            val offTimeBlock = view.findViewById<View>(R.id.llActionOfftime)
            val offTimeInput = view.findViewById<EditText>(R.id.etActionOfftime)
            val guanCheck = view.findViewById<CheckBox>(R.id.cbActionGuan)
            val removeView = view.findViewById<TextView>(R.id.tvActionRemove)

            nameInput.setText(item.stringValue("name", ""))
            val delay = item.get("delay")
            delayInput.setText(if (delay == null || delay.isJsonNull) "" else formatNumber(item.floatValue("delay", 0f)))
            val offTime = item.get("offtime")
            offTimeInput.setText(if (offTime == null || offTime.isJsonNull) "" else formatNumber(item.floatValue("offtime", 0f)))

            val allowDelay = index > 0
            delayBlock.visibility = if (allowDelay) View.VISIBLE else View.GONE

            val allowGuan = index > 0 || guanFromFirst
            guanCheck.visibility = if (allowGuan) View.VISIBLE else View.GONE
            guanCheck.isChecked = allowGuan && item.arrayContainsName("ud", "关")

            val row = ActionRow(item, nameInput, delayInput, offTimeInput, guanCheck)
            offTimeBlock.visibility = if (guanCheck.isChecked) View.GONE else View.VISIBLE
            guanCheck.setOnCheckedChangeListener { _, isChecked ->
                offTimeBlock.visibility = if (isChecked) View.GONE else View.VISIBLE
            }
            removeView.setOnClickListener {
                val position = rows.indexOfFirst { it === row }
                if (position < 0) {
                    return@setOnClickListener
                }
                collectSection(section, rows)
                val current = devConf.ensureArray(section)
                if (position < current.size()) {
                    current.remove(position)
                }
                renderActionRows(container, section, rows, guanFromFirst)
            }

            rows.add(row)
            container.addView(view)
        }
    }

    private fun collectSection(section: String, rows: MutableList<ActionRow>): JsonArray {
        val array = JsonArray()
        for (row in rows) {
            // 对齐 lida：动作项只保留 name/type/delay/offtime/ud，避免把服务端私有字段回传
            val item = JsonObject()
            item.addProperty("name", row.nameInput.text.toString().trim())
            item.addProperty("type", row.item.intValue("type", 0))
            val delay = row.delayInput.text.toString().trim().toFloatOrNull()
            if (delay != null && delay >= 0f) {
                item.addProperty("delay", delay)
            }
            val offTime = row.offTimeInput.text.toString().trim().toFloatOrNull()
            if (offTime != null && offTime >= 0f) {
                item.addProperty("offtime", offTime)
            }
            if (row.guanCheck.visibility == View.VISIBLE && row.guanCheck.isChecked) {
                val ud = JsonArray()
                ud.add("关")
                item.add("ud", ud)
            }
            array.add(item)
        }
        devConf.add(section, array)
        return array
    }

    private fun saveSettings() {
        val activeDevice = device ?: return
        if (saving) {
            return
        }

        val qidong = collectSection("qidongList", qidongRows)
        val stop = collectSection("stop", stopRows)
        val kong = collectSection("kong", kongRows)

        if (qidong.size() > 5) {
            toast("启动最多设置5条！")
            return
        }
        if (stop.size() > 2) {
            toast("熄火最多设置2条！")
            return
        }

        val open = devConf.ensureObject("open")
        val openVal0 = max(0.5f, etOpenVal0.text.toString().trim().toFloatOrNull() ?: 0.8f)
        val openVal1 = etOpenVal1.text.toString().trim().toFloatOrNull() ?: 3f
        val openMod = if (rbOpenLong.isChecked) 0 else 1
        val openSta = if (cbOpenWindow.isChecked) listOf("开窗") else emptyList()
        open.addProperty("val0", openVal0)
        open.addProperty("val1", openVal1)
        open.addProperty("mod", openMod)
        open.add("sta", buildNameArray(openSta))

        val close = devConf.ensureObject("close")
        val closeVal0 = max(0.5f, etCloseVal0.text.toString().trim().toFloatOrNull() ?: 0.8f)
        val closeVal1 = etCloseVal1.text.toString().trim().toFloatOrNull() ?: 3f
        val closeMod = if (rbCloseLong.isChecked) 0 else 1
        val closeSta = if (cbCloseWindow.isChecked) listOf("关窗") else emptyList()
        close.addProperty("val0", closeVal0)
        close.addProperty("val1", closeVal1)
        close.addProperty("mod", closeMod)
        close.add("sta", buildNameArray(closeSta))

        val back = devConf.ensureObject("back")
        val backOffTime = etBackOfftime.text.toString().trim().toFloatOrNull() ?: 0.5f
        if (back.intValue("type", 0) > 0) {
            back.addProperty("offtime", backOffTime)
        }

        val duo = devConf.ensureObject("duo")
        val duoOffTime = etDuoOfftime.text.toString().trim().toFloatOrNull() ?: 0.5f
        if (duo.intValue("type", 0) > 0) {
            duo.addProperty("offtime", duoOffTime)
        }

        val bat = etBat.text.toString().trim().toFloatOrNull() ?: 12f
        devConf.addProperty("bat", bat)

        btns.ensureObject("qidong", "启动").addProperty("name", etQidongName.text.toString().trim())
        btns.ensureObject("xihuo", "熄火").addProperty("name", etXihuoName.text.toString().trim())
        btns.ensureObject("open", "解锁").addProperty("name", etOpenName.text.toString().trim())
        btns.ensureObject("close", "关锁").addProperty("name", etCloseName.text.toString().trim())
        btns.ensureObject("back", "后背箱").addProperty("name", etBackName.text.toString().trim())
        btns.ensureObject("duo", "多功能").addProperty("name", etDuoName.text.toString().trim())
        btns.ensureObject("kong", "空调").addProperty("name", etKongName.text.toString().trim())
        devConf.add("btns", btns)
        devConf.addProperty("blelong", swBleLong.isChecked)
        val hodesec = calculateHodesec(qidong)
        devConf.addProperty("hodesec", hodesec)

        val deviceName = etDeviceName.text.toString().trim()
            .ifBlank { activeDevice.devName?.trim().orEmpty() }
        val conf = buildConf(deviceName, openVal0, closeVal0, backOffTime, duoOffTime, bat)
        val scnConf = buildScnConf(
            qidong,
            stop,
            kong,
            openMod,
            openVal0,
            openVal1,
            openSta,
            closeMod,
            closeVal0,
            closeVal1,
            closeSta,
            backOffTime,
            duoOffTime,
            bat,
            hodesec,
            btns,
            swBleLong.isChecked
        )

        saving = true
        btnSaveSettings.isEnabled = false
        tvStatus.text = "正在保存…"

        ioExecutor.execute {
            try {
                val request = SaveScnConfRequest(
                    activeDevice.devId,
                    conf.toString(),
                    VendorConfig.SHOP_ID,
                    deviceName,
                    scnConf.toString()
                )
                val response = api.saveConf(request).execute()
                val body = response.body()
                if (!response.isSuccessful || body == null || body.code != "200") {
                    val detail = body?.msg?.trim()?.takeIf { it.isNotEmpty() }
                        ?: ("HTTP " + response.code())
                    throw IllegalStateException(detail)
                }

                mainHandler.post {
                    saving = false
                    btnSaveSettings.isEnabled = true
                    tvStatus.text = ""
                    setResult(RESULT_OK)
                    toast("保存成功！")
                }
            } catch (e: Exception) {
                val message = e.message ?: "未知错误"
                mainHandler.post {
                    saving = false
                    btnSaveSettings.isEnabled = true
                    tvStatus.text = "保存失败：" + message
                    toast(message)
                }
            }
        }
    }

    /**
     * 对齐 lida dev-car-sets saveConf：conf 只包含 lu / name / gjConf 三个字段。
     */
    private fun buildConf(
        deviceName: String,
        openVal0: Float,
        closeVal0: Float,
        backOffTime: Float,
        duoOffTime: Float,
        bat: Float
    ): JsonObject {
        val conf = JsonObject()
        conf.add("lu", buildLu(openVal0, closeVal0, backOffTime, duoOffTime))
        conf.addProperty("name", deviceName)
        conf.add("gjConf", buildGjConf(bat))
        return conf
    }

    /**
     * 对齐 lida saveConf：conf.lu 每项仅回传 keyMode / name / offtime。
     */
    private fun buildLu(openVal0: Float, closeVal0: Float, backOffTime: Float, duoOffTime: Float): JsonArray {
        val lu = JsonArray()
        val existing = deviceConf?.arrayOrNull("lu")
        val back = devConf.ensureObject("back")
        val duo = devConf.ensureObject("duo")

        for (entry in channelEntries) {
            val existingItem = safeObject(existing, entry.type)
            val keyMode = existingItem?.stringValue("keyMode", "").orEmpty().trim().ifBlank {
                if (entry.type <= 1) "点动" else "自锁"
            }
            val item = JsonObject()
            item.addProperty("keyMode", keyMode)
            item.addProperty("name", entry.name)
            var offTime: Float? = if (keyMode == "自锁" || keyMode == "点动") {
                existingItem?.get("offtime")
                    ?.takeIf { !it.isJsonNull }
                    ?.let { runCatching { it.asFloat }.getOrNull() }
            } else {
                null
            }
            when (entry.type) {
                0 -> offTime = openVal0
                1 -> offTime = closeVal0
            }
            if (back.intValue("type", 0) == entry.type) {
                offTime = backOffTime
            }
            if (duo.intValue("type", 0) == entry.type) {
                offTime = duoOffTime
            }
            if (offTime != null) {
                item.addProperty("offtime", offTime)
            }
            lu.add(item)
        }
        return lu
    }

    /**
     * 对齐 lida saveConf 的 gjConf 构造规则。
     */
    private fun buildGjConf(bat: Float): JsonObject {
        if (bat <= 0f) {
            val gj = JsonObject()
            gj.addProperty("freq", 0)
            return gj
        }

        val gj = JsonObject()
        gj.addProperty("val", 0)
        val rap = JsonArray()
        rap.add("公众号")
        gj.add("rap", rap)
        gj.addProperty("freqUnit", "小时")
        gj.addProperty("gtstr", "大于")
        gj.addProperty("icon", "电量")
        gj.addProperty("freq", 4320)
        gj.addProperty("type", 0)
        gj.addProperty("gt", 0)
        gj.addProperty("ud", 2)
        gj.addProperty("silentime", 21600)
        gj.addProperty("bat", bat)
        var fix = "55"
        if (abs(bat - 12f) <= 2f) {
            fix = "66"
        }
        if (abs(bat - 5f) <= 2f) {
            fix = "35"
        }
        gj.addProperty("fix", fix)
        gj.addProperty("fat", 34)
        gj.addProperty("tel", "")
        return gj
    }

    /**
     * 对齐 lida saveConf：scnConf 只保留 lida 保存的设备字段，避免回传服务端私有字段。
     */
    private fun buildScnConf(
        qidong: JsonArray,
        stop: JsonArray,
        kong: JsonArray,
        openMod: Int,
        openVal0: Float,
        openVal1: Float,
        openSta: List<String>,
        closeMod: Int,
        closeVal0: Float,
        closeVal1: Float,
        closeSta: List<String>,
        backOffTime: Float,
        duoOffTime: Float,
        bat: Float,
        hodesec: Float,
        btnsOut: JsonObject,
        blelong: Boolean
    ): JsonObject {
        val scn = JsonObject()
        scn.add("qidongList", qidong)
        scn.add("stop", stop)
        scn.add("open", buildLockSection(openMod, openVal0, openVal1, openSta))
        scn.add("close", buildLockSection(closeMod, closeVal0, closeVal1, closeSta))
        scn.add("back", buildSpecialSection("back", backOffTime))
        scn.add("duo", buildSpecialSection("duo", duoOffTime))
        scn.add("kong", kong)
        scn.addProperty("bat", bat)
        scn.addProperty("hodesec", hodesec)
        scn.add("btns", btnsOut.deepCopy())
        scn.addProperty("blelong", blelong)
        return scn
    }

    private fun buildLockSection(mod: Int, val0: Float, val1: Float, sta: List<String>): JsonObject {
        val obj = JsonObject()
        obj.addProperty("mod", mod)
        obj.addProperty("val0", val0)
        obj.addProperty("val1", val1)
        obj.add("sta", buildNameArray(sta))
        return obj
    }

    private fun buildSpecialSection(section: String, offTime: Float): JsonObject {
        val source = devConf.ensureObject(section)
        val type = source.intValue("type", 0)
        val obj = JsonObject()
        obj.addProperty("name", source.stringValue("name", ""))
        obj.addProperty("type", type)
        val ud = source.get("ud")
        if (ud != null && !ud.isJsonNull) {
            obj.add("ud", ud.deepCopy())
        } else {
            obj.addProperty("ud", 1)
        }
        if (type > 0) {
            obj.addProperty("offtime", offTime)
        }
        return obj
    }

    private fun addFloatIfPresent(target: JsonObject, name: String, element: com.google.gson.JsonElement?) {
        if (element == null || element.isJsonNull) {
            return
        }
        val value = runCatching { element.asFloat }.getOrNull() ?: return
        target.addProperty(name, value)
    }

    private fun calculateHodesec(qidong: JsonArray): Float {
        var total = 0f
        for (element in qidong) {
            if (!element.isJsonObject) {
                continue
            }
            val item = element.asJsonObject
            val offTime = item.get("offtime")
            if (offTime != null && !offTime.isJsonNull) {
                total += offTime.asFloat
            }
            val delay = item.get("delay")
            if (delay != null && !delay.isJsonNull) {
                total += delay.asFloat
            }
        }
        return total
    }

    private fun showChannelNamesDialog() {
        if (channelEntries.isEmpty()) {
            return
        }

        val container = LinearLayout(this)
        container.orientation = LinearLayout.VERTICAL
        container.setPadding(dp(20), dp(8), dp(20), 0)

        val inputs = ArrayList<EditText>()
        for (entry in channelEntries) {
            val input = EditText(this)
            input.setText(entry.name)
            input.setTextSize(14f)
            input.setTextColor(0xFF0F172A.toInt())
            input.setSingleLine(true)
            container.addView(input)
            inputs.add(input)
        }

        val scroll = android.widget.ScrollView(this)
        scroll.addView(container)

        AlertDialog.Builder(this)
            .setTitle("通道命名")
            .setView(scroll)
            .setNegativeButton("取消", null)
            .setPositiveButton("保存设置") { _, _ -> saveChannelNames(inputs) }
            .show()
    }

    private fun saveChannelNames(inputs: List<EditText>) {
        val activeDevice = device ?: return
        val names = ArrayList<String>()
        for (index in channelEntries.indices) {
            val name = inputs.getOrNull(index)?.text?.toString()?.trim().orEmpty()
            if (name.isEmpty()) {
                toast("通道名称不能为空")
                return
            }
            names.add(name)
        }

        val existing = deviceConf?.arrayOrNull("lu")
        val lu = JsonArray()
        var lockCount = 0
        for (index in channelEntries.indices) {
            val entry = channelEntries[index]
            val source = safeObject(existing, entry.type)
            val keyMode = source?.stringValue("keyMode", "").orEmpty().trim().ifBlank {
                if (entry.type <= 1) "点动" else "自锁"
            }
            if (keyMode == "互锁") {
                lockCount++
            }
            val item = JsonObject()
            item.addProperty("name", names[index])
            item.addProperty("keyMode", keyMode)
            when (keyMode) {
                "智能点动" -> {
                    addFloatIfPresent(item, "delay", source?.get("delay"))
                    addFloatIfPresent(item, "interval", source?.get("interval"))
                    addFloatIfPresent(item, "ddcs", source?.get("ddcs"))
                }
                "互锁" -> {
                    val delaygj = deviceConf?.get("delaygj")
                    if (delaygj != null && !delaygj.isJsonNull) {
                        item.add("delaygj", delaygj.deepCopy())
                    }
                }
                else -> {
                    val offTime = source?.get("offtime")
                        ?.takeIf { !it.isJsonNull }
                        ?.let { runCatching { it.asFloat }.getOrNull() }
                    if (offTime != null && offTime >= 0f) {
                        item.addProperty("offtime", Math.round(offTime * 10f) / 10f)
                    } else {
                        item.addProperty("offtime", "")
                    }
                }
            }
            lu.add(item)
        }
        if (lockCount == 1) {
            toast("互锁模式必须设置两个以上")
            return
        }
        for (index in channelEntries.indices) {
            channelEntries[index].name = names[index]
        }

        // 对齐 lida saveDevConf("set")：conf 只提交 cat/name/jy/lu 等设备字段
        val conf = JsonObject()
        val cat = deviceConf?.get("cat")
            ?.takeIf { !it.isJsonNull }
            ?.let { runCatching { it.asString }.getOrNull() }
        conf.addProperty("cat", cat?.takeIf { it.isNotBlank() } ?: "0")
        val deviceName = etDeviceName.text.toString().trim()
            .ifBlank { activeDevice.devName?.trim().orEmpty() }
        conf.addProperty("name", deviceName)
        deviceConf?.get("jy")?.takeIf { !it.isJsonNull }?.let { conf.add("jy", it.deepCopy()) }
        conf.add("lu", lu)

        tvStatus.text = "正在保存通道名称…"
        btnSaveSettings.isEnabled = false

        ioExecutor.execute {
            try {
                val response = api.saveDevConf(
                    SaveDeviceConfigRequest(
                        null,
                        activeDevice.status ?: 1,
                        VendorConfig.SHOP_ID,
                        activeDevice.devId,
                        conf.toString()
                    )
                ).execute()
                val body = response.body()
                if (!response.isSuccessful || body == null || body.code != "200") {
                    val detail = body?.msg?.trim()?.takeIf { it.isNotEmpty() }
                        ?: ("HTTP " + response.code())
                    throw IllegalStateException(detail)
                }

                mainHandler.post {
                    val updated = deviceConf?.deepCopy() ?: JsonObject()
                    updated.add("lu", lu.deepCopy())
                    updated.addProperty("cat", cat?.takeIf { it.isNotBlank() } ?: "0")
                    updated.addProperty("name", deviceName)
                    deviceConf = updated
                    btnSaveSettings.isEnabled = true
                    tvStatus.text = ""
                    renderSpecialChannel("back", etBackChannel, etBackOfftime)
                    renderSpecialChannel("duo", etDuoChannel, etDuoOfftime)
                    setResult(RESULT_OK)
                    toast("保存成功！")
                }
            } catch (e: Exception) {
                val message = e.message ?: "未知错误"
                mainHandler.post {
                    btnSaveSettings.isEnabled = true
                    tvStatus.text = "保存失败：" + message
                    toast(message)
                }
            }
        }
    }

    private fun showGuide() {
        val articleId = when (device?.prodCode) {
            "4g_ble_t8" -> "2122884077651759108"
            "4g_ble_n6" -> "2122884077651759106"
            "4g_ble_n5" -> "2122884077651759105"
            "4g_ble_n3" -> "2122884077651759103"
            else -> "2122884077651759108"
        }

        tvStatus.text = "正在加载操作说明…"
        ioExecutor.execute {
            try {
                val response = api.showArticle(ArticleQuery(articleId)).execute()
                val body = response.body()
                val article = body?.data
                if (!response.isSuccessful || body?.code != "200" || article == null) {
                    throw IllegalStateException(body?.msg ?: "加载失败")
                }

                val title = article.title?.takeIf { it.isNotBlank() } ?: "操作说明"
                val content = HtmlCompat.fromHtml(
                    article.content.orEmpty(),
                    HtmlCompat.FROM_HTML_MODE_LEGACY
                )
                mainHandler.post {
                    tvStatus.text = ""
                    AlertDialog.Builder(this)
                        .setTitle(title)
                        .setMessage(content)
                        .setPositiveButton("确定", null)
                        .show()
                }
            } catch (e: Exception) {
                val message = e.message ?: "未知错误"
                mainHandler.post {
                    tvStatus.text = ""
                    toast("操作说明加载失败：" + message)
                }
            }
        }
    }

    private fun confirmRemote(reset: Boolean) {
        if (deviceStatus != 1) {
            toast("设备未在线！")
            return
        }

        val actionName = if (reset) "复位" else "重启"
        AlertDialog.Builder(this)
            .setTitle("确定执行" + actionName + "操作？")
            .setNegativeButton("取消", null)
            .setPositiveButton("确定") { _, _ -> performRemote(reset) }
            .show()
    }

    private fun performRemote(reset: Boolean) {
        publishSignal({ controller ->
            if (reset) {
                controller.resetDevice()
            } else {
                controller.reboot()
            }
        }) { error ->
            if (error == null) {
                toast("下发完成，请等待5-8秒")
            } else {
                toast(error)
            }
        }
    }

    private fun applyKeyPowerCut(enabled: Boolean) {
        tokenStore.saveLockPowerCutEnabled(enabled)
        publishSignal({ controller -> controller.setKeyPowerCut(enabled) }) { error ->
            if (error != null) {
                tokenStore.saveLockPowerCutEnabled(!enabled)
                suppressBleLong = true
                swBleLong.isChecked = !enabled
                suppressBleLong = false
                toast("关锁断电设置失败：" + error)
            }
        }
    }

    private fun publishSignal(action: (RelayController) -> Unit, onDone: (String?) -> Unit) {
        val activeDevice = device ?: return
        val topic = publishTopic?.trim().orEmpty()
        if (topic.isEmpty()) {
            onDone("设备主题缺失")
            return
        }

        val userCode = tokenStore.loadUser()?.code ?: ""
        ioExecutor.execute {
            var mqtt: MqttManager? = null
            try {
                val manager = MqttManager(
                    VendorConfig.MQTT_URL,
                    VendorConfig.MQTT_USERNAME,
                    VendorConfig.MQTT_PASSWORD
                )
                mqtt = manager
                manager.connect { _, _ -> }
                val runtime = RelayRuntime(
                    activeDevice.code,
                    activeDevice.version,
                    VendorConfig.DEFAULT_SID,
                    userCode,
                    topic,
                    mutableSetOf(),
                    mutableListOf(),
                    null
                )
                action(RelayController(manager, runtime, null))
                mainHandler.post { onDone(null) }
            } catch (e: Exception) {
                val message = e.message ?: "指令下发失败"
                mainHandler.post { onDone(message) }
            } finally {
                try {
                    mqtt?.disconnect()
                } catch (ignored: Exception) {
                }
            }
        }
    }

    private fun normalizeScnConf(source: JsonObject?): JsonObject {
        val root = source?.deepCopy() ?: JsonObject()
        if (root.arrayOrNull("qidongList") == null) {
            root.add("qidongList", JsonArray())
        }
        if (root.arrayOrNull("stop") == null) {
            root.add("stop", JsonArray())
        }
        if (root.arrayOrNull("kong") == null) {
            root.add("kong", JsonArray())
        }
        mergeObjectDefaults(root, "open", defaultLock())
        mergeObjectDefaults(root, "close", defaultLock())
        mergeObjectDefaults(root, "back", defaultSpecial())
        mergeObjectDefaults(root, "duo", defaultSpecial())
        if (!root.has("bat")) {
            root.addProperty("bat", 12)
        }
        if (!root.has("blelong")) {
            root.addProperty("blelong", true)
        }
        return root
    }

    private fun mergeObjectDefaults(root: JsonObject, name: String, defaults: JsonObject) {
        val target = root.ensureObject(name)
        for (entry in defaults.entrySet()) {
            if (!target.has(entry.key)) {
                target.add(entry.key, entry.value)
            }
        }
    }

    private fun defaultLock(): JsonObject {
        val lock = JsonObject()
        lock.addProperty("mod", 0)
        lock.addProperty("val0", 0.8f)
        lock.addProperty("val1", 3f)
        lock.add("sta", JsonArray())
        return lock
    }

    private fun defaultSpecial(): JsonObject {
        val item = JsonObject()
        item.addProperty("name", "")
        item.addProperty("type", 0)
        item.addProperty("ud", 1)
        item.addProperty("offtime", 0.5f)
        return item
    }

    private fun mergeBtns(existing: JsonObject?): JsonObject {
        val merged = existing?.deepCopy() ?: JsonObject()
        merged.ensureObject("qidong", "启动")
        merged.ensureObject("xihuo", "熄火")
        merged.ensureObject("open", "解锁")
        merged.ensureObject("close", "关锁")
        merged.ensureObject("back", "后背箱")
        merged.ensureObject("duo", "多功能")
        merged.ensureObject("kong", "空调")
        return merged
    }

    private fun buttonName(key: String, fallback: String): String {
        val value = btns.objectOrNull(key)?.stringValue("name", "")?.trim().orEmpty()
        return if (value.isEmpty()) fallback else value
    }

    private fun buildNameArray(names: List<String>): JsonArray {
        val array = JsonArray()
        for (name in names) {
            array.add(name)
        }
        return array
    }

    private fun formatNumber(value: Float): String {
        return if (value % 1f == 0f) value.toInt().toString() else value.toString()
    }

    private fun parseObject(json: String?): JsonObject? {
        if (json.isNullOrBlank()) {
            return null
        }
        return try {
            JsonParser.parseString(json).takeIf { it.isJsonObject }?.asJsonObject
        } catch (ignored: Exception) {
            null
        }
    }

    private fun safeObject(array: JsonArray?, index: Int): JsonObject? {
        if (array == null || index < 0 || index >= array.size()) {
            return null
        }
        val element = array.get(index)
        return if (element.isJsonObject) element.asJsonObject else null
    }

    private fun JsonObject.ensureObject(name: String): JsonObject {
        val existing = get(name)
        if (existing != null && existing.isJsonObject) {
            return existing.asJsonObject
        }
        val created = JsonObject()
        add(name, created)
        return created
    }

    private fun JsonObject.ensureObject(name: String, defaultName: String): JsonObject {
        val obj = ensureObject(name)
        if (!obj.has("name") || obj.get("name").isJsonNull) {
            obj.addProperty("name", defaultName)
        }
        if (!obj.has("show")) {
            obj.addProperty("show", 1)
        }
        return obj
    }

    private fun JsonObject.objectOrNull(name: String): JsonObject? {
        val element = get(name) ?: return null
        return if (element.isJsonObject) element.asJsonObject else null
    }

    private fun JsonObject.arrayOrNull(name: String): JsonArray? {
        val element = get(name) ?: return null
        return if (element.isJsonArray) element.asJsonArray else null
    }

    private fun JsonObject.ensureArray(name: String): JsonArray {
        val existing = get(name)
        if (existing != null && existing.isJsonArray) {
            return existing.asJsonArray
        }
        val created = JsonArray()
        add(name, created)
        return created
    }

    private fun JsonObject.stringValue(name: String, fallback: String): String {
        val element = get(name) ?: return fallback
        if (element.isJsonNull) {
            return fallback
        }
        return try {
            element.asString
        } catch (ignored: Exception) {
            fallback
        }
    }

    private fun JsonObject.floatValue(name: String, fallback: Float): Float {
        val element = get(name) ?: return fallback
        if (element.isJsonNull) {
            return fallback
        }
        return try {
            element.asFloat
        } catch (ignored: Exception) {
            fallback
        }
    }

    private fun JsonObject.intValue(name: String, fallback: Int): Int {
        val element = get(name) ?: return fallback
        if (element.isJsonNull) {
            return fallback
        }
        return try {
            element.asInt
        } catch (ignored: Exception) {
            fallback
        }
    }

    private fun JsonObject.booleanValue(name: String, fallback: Boolean): Boolean {
        val element = get(name) ?: return fallback
        if (element.isJsonNull) {
            return fallback
        }
        return try {
            element.asBoolean
        } catch (ignored: Exception) {
            fallback
        }
    }

    private fun JsonObject.arrayContainsName(name: String, value: String): Boolean {
        val element = get(name) ?: return false
        if (!element.isJsonArray) {
            return false
        }
        for (item in element.asJsonArray) {
            if (item.isJsonPrimitive && item.asString == value) {
                return true
            }
        }
        return false
    }

    private fun dp(value: Int): Int {
        return Math.round(value * resources.displayMetrics.density)
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }

    private class ActionRow(
        val item: JsonObject,
        val nameInput: EditText,
        val delayInput: EditText,
        val offTimeInput: EditText,
        val guanCheck: CheckBox
    )

    private class ChannelEntry(val type: Int, var name: String)

    companion object {
        const val EXTRA_DEVICE_ID = "extra_device_id"
        @JvmStatic
        fun createIntent(context: Context, deviceId: String): Intent {
            return Intent(context, RelaySettingsActivity::class.java)
                .putExtra(EXTRA_DEVICE_ID, deviceId)
        }
    }
}
