const conf = require('../../utils/config');
const api = require('../../utils/api');
const lic = require('../../utils/license');
const proto = require('../../utils/protocol');
const sceneUtil = require('../../utils/scene');
const { MiniMqtt } = require('../../utils/mqtt');

const CONSENT_KEY = 'fgc_consent_v1';
const START_COOLDOWN_MS = 3 * 60 * 1000;

function formatLicenseInput(value) {
  const raw = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw;
}

function channelIcon(channel) {
  const name = String(channel && channel.name || '');
  if (channel && channel.type === 0) return conf.ICONS.unlock;
  if (channel && channel.type === 1) return conf.ICONS.lock;
  if (name.indexOf('窗') >= 0) return conf.ICONS.window;
  if (name.indexOf('尾箱') >= 0 || name.indexOf('后备箱') >= 0) return conf.ICONS.trunk;
  if (name.indexOf('空调') >= 0) return conf.ICONS.aircon;
  if (name.indexOf('洗车') >= 0) return conf.ICONS.wash;
  if (name.indexOf('多功能') >= 0) return conf.ICONS.multi;
  if (name.indexOf('通电') >= 0 || name.indexOf('点火') >= 0 || name.indexOf('电源') >= 0) return conf.ICONS.power;
  return conf.ICONS.multi;
}


const CAR_OUT_W = 1000;
const CAR_OUT_H = 542;
const CAR_ALPHA_THRESHOLD = 64;

function isCancelError(err) {
  const text = String((err && (err.errMsg || err.message)) || '');
  return text.indexOf('cancel') >= 0 || text.indexOf('取消') >= 0;
}

function scanCarAlpha(imageData, width, height) {
  const data = imageData && imageData.data;
  if (!data || data.length < width * height * 4) return null;
  const threshold = CAR_ALPHA_THRESHOLD;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  let transparent = 0;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      const alpha = data[row + x * 4 + 3];
      if (alpha < 16) transparent++;
      if (alpha > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return {
    x0, y0, x1, y1,
    transparentRatio: transparent / (width * height)
  };
}

function nextCarName(cars) {
  const names = (cars || []).map((car) => car && car.name);
  let index = 1;
  while (names.indexOf('我的车模 ' + index) >= 0) index++;
  return '我的车模 ' + index;
}

Page({
  data: {
    statusBarHeight: 20,
    licensed: false,
    trialActive: false,
    showLicense: false,
    licenseInput: '',
    licenseError: '',
    licenseDesc: '首次使用需要输入授权码激活本机，也可输入体验码试用 12 小时（每个账号限用一次）',
    licenseSubmitting: false,
    licenseRetryVisible: false,
    showConsent: false,
    consentChecked: false,
    showLogin: false,
    phone: '',
    password: '',
    loginAgreeChecked: false,
    loginLoading: false,
    loginError: '',
    loading: false,
    loadingText: '',
    deviceSelected: false,
    deviceName: '',
    online: false,
    mqttConnected: false,
    voltageText: '-',
    signalBars: 0,
    signalDesc: '信号未知',
    lockText: '未知',
    powerText: '未知',
    centerLabel: '启动',
    centerSub: 'START',
    centerActive: false,
    centerRunning: false,
    startCooldown: false,
    carId: conf.PLACEHOLDER_CAR.id,
    carSrc: conf.PLACEHOLDER_CAR.file,
    carName: conf.PLACEHOLDER_CAR.name,
    carTip: '点击上传你的专属车模',
    carModels: [],
    isPlaceholderCar: true,
    hasCustomCar: false,
    uploadingCar: false,
    showCarPicker: false,
    tiles: [],
    customTiles: [],
    allTiles: [],
    startLabel: '启动',
    stopLabel: '熄火',
    refreshing: false,
    showDevicePicker: false,
    deviceLoading: false,
    devicePickerError: '',
    devices: [],
    chooserVisible: false,
    chooserTitle: '',
    chooserOptions: [],
    channelChooserVisible: false,
    lockPowerCut: true
  },

  onLoad() {
    const info = wx.getSystemInfoSync();
    this.bindings = {};
    this.functionNames = {};
    this.logs = [];
    this.editingSlot = null;
    this.timerSnapshot = null;
    this.pendingConfigSync = false;
    this.lastLongPressAt = 0;
    this.lastCarLongPressAt = 0;
    this._cars = [];
    this.uploadingCar = false;
    this.setData({ statusBarHeight: info.statusBarHeight || 20 });
    this.loadCarGarage();
    const consented = api.storageGet(CONSENT_KEY, '') === '1';
    if (!consented) {
      this.setData({ showConsent: true, consentChecked: false });
      return;
    }
    this.checkLicense();
  },

  onShow() {
    if (this.data.showConsent) return;
    if (!this.data.licensed) {
      if (!this._licenseChecking && !this._licenseExpired) {
        this.checkLicense();
      }
      return;
    }
    if (this.data.trialActive && this.trialDeadline && Date.now() >= this.trialDeadline) {
      this.expireTrial();
      return;
    }
    if (this.runtime && this.mqtt) {
      try {
        this.mqtt.start();
      } catch (ignored) {
      }
      if (api.storageGet('fgc_settings_dirty', '') === '1') {
        api.storageSet('fgc_settings_dirty', null);
        this.pendingConfigSync = true;
        this.loadDevice(this.deviceId);
      } else {
        this.refreshView();
      }
    }
  },

  onUnload() {
    this.clearTrialTimer();
    this.clearStartCooldown();
    this.teardown();
  },

  teardown() {
    if (this.timerSnapshot) {
      clearTimeout(this.timerSnapshot);
      this.timerSnapshot = null;
    }
    this.clearStartCooldown();
    if (this.mqtt) {
      try {
        this.mqtt.disconnect();
      } catch (ignored) {
      }
    }
    this.mqtt = null;
    this.controller = null;
    this.runtime = null;
    this.scnRoot = null;
    this.functionNames = {};
    this.setData({ mqttConnected: false });
  },

  log(message) {
    const time = new Date();
    const stamp = [time.getHours(), time.getMinutes(), time.getSeconds()]
      .map((v) => String(v).padStart(2, '0')).join(':');
    this.logs.push('[' + stamp + '] ' + message);
    if (this.logs.length > 250) this.logs = this.logs.slice(-200);
    api.storageSet('fgc_logs', this.logs.slice(-150));
  },

  toast(title) {
    wx.showToast({ title: String(title), icon: 'none', duration: 1800 });
  },

  // ---------- 协议与隐私 ----------
  openAgreement() {
    wx.navigateTo({ url: '/pages/legal/legal?type=agreement' });
  },

  openPrivacy() {
    wx.navigateTo({ url: '/pages/legal/legal?type=privacy' });
  },

  onConsentCheckChange(e) {
    const values = (e && e.detail && e.detail.value) || [];
    this.setData({ consentChecked: values.indexOf('agree') >= 0 });
  },

  onAgreeConsent() {
    if (!this.data.consentChecked) {
      this.toast('请先阅读并勾选同意《用户服务协议》和《隐私政策》');
      return;
    }
    api.storageSet(CONSENT_KEY, '1');
    this.setData({ showConsent: false, consentChecked: false });
    this.checkLicense();
  },

  onDisagreeConsent() {
    this.toast('需同意《用户服务协议》和《隐私政策》后才能使用');
  },

  // ---------- 授权 ----------
  checkLicense() {
    if (this._licenseChecking) return;
    if (lic.init()) {
      this.setData({ licensed: true, showLicense: false, licenseRetryVisible: false });
      this.bootstrap();
      return;
    }
    this._licenseChecking = true;
    this._licenseExpired = false;
    lic.getStatus().then((status) => {
      this._licenseChecking = false;
      if (status && status.licensed) {
        this.enterApp(false, 0);
        return;
      }
      if (status && status.trialActive) {
        this.enterApp(true, Number(status.remainingSeconds) || 0);
        return;
      }
      this._licenseExpired = true;
      this.showLicenseModal('12小时试用已结束，请输入授权码激活；如体验码未使用过，可输入体验码再试用12小时');
    }).catch((err) => {
      this._licenseChecking = false;
      this.showLicenseModal(
        '正在验证授权状态，请检查网络后重试',
        (err && err.message) || '网络异常，请稍后重试'
      );
      this.setData({ licenseRetryVisible: true });
    });
  },

  enterApp(trial, remainingSeconds) {
    this._licenseExpired = false;
    this.setData({
      licensed: true,
      showLicense: false,
      licenseRetryVisible: false,
      licenseError: '',
      licenseInput: '',
      trialActive: !!trial
    });
    if (trial) this.scheduleTrialExpiry(remainingSeconds);
    else {
      this.trialDeadline = 0;
      this.clearTrialTimer();
    }
    this.bootstrap();
  },

  showLicenseModal(desc, error) {
    this.clearTrialTimer();
    this.trialDeadline = 0;
    this.setData({
      licensed: false,
      trialActive: false,
      showLicense: true,
      licenseDesc: desc || '首次使用需要输入授权码激活本机，也可输入体验码试用 12 小时（每个账号限用一次）',
      licenseError: error || '',
      licenseRetryVisible: false
    });
  },

  scheduleTrialExpiry(remainingSeconds) {
    this.clearTrialTimer();
    const ms = Math.max(0, Number(remainingSeconds) || 0) * 1000;
    this.trialDeadline = Date.now() + ms;
    this.trialTimer = setTimeout(() => {
      this.trialTimer = null;
      this.expireTrial();
    }, ms + 300);
  },

  clearTrialTimer() {
    if (this.trialTimer) {
      clearTimeout(this.trialTimer);
      this.trialTimer = null;
    }
  },

  expireTrial() {
    this._licenseExpired = true;
    this.clearTrialTimer();
    this.teardown();
    this.showLicenseModal('12小时试用已结束，请输入授权码激活；如体验码未使用过，可输入体验码再试用12小时');
  },

  onLicenseRetry() {
    this.setData({ licenseError: '', licenseRetryVisible: false });
    this.checkLicense();
  },

  onLicenseInput(e) {
    const value = formatLicenseInput(e.detail.value);
    this.setData({ licenseInput: value, licenseError: '' });
    return value;
  },

  onLicenseSubmit() {
    if (this.data.licenseSubmitting) return;
    this.setData({ licenseSubmitting: true, licenseError: '' });
    lic.activate(this.data.licenseInput).then((result) => {
      if (!result || !result.ok) {
        this.setData({
          licenseSubmitting: false,
          licenseError: (result && result.error) || '授权失败'
        });
        return;
      }
      this.setData({ licenseSubmitting: false });
      if (result.trial) {
        this.enterApp(true, Number(result.remainingSeconds) || 12 * 3600);
      } else {
        this.enterApp(false, 0);
      }
    });
  },

  // ---------- 登录与设备 ----------
  bootstrap() {
    const session = api.loadSession();
    if (!session) {
      const phone = api.storageGet(conf.STORAGE.phone, '');
      this.setData({ showLogin: true, phone: phone || '', password: '', loginAgreeChecked: false, loginError: '' });
      return;
    }
    this.userCode = session.user && session.user.code != null ? String(session.user.code) : '';
    const savedId = String(api.storageGet(conf.STORAGE.deviceId, '') || '').trim();
    if (savedId) {
      this.setData({ showLogin: false });
      this.loadDevice(savedId);
    } else {
      this.setData({ showLogin: false });
      this.openDevicePicker(true);
    }
  },

  onPhoneInput(e) {
    this.setData({ phone: e.detail.value, loginError: '' });
  },

  onPasswordInput(e) {
    this.setData({ password: e.detail.value, loginError: '' });
  },

  onLoginAgreeChange(e) {
    const values = (e && e.detail && e.detail.value) || [];
    this.setData({ loginAgreeChecked: values.indexOf('agree') >= 0, loginError: '' });
  },

  onLoginSubmit() {
    if (this.data.loginLoading) return;
    if (api.storageGet(CONSENT_KEY, '') !== '1') {
      this.setData({ showLogin: false, showConsent: true, consentChecked: false });
      return;
    }
    if (!this.data.loginAgreeChecked) {
      this.setData({ loginError: '请先阅读并勾选同意《用户服务协议》和《隐私政策》' });
      return;
    }
    const phone = this.data.phone.trim();
    const password = this.data.password;
    if (!phone || !password) {
      this.setData({ loginError: '请输入账号和密码' });
      return;
    }
    this.setData({ loginLoading: true, loginError: '' });
    api.login(phone, password).then((session) => {
      this.userCode = session.user && session.user.code != null ? String(session.user.code) : '';
      this.setData({ loginLoading: false, password: '', showLogin: false });
      const savedId = String(api.storageGet(conf.STORAGE.deviceId, '') || '').trim();
      if (savedId) this.loadDevice(savedId);
      else this.openDevicePicker(true);
    }).catch((err) => {
      this.setData({ loginLoading: false, loginError: (err && err.message) || '登录失败' });
    });
  },

  openDevicePicker(autoSelect) {
    this.setData({
      showDevicePicker: true,
      deviceLoading: true,
      devicePickerError: '',
      devices: []
    });
    api.fetchDeviceList().then((list) => {
      const devices = list.map((item) => {
        const id = String(item.devId || item.id || '').trim();
        const online = Number(item.status) === 1;
        return {
          devId: id,
          devName: String(item.devName || item.code || id || '设备'),
          status: online ? 1 : 0,
          statusText: online ? '在线' : '离线'
        };
      }).filter((item) => item.devId);
      this.setData({ deviceLoading: false, devices });
      if (autoSelect && devices.length === 1) {
        this.loadDevice(devices[0].devId);
      }
    }).catch((err) => {
      this.setData({ deviceLoading: false, devicePickerError: (err && err.message) || '获取设备列表失败' });
    });
  },

  closeDevicePicker() {
    this.setData({ showDevicePicker: false });
  },

  onPickDevice(e) {
    const id = String(e.currentTarget.dataset.id || '');
    if (!id) return;
    this.setData({ showDevicePicker: false });
    this.loadDevice(id);
  },

  loadDevice(devId) {
    if (!this.data.licensed) return Promise.resolve();
    const id = String(devId || '').trim();
    if (!id) {
      this.toast('请先选择设备');
      return Promise.resolve();
    }
    api.storageSet(conf.STORAGE.deviceId, id);
    this.teardown();
    this.deviceId = id;
    this.setData({
      loading: true,
      loadingText: '正在加载设备…',
      showDevicePicker: false,
      showCarPicker: false,
      chooserVisible: false,
      channelChooserVisible: false
    });
    return api.queryDeviceConfig(id).then((device) => {
      if (!device) throw new Error('查询设备失败');
      if (device.status == null) {
        return api.fetchDeviceList().then((list) => {
          const found = list.find((item) => String(item.devId || '').trim() === id);
          if (found) {
            device.status = found.status;
            if (!device.devName && found.devName) device.devName = found.devName;
          }
          return device;
        }).catch(() => device);
      }
      return device;
    }).then((device) => {
      this.device = device;
      const numberStatus = device.status == null ? null : Number(device.status);
      this.currentDeviceStatus = numberStatus;
      let deviceName = String(device.devName || '').trim();
      if (numberStatus !== 1) {
        this.runtime = null;
        this.controller = null;
        this.scnRoot = null;
        this.setData({
          loading: false,
          deviceSelected: true,
          online: false,
          mqttConnected: false,
          deviceName: deviceName || ('设备 ' + id),
          voltageText: '-',
          signalBars: 0,
          signalDesc: '信号未知',
          lockText: '未知',
          powerText: '未知',
          centerLabel: '启动',
          centerSub: 'START',
          centerActive: false,
          tiles: [],
          customTiles: [],
          allTiles: [],
          startLabel: '启动',
          stopLabel: '熄火'
        });
        this.toast('设备不在线');
        return;
      }
      const session = api.getSession();
      const userCode = session && session.user && session.user.code != null ? String(session.user.code) : '';
      this.userCode = userCode;
      const runtime = proto.buildRuntime(device, userCode, conf.DEFAULT_SID);
      this.runtime = runtime;
      this.deviceId = id;
      const savedPower = api.storageGet(conf.STORAGE.vehiclePower(id), '');
      runtime.keyPowerState = savedPower === '1' ? 1 : (savedPower === '0' ? 0 : null);
      this.loadPrefs(id);
      return api.loadScnConf(id).then((data) => {
        const root = data && data.scnConf ? proto.parseJsonObject(data.scnConf) : null;
        this.scnRoot = root;
        const devInfo = data && data.dev ? data.dev : null;
        if (devInfo) {
          if (devInfo.devName) deviceName = String(devInfo.devName).trim();
          if (devInfo.code && !runtime.deviceCode) runtime.deviceCode = String(devInfo.code).trim();
        }
        if (data && data.tps) proto.mergeTpsTopics(runtime, data.tps, runtime.deviceCode);
        this.parseFunctionNames(root);
      }).catch((err) => {
        this.log('加载场景配置失败：' + ((err && err.message) || err));
      }).then(() => {
        if (this.runtime !== runtime) return;
        this.deviceName = deviceName || String(device.devName || device.code || ('设备 ' + id)).trim();
        this.setData({
          loading: false,
          deviceSelected: true,
          online: true,
          deviceName: this.deviceName
        });
        this.refreshView();
        this.log('发布主题：' + runtime.publishTopic);
        this.log('订阅主题：' + Array.from(runtime.subscribeTopics).join(', '));
        this.log('设备在线，开始连接 MQTT');
        this.connectMqtt();
      });
    }).catch((err) => {
      this.setData({ loading: false });
      const message = (err && err.message) || '加载设备失败';
      this.log('加载设备失败：' + message);
      this.toast(message);
    });
  },

  loadPrefs(devId) {
    this.bindings = {};
    const raw = api.storageGet(conf.STORAGE.bindings(devId), '');
    if (raw) {
      try {
        const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (obj && typeof obj === 'object') {
          Object.keys(obj).forEach((key) => {
            const slot = Number(key);
            const value = Number(obj[key]);
            if (Number.isFinite(slot) && Number.isFinite(value)) this.bindings[slot] = value;
          });
        }
      } catch (ignored) {
      }
    }
    this.centerActive = api.storageGet(conf.STORAGE.centerActive(devId), '0') === '1';
    const lpc = api.storageGet(conf.STORAGE.lockPowerCut(devId), '');
    this.lockPowerCutOverride = lpc === '' || lpc === null ? null : (lpc === '1' || lpc === 'true');
  },

  saveBindings() {
    if (!this.deviceId) return;
    api.storageSet(conf.STORAGE.bindings(this.deviceId), JSON.stringify(this.bindings));
  },

  parseFunctionNames(root) {
    this.functionNames = {};
    if (!root || !root.btns || typeof root.btns !== 'object') return;
    const btns = root.btns;
    conf.FUNCTION_NAME_KEYS.forEach((key) => {
      const entry = btns[key];
      if (!entry || typeof entry !== 'object' || entry.name == null) return;
      const name = String(entry.name).trim();
      if (name) this.functionNames[key] = name;
    });
  },

  // ---------- MQTT ----------
  connectMqtt() {
    if (!this.runtime) return;
    const mqttSession = new MiniMqtt(
      conf.MQTT_URL,
      conf.MQTT_USERNAME,
      conf.MQTT_PASSWORD,
      (msg) => this.log(msg)
    );
    this.mqtt = mqttSession;
    mqttSession.setTopics(this.runtime.subscribeTopics);
    const controller = new proto.RelayController(
      (topic, payload) => mqttSession.publish(topic, payload),
      this.runtime,
      (msg) => this.log(msg),
      (runtime) => this.runtime === runtime && this.mqtt === mqttSession
    );
    this.controller = controller;
    mqttSession.onMessage = (topic, payload) => this.handleIncoming(topic, payload);
    mqttSession.onConnected = (reconnect) => {
      if (this.mqtt !== mqttSession || this.controller !== controller) return;
      this.setData({ mqttConnected: true, online: true });
      try {
        if (reconnect) controller.queryStatus();
        else controller.initAfterSubscribe();
      } catch (err) {
        this.log('MQTT 同步状态失败：' + ((err && err.message) || err));
      }
      if (this.pendingConfigSync) {
        this.pendingConfigSync = false;
        try {
          controller.applyDeviceConfig(runtime.powerFailureMemory, runtime.rememberMomentaryState);
          setTimeout(() => {
            if (this.runtime !== runtime || this.controller !== controller) return;
            try {
              controller.applyChannelOffTime(runtime.channels);
              this.log('已下发按钮设置');
            } catch (ignored) {
            }
          }, 300);
        } catch (ignored) {
        }
      }
    };
    mqttSession.onLost = () => {
      if (this.mqtt === mqttSession) {
        this.setData({ mqttConnected: false });
        this.log('MQTT 断开，等待自动重连');
      }
    };
    mqttSession.start();
  },

  handleIncoming(topic, payload) {
    const runtime = this.runtime;
    if (!runtime) return;
    const push = proto.parsePushRaw(runtime, payload);
    if (!push) return;
    const onlineChanged = proto.applyOnlineState(runtime, push);
    const stateChanged = proto.applyIncomingPayload(runtime, push);
    if (onlineChanged || stateChanged) {
      this.refreshView();
    }
    if (proto.isStatusFeedbackPush(push)) {
      this.scheduleSnapshot();
    }
  },

  scheduleSnapshot() {
    if (this.timerSnapshot) clearTimeout(this.timerSnapshot);
    this.timerSnapshot = setTimeout(() => {
      this.timerSnapshot = null;
      if (this.controller && this.runtime) {
        try {
          this.controller.requestSwitchSnapshot();
        } catch (ignored) {
        }
      }
    }, 350);
  },

  // ---------- UI 状态 ----------
  functionName(key, fallback) {
    return this.functionNames && this.functionNames[key] ? this.functionNames[key] : fallback;
  },

  functionTitle(value) {
    if (value === conf.WINDOW_UP) return this.functionName('close2', '升窗');
    if (value === conf.WINDOW_DOWN) return this.functionName('open2', '降窗');
    if (value === conf.FLOW_START) return this.functionName('qidong', '启动');
    if (value === conf.FLOW_STOP) return this.functionName('xihuo', '熄火');
    if (value === conf.FUNCTION_UNLOCK) return this.functionName('open', '开锁');
    if (value === conf.FUNCTION_LOCK) return this.functionName('close', '关锁');
    if (value === conf.FUNCTION_TRUNK) return this.functionName('back', '后备箱');
    if (value === conf.FUNCTION_MULTI) return this.functionName('duo', '多功能');
    if (value === conf.FUNCTION_AIRCON) return this.functionName('kong', '空调');
    if (value === conf.FUNCTION_WASH) return this.functionName('xiche', '洗车模式');
    return '通道' + (value + 1);
  },

  channelAt(type) {
    const channels = this.runtime ? this.runtime.channels : null;
    if (!channels || type < 0 || type >= channels.length) return null;
    return channels[type];
  },

  descriptorLock(unlock) {
    const title = this.functionTitle(unlock ? conf.FUNCTION_UNLOCK : conf.FUNCTION_LOCK);
    const unlockChannel = this.channelAt(0);
    const lockChannel = this.channelAt(1);
    const active = unlock ? !!(unlockChannel && unlockChannel.sta === 1) : !!(lockChannel && lockChannel.sta === 1);
    return {
      kind: 'lock', unlock, label: title, sub: unlock ? 'UNLOCK' : 'LOCK',
      icon: unlock ? conf.ICONS.unlock : conf.ICONS.lock, active
    };
  },

  descriptorWindow(up) {
    return {
      kind: 'window', up,
      label: this.functionTitle(up ? conf.WINDOW_UP : conf.WINDOW_DOWN),
      sub: up ? 'UP' : 'DOWN', icon: up ? conf.ICONS.window : conf.ICONS.windowDown, active: false
    };
  },

  descriptorFlow(start) {
    return {
      kind: 'flow', start,
      label: this.functionTitle(start ? conf.FLOW_START : conf.FLOW_STOP),
      sub: start ? 'START' : 'STOP', icon: conf.ICONS.power, active: false
    };
  },

  descriptorWash() {
    return {
      kind: 'wash',
      label: this.functionTitle(conf.FUNCTION_WASH),
      sub: this.runtime && this.runtime.washActive === true ? '运行中' : 'WASH',
      icon: conf.ICONS.wash,
      active: !!(this.runtime && this.runtime.washActive === true)
    };
  },

  descriptorChannel(channel) {
    if (!channel) return null;
    return {
      kind: 'channel', channelType: channel.type,
      label: channel.name || ('通道' + (channel.type + 1)),
      sub: channel.mode === 'MOMENTARY' ? '点动' : (channel.mode === 'INTERLOCK' ? '互锁' : '自锁'),
      icon: channelIcon(channel), active: channel.sta === 1
    };
  },

  resolveFunctionChannel(binding) {
    if (binding === conf.FUNCTION_TRUNK) return proto.resolveChannelByActionSimple(this.runtime, 'trunk', 3);
    if (binding === conf.FUNCTION_MULTI) return proto.resolveChannelByActionSimple(this.runtime, 'mult', -1);
    if (binding === conf.FUNCTION_AIRCON) return proto.resolveChannelByActionSimple(this.runtime, 'aircon', 6);
    return null;
  },

  descriptorForBinding(binding) {
    if (binding === conf.WINDOW_UP) return this.descriptorWindow(true);
    if (binding === conf.WINDOW_DOWN) return this.descriptorWindow(false);
    if (binding === conf.FLOW_START) return this.descriptorFlow(true);
    if (binding === conf.FLOW_STOP) return this.descriptorFlow(false);
    if (binding === conf.FUNCTION_WASH) return this.descriptorWash();
    if (binding === conf.FUNCTION_UNLOCK) return this.descriptorLock(true);
    if (binding === conf.FUNCTION_LOCK) return this.descriptorLock(false);
    if (binding >= conf.FUNCTION_UNLOCK) {
      const channel = this.resolveFunctionChannel(binding);
      return channel ? this.descriptorChannel(channel) : {
        kind: 'unbound', label: this.functionTitle(binding), sub: '未配置', icon: conf.ICONS.multi, active: false
      };
    }
    if (binding < conf.WINDOW_UP) {
      const channel = this.channelAt(binding);
      return channel ? this.descriptorChannel(channel) : {
        kind: 'unbound', label: '通道' + (binding + 1), sub: '未配置', icon: conf.ICONS.multi, active: false
      };
    }
    return { kind: 'unbound', label: '未配置', sub: '', icon: conf.ICONS.multi, active: false };
  },

  buildSlot(slot, fallbackProvider) {
    const hasBinding = Object.prototype.hasOwnProperty.call(this.bindings, slot);
    let descriptor;
    if (hasBinding) {
      descriptor = this.descriptorForBinding(this.bindings[slot]);
    } else {
      descriptor = fallbackProvider();
    }
    return Object.assign({ slot }, descriptor);
  },

  refreshView() {
    const runtime = this.runtime;
    if (!runtime) {
      this.setData({ tiles: [], customTiles: [], allTiles: [] });
      return;
    }
    const occupied = new Set();
    const unlockChannel = proto.resolveChannelByAction(runtime.channels, occupied, 'unlock', 0);
    const lockChannel = proto.resolveChannelByAction(runtime.channels, occupied, 'lock', 1);
    const windowChannel = proto.resolveChannelByAction(runtime.channels, occupied, 'window', 2);
    const trunkChannel = proto.resolveChannelByAction(runtime.channels, occupied, 'trunk', 3);

    const tile0 = this.buildSlot(0, () => this.descriptorLock(true));
    const tile1 = this.buildSlot(1, () => this.descriptorLock(false));
    const tile2 = this.buildSlot(2, () => this.descriptorWindow(true));
    const tile3 = this.buildSlot(3, () => {
      if (trunkChannel) return this.descriptorChannel(trunkChannel);
      if (windowChannel) return this.descriptorChannel(windowChannel);
      return { kind: 'unbound', label: '通道4', sub: '', icon: conf.ICONS.multi, active: false };
    });
    const tile6 = this.buildSlot(6, () => ({
      kind: 'unbound', label: '长按选择功能', sub: '自定义', icon: conf.ICONS.multi, active: false
    }));
    const tile7 = this.buildSlot(conf.WASH_BINDING_SLOT, () => this.descriptorWash());

    const ch0 = runtime.channels[0];
    const ch1 = runtime.channels[1];
    let lockText = '未知';
    if (ch0 && ch0.sta === 1) lockText = '已解锁';
    else if (ch1 && ch1.sta === 1) lockText = '已锁车';
    else if (this.centerActive) lockText = '已解锁';

    let powerText = '未知';
    if (runtime.keyPowerState === 1) powerText = '已通电';
    else if (runtime.keyPowerState === 0) powerText = '未通电';
    if (runtime.keyPowerState === 0 || runtime.keyPowerState === 1) {
      api.storageSet(conf.STORAGE.vehiclePower(this.deviceId), runtime.keyPowerState === 1 ? '1' : '0');
    }

    let signalBars = 0;
    if (runtime.rssiPercent != null) {
      const p = runtime.rssiPercent;
      signalBars = p <= 40 ? 1 : (p <= 55 ? 2 : (p <= 80 ? 3 : 4));
    }
    const signalDesc = runtime.rssiValue == null ? '信号未知' : ('信号 ' + runtime.rssiValue + '，' + runtime.rssiPercent + '%');

    const online = runtime.onlineState === 0 ? false : (runtime.onlineState === 1 ? true : this.currentDeviceStatus === 1);
    const centerActive = typeof this.centerActive === 'boolean' ? this.centerActive : false;
    const lockPowerCut = this.lockPowerCutOverride !== null
      ? this.lockPowerCutOverride
      : proto.isLockPowerCutEnabled(this.scnRoot);

    this.setData({
      online,
      voltageText: runtime.voltageText || '-',
      signalBars,
      signalDesc,
      lockText,
      powerText,
      centerLabel: this.functionTitle(centerActive ? conf.FLOW_STOP : conf.FLOW_START),
      centerSub: centerActive ? 'STOP' : 'START',
      centerActive,
      tiles: [
        Object.assign({ key: 't0' }, tile0),
        Object.assign({ key: 't1' }, tile1),
        Object.assign({ key: 't2' }, tile2),
        Object.assign({ key: 't3' }, tile3)
      ],
      customTiles: [
        Object.assign({ key: 't6' }, tile6),
        Object.assign({ key: 't7' }, tile7)
      ],
      allTiles: [
        Object.assign({ key: 't0' }, tile0),
        Object.assign({ key: 't1' }, tile1),
        Object.assign({ key: 't2' }, tile2),
        Object.assign({ key: 't3' }, tile3),
        Object.assign({ key: 't6' }, tile6),
        Object.assign({ key: 't7' }, tile7)
      ],
      startLabel: this.functionTitle(conf.FLOW_START),
      stopLabel: this.functionTitle(conf.FLOW_STOP),
      lockPowerCut
    });
  },

  // ---------- 场景与通道指令 ----------
  requireSceneConfig() {
    const root = this.scnRoot;
    if (!root || !root.open || typeof root.open !== 'object' || Array.isArray(root.open)) {
      this.toast('请先在按钮设置中保存配置');
      return null;
    }
    return root;
  },

  sendScene(categoryId, command, successText, failurePrefix, onSuccess) {
    const runtime = this.runtime;
    if (!runtime) {
      this.toast('请先加载设备');
      return Promise.resolve();
    }
    const code = String(runtime.deviceCode || '').trim();
    if (!code) {
      this.toast('设备缺少 code，无法下发场景');
      return Promise.resolve();
    }
    const body = { code, va13: command.va13, categoryId, shopId: conf.SHOP_ID };
    if (command.count != null) body.count = command.count;
    return api.sendSceneRequest(body).then(() => {
      if (this.runtime !== runtime) return;
      if (onSuccess) onSuccess();
      this.toast(successText);
      this.scheduleSnapshot();
    }).catch((err) => {
      const message = (err && err.message) || '未知错误';
      this.log(failurePrefix + '：' + message);
      this.toast(failurePrefix + '：' + message);
    });
  },

  boundSceneFor(key) {
    const btns = this.scnRoot && this.scnRoot.btns;
    const entry = btns && typeof btns === 'object' ? btns[key] : null;
    if (!entry || typeof entry !== 'object') return null;
    const rawId = entry.sceneJobid == null ? '' : String(entry.sceneJobid).trim();
    if (!rawId || rawId === '0') return null;
    return { id: rawId, name: String(entry.sceneName || '').trim() };
  },

  clearStartCooldown() {
    if (this.startCooldownTimer) {
      clearTimeout(this.startCooldownTimer);
      this.startCooldownTimer = null;
    }
    this.startCooldownUntil = 0;
    if (this.data.startCooldown) this.setData({ startCooldown: false });
  },

  startStartCooldown() {
    this.clearStartCooldown();
    this.startCooldownUntil = Date.now() + START_COOLDOWN_MS;
    this.setData({ startCooldown: true });
    this.startCooldownTimer = setTimeout(() => {
      this.startCooldownTimer = null;
      this.startCooldownUntil = 0;
      this.setData({ startCooldown: false });
      this.refreshView();
    }, START_COOLDOWN_MS);
  },

  isStartCooldownActive() {
    return !!this.data.startCooldown || (this.startCooldownUntil > 0 && Date.now() < this.startCooldownUntil);
  },

  applyEngineSuccess(start, deviceId) {
    this.centerActive = start;
    const id = deviceId || this.deviceId;
    if (id) {
      api.storageSet(conf.STORAGE.centerActive(id), start ? '1' : '0');
      api.storageSet(conf.STORAGE.vehiclePower(id), start ? '1' : '0');
    }
    if (start) {
      this.primaryLockSelection = conf.PRIMARY_LOCK_SELECTION_UNLOCK;
      if (id) api.storageSet(conf.STORAGE.primaryLock(id), String(this.primaryLockSelection));
      this.startStartCooldown();
    } else {
      this.clearStartCooldown();
    }
    this.refreshView();
  },

  executeBoundScene(start, binding) {
    if (this.data.centerRunning) return;
    const runtime = this.runtime;
    const deviceId = this.deviceId;
    if (!runtime) {
      this.toast('请先加载设备');
      return;
    }
    const categoryId = start ? 'qidong' : 'xihuo';
    const prefix = start ? '启动' : '熄火';
    this.setData({ centerRunning: true });
    return api.getJobInfo({ scnJobid: binding.id, shopId: conf.SHOP_ID }).then((job) => {
      if (!job || !job.scnConf) throw new Error('绑定的场景不存在或已删除');
      if (this.runtime !== runtime) return null;
      return sceneUtil.runScene({
        scnJobid: job.scnJobid != null ? job.scnJobid : binding.id,
        scnConf: job.scnConf
      });
    }).then((result) => {
      if (result === null) return;
      if (this.runtime !== runtime) return;
      this.applyEngineSuccess(start, deviceId);
      this.toast(prefix + '指令已下发');
      this.scheduleSnapshot();
    }).catch((err) => {
      const message = (err && err.message) || '未知错误';
      this.log(prefix + '失败：' + message);
      this.toast(prefix + '失败：' + message);
    }).then(() => {
      this.setData({ centerRunning: false });
      this.refreshView();
    });
  },

  executeCenterScene(start) {
    if (this.data.centerRunning) return;
    const binding = this.boundSceneFor(start ? 'qidong' : 'xihuo');
    if (binding) return this.executeBoundScene(start, binding);
    const root = this.requireSceneConfig();
    if (!root) return;
    const runtime = this.runtime;
    const command = proto.buildEngineScene(root, start, runtime ? runtime.deviceVersion : null);
    if (!command) {
      this.toast('不支持或未设置');
      return;
    }
    const categoryId = start ? 'qidong' : 'xihuo';
    const deviceId = this.deviceId;
    this.setData({ centerRunning: true });
    return this.sendScene(categoryId, command, start ? '启动指令已下发' : '熄火指令已下发',
      start ? '启动失败' : '熄火失败', () => {
        if (this.runtime !== runtime) return;
        this.applyEngineSuccess(start, deviceId);
      }).then(() => {
        this.setData({ centerRunning: false });
        this.refreshView();
      });
  },

  applyLockSuccess(unlock, deviceId) {
    const channels = this.runtime ? this.runtime.channels : null;
    if (channels) {
      if (channels[0]) channels[0].sta = unlock ? 1 : 0;
      if (channels[1]) channels[1].sta = unlock ? 0 : 1;
    }
    this.primaryLockSelection = unlock ? conf.PRIMARY_LOCK_SELECTION_UNLOCK : conf.PRIMARY_LOCK_SELECTION_LOCK;
    const id = deviceId || this.deviceId;
    if (id) api.storageSet(conf.STORAGE.primaryLock(id), String(this.primaryLockSelection));
    this.refreshView();
  },

  executeBoundLockScene(unlock, binding) {
    if (this.lockActionRunning) return;
    const runtime = this.runtime;
    const deviceId = this.deviceId;
    if (!runtime) {
      this.toast('请先加载设备');
      return;
    }
    const prefix = unlock ? '解锁' : '锁车';
    this.lockActionRunning = true;
    return api.getJobInfo({ scnJobid: binding.id, shopId: conf.SHOP_ID }).then((job) => {
      if (!job || !job.scnConf) throw new Error('绑定的场景不存在或已删除');
      if (this.runtime !== runtime) return null;
      return sceneUtil.runScene({
        scnJobid: job.scnJobid != null ? job.scnJobid : binding.id,
        scnConf: job.scnConf
      });
    }).then((result) => {
      if (result === null) return;
      if (this.runtime !== runtime) return;
      this.applyLockSuccess(unlock, deviceId);
      this.toast(unlock ? '已解锁' : '已锁车');
      this.scheduleSnapshot();
    }).catch((err) => {
      const message = (err && err.message) || '未知错误';
      this.log(prefix + '失败：' + message);
      this.toast(prefix + '失败：' + message);
    }).then(() => {
      this.lockActionRunning = false;
    });
  },

  executeLockScene(unlock) {
    if (this.lockActionRunning) return;
    const binding = this.boundSceneFor(unlock ? 'open' : 'close');
    if (binding) return this.executeBoundLockScene(unlock, binding);
    const root = this.requireSceneConfig();
    if (!root) return;
    if (!unlock && (!root.close || typeof root.close !== 'object' || Array.isArray(root.close))) {
      this.toast('请先在按钮设置中保存关锁配置');
      return;
    }
    const lockPowerCutEnabled = this.lockPowerCutOverride !== null
      ? this.lockPowerCutOverride
      : proto.isLockPowerCutEnabled(root);
    const command = proto.buildLockScene(root, unlock, lockPowerCutEnabled);
    if (!command) {
      this.toast('请先在按钮设置中保存配置');
      return;
    }
    const categoryId = unlock ? 'open' : 'close';
    const deviceId = this.deviceId;
    this.lockActionRunning = true;
    return this.sendScene(categoryId, command, unlock ? '已解锁' : '已锁车',
      unlock ? '解锁失败' : '锁车失败', () => {
        this.applyLockSuccess(unlock, deviceId);
      }).then(() => {
        this.lockActionRunning = false;
      });
  },

  executeWindowScene(up) {
    const root = this.requireSceneConfig();
    if (!root) return;
    const command = proto.buildWindowScene(root, up);
    if (!command) {
      this.toast('不支持或未设置');
      return;
    }
    const categoryId = up ? 'close2' : 'open2';
    const title = this.functionTitle(up ? conf.WINDOW_UP : conf.WINDOW_DOWN);
    return this.sendScene(categoryId, command, title + ' 已执行', title + '失败');
  },

  executeWashScene() {
    const root = this.requireSceneConfig();
    if (!root) return;
    const title = this.functionTitle(conf.FUNCTION_WASH);
    return this.sendScene('xiche', proto.buildWashScene(), title + ' 已执行', title + '失败');
  },

  executeChannel(channel) {
    if (!channel || !this.controller) {
      this.toast('MQTT 未连接，请稍后重试');
      return;
    }
    try {
      this.controller.onChannelTap(channel);
      this.toast(channel.name + ' 已发送');
      this.scheduleSnapshot();
      this.log('通道操作：' + channel.name + ' / ' + channel.mode);
    } catch (err) {
      const message = (err && err.message) || '发送失败';
      this.toast(message);
      this.log('通道操作失败：' + message);
    }
  },

  executeDescriptor(descriptor) {
    if (!descriptor) return;
    if (!this.runtime) {
      this.toast(this.data.deviceSelected ? '设备不在线' : '请先选择设备');
      return;
    }
    if (descriptor.kind === 'flow') {
      this.executeCenterScene(descriptor.start);
    } else if (descriptor.kind === 'lock') {
      this.executeLockScene(descriptor.unlock);
    } else if (descriptor.kind === 'window') {
      this.executeWindowScene(descriptor.up);
    } else if (descriptor.kind === 'wash') {
      this.executeWashScene();
    } else if (descriptor.kind === 'channel') {
      const channel = this.channelAt(descriptor.channelType);
      this.executeChannel(channel);
    } else {
      this.toast('请长按选择功能');
    }
  },

  onStartTap() {
    if (this.data.centerRunning) return;
    if (this.isStartCooldownActive()) {
      this.toast('刚刚已启动，请稍候再试或先熄火');
      return;
    }
    this.executeCenterScene(true);
  },

  onStopTap() {
    if (this.data.centerRunning) return;
    this.executeCenterScene(false);
  },

  onTileTap(e) {
    if (Date.now() - (this.lastLongPressAt || 0) < 650) return;
    const slot = Number(e.currentTarget.dataset.slot);
    const all = this.data.allTiles.length > 0 ? this.data.allTiles : this.data.tiles.concat(this.data.customTiles);
    const descriptor = all.find((item) => item.slot === slot);
    this.executeDescriptor(descriptor);
  },

  onTileLongPress(e) {
    this.lastLongPressAt = Date.now();
    const slot = Number(e.currentTarget.dataset.slot);
    this.openFunctionChooser(slot);
  },

  // ---------- 按钮长按绑定 ----------
  openFunctionChooser(slot) {
    if (!this.runtime || !this.runtime.channels || this.runtime.channels.length === 0) {
      this.toast('请先加载设备');
      return;
    }
    this.editingSlot = slot;
    const current = Object.prototype.hasOwnProperty.call(this.bindings, slot) ? this.bindings[slot] : null;
    const values = [
      conf.FUNCTION_UNLOCK, conf.FUNCTION_LOCK, conf.FUNCTION_TRUNK, conf.FUNCTION_MULTI,
      conf.FLOW_START, conf.FLOW_STOP, conf.FUNCTION_AIRCON, conf.FUNCTION_WASH,
      conf.WINDOW_UP, conf.WINDOW_DOWN
    ];
    const options = values.map((value) => ({
      label: this.functionTitle(value) + (current === value ? '（当前）' : ''),
      value
    }));
    options.push({ label: '其他通道…', value: 'channels' });
    options.push({ label: '恢复默认', value: 'default' });
    this.setData({ chooserVisible: true, chooserTitle: '选择按钮功能', chooserOptions: options });
  },

  onChooserOption(e) {
    const raw = e.currentTarget.dataset.value;
    if (raw === 'channels') {
      this.setData({ chooserVisible: false });
      this.openChannelChooser();
      return;
    }
    this.setData({ chooserVisible: false });
    if (raw === 'default') {
      this.applyHomeButtonBinding(this.editingSlot, null);
    } else {
      this.applyHomeButtonBinding(this.editingSlot, Number(raw));
    }
  },

  openChannelChooser() {
    const channels = this.runtime && this.runtime.channels ? this.runtime.channels : [];
    if (channels.length === 0) {
      this.toast('请先加载设备');
      return;
    }
    const current = Object.prototype.hasOwnProperty.call(this.bindings, this.editingSlot)
      ? this.bindings[this.editingSlot] : null;
    const options = channels.map((channel) => {
      let label = (channel.type + 1) + '路 · ' + (channel.name || ('通道' + (channel.type + 1)));
      if (channel.mode === 'HIDDEN') label += '（隐藏）';
      if (current === channel.type) label += '（当前）';
      return { label, value: channel.type };
    });
    this.setData({ channelChooserVisible: true, chooserTitle: '选择通道', chooserOptions: options });
  },

  onChannelOption(e) {
    const value = Number(e.currentTarget.dataset.value);
    this.setData({ channelChooserVisible: false });
    this.applyHomeButtonBinding(this.editingSlot, value);
  },

  closeChooser() {
    this.setData({ chooserVisible: false, channelChooserVisible: false });
  },

  applyHomeButtonBinding(slot, value) {
    if (slot == null) return;
    if (value === null) {
      delete this.bindings[slot];
      this.saveBindings();
      this.refreshView();
      this.toast('已恢复默认功能');
      return;
    }
    Object.keys(this.bindings).forEach((key) => {
      const numericKey = Number(key);
      if (numericKey !== slot && this.bindings[key] === value) delete this.bindings[key];
    });
    this.bindings[slot] = value;
    this.saveBindings();
    this.refreshView();
    this.toast('已绑定：' + this.bindingTitle(value));
  },

  bindingTitle(value) {
    if (value < conf.WINDOW_UP) {
      const channel = this.channelAt(value);
      return channel ? (channel.name || ('通道' + (value + 1))) : ('通道' + (value + 1));
    }
    return this.functionTitle(value);
  },

  // ---------- 车模 ----------
  noop() {
  },

  loadCarGarage() {
    const saved = api.storageGet(conf.STORAGE.customCars, []);
    const savedList = Array.isArray(saved) ? saved : [];
    let cars = savedList.filter((car) => car && car.id && car.file);
    try {
      const fs = wx.getFileSystemManager();
      cars = cars.filter((car) => {
        try {
          fs.accessSync(car.file);
          return true;
        } catch (ignored) {
          return false;
        }
      });
    } catch (ignored) {
    }
    const activeId = String(api.storageGet(conf.STORAGE.activeCar, '') || '');
    this.refreshCarView(cars, activeId);
    if (cars.length !== savedList.length) api.storageSet(conf.STORAGE.customCars, cars);
  },

  refreshCarView(cars, activeId) {
    const list = Array.isArray(cars) ? cars : [];
    const active = list.find((car) => car.id === activeId) || conf.PLACEHOLDER_CAR;
    const activeIdFinal = active.id === conf.PLACEHOLDER_CAR.id ? '' : active.id;
    this._cars = list;
    api.storageSet(conf.STORAGE.customCars, list);
    api.storageSet(conf.STORAGE.activeCar, activeIdFinal);
    const isPlaceholder = active.id === conf.PLACEHOLDER_CAR.id;
    const options = [{
      id: conf.PLACEHOLDER_CAR.id,
      name: '通用车模',
      file: conf.PLACEHOLDER_CAR.file,
      builtin: true,
      active: isPlaceholder
    }].concat(list.map((car) => ({
      id: car.id,
      name: car.name || '我的车模',
      file: car.file,
      builtin: false,
      active: car.id === active.id
    })));
    let tip = '长按管理或切换车模';
    if (isPlaceholder) tip = list.length ? '点击切换已上传车模' : '点击上传你的专属车模';
    this.setData({
      carId: active.id,
      carSrc: active.file,
      carName: active.name || '通用车模',
      carTip: tip,
      carModels: options,
      isPlaceholderCar: isPlaceholder,
      hasCustomCar: list.length > 0
    });
  },

  onCarTap() {
    if (Date.now() - (this.lastCarLongPressAt || 0) < 650) return;
    const cars = this._cars || [];
    if (!cars.length || this.data.isPlaceholderCar) {
      this.setData({ showCarPicker: true });
      return;
    }
    this.toast('长按车模可管理或切换');
  },

  onCarLongPress() {
    this.lastCarLongPressAt = Date.now();
    this.setData({ showCarPicker: true });
  },

  closeCarPicker() {
    this.setData({ showCarPicker: false });
  },

  onPickCar(e) {
    const id = String(e.currentTarget.dataset.id || '');
    if (!id) return;
    const cars = this._cars || [];
    if (id === conf.PLACEHOLDER_CAR.id) {
      this.refreshCarView(cars, '');
      this.setData({ showCarPicker: false });
      return;
    }
    const car = cars.find((item) => item.id === id);
    if (!car) return;
    this.refreshCarView(cars, car.id);
    this.setData({ showCarPicker: false });
  },

  onDeleteCarTap(e) {
    const id = String(e.currentTarget.dataset.id || '');
    const cars = this._cars || [];
    const car = cars.find((item) => item.id === id);
    if (!car) return;
    wx.showModal({
      title: '删除车模',
      content: '确定删除“' + (car.name || '我的车模') + '”吗？',
      confirmText: '删除',
      confirmColor: '#D92D20',
      success: (res) => {
        if (!res.confirm) return;
        const next = cars.filter((item) => item.id !== id);
        const activeId = this.data.carId === id ? '' : this.data.carId;
        try {
          wx.getFileSystemManager().unlink({ filePath: car.file, fail: () => {} });
        } catch (ignored) {
        }
        this.refreshCarView(next, activeId);
        this.toast('已删除车模');
      }
    });
  },

  onCopyCarPrompt() {
    wx.setClipboardData({
      data: conf.CAR_PROMPT,
      success: () => this.toast('车模提示词已复制')
    });
  },

  chooseCarImage() {
    return new Promise((resolve, reject) => {
      if (wx.chooseMedia) {
        wx.chooseMedia({
          count: 1,
          mediaType: ['image'],
          sourceType: ['album'],
          sizeType: ['original'],
          success: (res) => {
            const file = res && res.tempFiles && res.tempFiles[0];
            if (file && file.tempFilePath) resolve(file.tempFilePath);
            else reject(new Error('没有选择图片'));
          },
          fail: (err) => reject(err || {})
        });
        return;
      }
      wx.chooseImage({
        count: 1,
        sizeType: ['original'],
        sourceType: ['album'],
        success: (res) => {
          const path = res && res.tempFilePaths && res.tempFilePaths[0];
          if (path) resolve(path);
          else reject(new Error('没有选择图片'));
        },
        fail: (err) => reject(err || {})
      });
    });
  },

  getCarCanvas() {
    if (this.carCanvasNode) return Promise.resolve(this.carCanvasNode);
    return new Promise((resolve, reject) => {
      wx.createSelectorQuery().select('#carCanvas').fields({ node: true, size: true }).exec((res) => {
        const node = res && res[0] && res[0].node;
        if (!node) {
          reject(new Error('画布初始化失败'));
          return;
        }
        this.carCanvasNode = node;
        resolve(node);
      });
    });
  },

  loadCarImage(canvas, src) {
    return new Promise((resolve, reject) => {
      const img = canvas.createImage();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('图片读取失败'));
      img.src = src;
    });
  },

  exportCarCanvas(canvas) {
    return new Promise((resolve, reject) => {
      wx.canvasToTempFilePath({
        canvas,
        destWidth: CAR_OUT_W,
        destHeight: CAR_OUT_H,
        fileType: 'png',
        quality: 1,
        success: (res) => {
          if (res && res.tempFilePath) resolve(res.tempFilePath);
          else reject(new Error('导出车模失败'));
        },
        fail: (err) => reject(new Error((err && err.errMsg) || '导出车模失败'))
      });
    });
  },

  async processCarImage(tempFilePath) {
    const canvas = await this.getCarCanvas();
    const img = await this.loadCarImage(canvas, tempFilePath);
    const sw = Number(img.width) || 0;
    const sh = Number(img.height) || 0;
    if (!sw || !sh) throw new Error('无法读取图片尺寸');
    const aScale = Math.min(480 / sw, 360 / sh);
    const aw = Math.max(1, Math.round(sw * aScale));
    const ah = Math.max(1, Math.round(sh * aScale));
    canvas.width = aw;
    canvas.height = ah;
    let ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, aw, ah);
    ctx.drawImage(img, 0, 0, aw, ah);
    let pre;
    try {
      pre = scanCarAlpha(ctx.getImageData(0, 0, aw, ah), aw, ah);
    } catch (err) {
      throw new Error('当前微信版本暂不支持车模处理，请升级微信后重试');
    }
    if (!pre) throw new Error('未识别到车模主体');
    if (pre.transparentRatio < 0.015) throw new Error('请上传透明背景车模（PNG）');
    if ((pre.x1 - pre.x0 + 1) < aw * 0.2 || (pre.y1 - pre.y0 + 1) < ah * 0.15) {
      throw new Error('车模主体过小，请重新生成');
    }
    const sx = Math.max(0, Math.floor(pre.x0 / aw * sw));
    const sy = Math.max(0, Math.floor(pre.y0 / ah * sh));
    const ex = Math.min(sw, Math.ceil((pre.x1 + 1) / aw * sw));
    const ey = Math.min(sh, Math.ceil((pre.y1 + 1) / ah * sh));
    const cw = ex - sx;
    const ch = ey - sy;
    if (cw < 2 || ch < 2) throw new Error('未识别到车模主体');

    canvas.width = CAR_OUT_W;
    canvas.height = CAR_OUT_H;
    ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, CAR_OUT_W, CAR_OUT_H);
    const marginX = 16;
    const marginBottom = 16;
    const maxW = CAR_OUT_W - marginX * 2;
    const maxH = CAR_OUT_H - 8 - marginBottom;
    const scale = Math.min(maxW / cw, maxH / ch);
    const dw = Math.max(1, Math.round(cw * scale));
    const dh = Math.max(1, Math.round(ch * scale));
    const dx = Math.round((CAR_OUT_W - dw) / 2);
    const dy = CAR_OUT_H - marginBottom - dh;
    ctx.drawImage(img, sx, sy, cw, ch, dx, dy, dw, dh);
    let scan;
    try {
      scan = scanCarAlpha(ctx.getImageData(0, 0, CAR_OUT_W, CAR_OUT_H), CAR_OUT_W, CAR_OUT_H);
    } catch (err) {
      throw new Error('当前微信版本暂不支持车模处理，请升级微信后重试');
    }
    if (!scan) throw new Error('未识别到车模主体');
    const normalizedTempPath = await this.exportCarCanvas(canvas);
    return {
      tempFilePath: normalizedTempPath,
      width: CAR_OUT_W,
      height: CAR_OUT_H
    };
  },

  persistCarImage(tempFilePath) {
    return new Promise((resolve, reject) => {
      let fs;
      try {
        fs = wx.getFileSystemManager();
      } catch (err) {
        reject(new Error('文件系统不可用'));
        return;
      }
      const dir = wx.env.USER_DATA_PATH + '/cars';
      try {
        fs.accessSync(dir);
      } catch (err) {
        try {
          fs.mkdirSync(dir, true);
        } catch (mkErr) {
          reject(new Error('无法创建车模目录'));
          return;
        }
      }
      const filePath = dir + '/car_' + Date.now() + '_' + Math.floor(Math.random() * 10000) + '.png';
      const copyFile = () => {
        fs.copyFile({
          srcPath: tempFilePath,
          destPath: filePath,
          success: () => resolve(filePath),
          fail: (copyErr) => reject(new Error((copyErr && copyErr.errMsg) || '保存车模失败'))
        });
      };
      fs.saveFile({
        tempFilePath,
        filePath,
        success: () => resolve(filePath),
        fail: copyFile
      });
    });
  },

  async onUploadCar() {
    if (this.uploadingCar) return;
    if ((this._cars || []).length >= 6) {
      this.toast('最多保存 6 个车模');
      return;
    }
    let tempPath;
    try {
      tempPath = await this.chooseCarImage();
    } catch (err) {
      if (!isCancelError(err)) this.toast('选择图片失败');
      return;
    }
    this.uploadingCar = true;
    this.setData({ uploadingCar: true });
    wx.showLoading({ title: '正在生成车模…', mask: true });
    try {
      const processed = await this.processCarImage(tempPath);
      const savedPath = await this.persistCarImage(processed.tempFilePath);
      const cars = (this._cars || []).slice();
      const car = {
        id: 'car_' + Date.now(),
        name: nextCarName(cars),
        file: savedPath,
        width: processed.width,
        height: processed.height,
        createdAt: Date.now()
      };
      cars.unshift(car);
      this.refreshCarView(cars, car.id);
      this.setData({ showCarPicker: false });
      wx.hideLoading();
      this.toast('车模已更新');
    } catch (err) {
      wx.hideLoading();
      const message = (err && err.message) || '车模处理失败';
      this.toast(message);
      this.log('上传车模失败：' + message);
    } finally {
      this.uploadingCar = false;
      this.setData({ uploadingCar: false });
    }
  },

  // ---------- 菜单 ----------
  onRefreshTap() {
    this.refreshData();
  },

  refreshData() {
    if (this.data.refreshing || this.data.loading) return;
    if (!this.deviceId) {
      this.toast('请先选择设备');
      return;
    }
    this.setData({ refreshing: true });
    this.loadDevice(this.deviceId).then(() => {
      this.setData({ refreshing: false });
      if (this.controller) {
        try {
          this.controller.requestSwitchSnapshot();
          this.controller.requestModuleSignal();
        } catch (ignored) {
        }
      }
    }).catch(() => {
      this.setData({ refreshing: false });
    });
  },

  onMenuTap() {
    const items = ['场景模式', '刷新数据', '切换设备', '按钮设置', '设备复位', '退出账号'];
    wx.showActionSheet({
      itemList: items,
      success: (res) => {
        const index = res.tapIndex;
        if (index === 0) this.openScenes();
        else if (index === 1) this.refreshData();
        else if (index === 2) this.openDevicePicker(false);
        else if (index === 3) this.openSettings();
        else if (index === 4) this.confirmResetDevice();
        else if (index === 5) this.logoutAccount();
      }
    });
  },

  openScenes() {
    if (!this.data.licensed) {
      this.toast('请先激活授权');
      return;
    }
    if (!api.getSession()) {
      this.setData({
        showLogin: true,
        phone: api.storageGet(conf.STORAGE.phone, '') || '',
        password: '',
        loginAgreeChecked: false,
        loginError: ''
      });
      return;
    }
    wx.navigateTo({ url: '/pages/scenes/scenes' });
  },

  openSettings() {
    if (!this.deviceId) {
      this.toast('请先选择设备');
      return;
    }
    wx.navigateTo({ url: '/pages/settings/settings' });
  },

  confirmResetDevice() {
    if (!this.controller) {
      this.toast('设备未连接');
      return;
    }
    wx.showModal({
      title: '设备复位',
      content: '确定要复位设备吗？请确认不会影响车辆安全。',
      confirmText: '复位',
      confirmColor: '#E5484D',
      success: (res) => {
        if (!res.confirm) return;
        try {
          this.controller.resetDevice();
          this.toast('复位指令已发送');
          this.log('已发送设备复位指令');
        } catch (err) {
          this.toast((err && err.message) || '发送失败');
        }
      }
    });
  },

  logoutAccount() {
    wx.showModal({
      title: '退出账号',
      content: '退出后将清除本机登录状态，确定退出？',
      confirmText: '退出',
      confirmColor: '#E5484D',
      success: (res) => {
        if (!res.confirm) return;
        api.clearSession();
        api.storageSet(conf.STORAGE.deviceId, null);
        this.teardown();
        this.deviceId = '';
        this.device = null;
        this.bindings = {};
        this.centerActive = false;
        this.setData({
          showLogin: true,
          phone: api.storageGet(conf.STORAGE.phone, '') || '',
          password: '',
          loginAgreeChecked: false,
          loginError: '',
          deviceSelected: false,
          deviceName: '',
          online: false,
          voltageText: '-',
          signalBars: 0,
          lockText: '未知',
          powerText: '未知',
          centerActive: false,
          centerLabel: '启动',
          centerSub: 'START',
          tiles: [],
          customTiles: [],
          allTiles: [],
          startLabel: '启动',
          stopLabel: '熄火',
          showDevicePicker: false
        });
      }
    });
  }
});
