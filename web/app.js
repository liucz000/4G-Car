(function () {
  'use strict';

  // 与 Android 版 VendorConfig 保持一致（仅个人静态部署使用）
  const API_BASE = 'https://www.leedaw.com:9130/srv/';
  const SHOP_ID = '3';
  const DEFAULT_SID = '3';
  const CLIENT_ID = 'client_2';
  const CLIENT_SECRET = '123456';
  const MQTT_URL = 'wss://www.leedaw.com:9830/mqtt';
  const MQTT_USERNAME = 'iotuser';
  const MQTT_PASSWORD = 'esp8266123!@#';

  const WINDOW_UP = 1001;
  const WINDOW_DOWN = 1002;
  const FUNCTION_UNLOCK = 3001;
  const FUNCTION_LOCK = 3002;
  const FUNCTION_TRUNK = 3003;
  const FUNCTION_MULTI = 3004;
  const FUNCTION_AIRCON = 3005;
  const FLOW_START = 3006;
  const FLOW_STOP = 3007;
  const FUNCTION_WASH = 3008;
  const WASH_BINDING_SLOT = 7;
  const PRIMARY_LOCK_SELECTION_NONE = -1;
  const PRIMARY_LOCK_SELECTION_UNLOCK = 0;
  const PRIMARY_LOCK_SELECTION_LOCK = 1;
  const RAW_CHANNEL_INDEX = -2;
  const KEY_POWER_CHANNEL_TYPE = 2;
  const CHANNEL_ACTION_TIMEOUT_MS = 6000;
  const REFRESH_RESULT_TIMEOUT_MS = 6000;
  const SCENE_REFRESH_DELAY_MS = 300;
  const LOCK_LOCK_REFRESH_DELAY_MS = 5000;
  const HOME_BUTTON_LONG_PRESS_MS = 650;
  const FUNCTION_NAME_KEYS = ['qidong', 'xihuo', 'open', 'close', 'back', 'duo', 'kong', 'xiche', 'open2', 'close2'];
  const DEFAULT_CHANNEL_TITLES = ['开锁', '关锁', '升窗', '尾箱', '通电', '点火', '空调'];
  const VISIBLE_SLOTS = [0, 1, 2, 3, 6, 7];
  const STORAGE = {
    token: 'fgc_token',
    deviceId: 'fgc_device_id',
    phone: 'fgc_phone',
    carModel: 'fgc_car_model',
    bindings: (id) => 'fgc_bindings_' + id,
    primaryLock: (id) => 'fgc_primary_lock_' + id,
    centerActive: (id) => 'fgc_center_active_' + id,
    lockPowerCut: (id) => 'fgc_lock_power_cut_' + id,
    vehiclePower: (id) => 'fgc_vehicle_power_' + id
  };

  const ICONS = {
    unlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    window: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 16V8m0 0-3 3m3-3 3 3"/></svg>',
    windowDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8m0 0-3-3m3 3 3-3"/></svg>',
    trunk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16V9a2 2 0 0 1 2-2h9l4 4h1a2 2 0 0 1 2 2v3"/><path d="M3 16h18v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2Z"/></svg>',
    power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/></svg>',
    aircon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M9 4.5 12 6l3-1.5M9 19.5 12 18l3 1.5"/></svg>',
    wash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s5 5.4 5 9a5 5 0 0 1-10 0c0-3.6 5-9 5-9Z"/><path d="M9.5 13.5a2.5 2.5 0 0 0 2.5 2.5"/></svg>',
    multi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/></svg>',
    battery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="16" height="10" rx="2"/><path d="M21 11v4"/></svg>'
  };

  const CAR_MODELS = [
    { id: 'cs55', name: '长安CS55', file: './cars/car-white.webp', swatch: '#F2F4F8', glow: 'rgba(47, 107, 255, 0.20)', glow2: 'rgba(120, 160, 255, 0.12)' },
    { id: 'lingdong', name: '现代领动', file: './cars/car-lingdong.webp', swatch: '#F2F4F8', glow: 'rgba(47, 107, 255, 0.20)', glow2: 'rgba(120, 160, 255, 0.12)' }
  ];

  const state = {
    token: null,
    user: null,
    carModel: 'cs55',
    devices: [],
    deviceId: '',
    device: null,
    deviceName: '',
    productId: '',
    currentDeviceStatus: null,
    runtime: null,
    scnRoot: null,
    vehicleCode: '',
    functionNames: {},
    bindings: new Map(),
    primaryLockSelection: PRIMARY_LOCK_SELECTION_NONE,
    centerActive: false,
    centerRunning: false,
    lockActionRunning: false,
    lockPowerCutOverride: null,
    serverConfirmed: new Set(),
    pendingActions: new Map(),
    refreshPending: false,
    refreshServerApplied: false,
    refreshTimer: null,
    logs: [],
    mqtt: null,
    controller: null,
    loginBusy: false,
    licensed: false,
    deviceCode: '',
    activatingLicense: false
  };

  const $ = (id) => document.getElementById(id);
  let toastTimer = null;

  function toast(message) {
    const el = $('toast');
    if (!el) return;
    el.textContent = String(message == null ? '' : message);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function log(message) {
    const line = new Date().toLocaleTimeString('zh-CN', { hour12: false }) + '  ' + message;
    state.logs.push(line);
    if (state.logs.length > 300) state.logs.shift();
    const box = $('logContent');
    if (box) {
      box.textContent = state.logs.join('\n');
      box.scrollTop = box.scrollHeight;
    }
  }

  function storageGet(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value == null ? fallback : value;
    } catch (ignored) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      if (value == null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, String(value));
    } catch (ignored) {
    }
  }

  function loadSession() {
    try {
      const raw = storageGet(STORAGE.token, '');
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !saved.token || !saved.token.access_token) return;
      const expiresAt = Number(saved.expiresAt || 0);
      if (expiresAt && Date.now() >= expiresAt) {
        storageSet(STORAGE.token, null);
        return;
      }
      state.token = saved.token;
      state.user = saved.user || null;
    } catch (ignored) {
      storageSet(STORAGE.token, null);
    }
  }

  function clearSession() {
    state.token = null;
    state.user = null;
    storageSet(STORAGE.token, null);
  }

  async function apiRequest(path, options) {
    const opts = options || {};
    const method = opts.method || 'POST';
    const auth = opts.auth !== false;
    const timeout = opts.timeout || 20000;
    const headers = {};
    let payload = undefined;

    if (auth) {
      if (!state.token || !state.token.access_token) {
        throw new Error('请先登录');
      }
      headers['Authorization'] = 'Bearer ' + state.token.access_token;
    }
    if (opts.body !== undefined) {
      if (opts.form) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        payload = new URLSearchParams(opts.body).toString();
      } else {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(opts.body);
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let response;
    try {
      response = await fetch(API_BASE + path, {
        method: method,
        headers: headers,
        body: payload,
        signal: controller.signal
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('请求超时');
      throw new Error(auth ? '网络异常或登录已过期，请检查网络或重新登录' : '网络异常，请检查网络');
    } finally {
      clearTimeout(timer);
    }

    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch (ignored) {
      json = null;
    }

    if (!response.ok || !json || json.code !== '200') {
      const dataText = json && typeof json.data === 'string' ? json.data : '';
      const message = (json && (json.msg || dataText)) || ('请求失败（HTTP ' + response.status + '）');
      const error = new Error(message);
      error.httpStatus = response.status;
      error.code = json ? json.code : null;
      throw error;
    }
    return json.data;
  }

  async function login(phone, password) {
    const data = await apiRequest('oauth/token', {
      body: {
        username: phone,
        password: password,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'password',
        shopId: SHOP_ID
      },
      form: true,
      auth: false
    });
    const token = data && data.token;
    if (!token || !token.access_token) throw new Error('登录失败：服务端未返回令牌');
    const expiresIn = Number(token.expires_in || 0);
    const saved = {
      token: {
        access_token: token.access_token,
        refresh_token: token.refresh_token || '',
        expires_in: expiresIn
      },
      user: (data && data.user) || null,
      expiresAt: expiresIn > 0 ? Date.now() + Math.max(expiresIn - 60, 60) * 1000 : 0
    };
    storageSet(STORAGE.token, JSON.stringify(saved));
    storageSet(STORAGE.phone, phone);
    state.token = saved.token;
    state.user = saved.user;
  }

  async function fetchDeviceList() {
    const data = await apiRequest('device/listByApp', {
      body: { shopId: SHOP_ID, va13: 1, pageIndex: 1, pageSize: 10, type: 0 }
    });
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('账号下没有可用设备');
    }
    return data;
  }

  async function queryDeviceConfig(devId) {
    const data = await apiRequest('device/getDevsConf', {
      body: { shopId: SHOP_ID, id: devId, va13: 1, pageIndex: 1, pageSize: 10 }
    });
    const list = data && data.list;
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('查询设备失败');
    }
    return list[0];
  }

  function numOrNull(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function intOrNull(value) {
    const n = numOrNull(value);
    return n === null ? null : Math.trunc(n);
  }

  function parseJsonObject(text) {
    if (!text) return null;
    try {
      const value = JSON.parse(text);
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch (ignored) {
      return null;
    }
  }

  function resolveTopics(device) {
    const topicList = device && Array.isArray(device.topic) ? device.topic : [];
    if (topicList.length < 2) throw new Error('设备主题配置不完整');
    const pubTopic = topicList[0] || {};
    const subTopic = topicList[1] || {};
    const prdKey = subTopic.prdKey && String(subTopic.prdKey).trim() ? String(subTopic.prdKey).trim() : null;
    const appendCode = Number(subTopic.sig) === 1;
    const code = device.code == null ? '' : String(device.code);
    const decorate = (raw) => {
      let out = raw || '';
      if (prdKey) out = '/' + prdKey + out;
      if (appendCode) out = out + '/' + code;
      return out;
    };
    const publish = decorate(pubTopic.topic || '');
    const dynamicSub = decorate(subTopic.topic || '');
    const subs = new Set();
    subs.add(dynamicSub);
    subs.add('/tpcs/ack/event/0000/' + code);
    if (subTopic.topic && String(subTopic.topic).trim()) subs.add(String(subTopic.topic));
    if (prdKey) subs.add('/' + prdKey + '/tp_event/ack/fd/' + code);
    return { publish: publish, subscribe: subs };
  }

  function mergeTpsTopics(runtime, tps, code) {
    if (!runtime || !tps) return;
    const deviceCode = String(code || '').trim();
    if (deviceCode) {
      runtime.subscribeTopics.add('/tpcs/ack/event/0000/' + deviceCode);
      const sid = tps.sid ? String(tps.sid).trim() : '';
      if (sid) runtime.subscribeTopics.add('/' + sid + '/tp_event/ack/fd/' + deviceCode);
    }
    const sub = tps.sub ? String(tps.sub).trim() : '';
    if (sub) runtime.subscribeTopics.add(sub);
  }

  function modeFromVendorName(value) {
    if (value === '点动') return 'MOMENTARY';
    if (value === '互锁') return 'INTERLOCK';
    if (value === '智能点动') return 'SMART_MOMENTARY';
    if (value === '隐藏') return 'HIDDEN';
    return 'SELF_LOCK';
  }

  function resolveConfFlag(conf, name) {
    if (!conf) return false;
    const value = conf[name];
    if (value === undefined || value === null) return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value === 1;
    const text = String(value).trim();
    return text === '1' || text === '断电记忆';
  }

  function buildVoltageConfig(gjConf) {
    if (!gjConf) return null;
    const freq = intOrNull(gjConf.freq);
    const value = intOrNull(gjConf.val);
    const gt = intOrNull(gjConf.gt);
    const type = intOrNull(gjConf.type);
    const ud = intOrNull(gjConf.ud);
    if (freq === null || value === null || gt === null || type === null || ud === null) return null;
    let sav = gjConf.sav === undefined || gjConf.sav === null ? '0' : String(gjConf.sav);
    if (!sav.trim()) sav = '0';
    const fat = intOrNull(gjConf.fat);
    let fix = intOrNull(gjConf.fix);
    const bat = numOrNull(gjConf.bat);
    if (fix === 66 && bat !== null && bat >= 10 && bat <= 14) fix = 55;
    return { freq: freq, value: value, gt: gt, type: type, ud: ud, sav: sav, fat: fat, fix: fix };
  }

  function formatVoltage(rawValue, config) {
    const value = rawValue == null ? '' : String(rawValue).trim();
    if (!value) return '-';
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return '-';
    if (numeric === 0) return '-';
    const fat = config && config.fat ? config.fat : 34;
    const fix = config && config.fix != null ? config.fix : 0;
    return ((numeric + fix) / fat).toFixed(2) + ' V';
  }

  function buildRuntime(device, userCode, defaultSid) {
    const topics = resolveTopics(device);
    const conf = parseJsonObject(device.conf);
    const lu = conf && Array.isArray(conf.lu) ? conf.lu : null;
    const gjConf = conf && conf.gjConf && typeof conf.gjConf === 'object' && !Array.isArray(conf.gjConf) ? conf.gjConf : null;
    const prdKey = device.topic && device.topic[0] && device.topic[0].prdKey ? String(device.topic[0].prdKey).trim() : '';
    const controlSid = prdKey || defaultSid;
    const voltageConfig = buildVoltageConfig(gjConf);
    const channelCount = lu && lu.length > 0 ? lu.length : 7;
    const channels = [];
    for (let i = 0; i < channelCount; i++) {
      const item = lu && lu[i] && typeof lu[i] === 'object' ? lu[i] : null;
      const rawName = item && item.name != null ? String(item.name).trim() : '';
      channels.push({
        type: i,
        name: rawName || ('通道' + (i + 1)),
        sta: 0,
        mode: modeFromVendorName(item ? item.keyMode : null),
        offTime: item ? numOrNull(item.offtime) : null,
        delay: item ? numOrNull(item.delay) : null,
        interval: item ? numOrNull(item.interval) : null,
        ddcs: item ? intOrNull(item.ddcs) : null
      });
    }
    return {
      deviceCode: device.code == null ? '' : String(device.code),
      deviceVersion: device.version == null ? null : String(device.version),
      controlSid: controlSid,
      userCode: userCode || '',
      publishTopic: topics.publish,
      subscribeTopics: topics.subscribe,
      channels: channels,
      voltageConfig: voltageConfig,
      interlockDelay: conf ? numOrNull(conf.delaygj) : null,
      powerFailureMemory: resolveConfFlag(conf, 'jy'),
      rememberMomentaryState: resolveConfFlag(conf, 'cat'),
      voltageText: '-',
      rawVoltageValue: null,
      keyPowerState: null,
      engineRunning: null,
      washActive: null,
      onlineState: null,
      rssiValue: null,
      rssiPercent: null
    };
  }

  function isMomentaryNewFirmware(runtime) {
    if (!runtime || runtime.deviceVersion == null) return true;
    let normalized = String(runtime.deviceVersion).trim();
    if (normalized.startsWith('v') || normalized.startsWith('V')) normalized = normalized.slice(1);
    let digits = '';
    for (const ch of normalized) {
      if (ch >= '0' && ch <= '9') {
        digits += ch;
      } else if (digits) {
        break;
      }
    }
    if (!digits) return true;
    const version = parseInt(digits, 10);
    return Number.isFinite(version) ? version >= 106 : true;
  }

  function parsePositiveFloat(value) {
    if (value === null || value === undefined) return null;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function sceneToJson(entries) {
    return JSON.stringify(entries);
  }

  function appendSceneSteps(target, steps) {
    if (!Array.isArray(steps)) return;
    let elapsed = 0;
    let pulseEnd = 0;
    let onValue = 1;
    for (const step of steps) {
      if (!step || typeof step !== 'object') continue;
      const type = intOrNull(step.type);
      if (type === null) continue;
      const delay = numOrNull(step.delay) || 0;
      const offTime = numOrNull(step.offtime) || 0;
      if (delay > 0) elapsed += delay;
      if (offTime > 0) pulseEnd = elapsed + offTime;
      if (Array.isArray(step.ud) && step.ud.length > 0) onValue = 0;
      const start = Math.round(elapsed * 10);
      if (onValue === 0) {
        target.push([type, 0, 0, start]);
      } else if (offTime > 0) {
        target.push([type, 1, start, Math.round(pulseEnd * 10)]);
      } else {
        target.push([type, 1, start, 0]);
      }
    }
  }

  function buildEngineScene(root) {
    if (!root || !Array.isArray(root.qidongList)) return null;
    const entries = [];
    appendSceneSteps(entries, root.qidongList);
    const count = entries.length;
    if (count === 0) return null;
    if (Array.isArray(root.stop)) appendSceneSteps(entries, root.stop);
    return { va13: sceneToJson(entries), count: count };
  }

  function isLockPowerCutEnabled(root) {
    if (!root) return true;
    const value = root.blelong;
    if (value === undefined || value === null) return true;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
      const text = value.trim().toLowerCase();
      if (text === 'false' || text === '0' || text === 'off' || text === 'no') return false;
      return true;
    }
    return true;
  }

  function buildLockScene(root, unlock, lockPowerCutEnabled) {
    if (!root) return null;
    const sectionKey = unlock ? 'open' : 'close';
    const section = root[sectionKey];
    if (!section || typeof section !== 'object' || Array.isArray(section)) return null;
    const val0 = parsePositiveFloat(section.val0);
    if (val0 === null) return null;
    const entries = [];
    if (unlock) {
      entries.push([KEY_POWER_CHANNEL_TYPE, 1, 0, 0]);
      entries.push([0, 1, 2, Math.round(val0 * 10)]);
    } else {
      entries.push([1, 1, 0, Math.round(val0 * 10)]);
      if (lockPowerCutEnabled) {
        entries.push([KEY_POWER_CHANNEL_TYPE, 0, 0, Math.round((val0 + 3) * 10)]);
      }
    }
    return { va13: sceneToJson(entries), count: null };
  }

  function buildWindowScene(root, up) {
    if (!root) return null;
    const sectionKey = up ? 'close' : 'open';
    const section = root[sectionKey];
    if (!section || typeof section !== 'object' || Array.isArray(section)) return null;
    if (!Array.isArray(section.sta) || section.sta.length === 0) return null;
    const val1 = parsePositiveFloat(section.val1);
    if (val1 === null) return null;
    const mod = section.mod == null ? 0 : (Number(section.mod) || 0);
    const channel = up ? 1 : 0;
    const entries = [];
    if (mod === 0) {
      entries.push([channel, 1, 0, Math.round(val1 * 10)]);
    } else {
      const val0 = parsePositiveFloat(section.val0);
      if (val0 === null) return null;
      entries.push([channel, 1, 0, Math.round(val0 * 10)]);
      entries.push([channel, 1, Math.round((val0 + 0.8) * 10), Math.round((val0 + 0.8 + val1) * 10)]);
    }
    return { va13: sceneToJson(entries), count: null };
  }

  function buildWashScene() {
    return { va13: '[[0,0,0,0]]', count: null };
  }

  function parsePushRaw(runtime, raw) {
    if (!runtime) return null;
    let push;
    try {
      push = JSON.parse(String(raw || '').replace(/\u0000/g, ''));
    } catch (ignored) {
      return null;
    }
    if (!push || typeof push !== 'object') return null;
    const deviceCode = runtime.deviceCode == null ? '' : String(runtime.deviceCode);
    if (String(push.code == null ? '' : push.code) !== deviceCode) return null;
    return push;
  }

  function isVoltageFeedback(push) {
    return !!(push && push.data && push.data.op === 62 && push.data.val0 != null);
  }

  function isKeyPowerSwitchFeedback(push) {
    return !!(push && push.data && push.data.op === 21 && push.data.type === KEY_POWER_CHANNEL_TYPE);
  }

  function isBinary(value) {
    return value === 0 || value === 1;
  }

  function isChannelSwitchFeedback(push) {
    return !!(push && push.data && push.data.type != null &&
      push.data.type !== KEY_POWER_CHANNEL_TYPE &&
      isBinary(push.data.ud) && push.data.op === 21);
  }

  function isInterlockFeedback(push) {
    return !!(push && push.data && push.data.type != null && push.data.op === 41);
  }

  function isChannelSnapshotFeedback(push) {
    return !!(push && push.data == null && Array.isArray(push.lu));
  }

  function isSceneCategoryFeedback(push) {
    return !!(push && push.data && push.data.op === 51 && push.data.catg &&
      String(push.data.catg).trim() !== '');
  }

  function isDevCarIoFeedback(push) {
    return !!(push && push.data && push.data.op === 102 && push.data.cat &&
      String(push.data.cat) !== '');
  }

  function isIoSnapshotFeedback(push) {
    return !!(push && push.data && push.data.op === 101 && push.data.io != null);
  }

  function isAnyChannelOperationFeedback(push) {
    return !!(push && push.data && push.data.type != null && push.data.op != null && push.data.ud != null);
  }

  function isStatusFeedbackPush(push) {
    if (!push) return false;
    return isVoltageFeedback(push) ||
      isModuleSignalFeedbackPush(push) ||
      isKeyPowerSwitchFeedback(push) ||
      isChannelSwitchFeedback(push) ||
      isInterlockFeedback(push) ||
      isSceneCategoryFeedback(push) ||
      isChannelSnapshotFeedback(push) ||
      isDevCarIoFeedback(push) ||
      isIoSnapshotFeedback(push) ||
      isAnyChannelOperationFeedback(push);
  }

  function resolveUnlockChannel(runtime) {
    return runtime.channels[0] || null;
  }

  function resolveLockChannel(runtime) {
    return runtime.channels[1] || null;
  }

  function setLockStates(runtime, unlocked) {
    let changed = false;
    const unlockChannel = resolveUnlockChannel(runtime);
    const lockChannel = resolveLockChannel(runtime);
    if (unlockChannel) {
      const next = unlocked ? 1 : 0;
      if (unlockChannel.sta !== next) {
        unlockChannel.sta = next;
        changed = true;
      }
    }
    if (lockChannel) {
      const next = unlocked ? 0 : 1;
      if (lockChannel.sta !== next) {
        lockChannel.sta = next;
        changed = true;
      }
    }
    return changed;
  }

  function applyWashState(runtime, active) {
    if (runtime.washActive === active) return false;
    runtime.washActive = active;
    return true;
  }

  function applyKeyPowerState(runtime, nextState) {
    let changed = runtime.keyPowerState !== nextState;
    runtime.keyPowerState = nextState;
    if (KEY_POWER_CHANNEL_TYPE < runtime.channels.length) {
      const channel = runtime.channels[KEY_POWER_CHANNEL_TYPE];
      if (channel.sta !== nextState) {
        channel.sta = nextState;
        changed = true;
      }
    }
    return changed;
  }

  function applySceneCategoryMask(runtime, cat) {
    if (!cat) return false;
    let changed = false;
    const unlockChannel = resolveUnlockChannel(runtime);
    const lockChannel = resolveLockChannel(runtime);
    if (unlockChannel) {
      const next = cat.charAt(0) === '1' ? 1 : 0;
      if (unlockChannel.sta !== next) {
        unlockChannel.sta = next;
        changed = true;
      }
    }
    if (lockChannel) {
      const next = cat.charAt(1) === '1' ? 1 : 0;
      if (lockChannel.sta !== next) {
        lockChannel.sta = next;
        changed = true;
      }
    }
    return applyWashState(runtime, cat.charAt(7) === '1') || changed;
  }

  function applyIoSnapshot(runtime, io) {
    if (io == null) return false;
    const text = String(io);
    let changed = false;
    const count = Math.min(text.length, runtime.channels.length);
    for (let i = 0; i < count; i++) {
      if (i <= KEY_POWER_CHANNEL_TYPE) continue;
      const value = text.charAt(i);
      if (value !== '0' && value !== '1') continue;
      const channel = runtime.channels[i];
      const nextState = value === '1' ? 1 : 0;
      if (channel.sta !== nextState) {
        channel.sta = nextState;
        changed = true;
      }
    }
    return changed;
  }

  function collectIoSnapshotChannelTypes(runtime, io) {
    const result = new Set();
    if (io == null) return result;
    const text = String(io);
    const count = Math.min(text.length, runtime.channels.length);
    for (let i = 0; i < count; i++) {
      if (i <= KEY_POWER_CHANNEL_TYPE) continue;
      const value = text.charAt(i);
      if (value === '0' || value === '1') result.add(i);
    }
    return result;
  }

  function applyOnlineState(runtime, push) {
    if (!push || push.data != null) return false;
    if (push.sta == null) return false;
    const nextState = push.sta === 1 ? 1 : 0;
    if (runtime.onlineState === nextState) return false;
    runtime.onlineState = nextState;
    return true;
  }

  function isModuleSignalFeedbackPush(push) {
    if (!push || !push.data) return false;
    const op = push.data.op;
    return (op === 311 || op === 61) && push.data.rssi != null;
  }

  function parseLeadingInt(rawValue) {
    const text = rawValue == null ? '' : String(rawValue).trim();
    const match = /^[+-]?\d+/.exec(text);
    if (!match) return null;
    const value = Number(match[0]);
    return Number.isFinite(value) ? value : null;
  }

  function applyModuleSignal(runtime, rawValue) {
    const value = parseLeadingInt(rawValue);
    if (value === null || value < 0) return false;
    const percent = Math.min(100, Math.floor((value * 100) / 31));
    let changed = false;
    if (runtime.rssiValue !== value) {
      runtime.rssiValue = value;
      changed = true;
    }
    if (runtime.rssiPercent !== percent) {
      runtime.rssiPercent = percent;
      changed = true;
    }
    return changed;
  }

  function applyIncomingPayload(runtime, push) {
    if (!push) return false;

    if (isChannelSnapshotFeedback(push)) {
      const count = Math.min(push.lu.length, runtime.channels.length);
      for (let i = 0; i < count; i++) {
        if (i <= KEY_POWER_CHANNEL_TYPE) continue;
        runtime.channels[i].sta = push.lu[i] === 1 ? 1 : 0;
      }
      return true;
    }

    if (!push.data) return false;
    const data = push.data;
    let changed = false;

    if (isModuleSignalFeedbackPush(push)) {
      return applyModuleSignal(runtime, data.rssi);
    }

    if (isVoltageFeedback(push)) {
      runtime.rawVoltageValue = data.val0;
      const voltageText = formatVoltage(data.val0, runtime.voltageConfig);
      if (voltageText !== runtime.voltageText) {
        runtime.voltageText = voltageText;
        changed = true;
      }
      const raw = Number(String(data.val0).trim());
      if (Number.isFinite(raw) && raw !== 0) {
        const running = raw >= 410;
        if (runtime.engineRunning !== running) {
          runtime.engineRunning = running;
          changed = true;
        }
      }
      if (changed) return true;
    }

    if (isKeyPowerSwitchFeedback(push)) {
      const nextState = data.ud === 1 ? 1 : 0;
      return applyKeyPowerState(runtime, nextState);
    }

    if (isChannelSwitchFeedback(push)) {
      const type = data.type;
      if (!(type >= 0 && type < runtime.channels.length)) return false;
      runtime.channels[type].sta = data.ud === 1 ? 1 : 0;
      return true;
    }

    if (isInterlockFeedback(push)) {
      const type = data.type;
      if (!(type >= 0 && type < runtime.channels.length)) return false;
      for (const channel of runtime.channels) {
        if (channel.mode === 'INTERLOCK') channel.sta = 0;
      }
      runtime.channels[type].sta = 1;
      return true;
    }

    if (isSceneCategoryFeedback(push)) {
      const catg = String(data.catg).trim().toLowerCase();
      if (catg === 'open' || catg === 'unlock') return setLockStates(runtime, true);
      if (catg === 'close' || catg === 'lock') return setLockStates(runtime, false);
      if (catg === 'xiche') return applyWashState(runtime, data.mod === 1);
      return false;
    }

    if (isDevCarIoFeedback(push)) {
      const cat = String(data.cat);
      let ioChanged = applySceneCategoryMask(runtime, cat);
      if (cat) {
        if (data.io != null) {
          const bit = String(data.io).charAt(KEY_POWER_CHANNEL_TYPE);
          const next = bit === '1' ? 1 : 0;
          ioChanged = applyKeyPowerState(runtime, next) || ioChanged;
        }
      }
      return ioChanged;
    }

    if (isIoSnapshotFeedback(push)) {
      return applyIoSnapshot(runtime, data.io);
    }

    return false;
  }

  function getFeedbackChannelTypes(runtime, push) {
    if (!push) return new Set();
    if (isKeyPowerSwitchFeedback(push)) return new Set([KEY_POWER_CHANNEL_TYPE]);
    if (isChannelSwitchFeedback(push) || isInterlockFeedback(push) || isAnyChannelOperationFeedback(push)) {
      const type = push.data.type;
      return type == null ? new Set() : new Set([type]);
    }
    if (isChannelSnapshotFeedback(push)) {
      const types = new Set();
      const count = Math.min(push.lu.length, runtime.channels.length);
      for (let i = 0; i < count; i++) {
        if (i > KEY_POWER_CHANNEL_TYPE) types.add(i);
      }
      return types;
    }
    if (isSceneCategoryFeedback(push) || isDevCarIoFeedback(push)) {
      const types = new Set();
      const unlockChannel = resolveUnlockChannel(runtime);
      const lockChannel = resolveLockChannel(runtime);
      if (unlockChannel) types.add(unlockChannel.type);
      if (lockChannel) types.add(lockChannel.type);
      if (isDevCarIoFeedback(push)) types.add(KEY_POWER_CHANNEL_TYPE);
      return types;
    }
    if (isIoSnapshotFeedback(push)) {
      return collectIoSnapshotChannelTypes(runtime, push.data.io);
    }
    return new Set();
  }

  class RelayController {
    constructor(publishFn, runtime, loggerFn) {
      this.publishFn = publishFn;
      this.runtime = runtime;
      this.loggerFn = loggerFn;
    }

    publish(sid, data) {
      const root = { sid: sid, code: this.runtime.deviceCode, data: data };
      const payload = JSON.stringify(root);
      this.publishFn(this.runtime.publishTopic, payload);
      if (this.loggerFn) this.loggerFn('发送 [' + sid + '] ' + payload);
    }

    publishManagement(data) {
      this.publish(DEFAULT_SID, data);
    }

    publishControl(data) {
      this.publish(this.runtime.controlSid, data);
    }

    requestSwitchSnapshot() {
      this.publishManagement({ op: 10, ctr: 2 });
    }

    publishHomeConfig() {
      const cfg = this.runtime.voltageConfig;
      this.publishManagement({
        op: 6,
        freq: cfg && cfg.freq != null ? cfg.freq : 4320,
        val: cfg && cfg.value != null ? cfg.value : 210,
        gt: cfg && cfg.gt != null ? cfg.gt : 2,
        type: cfg && cfg.type != null ? cfg.type : 1,
        ud: cfg && cfg.ud != null ? cfg.ud : 2
      });
    }

    initAfterSubscribe() {
      this.requestSwitchSnapshot();
      setTimeout(() => {
        if (state.runtime !== this.runtime) return;
        try {
          this.publishHomeConfig();
          this.requestModuleSignal();
        } catch (e) {
          log('发送初始化配置失败：' + (e && e.message ? e.message : e));
        }
      }, 200);
    }

    requestModuleSignal() {
      this.publishManagement({ op: 31 });
    }

    queryStatus() {
      this.initAfterSubscribe();
    }

    resetDevice() {
      this.publishManagement({ op: 14 });
    }

    applyDeviceConfig(powerFailureMemory, rememberMomentaryState) {
      this.publishManagement({
        op: 7,
        jy: powerFailureMemory ? 1 : 0,
        cat: rememberMomentaryState ? '1' : '0'
      });
    }

    applyChannelOffTime(channels) {
      const off0 = channels[0] && channels[0].offTime ? channels[0].offTime : 0;
      const off1 = channels[1] && channels[1].offTime ? channels[1].offTime : 0;
      if (off0 <= 0 && off1 <= 0) return;
      this.publishManagement({ op: 24, off0: off0 > 0 ? off0 : 0, off1: off1 > 0 ? off1 : 0 });
    }

    reboot() {
      this.publish(DEFAULT_SID, { op: 33 });
    }

    setKeyPowerCut(enabled) {
      this.publishManagement({ op: 16, inf: enabled ? 4 : 5 });
    }

    baseControl(channel) {
      return { op: 2, type: channel.type, ur: this.runtime.userCode };
    }

    pressDown(channel) {
      const data = this.baseControl(channel);
      data.ud = 1;
      this.publishControl(data);
    }

    pressUp(channel) {
      const data = this.baseControl(channel);
      data.ud = 0;
      this.publishControl(data);
    }

    pulseMomentary(channel) {
      const data = this.baseControl(channel);
      data.op = 3;
      data.ud = 1;
      if (channel.offTime != null) data.offtime = channel.offTime;
      this.publishControl(data);
    }

    setSelfLockState(channel, turnOn) {
      const data = this.baseControl(channel);
      data.ud = turnOn ? 1 : 0;
      if (turnOn && channel.offTime != null) data.offtime = channel.offTime;
      this.publishControl(data);
    }

    toggleSelfLock(channel) {
      const data = this.baseControl(channel);
      data.ud = channel.sta === 1 ? 0 : 1;
      if (channel.offTime != null) data.offtime = channel.offTime;
      this.publishControl(data);
    }

    triggerInterlock(channel) {
      const data = this.baseControl(channel);
      data.op = 4;
      const suo = [];
      for (const ch of this.runtime.channels) {
        if (ch.mode === 'INTERLOCK') suo.push(ch.type);
      }
      data.suo = suo;
      this.publishControl(data);
    }

    smartMomentary(channel) {
      const count = channel.ddcs != null ? Math.max(channel.ddcs * 2, 0) : 0;
      const delayMs = channel.delay != null ? channel.delay * 1000 : 0;
      const intervalMs = channel.interval != null ? channel.interval * 1000 : 1000;
      const runtime = this.runtime;
      let on = true;
      let index = 0;
      const step = () => {
        if (state.runtime !== runtime || index >= count) return;
        const data = this.baseControl(channel);
        data.ud = on ? 1 : 0;
        try {
          this.publishControl(data);
        } catch (e) {
          log('智能点动发送失败：' + (e && e.message ? e.message : e));
          return;
        }
        on = !on;
        index++;
        setTimeout(step, intervalMs);
      };
      setTimeout(step, Math.max(delayMs, 0));
    }

    onChannelTap(channel) {
      if (channel.mode === 'SELF_LOCK') {
        this.toggleSelfLock(channel);
      } else if (channel.mode === 'MOMENTARY') {
        if (isMomentaryNewFirmware(this.runtime)) {
          this.pulseMomentary(channel);
        } else {
          this.pressDown(channel);
          const runtime = this.runtime;
          setTimeout(() => {
            if (state.runtime !== runtime) return;
            try {
              this.pressUp(channel);
            } catch (ignored) {
            }
          }, 200);
        }
      } else if (channel.mode === 'INTERLOCK') {
        this.triggerInterlock(channel);
      } else if (channel.mode === 'SMART_MOMENTARY') {
        this.smartMomentary(channel);
      }
    }
  }

  class WebMqtt {
    constructor(url, username, password) {
      this.url = url;
      this.username = username;
      this.password = password;
      this.clientId = 'web_' + randomHex(16);
      this.client = null;
      this.subscribed = new Set();
      this.connected = false;
      this.manual = false;
      this.hasConnected = false;
      this.heartbeatTimer = null;
      this.ackTimer = null;
      this.reconnectTimer = null;
      this.lastAck = 0;
      this.ackTopic = '/tp18/heart_ack/' + this.clientId;
      this.onMessage = null;
      this.onConnected = null;
      this.onLost = null;
    }

    setTopics(topics) {
      if (!topics) return;
      for (const topic of topics) {
        if (topic) this.subscribed.add(topic);
      }
    }

    subscribe(topics) {
      if (!topics) return;
      const added = [];
      for (const topic of topics) {
        if (topic && !this.subscribed.has(topic)) {
          this.subscribed.add(topic);
          added.push(topic);
        }
      }
      if (this.connected && added.length > 0) {
        this.subscribeInternal(added);
      } else if (this.connected) {
        this.subscribeInternal(Array.from(topics));
      }
    }

    start() {
      this.manual = false;
      this.connectOnce();
    }

    connectOnce() {
      if (this.manual || this.client) return;
      if (typeof mqtt === 'undefined') {
        log('MQTT 库未加载');
        return;
      }
      const client = mqtt.connect(this.url, {
        clientId: this.clientId,
        username: this.username,
        password: this.password,
        protocolVersion: 4,
        clean: true,
        keepalive: 60,
        connectTimeout: 20000,
        reconnectPeriod: 0,
        resubscribe: false
      });
      this.client = client;

      client.on('connect', () => {
        if (this.client !== client) return;
        const reconnect = this.hasConnected;
        this.hasConnected = true;
        this.connected = true;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.subscribeInternal(Array.from(this.subscribed));
        this.subscribeInternal([this.ackTopic]);
        this.startHeartbeat();
        log(reconnect ? 'MQTT 已重连' : 'MQTT 已连接');
        if (this.onConnected) this.onConnected(reconnect);
      });

      client.on('message', (topic, payload) => {
        if (this.client !== client) return;
        let text = '';
        try {
          text = new TextDecoder('utf-8').decode(payload).replace(/\u0000/g, '');
        } catch (ignored) {
          text = String(payload || '');
        }
        if (topic === this.ackTopic) {
          this.lastAck = Date.now();
          return;
        }
        if (this.onMessage) this.onMessage(topic, text);
      });

      client.on('close', () => {
        if (this.client !== client) return;
        this.client = null;
        this.connected = false;
        this.stopHeartbeat();
        log('MQTT 已断开，正在自动重连');
        if (this.onLost) this.onLost();
        this.scheduleReconnect();
      });

      client.on('error', (error) => {
        if (this.client !== client) return;
        log('MQTT 错误：' + (error && error.message ? error.message : error));
      });
    }

    scheduleReconnect() {
      if (this.manual || this.reconnectTimer) return;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.connectOnce();
      }, 1000);
    }

    subscribeInternal(topics) {
      if (!this.client || !this.connected) return;
      for (const topic of topics) {
        if (!topic) continue;
        try {
          this.client.subscribe(topic, { qos: 1 }, (error) => {
            if (error) log('订阅失败 ' + topic + '：' + (error.message || error));
          });
        } catch (e) {
          log('订阅异常 ' + topic + '：' + (e && e.message ? e.message : e));
        }
      }
    }

    publish(topic, payload) {
      if (!this.connected || !this.client) {
        throw new Error('MQTT 未连接');
      }
      this.client.publish(topic, payload, { qos: 1, retain: false }, (error) => {
        if (error) log('发送失败：' + (error.message || error));
      });
    }

    startHeartbeat() {
      this.stopHeartbeat();
      this.lastAck = 0;
      const tick = () => {
        if (!this.connected || this.manual || !this.client) return;
        this.subscribeInternal([this.ackTopic]);
        const sentAt = Date.now();
        this.lastAck = 0;
        try {
          this.publish('/tp18/heart/' + this.clientId, JSON.stringify({ sid: '3', code: this.clientId }));
        } catch (e) {
          log('心跳发送失败：' + (e && e.message ? e.message : e));
        }
        if (this.ackTimer) clearTimeout(this.ackTimer);
        this.ackTimer = setTimeout(() => {
          if (this.manual || !this.connected) return;
          if (this.lastAck < sentAt) {
            log('MQTT 心跳超时，准备重连');
            this.forceReconnect();
          }
        }, 10000);
      };
      tick();
      this.heartbeatTimer = setInterval(tick, 20000);
    }

    stopHeartbeat() {
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
      if (this.ackTimer) {
        clearTimeout(this.ackTimer);
        this.ackTimer = null;
      }
    }

    forceReconnect() {
      if (this.manual) return;
      const client = this.client;
      this.connected = false;
      this.stopHeartbeat();
      this.client = null;
      if (client) {
        try {
          client.end(true);
        } catch (ignored) {
        }
      }
      this.scheduleReconnect();
    }

    disconnect() {
      this.manual = true;
      this.connected = false;
      this.stopHeartbeat();
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      const client = this.client;
      this.client = null;
      if (client) {
        try {
          if (client.removeAllListeners) client.removeAllListeners();
          client.end(true);
        } catch (ignored) {
        }
      }
    }
  }

  function randomHex(length) {
    let out = '';
    const chars = '0123456789abcdef';
    const cryptoObj = window.crypto || window.msCrypto;
    if (cryptoObj && cryptoObj.getRandomValues) {
      const bytes = new Uint8Array(Math.ceil(length / 2));
      cryptoObj.getRandomValues(bytes);
      for (let i = 0; i < bytes.length; i++) {
        out += ('0' + bytes[i].toString(16)).slice(-2);
      }
      return out.slice(0, length);
    }
    while (out.length < length) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  function normalizeChannelName(value) {
    return String(value == null ? '' : value).trim().toLowerCase()
      .replace(/[\s\-_/.]/g, '')
      .replace(/·/g, '');
  }

  function matchesChannelAction(rawName, action) {
    const name = normalizeChannelName(rawName);
    if (action === 'unlock') return name.includes('开锁') || name.includes('解锁') || name.includes('开门') || name.includes('unlock');
    if (action === 'lock') return name.includes('关锁') || name.includes('闭锁') || name.includes('锁车') || name.includes('上锁') || (name.includes('lock') && !name.includes('unlock'));
    if (action === 'window') return name.includes('升窗') || name.includes('关窗') || name.includes('车窗') || name.includes('window');
    if (action === 'trunk') return name.includes('尾箱') || name.includes('尾门') || name.includes('后备箱') || name.includes('后背箱') || name.includes('trunk');
    if (action === 'mult') return name.includes('多功能') || name.includes('多用途') || name.includes('mult');
    if (action === 'power') return name.includes('钥匙') || name.includes('通电') || name.includes('供电') || name.includes('上电') || name.includes('acc') || name.includes('电源') || name.includes('power');
    if (action === 'ignition') return name.includes('点火') || name.includes('启动') || name.includes('ignition') || name.includes('start');
    if (action === 'aircon') return name.includes('空调') || name.includes('ac') || name.includes('aircondition') || name.includes('airconditioner') || name.includes('制冷') || name.includes('冷风') || name.includes('暖风');
    return false;
  }

  function channelAt(index) {
    const channels = state.runtime ? state.runtime.channels : null;
    return channelAtIn(channels, index);
  }

  function channelAtIn(channels, index) {
    if (!channels || index < 0 || index >= channels.length) return null;
    return channels[index];
  }

  function defaultChannelTitle(index) {
    if (index < 0 || index >= DEFAULT_CHANNEL_TITLES.length) return '通道' + (index + 1);
    return DEFAULT_CHANNEL_TITLES[index];
  }

  function resolveChannelTitle(channel, index) {
    const fallback = defaultChannelTitle(index);
    if (!channel) return fallback;
    const name = String(channel.name || '').trim();
    if (!name || name === '通道' + (index + 1)) return fallback;
    return name;
  }

  function findChannelByAction(channels, occupied, action) {
    if (!channels) return null;
    for (const channel of channels) {
      if (occupied.has(channel.type)) continue;
      if (matchesChannelAction(channel.name, action)) return channel;
    }
    return null;
  }

  function resolveChannelByAction(channels, occupied, action, fallbackIndex) {
    const matched = findChannelByAction(channels, occupied, action);
    if (matched) {
      occupied.add(matched.type);
      return matched;
    }
    const fallback = channelAtIn(channels, fallbackIndex);
    if (fallback && !occupied.has(fallback.type)) {
      occupied.add(fallback.type);
      return fallback;
    }
    return null;
  }

  function resolveChannelByActionSimple(action, fallbackIndex) {
    const channels = state.runtime ? state.runtime.channels : null;
    if (!channels) return null;
    return resolveChannelByAction(channels, new Set(), action, fallbackIndex);
  }

  function resolveControlChannels() {
    const channels = state.runtime ? state.runtime.channels : null;
    const occupied = new Set();
    const pick = (slot, action, fallbackIndex) => {
      const boundType = state.bindings.has(slot) ? state.bindings.get(slot) : null;
      if (boundType !== null && boundType < WINDOW_UP) {
        const bound = channelAtIn(channels, boundType);
        if (bound && !occupied.has(bound.type)) {
          occupied.add(bound.type);
          return bound;
        }
      }
      return resolveChannelByAction(channels, occupied, action, fallbackIndex);
    };
    return {
      unlock: pick(0, 'unlock', 0),
      lock: pick(1, 'lock', 1),
      window: pick(2, 'window', 2),
      trunk: pick(3, 'trunk', 3),
      power: pick(4, 'power', 2),
      ignition: pick(5, 'ignition', 5),
      aircon: pick(6, 'aircon', 6)
    };
  }

  function functionName(key, fallback) {
    const value = state.functionNames[key];
    return value && String(value).trim() ? String(value).trim() : fallback;
  }

  function functionTitle(value) {
    if (value === WINDOW_UP) return functionName('close2', '升窗');
    if (value === WINDOW_DOWN) return functionName('open2', '降窗');
    if (value === FLOW_START) return functionName('qidong', '启动');
    if (value === FLOW_STOP) return functionName('xihuo', '熄火');
    if (value === FUNCTION_UNLOCK) return functionName('open', '开锁');
    if (value === FUNCTION_LOCK) return functionName('close', '关锁');
    if (value === FUNCTION_TRUNK) return functionName('back', '后备箱');
    if (value === FUNCTION_MULTI) return functionName('duo', '多功能');
    if (value === FUNCTION_AIRCON) return functionName('kong', '空调');
    if (value === FUNCTION_WASH) return functionName('xiche', '洗车模式');
    return '通道' + (value + 1);
  }

  function resolveFunctionChannel(binding) {
    if (binding === FUNCTION_UNLOCK) return resolveChannelByActionSimple('unlock', 0);
    if (binding === FUNCTION_LOCK) return resolveChannelByActionSimple('lock', 1);
    if (binding === FUNCTION_TRUNK) return resolveChannelByActionSimple('trunk', 3);
    if (binding === FUNCTION_MULTI) return resolveChannelByActionSimple('mult', -1);
    if (binding === FUNCTION_AIRCON) return resolveChannelByActionSimple('aircon', 6);
    return null;
  }

  function iconForFunction(binding) {
    if (binding === FUNCTION_UNLOCK) return 'unlock';
    if (binding === FUNCTION_LOCK) return 'lock';
    if (binding === FUNCTION_TRUNK) return 'trunk';
    if (binding === FUNCTION_MULTI) return 'multi';
    if (binding === FUNCTION_AIRCON) return 'aircon';
    if (binding === FUNCTION_WASH) return 'wash';
    if (binding === FLOW_START || binding === FLOW_STOP) return 'power';
    if (binding === WINDOW_UP) return 'window';
    if (binding === WINDOW_DOWN) return 'windowDown';
    return 'multi';
  }

  function defaultChannelIcon(index) {
    if (index === 0) return 'unlock';
    if (index === 1) return 'lock';
    if (index === 2) return 'window';
    if (index === 3) return 'trunk';
    if (index === 4 || index === 5) return 'power';
    if (index === 6) return 'aircon';
    return 'multi';
  }

  function iconForChannel(channel, fallbackIndex) {
    if (channel) {
      const name = channel.name;
      if (matchesChannelAction(name, 'unlock')) return 'unlock';
      if (matchesChannelAction(name, 'lock')) return 'lock';
      if (matchesChannelAction(name, 'window')) return 'window';
      if (matchesChannelAction(name, 'trunk')) return 'trunk';
      if (matchesChannelAction(name, 'aircon')) return 'aircon';
      if (matchesChannelAction(name, 'power')) return 'power';
      if (matchesChannelAction(name, 'ignition')) return 'power';
    }
    return defaultChannelIcon(fallbackIndex);
  }

  function setIconButton(el, iconName, label) {
    el.innerHTML = '<span class="icon-badge">' + (ICONS[iconName] || ICONS.multi) + '</span><span class="label"></span>';
    const textEl = el.querySelector('.label');
    if (textEl) textEl.textContent = label;
    el.style.display = '';
  }

  function styleRelayButton(el, channel, enabled, labelIndex) {
    el.classList.remove('on', 'disabled', 'unknown');
    if (!channel) {
      el.classList.add('disabled');
      return;
    }
    const isAircon = labelIndex === 6;
    const airconUnknown = isAircon && !state.serverConfirmed.has(channel.type);
    const isPrimaryLock = labelIndex === PRIMARY_LOCK_SELECTION_UNLOCK || labelIndex === PRIMARY_LOCK_SELECTION_LOCK;
    const stateless = labelIndex === 2 || labelIndex === 3;
    if (airconUnknown) {
      el.classList.add('unknown');
      return;
    }
    if (!enabled) {
      el.classList.add('disabled');
      return;
    }
    if (isPrimaryLock || stateless) {
      el.classList.add('off');
      return;
    }
    if (channel.sta === 1) el.classList.add('on');
    else el.classList.add('off');
  }

  function attachPressHandlers(el, slot) {
    let timer = null;
    let longPressed = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let active = false;
    const cancelTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      active = true;
      moved = false;
      longPressed = false;
      startX = e.clientX;
      startY = e.clientY;
      cancelTimer();
      timer = setTimeout(() => {
        if (!active || moved) return;
        longPressed = true;
        if (typeof el._onLongPress === 'function') el._onLongPress();
      }, HOME_BUTTON_LONG_PRESS_MS);
      if (typeof el._onDown === 'function') {
        try {
          el._onDown();
        } catch (err) {
          toast(err && err.message ? err.message : '操作失败');
        }
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!active) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
        moved = true;
        cancelTimer();
      }
    });
    const finish = (cancelled) => {
      if (!active) return;
      active = false;
      cancelTimer();
      if (typeof el._onUp === 'function') {
        try {
          el._onUp();
        } catch (err) {
          toast(err && err.message ? err.message : '操作失败');
        }
      }
      if (!cancelled && !longPressed && !moved && typeof el._onTap === 'function') {
        try {
          el._onTap();
        } catch (err) {
          toast(err && err.message ? err.message : '操作失败');
        }
      }
    };
    el.addEventListener('pointerup', () => finish(false));
    el.addEventListener('pointercancel', () => finish(true));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('dragstart', (e) => e.preventDefault());
  }

  function updateHeader() {
    const name = (state.deviceName || '').trim();
    $('tvDeviceName').textContent = name || '未初始';
    const status = state.currentDeviceStatus === 1 ? '在线' : (state.currentDeviceStatus === 0 ? '离线' : '');
    const statusEl = $('tvOnlineStatus');
    const dotEl = $('onlineDot');
    statusEl.textContent = status;
    statusEl.classList.toggle('hidden', !status);
    dotEl.classList.toggle('hidden', !status);
    dotEl.classList.toggle('online', state.currentDeviceStatus === 1);
    dotEl.classList.toggle('offline', state.currentDeviceStatus !== 1);
  }

  function updateVoltageText() {
    const voltage = state.runtime && state.runtime.voltageText && state.runtime.voltageText.trim() ? state.runtime.voltageText : '-';
    $('tvVoltage').textContent = '电压：' + voltage;
  }

  function resolveSignalLevel(percent) {
    if (percent == null) return 0;
    if (percent <= 40) return 1;
    if (percent <= 55) return 2;
    if (percent <= 80) return 3;
    return 4;
  }

  function renderSignalIcon(level) {
    const bars = [
      [3, 16, 3, 4],
      [8, 12, 3, 8],
      [13, 8, 3, 12],
      [18, 4, 3, 16]
    ];
    let content = '';
    for (let i = 0; i < bars.length; i++) {
      const bar = bars[i];
      const fill = i < level ? '#2F6BFF' : '#CBD5E1';
      content += '<rect x="' + bar[0] + '" y="' + bar[1] + '" width="' + bar[2] + '" height="' + bar[3] + '" rx="1" fill="' + fill + '"/>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + content + '</svg>';
  }

  function updateSignalText() {
    const runtime = state.runtime;
    const value = runtime && runtime.rssiValue != null ? runtime.rssiValue : null;
    const level = resolveSignalLevel(runtime ? runtime.rssiPercent : null);
    const icon = $('signalIcon');
    if (icon) icon.innerHTML = renderSignalIcon(level);
    const label = $('tvSignal');
    if (label) label.textContent = '4G';
    const chip = $('signalChip');
    if (chip) {
      chip.setAttribute('aria-label', value == null ? '模块信号未知' : '模块信号 ' + value + '，最大 31，' + level + ' 格');
      chip.title = value == null ? '模块信号未知' : '模块信号 ' + value + ' / 31';
    }
  }

  function updateVehicleStatusViews() {
    const channels = state.runtime ? state.runtime.channels : null;
    let channelLocked = null;
    if (channels) {
      const unlockChannel = channels[0] || null;
      const lockChannel = channels[1] || null;
      const unlockOn = !!unlockChannel && unlockChannel.sta === 1;
      const lockOn = !!lockChannel && lockChannel.sta === 1;
      if (lockOn && !unlockOn) channelLocked = true;
      else if (unlockOn && !lockOn) channelLocked = false;
    }
    if (channelLocked !== null) {
      const selection = channelLocked ? PRIMARY_LOCK_SELECTION_LOCK : PRIMARY_LOCK_SELECTION_UNLOCK;
      if (state.primaryLockSelection !== selection) {
        state.primaryLockSelection = selection;
        savePrimaryLockSelection();
      }
    }
    const unlocked = channelLocked !== null ? !channelLocked : state.primaryLockSelection === PRIMARY_LOCK_SELECTION_UNLOCK;
    $('tvDoorLockStatus').textContent = unlocked ? '已解锁' : '已上锁';
    const lockDot = $('lockDot');
    lockDot.className = 'pill-dot ' + (unlocked ? 'warn' : 'on');

    const keyState = state.runtime && state.runtime.keyPowerState != null ? state.runtime.keyPowerState : 0;
    if (state.deviceId) storageSet(STORAGE.vehiclePower(state.deviceId), keyState === 1 ? '1' : '0');
    const powered = keyState === 1;
    $('tvPowerStatus').textContent = powered ? '已通电' : '未通电';
    const powerDot = $('powerDot');
    powerDot.className = 'pill-dot ' + (powered ? 'on' : 'off');
  }

  function updateCenterUI() {
    const center = $('btnCenter');
    center.classList.toggle('active', state.centerActive);
    center.disabled = state.centerRunning;
    $('centerLabel').textContent = functionTitle(state.centerActive ? FLOW_STOP : FLOW_START);
    $('centerSub').textContent = state.centerActive ? 'STOP' : 'START';
  }

  function savePrimaryLockSelection() {
    if (!state.deviceId) return;
    storageSet(STORAGE.primaryLock(state.deviceId), state.primaryLockSelection);
  }

  function loadDevicePrefs(devId) {
    state.bindings = new Map();
    const raw = storageGet(STORAGE.bindings(devId), '');
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') {
          for (const key of Object.keys(obj)) {
            const slot = Number(key);
            const value = Number(obj[key]);
            if (Number.isFinite(slot) && Number.isFinite(value)) state.bindings.set(slot, value);
          }
        }
      } catch (ignored) {
      }
    }
    const primary = storageGet(STORAGE.primaryLock(devId), '');
    state.primaryLockSelection = primary === '0' ? PRIMARY_LOCK_SELECTION_UNLOCK : (primary === '1' ? PRIMARY_LOCK_SELECTION_LOCK : PRIMARY_LOCK_SELECTION_NONE);
    state.centerActive = storageGet(STORAGE.centerActive(devId), '0') === '1';
    const lpc = storageGet(STORAGE.lockPowerCut(devId), null);
    state.lockPowerCutOverride = lpc === null ? null : (lpc === '1' || lpc === 'true');
  }

  function saveBindings() {
    if (!state.deviceId) return;
    const obj = {};
    for (const [slot, value] of state.bindings.entries()) obj[slot] = value;
    storageSet(STORAGE.bindings(state.deviceId), JSON.stringify(obj));
  }

  function isStatelessActionButton(labelIndex) {
    return labelIndex === 2 || labelIndex === 3;
  }

  function syncInitialAirconStateFromConfig() {
    const aircon = resolveAirconChannel();
    if (aircon && isBinary(aircon.sta)) state.serverConfirmed.add(aircon.type);
  }

  function resolveAirconChannel() {
    const channels = state.runtime ? state.runtime.channels : null;
    return resolveChannelByAction(channels, new Set(), 'aircon', 6);
  }

  function resolvePowerChannel() {
    return resolveChannelByActionSimple('power', 2);
  }

  function bindRelayButtons() {
    const channels = resolveControlChannels();
    bindHomeButton($('tile0'), 0, channels.unlock);
    bindHomeButton($('tile1'), 1, channels.lock);
    bindHomeButton($('tile2'), 2, channels.window);
    bindHomeButton($('tile3'), 3, channels.trunk);
    bindCustomButton($('tile6'), 6, false);
    bindCustomButton($('tile7'), WASH_BINDING_SLOT, true);
    updateCenterUI();
    updateVoltageText();
    updateSignalText();
    updateVehicleStatusViews();
    updateHeader();
  }

  function bindHomeButton(button, slot, fallbackChannel) {
    const binding = state.bindings.has(slot) ? state.bindings.get(slot) : null;
    if (binding === WINDOW_UP) return bindWindowButton(button, slot, true);
    if (binding === WINDOW_DOWN) return bindWindowButton(button, slot, false);
    if (binding === FLOW_START) return bindFlowButton(button, slot, true);
    if (binding === FLOW_STOP) return bindFlowButton(button, slot, false);
    if (binding === FUNCTION_WASH) return bindWashButton(button);
    if (binding !== null && binding >= FUNCTION_UNLOCK) return bindFunctionButton(button, binding);
    if (binding !== null && binding < WINDOW_UP) return bindButton(button, channelAt(binding), binding, true, slot);
    if (binding === null && slot === 0) return bindLockActionButton(button, true);
    if (binding === null && slot === 1) return bindLockActionButton(button, false);
    if (binding === null && slot === 2) return bindWindowButton(button, slot, true);
    return bindButton(button, fallbackChannel, slot, false, slot);
  }

  function bindCustomButton(button, slot, defaultWash) {
    const binding = state.bindings.has(slot) ? state.bindings.get(slot) : null;
    if (binding === null) {
      if (defaultWash) return bindWashButton(button);
      setIconButton(button, 'multi', '长按选择功能');
      styleRelayButton(button, null, false, slot);
      button._onTap = () => toast('请长按选择功能');
      button._onDown = null;
      button._onUp = null;
      return;
    }
    if (binding === WINDOW_UP) return bindWindowButton(button, slot, true);
    if (binding === WINDOW_DOWN) return bindWindowButton(button, slot, false);
    if (binding === FLOW_START) return bindFlowButton(button, slot, true);
    if (binding === FLOW_STOP) return bindFlowButton(button, slot, false);
    if (binding >= FUNCTION_UNLOCK) return bindFunctionButton(button, binding);
    return bindButton(button, channelAt(binding), binding, true, slot);
  }

  function bindWashButton(button) {
    const title = functionTitle(FUNCTION_WASH);
    const synthetic = { type: 2002, name: title, sta: state.runtime && state.runtime.washActive === true ? 1 : 0, mode: 'SELF_LOCK' };
    setIconButton(button, 'wash', title);
    styleRelayButton(button, synthetic, !!state.runtime, 9);
    button._onTap = () => {
      if (!state.runtime) return toast('请先加载设备');
      executeWashScene();
    };
    button._onDown = null;
    button._onUp = null;
  }

  function bindFlowButton(button, slot, start) {
    setIconButton(button, 'power', functionTitle(start ? FLOW_START : FLOW_STOP));
    styleRelayButton(button, state.runtime ? { type: 2000, sta: 0, mode: 'SELF_LOCK' } : null, !!state.controller, slot >= 6 ? 2 : slot);
    button._onTap = () => {
      if (!state.runtime) return toast('请先加载设备');
      executeCenterScene(start);
    };
    button._onDown = null;
    button._onUp = null;
  }

  function bindFunctionButton(button, binding) {
    if (binding === FUNCTION_WASH) return bindWashButton(button);
    if (binding === FUNCTION_UNLOCK || binding === FUNCTION_LOCK) {
      return bindLockActionButton(button, binding === FUNCTION_UNLOCK);
    }
    const title = functionTitle(binding);
    const channel = resolveFunctionChannel(binding);
    if (!channel || channel.mode === 'HIDDEN') {
      setIconButton(button, iconForFunction(binding), title);
      styleRelayButton(button, null, false, binding === FUNCTION_TRUNK || binding === FUNCTION_MULTI ? 3 : 6);
      button._onTap = () => toast('未配置' + title + '通道，长按可选择功能');
      button._onDown = null;
      button._onUp = null;
      return;
    }
    bindButton(button, channel, channel.type);
    setIconButton(button, iconForFunction(binding), title);
  }

  function bindLockActionButton(button, unlock) {
    const title = functionTitle(unlock ? FUNCTION_UNLOCK : FUNCTION_LOCK);
    const labelIndex = unlock ? PRIMARY_LOCK_SELECTION_UNLOCK : PRIMARY_LOCK_SELECTION_LOCK;
    const synthetic = { type: unlock ? 0 : 1, name: title, sta: 0, mode: 'SELF_LOCK' };
    setIconButton(button, unlock ? 'unlock' : 'lock', title);
    styleRelayButton(button, synthetic, !!state.runtime, labelIndex);
    button._onTap = () => {
      if (!state.runtime) return toast('请先加载设备');
      executeLockScene(unlock);
    };
    button._onDown = null;
    button._onUp = null;
  }

  function bindWindowButton(button, slot, up) {
    const title = functionTitle(up ? WINDOW_UP : WINDOW_DOWN);
    const synthetic = { type: 2000 + (up ? 0 : 1), name: title, sta: 0, mode: 'SELF_LOCK' };
    setIconButton(button, up ? 'window' : 'windowDown', title);
    styleRelayButton(button, synthetic, !!state.runtime, slot >= 6 ? 2 : slot);
    button._onTap = () => {
      if (!state.runtime) return toast('请先加载设备');
      executeWindowScene(up);
    };
    button._onDown = null;
    button._onUp = null;
  }

  function resolveLockUnlockAction(channel, labelIndex) {
    if (labelIndex === PRIMARY_LOCK_SELECTION_UNLOCK) return true;
    if (labelIndex === PRIMARY_LOCK_SELECTION_LOCK) return false;
    return null;
  }

  function resolveExpectedStateForTap(channel) {
    if (!channel) return null;
    if (channel.mode === 'SELF_LOCK') return channel.sta === 1 ? 0 : 1;
    if (channel.mode === 'INTERLOCK') return 1;
    return null;
  }

  function resolveResultActionText(expectedState) {
    if (expectedState === null) return '执行';
    return expectedState === 1 ? '开启' : '关闭';
  }

  function shouldRequireServerConfirmation(channel, labelIndex, expectedState) {
    if (!channel) return false;
    return expectedState !== null || !isStatelessActionButton(labelIndex);
  }

  function bindButton(button, channel, labelIndex, rawChannelBinding, bindingSlot) {
    const raw = rawChannelBinding === true;
    const actionIndex = raw ? RAW_CHANNEL_INDEX : labelIndex;
    const displayIndex = raw ? (channel ? channel.type : labelIndex) : labelIndex;
    const iconName = iconForChannel(channel, displayIndex);
    const label = resolveChannelTitle(channel, displayIndex);

    if (!channel || channel.mode === 'HIDDEN') {
      if (channel) button.style.display = 'none';
      else button.style.display = '';
      setIconButton(button, iconName, label);
      styleRelayButton(button, null, false, actionIndex);
      button._onTap = () => toast('通道未配置，长按可选择功能');
      button._onDown = null;
      button._onUp = null;
      return;
    }

    setIconButton(button, iconName, label);
    styleRelayButton(button, channel, !!state.controller, actionIndex);

    const lockAction = resolveLockUnlockAction(channel, actionIndex);
    if (lockAction !== null) {
      button._onTap = () => {
        if (!state.runtime) return toast('请先加载设备');
        executeLockScene(lockAction);
      };
      button._onDown = null;
      button._onUp = null;
      return;
    }

    if (!state.controller) {
      button._onTap = () => toast('请先连接 MQTT');
      button._onDown = null;
      button._onUp = null;
      return;
    }

    if (channel.mode === 'MOMENTARY' && state.runtime && !isMomentaryNewFirmware(state.runtime)) {
      button._onTap = null;
      button._onDown = () => {
        if (!state.controller) return;
        applyPrimaryLockSelection(actionIndex);
        runChannelTask(channel, displayIndex, '通道' + (channel.type + 1) + ' 按下', null, '执行', () => state.controller.pressDown(channel));
      };
      button._onUp = () => {
        if (!state.controller) return;
        runChannelTask(channel, displayIndex, '通道' + (channel.type + 1) + ' 松开', null, '执行', () => state.controller.pressUp(channel));
      };
      return;
    }

    button._onTap = () => {
      applyPrimaryLockSelection(actionIndex);
      const expectedState = resolveExpectedStateForTap(channel);
      runChannelTask(channel, displayIndex, '操作通道' + (channel.type + 1), expectedState, resolveResultActionText(expectedState), () => {
        state.controller.onChannelTap(channel);
      });
    };
    button._onDown = null;
    button._onUp = null;
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function closeModal() {
    const root = $('modalRoot');
    if (root) root.innerHTML = '';
  }

  function findCarModel(id) {
    for (const model of CAR_MODELS) {
      if (model.id === id) return model;
    }
    return CAR_MODELS[0];
  }

  function applyCarModel(id, options) {
    const model = findCarModel(id);
    state.carModel = model.id;
    storageSet(STORAGE.carModel, model.id);
    const stage = $('heroStage');
    const img = $('heroCar');
    const nameEl = $('heroModelName');
    if (!stage || !img) return;
    stage.style.setProperty('--car-glow', model.glow);
    stage.style.setProperty('--car-glow-2', model.glow2);
    if (nameEl) nameEl.textContent = model.name;
    const animate = !!(options && options.animate);
    if (animate && img.getAttribute('src') !== model.file) {
      stage.classList.add('switching');
      clearTimeout(applyCarModel._timer);
      applyCarModel._timer = setTimeout(() => {
        img.src = model.file;
        const reveal = () => {
          requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('switching')));
        };
        if (img.complete) reveal();
        else img.addEventListener('load', function onLoad() {
          img.removeEventListener('load', onLoad);
          reveal();
        });
        setTimeout(() => stage.classList.remove('switching'), 450);
      }, 170);
    } else {
      img.src = model.file;
    }
  }

  function showCarChooser() {
    const root = $('modalRoot');
    if (!root) return;
    let html = '<div class="modal-card"><div class="modal-title">选择车模</div>' +
      '<div class="dialog-subtitle">长按车模可随时切换</div><div class="car-grid">';
    CAR_MODELS.forEach((model) => {
      html += '<button class="car-option' + (model.id === state.carModel ? ' active' : '') + '" data-car="' + model.id + '" type="button">' +
        '<img src="' + model.file + '" alt="' + esc(model.name) + '" loading="lazy">' +
        '<span class="car-name"><span class="car-swatch" style="background:' + model.swatch + '"></span>' + esc(model.name) + '</span>' +
        '</button>';
    });
    html += '</div><button id="modalCancel" class="btn-secondary" type="button">取消</button></div>';
    root.innerHTML = html;
    root.querySelectorAll('.car-option').forEach((el) => {
      el.onclick = () => {
        const id = el.dataset.car;
        closeModal();
        applyCarModel(id, { animate: true });
        toast('已切换车模：' + findCarModel(id).name);
      };
    });
    $('modalCancel').onclick = closeModal;
  }

  function hookCarLongPress() {
    const stage = $('heroStage');
    if (!stage) return;
    let timer = null;
    let active = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    const cancelTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      active = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      stage.classList.add('pressing');
      cancelTimer();
      timer = setTimeout(() => {
        if (!active || moved) return;
        stage.classList.remove('pressing');
        showCarChooser();
      }, 550);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!active) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
        moved = true;
        cancelTimer();
        stage.classList.remove('pressing');
      }
    });
    const finish = () => {
      if (!active) return;
      active = false;
      cancelTimer();
      stage.classList.remove('pressing');
    };
    stage.addEventListener('pointerup', finish);
    stage.addEventListener('pointercancel', finish);
    stage.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') finish();
    });
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    stage.addEventListener('dragstart', (e) => e.preventDefault());
  }

  function showLoginOverlay() {
    const overlay = $('loginOverlay');
    if (!overlay) return;
    overlay.classList.remove('hidden');
    const phoneInput = $('loginPhone');
    if (phoneInput && !phoneInput.value) {
      phoneInput.value = storageGet(STORAGE.phone, '') || '';
    }
    const passInput = $('loginPassword');
    if (passInput) passInput.value = '';
    const errorEl = $('loginError');
    if (errorEl) errorEl.textContent = '';
  }

  function hideLoginOverlay() {
    const overlay = $('loginOverlay');
    if (overlay) overlay.classList.add('hidden');
  }

  function showLicenseOverlay(deviceCode) {
    hideLoginOverlay();
    const overlay = $('licenseOverlay');
    if (!overlay) return;
    overlay.classList.remove('hidden');
    const codeEl = $('licenseDeviceCode');
    if (codeEl) codeEl.textContent = deviceCode || '--------';
    const errorEl = $('licenseError');
    if (errorEl) errorEl.textContent = '';
    const input = $('licenseInput');
    if (input) input.value = '';
  }

  function hideLicenseOverlay() {
    const overlay = $('licenseOverlay');
    if (overlay) overlay.classList.add('hidden');
  }

  function ensureLicensed() {
    if (state.licensed) return true;
    showLicenseOverlay(state.deviceCode);
    return false;
  }

  async function initLicenseGate() {
    const license = window.FgcLicense;
    if (!license) {
      state.licensed = false;
      showLicenseOverlay('');
      const errorEl = $('licenseError');
      if (errorEl) errorEl.textContent = '授权模块未加载';
      return;
    }
    try {
      const result = await license.init();
      state.deviceCode = result && result.deviceCode ? result.deviceCode : '';
      if (result && result.licensed) {
        state.licensed = true;
        hideLicenseOverlay();
        maybeShowDevicePrompt();
      } else {
        state.licensed = false;
        showLicenseOverlay(state.deviceCode);
      }
    } catch (e) {
      state.licensed = false;
      showLicenseOverlay('');
      const message = errMsg(e);
      const errorEl = $('licenseError');
      if (errorEl) errorEl.textContent = message;
      log('授权初始化失败：' + message);
    }
  }

  async function doActivateLicense() {
    if (state.activatingLicense) return;
    const input = $('licenseInput');
    const errorEl = $('licenseError');
    const code = input ? input.value : '';
    if (!String(code || '').trim()) {
      if (errorEl) errorEl.textContent = '请输入授权码';
      return;
    }
    const license = window.FgcLicense;
    if (!license) {
      if (errorEl) errorEl.textContent = '授权模块未加载';
      return;
    }
    state.activatingLicense = true;
    const button = $('btnActivateLicense');
    if (button) button.disabled = true;
    if (errorEl) errorEl.textContent = '';
    try {
      const result = await license.activate(code);
      if (!result || !result.ok) {
        const message = result && result.error ? result.error : '授权码无效';
        if (errorEl) errorEl.textContent = message;
        log('授权失败：' + message);
        return;
      }
      state.licensed = true;
      if (result.deviceCode) state.deviceCode = result.deviceCode;
      log('授权成功，设备码：' + state.deviceCode);
      hideLicenseOverlay();
      toast('授权成功');
      maybeShowDevicePrompt();
    } catch (e) {
      const message = errMsg(e);
      if (errorEl) errorEl.textContent = message;
      log('授权失败：' + message);
    } finally {
      state.activatingLicense = false;
      if (button) button.disabled = false;
    }
  }

  function bindLicenseUi() {
    const activateBtn = $('btnActivateLicense');
    if (activateBtn) activateBtn.addEventListener('click', doActivateLicense);
    const input = $('licenseInput');
    if (input) {
      input.addEventListener('input', (event) => {
        if (event && event.isComposing) return;
        const raw = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        input.value = raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw;
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') doActivateLicense();
      });
    }
    const copyBtn = $('btnCopyDeviceCode');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const deviceCode = state.deviceCode;
        if (!deviceCode) {
          toast('设备码暂不可用');
          return;
        }
        try {
          if (!navigator.clipboard || !navigator.clipboard.writeText) {
            throw new Error('clipboard unavailable');
          }
          await navigator.clipboard.writeText(deviceCode);
          toast('设备码已复制');
        } catch (ignored) {
          toast('请长按设备码手动复制');
        }
      });
    }
  }

  function showLoading(text) {
    const root = $('modalRoot');
    if (!root) return;
    root.innerHTML = '<div class="modal-card"><div class="dialog-title">加载中</div><div class="dialog-subtitle">' + esc(text || '请稍候…') + '</div></div>';
  }

  function showInfoDialog(title, message) {
    const root = $('modalRoot');
    if (!root) return;
    root.innerHTML = '<div class="modal-card">' +
      '<div class="modal-title">' + esc(title) + '</div>' +
      '<div class="dialog-subtitle">' + esc(message) + '</div>' +
      '<button id="modalOk" class="btn-primary" type="button">确定</button>' +
      '</div>';
    $('modalOk').onclick = closeModal;
  }

  function showConfirmDialog(title, message, onConfirm) {
    const root = $('modalRoot');
    if (!root) return;
    root.innerHTML = '<div class="modal-card">' +
      '<div class="modal-title">' + esc(title) + '</div>' +
      '<div class="dialog-subtitle">' + esc(message) + '</div>' +
      '<button id="modalConfirm" class="btn-primary" type="button">确定</button>' +
      '<button id="modalCancel" class="btn-secondary" type="button">取消</button>' +
      '</div>';
    $('modalConfirm').onclick = () => {
      closeModal();
      onConfirm();
    };
    $('modalCancel').onclick = closeModal;
  }

  function showDeviceSelection(devices) {
    const root = $('modalRoot');
    if (!root) return;
    const list = devices || [];
    let html = '<div class="modal-card">' +
      '<div class="modal-title">选择设备</div>' +
      '<div class="dialog-subtitle">共 ' + list.length + ' 台设备，请选择一台绑定</div>' +
      '<div class="option-list">';
    list.forEach((device, index) => {
      const name = device && device.devName && String(device.devName).trim() ? String(device.devName).trim() : '未命名设备';
      const status = device && device.status === 1 ? '在线' : (device && device.status === 0 ? '离线' : '未知');
      const devId = device && device.devId ? String(device.devId).trim() : '-';
      html += '<button class="option-item" data-index="' + index + '" type="button">' +
        '<span>' + esc(name) + '</span><span class="sub">' + esc(deviceStatusText(device)) + ' · ' + esc(devId) + '</span></button>';
    });
    html += '</div><button id="modalCancelDevice" class="btn-secondary" type="button">取消</button></div>';
    root.innerHTML = html;
    root.querySelectorAll('.option-item').forEach((el) => {
      el.onclick = () => {
        const idx = Number(el.dataset.index);
        const device = list[idx];
        const devId = device && device.devId ? String(device.devId).trim() : '';
        if (!devId) {
          toast('该设备缺少 devId');
          return;
        }
        storageSet(STORAGE.deviceId, devId);
        log('已选择设备：' + describeDevice(device));
        closeModal();
        loadDevice(devId);
      };
    });
    $('modalCancelDevice').onclick = () => {
      closeModal();
      if (!(storageGet(STORAGE.deviceId, '') || '').trim()) {
        toast('未绑定设备，可通过菜单“切换设备”重新选择');
      }
    };
  }

  function describeDevice(device) {
    if (!device) return '-';
    const name = device.devName && String(device.devName).trim() ? String(device.devName).trim() : '未命名设备';
    const devId = device.devId && String(device.devId).trim() ? String(device.devId).trim() : '-';
    const code = device.code && String(device.code).trim() ? String(device.code).trim() : '-';
    return name + '（devId=' + devId + '，编码=' + code + '，状态=' + deviceStatusText(device) + '）';
  }

  function deviceStatusText(device) {
    if (!device || device.status == null) return '未知';
    return device.status === 1 ? '在线' : '离线';
  }

  function showMainMenu() {
    const root = $('modalRoot');
    if (!root) return;
    const effectivePowerCut = state.lockPowerCutOverride !== null
      ? state.lockPowerCutOverride
      : isLockPowerCutEnabled(state.scnRoot);
    const logVisible = !$('logSection').classList.contains('hidden');
    const items = [
      { id: 'refresh', label: '刷新数据' },
      { id: 'switch', label: '切换设备' },
      { id: 'powerCut', label: '锁车断电：' + (effectivePowerCut ? '开启' : '关闭'), sub: '仅本机' },
      { id: 'log', label: logVisible ? '隐藏日志' : '显示日志' },
      { id: 'reset', label: '设备复位' },
      { id: 'logout', label: '退出账号', danger: true }
    ];
    let html = '<div class="modal-card"><div class="modal-title">菜单</div><div class="option-list">';
    items.forEach((item) => {
      html += '<button class="option-item' + (item.danger ? ' danger' : '') + '" data-action="' + item.id + '" type="button">' +
        '<span>' + esc(item.label) + '</span>' + (item.sub ? '<span class="sub">' + esc(item.sub) + '</span>' : '') + '</button>';
    });
    html += '</div><button id="modalMenuCancel" class="btn-secondary" type="button">取消</button></div>';
    root.innerHTML = html;
    root.querySelectorAll('.option-item').forEach((el) => {
      el.onclick = () => handleMenuAction(el.dataset.action);
    });
    $('modalMenuCancel').onclick = closeModal;
  }

  function handleMenuAction(action) {
    closeModal();
    if (action === 'refresh') return refreshData();
    if (action === 'switch') return requestDeviceSelection();
    if (action === 'powerCut') return toggleLockPowerCut();
    if (action === 'log') return toggleLog();
    if (action === 'reset') return confirmResetDevice();
    if (action === 'logout') return logoutAccount();
  }

  function toggleLog() {
    const section = $('logSection');
    const visible = !section.classList.contains('hidden');
    section.classList.toggle('hidden', visible);
    if (!visible) {
      const box = $('logContent');
      box.textContent = state.logs.join('\n');
      box.scrollTop = box.scrollHeight;
    }
  }

  function toggleLockPowerCut() {
    const current = state.lockPowerCutOverride !== null
      ? state.lockPowerCutOverride
      : isLockPowerCutEnabled(state.scnRoot);
    const next = !current;
    state.lockPowerCutOverride = next;
    if (state.deviceId) storageSet(STORAGE.lockPowerCut(state.deviceId), next ? '1' : '0');
    toast('锁车断电已' + (next ? '开启' : '关闭') + '（仅本机）');
    log('锁车断电已设置为：' + (next ? '开启' : '关闭'));
  }

  function showFunctionChooser(current, onSelected) {
    if (!state.runtime || !state.runtime.channels || state.runtime.channels.length === 0) {
      toast('请先加载设备');
      return;
    }
    const root = $('modalRoot');
    if (!root) return;
    const options = [
      FUNCTION_UNLOCK, FUNCTION_LOCK, FUNCTION_TRUNK, FUNCTION_MULTI,
      FLOW_START, FLOW_STOP, FUNCTION_AIRCON, FUNCTION_WASH, WINDOW_UP, WINDOW_DOWN
    ];
    let html = '<div class="modal-card"><div class="modal-title">选择功能</div><div class="option-list">';
    options.forEach((value) => {
      const label = functionTitle(value) + (current === value ? '（当前）' : '');
      html += '<button class="option-item" data-value="' + value + '" type="button">' + esc(label) + '</button>';
    });
    html += '<button class="option-item" data-value="channels" type="button">其他通道…</button>';
    html += '<button class="option-item" data-value="default" type="button">恢复默认</button>';
    html += '</div><button id="modalCancel" class="btn-secondary" type="button">取消</button></div>';
    root.innerHTML = html;
    root.querySelectorAll('.option-item').forEach((el) => {
      el.onclick = () => {
        const value = el.dataset.value;
        if (value === 'channels') {
          showChannelChooser(current, onSelected);
        } else if (value === 'default') {
          closeModal();
          onSelected(null);
        } else {
          closeModal();
          onSelected(Number(value));
        }
      };
    });
    $('modalCancel').onclick = closeModal;
  }

  function showChannelChooser(current, onSelected) {
    const channels = state.runtime && state.runtime.channels ? state.runtime.channels : [];
    if (channels.length === 0) {
      toast('请先加载设备');
      return;
    }
    const root = $('modalRoot');
    if (!root) return;
    let html = '<div class="modal-card"><div class="modal-title">选择通道</div><div class="option-list">';
    channels.forEach((channel) => {
      let label = (channel.type + 1) + '路 · ' + resolveChannelTitle(channel, channel.type);
      if (channel.mode === 'HIDDEN') label += '（隐藏）';
      if (current === channel.type) label += '（当前）';
      html += '<button class="option-item" data-channel="' + channel.type + '" type="button">' + esc(label) + '</button>';
    });
    html += '</div><button id="modalCancel" class="btn-secondary" type="button">取消</button></div>';
    root.innerHTML = html;
    root.querySelectorAll('.option-item').forEach((el) => {
      el.onclick = () => {
        const type = Number(el.dataset.channel);
        closeModal();
        onSelected(type);
      };
    });
    $('modalCancel').onclick = closeModal;
  }

  function bindingTitle(value) {
    if (value < WINDOW_UP) return resolveChannelTitle(channelAt(value), value);
    return functionTitle(value);
  }

  function applyHomeButtonBinding(slot, value) {
    if (value === null) {
      state.bindings.delete(slot);
      saveBindings();
      bindRelayButtons();
      toast('已恢复默认功能');
      return;
    }
    const duplicates = [];
    for (const [key, boundValue] of state.bindings.entries()) {
      if (boundValue === value && key !== slot) duplicates.push(key);
    }
    for (const duplicate of duplicates) state.bindings.delete(duplicate);
    state.bindings.set(slot, value);
    saveBindings();
    bindRelayButtons();
    toast('已绑定：' + bindingTitle(value));
  }

  function applyPrimaryLockSelection(labelIndex) {
    if (labelIndex !== PRIMARY_LOCK_SELECTION_UNLOCK && labelIndex !== PRIMARY_LOCK_SELECTION_LOCK) return;
    if (state.primaryLockSelection === labelIndex) return;
    state.primaryLockSelection = labelIndex;
    savePrimaryLockSelection();
    updateVehicleStatusViews();
  }

  function hookLongPress() {
    for (const slot of VISIBLE_SLOTS) {
      const el = slot === 0 ? $('tile0') : slot === 1 ? $('tile1') : slot === 2 ? $('tile2') : slot === 3 ? $('tile3') : slot === 6 ? $('tile6') : $('tile7');
      if (!el) continue;
      el._onLongPress = () => {
        if (!state.runtime || !state.runtime.channels || state.runtime.channels.length === 0) {
          toast('请先加载设备');
          return;
        }
        const current = state.bindings.has(slot) ? state.bindings.get(slot) : null;
        showFunctionChooser(current, (value) => applyHomeButtonBinding(slot, value));
      };
    }
  }

  function errMsg(error) {
    if (error && error.message) return String(error.message);
    return String(error == null ? '未知错误' : error);
  }

  function resetSession() {
    clearPendingChannelActions();
    cancelRefreshFeedback();
    if (state.mqtt) {
      try {
        state.mqtt.disconnect();
      } catch (ignored) {
      }
      state.mqtt = null;
    }
    state.controller = null;
    state.runtime = null;
    state.scnRoot = null;
    state.functionNames = {};
    state.vehicleCode = '';
    state.serverConfirmed.clear();
    state.centerRunning = false;
    state.lockActionRunning = false;
  }

  async function requestDeviceSelection() {
    if (!ensureLicensed()) return;
    if (!state.token || !state.token.access_token) {
      showLoginOverlay();
      return;
    }
    showLoading('正在获取设备列表…');
    try {
      const devices = await fetchDeviceList();
      state.devices = devices;
      log('设备列表查询成功，共 ' + devices.length + ' 台');
      showDeviceSelection(devices);
    } catch (e) {
      closeModal();
      const message = errMsg(e);
      log('获取设备列表失败：' + message);
      toast(message);
    }
  }

  async function loadDevice(devIdOverride) {
    if (!ensureLicensed()) return;
    const devId = String(devIdOverride || storageGet(STORAGE.deviceId, '') || '').trim();
    if (!devId) {
      toast('请先绑定设备');
      maybeShowDevicePrompt();
      return;
    }
    storageSet(STORAGE.deviceId, devId);
    showLoading('正在加载设备…');
    try {
      let device = await queryDeviceConfig(devId);
      if (!device) throw new Error('查询设备失败');
      if (device.status == null) {
        try {
          const devices = await fetchDeviceList();
          for (const item of devices) {
            if (String(item.devId || '').trim() === devId) {
              device.status = item.status;
              if (!device.devName && item.devName) device.devName = item.devName;
              if (!device.code && item.code) device.code = item.code;
              log('已从设备列表补充设备在线状态：' + deviceStatusText(device));
              break;
            }
          }
        } catch (ignored) {
        }
      }

      resetSession();
      state.deviceId = devId;
      state.device = device;
      state.deviceName = device.devName ? String(device.devName).trim() : '';
      state.productId = device.prodId ? String(device.prodId).trim() : '';
      state.currentDeviceStatus = device.status == null ? null : device.status;

      if (device.status !== 1) {
        state.bindings = new Map();
        state.primaryLockSelection = PRIMARY_LOCK_SELECTION_NONE;
        state.centerActive = false;
        state.lockPowerCutOverride = null;
        closeModal();
        log('设备离线，已停止后续操作：' + describeDevice(device));
        bindRelayButtons();
        showInfoDialog('提示', '设备不在线');
        return;
      }

      state.vehicleCode = device.code ? String(device.code).trim() : '';
      const userCode = state.user && state.user.code ? String(state.user.code) : '';
      state.runtime = buildRuntime(device, userCode, DEFAULT_SID);
      loadDevicePrefs(devId);
      state.serverConfirmed.clear();
      try {
        await loadWindowTimings(devId);
      } catch (e) {
        log('加载场景配置失败：' + errMsg(e));
      }
      if (!state.runtime) return;
      syncInitialAirconStateFromConfig();
      closeModal();
      bindRelayButtons();
      log('发布主题：' + state.runtime.publishTopic);
      log('订阅主题：' + Array.from(state.runtime.subscribeTopics).join(', '));
      logChannelConfigs();
      log('设备在线，开始自动连接 MQTT');
      connectMqtt();
    } catch (e) {
      closeModal();
      const message = errMsg(e);
      log('加载设备失败：' + message);
      toast(message);
    }
  }

  async function loadWindowTimings(deviceId) {
    const data = await apiRequest('device/getConfScn', {
      body: { targetId: deviceId, shopId: SHOP_ID }
    });
    const scnConf = data && data.scnConf;
    if (!scnConf) return;
    let root;
    try {
      root = JSON.parse(scnConf);
    } catch (ignored) {
      return;
    }
    if (!root || typeof root !== 'object' || Array.isArray(root)) return;
    state.scnRoot = root;
    const code = data.dev && data.dev.code ? String(data.dev.code).trim() : '';
    if (code) state.vehicleCode = code;
    if (state.runtime && data.tps) {
      mergeTpsTopics(state.runtime, data.tps, state.vehicleCode.trim() || state.runtime.deviceCode || '');
      if (state.mqtt && state.mqtt.connected) {
        state.mqtt.subscribe(state.runtime.subscribeTopics);
      }
    }
    const btns = root.btns;
    if (btns && typeof btns === 'object') {
      const names = {};
      for (const key of FUNCTION_NAME_KEYS) {
        const entry = btns[key];
        if (!entry || typeof entry !== 'object' || entry.name == null) continue;
        const name = String(entry.name).trim();
        if (name) names[key] = name;
      }
      state.functionNames = names;
    }
  }

  function logChannelConfigs() {
    const channels = state.runtime ? state.runtime.channels : null;
    if (!channels || channels.length === 0) {
      log('未解析到模块按钮配置');
      return;
    }
    const modeLabel = { SELF_LOCK: '自锁', MOMENTARY: '点动', INTERLOCK: '互锁', SMART_MOMENTARY: '智能点动', HIDDEN: '隐藏' };
    for (let i = 0; i < channels.length; i++) {
      const channel = channels[i];
      const extra = channel.offTime == null ? '' : '，延时=' + channel.offTime + '秒';
      log('按钮[' + (i + 1) + '] ' + channel.name + ' / ' + (modeLabel[channel.mode] || channel.mode) + ' / 关闭' + extra);
    }
  }

  function registerPendingChannelAction(channel, label, expectedState, actionText) {
    if (!channel) return;
    cancelPendingChannelAction(channel.type);
    const pending = {
      channelType: channel.type,
      label: label,
      expectedState: expectedState,
      actionText: actionText,
      timer: null
    };
    pending.timer = setTimeout(() => {
      if (state.pendingActions.get(channel.type) === pending) {
        state.pendingActions.delete(channel.type);
        const message = label + ' 状态未确认';
        log(message);
        toast(message);
      }
    }, CHANNEL_ACTION_TIMEOUT_MS);
    state.pendingActions.set(channel.type, pending);
  }

  function cancelPendingChannelAction(channelType) {
    const pending = state.pendingActions.get(channelType);
    if (!pending) return;
    if (pending.timer) clearTimeout(pending.timer);
    state.pendingActions.delete(channelType);
  }

  function clearPendingChannelActions() {
    for (const pending of state.pendingActions.values()) {
      if (pending.timer) clearTimeout(pending.timer);
    }
    state.pendingActions.clear();
  }

  function buildChannelStatusMessage(pending, newState) {
    const currentStateText = newState === 1 ? '开启' : '关闭';
    if (pending.expectedState === null) return pending.label + ' 执行成功';
    if (pending.expectedState === newState) return pending.label + pending.actionText + '成功';
    return pending.label + ' 状态异常，当前已' + currentStateText;
  }

  function handleChannelStateChanges(changes) {
    for (const change of changes) {
      const pending = state.pendingActions.get(change.channelType);
      if (!pending) continue;
      cancelPendingChannelAction(change.channelType);
      const message = buildChannelStatusMessage(pending, change.newState);
      log(message);
      toast(message);
    }
  }

  function handleChannelFeedbackAcknowledgements(types) {
    for (const type of types) {
      const pending = state.pendingActions.get(type);
      if (!pending) continue;
      cancelPendingChannelAction(type);
      const channel = channelAt(type);
      const currentState = channel ? channel.sta : 0;
      const message = buildChannelStatusMessage(pending, currentState);
      log(message);
      toast(message);
    }
  }

  function runChannelTask(channel, labelIndex, tag, expectedState, actionText, actionFn) {
    const label = resolveChannelTitle(channel, labelIndex);
    const requireConfirmation = shouldRequireServerConfirmation(channel, labelIndex, expectedState);
    if (requireConfirmation) registerPendingChannelAction(channel, label, expectedState, actionText);
    try {
      log('执行：' + tag);
      actionFn();
      if (!requireConfirmation) toast(label + ' 执行成功');
    } catch (e) {
      if (channel) cancelPendingChannelAction(channel.type);
      const message = errMsg(e);
      log('错误：' + message);
      toast(message);
    }
  }

  function startRefreshFeedback() {
    cancelRefreshFeedback();
    state.refreshPending = true;
    state.refreshServerApplied = false;
    state.refreshTimer = setTimeout(() => {
      if (!state.refreshPending) return;
      state.refreshPending = false;
      state.refreshTimer = null;
      toast(state.refreshServerApplied ? '已同步服务器状态，MQTT 未收到反馈' : '刷新数据未收到反馈');
    }, REFRESH_RESULT_TIMEOUT_MS);
  }

  function completeRefreshFeedback() {
    if (!state.refreshPending) return;
    state.refreshPending = false;
    if (state.refreshTimer) {
      clearTimeout(state.refreshTimer);
      state.refreshTimer = null;
    }
    toast('刷新数据成功');
  }

  function cancelRefreshFeedback() {
    state.refreshPending = false;
    state.refreshServerApplied = false;
    if (state.refreshTimer) {
      clearTimeout(state.refreshTimer);
      state.refreshTimer = null;
    }
  }

  function refreshData() {
    startRefreshFeedback();
    log('执行：刷新数据');
    if (state.controller) {
      try {
        state.controller.queryStatus();
      } catch (e) {
        cancelRefreshFeedback();
        const message = errMsg(e);
        log('错误：' + message);
        toast(message);
      }
    } else {
      completeRefreshFeedback();
    }
  }

  function scheduleSceneRefresh(categoryId) {
    const delay = categoryId === 'close' ? LOCK_LOCK_REFRESH_DELAY_MS : SCENE_REFRESH_DELAY_MS;
    setTimeout(() => {
      if (!state.controller) return;
      try {
        state.controller.requestSwitchSnapshot();
      } catch (ignored) {
      }
      bindRelayButtons();
    }, delay);
  }

  async function sendSceneRequest(options) {
    const categoryId = options.categoryId;
    const command = options.command;
    const successText = options.successText;
    const failurePrefix = options.failurePrefix;
    const onSuccess = options.onSuccess;
    const onFinally = options.onFinally || function () {};
    const code = String(state.vehicleCode || '').trim();
    if (!code) {
      toast('设备缺少 code，无法下发场景');
      onFinally();
      return;
    }
    const runtimeSnapshot = state.runtime;
    try {
      const body = { code: code, va13: command.va13, categoryId: categoryId, shopId: SHOP_ID };
      if (command.count != null) body.count = command.count;
      await apiRequest('scn/handle', { body: body });
      if (state.runtime !== runtimeSnapshot) {
        onFinally();
        return;
      }
      if (onSuccess) onSuccess();
      toast(successText);
      onFinally();
      scheduleSceneRefresh(categoryId);
    } catch (e) {
      const message = errMsg(e);
      log(failurePrefix + '：' + message);
      onFinally();
      toast(failurePrefix + '：' + message);
    }
  }

  function requireSceneConfig() {
    const root = state.scnRoot;
    if (!root || !root.open || typeof root.open !== 'object' || Array.isArray(root.open)) {
      toast('请点击设置');
      return null;
    }
    return root;
  }

  function executeCenterScene(start) {
    if (state.centerRunning) return;
    const root = requireSceneConfig();
    if (!root) return;
    const command = buildEngineScene(root);
    if (!command) {
      toast('不支持或未设置');
      return;
    }
    const categoryId = start ? 'qidong' : 'xihuo';
    state.centerRunning = true;
    updateCenterUI();
    sendSceneRequest({
      categoryId: categoryId,
      command: command,
      successText: start ? '启动指令已下发' : '熄火指令已下发',
      failurePrefix: start ? '启动失败' : '熄火失败',
      onSuccess: () => {
        state.centerActive = start;
        if (state.deviceId) {
          storageSet(STORAGE.centerActive(state.deviceId), start ? '1' : '0');
          storageSet(STORAGE.vehiclePower(state.deviceId), start ? '1' : '0');
        }
        if (start) applyPrimaryLockSelection(PRIMARY_LOCK_SELECTION_UNLOCK);
        updateCenterUI();
        updateVehicleStatusViews();
      },
      onFinally: () => {
        state.centerRunning = false;
        updateCenterUI();
      }
    });
  }

  function applyChannelStateOptimistically(unlock) {
    const channels = state.runtime ? state.runtime.channels : null;
    if (!channels) return;
    const unlockChannel = channels[0] || null;
    const lockChannel = channels[1] || null;
    if (unlock) {
      if (unlockChannel) unlockChannel.sta = 1;
      if (lockChannel && lockChannel !== unlockChannel) lockChannel.sta = 0;
    } else {
      if (lockChannel) lockChannel.sta = 1;
      if (unlockChannel && unlockChannel !== lockChannel) unlockChannel.sta = 0;
    }
  }

  function executeLockScene(unlock) {
    if (state.lockActionRunning) return;
    const root = requireSceneConfig();
    if (!root) return;
    if (!unlock && (!root.close || typeof root.close !== 'object' || Array.isArray(root.close))) {
      toast('请点击设置');
      return;
    }
    const lockPowerCutEnabled = state.lockPowerCutOverride !== null
      ? state.lockPowerCutOverride
      : isLockPowerCutEnabled(root);
    const command = buildLockScene(root, unlock, lockPowerCutEnabled);
    if (!command) {
      toast('请点击设置');
      return;
    }
    const categoryId = unlock ? 'open' : 'close';
    state.lockActionRunning = true;
    sendSceneRequest({
      categoryId: categoryId,
      command: command,
      successText: unlock ? '已解锁' : '已锁车',
      failurePrefix: unlock ? '解锁失败' : '锁车失败',
      onSuccess: () => {
        state.primaryLockSelection = unlock ? PRIMARY_LOCK_SELECTION_UNLOCK : PRIMARY_LOCK_SELECTION_LOCK;
        savePrimaryLockSelection();
        applyChannelStateOptimistically(unlock);
        bindRelayButtons();
      },
      onFinally: () => {
        state.lockActionRunning = false;
      }
    });
  }

  function executeWindowScene(up) {
    const root = requireSceneConfig();
    if (!root) return;
    const command = buildWindowScene(root, up);
    if (!command) {
      toast('不支持或未设置');
      return;
    }
    const categoryId = up ? 'close2' : 'open2';
    const title = functionTitle(up ? WINDOW_UP : WINDOW_DOWN);
    sendSceneRequest({
      categoryId: categoryId,
      command: command,
      successText: title + ' 已执行',
      failurePrefix: title + '失败',
      onSuccess: function () {},
      onFinally: function () {}
    });
  }

  function executeWashScene() {
    const root = requireSceneConfig();
    if (!root) return;
    const command = buildWashScene();
    const title = functionTitle(FUNCTION_WASH);
    sendSceneRequest({
      categoryId: 'xiche',
      command: command,
      successText: title + ' 已执行',
      failurePrefix: title + '失败',
      onSuccess: function () {},
      onFinally: function () {}
    });
  }

  function connectMqtt() {
    if (!state.runtime) throw new Error('请先加载设备');
    const mqttSession = new WebMqtt(MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD);
    state.mqtt = mqttSession;
    mqttSession.setTopics(state.runtime.subscribeTopics);
    const controller = new RelayController((topic, payload) => mqttSession.publish(topic, payload), state.runtime, log);
    state.controller = controller;
    mqttSession.onMessage = (topic, payload) => handleIncoming(topic, payload);
    mqttSession.onConnected = (reconnect) => {
      if (state.mqtt !== mqttSession || state.controller !== controller) return;
      try {
        if (reconnect) {
          log('MQTT 重连成功，开始同步设备状态');
          controller.queryStatus();
        } else {
          controller.initAfterSubscribe();
        }
      } catch (e) {
        log('MQTT 同步状态失败：' + errMsg(e));
      }
    };
    mqttSession.onLost = () => {
      log('MQTT 断开，等待自动重连');
    };
    mqttSession.start();
  }

  function handleIncoming(topic, raw) {
    log('收到 [' + topic + '] ' + raw);
    if (!state.runtime || !state.controller) return;
    const runtime = state.runtime;
    const push = parsePushRaw(runtime, raw);
    if (!push) return;

    const previousStates = runtime.channels.map((channel) => channel.sta);
    const feedbackReceived = isStatusFeedbackPush(push);
    const feedbackChannelTypes = getFeedbackChannelTypes(runtime, push);
    const onlineChanged = applyOnlineState(runtime, push);
    const changed = applyIncomingPayload(runtime, push);
    const onlineState = runtime.onlineState;
    const statusChanged = onlineState != null && state.currentDeviceStatus !== onlineState;
    if (!changed && !feedbackReceived && !onlineChanged && !statusChanged) return;

    const stateChanges = [];
    if (changed) {
      for (let i = 0; i < runtime.channels.length; i++) {
        const channel = runtime.channels[i];
        const oldState = i < previousStates.length ? previousStates[i] : channel.sta;
        if (oldState !== channel.sta) {
          stateChanges.push({ channelType: channel.type, oldState: oldState, newState: channel.sta });
        }
      }
    }

    if (statusChanged) {
      state.currentDeviceStatus = onlineState;
      log(onlineState === 1 ? '设备已上线' : '设备已离线');
    }
    if (feedbackChannelTypes && feedbackChannelTypes.size > 0) {
      for (const type of feedbackChannelTypes) state.serverConfirmed.add(type);
    }

    bindRelayButtons();
    if (changed) handleChannelStateChanges(stateChanges);
    if (feedbackChannelTypes && feedbackChannelTypes.size > 0) handleChannelFeedbackAcknowledgements(feedbackChannelTypes);
    if (feedbackReceived) completeRefreshFeedback();
  }

  function confirmResetDevice() {
    if (!state.controller) {
      toast('请先连接 MQTT');
      return;
    }
    showConfirmDialog('设备复位', '确定要复位该设备吗？', () => {
      try {
        state.controller.resetDevice();
        log('已下发设备复位指令');
        toast('复位指令已下发');
      } catch (e) {
        const message = errMsg(e);
        log('错误：' + message);
        toast(message);
      }
    });
  }

  function logoutAccount() {
    resetSession();
    clearSession();
    storageSet(STORAGE.deviceId, null);
    state.deviceId = '';
    state.device = null;
    state.deviceName = '';
    state.productId = '';
    state.currentDeviceStatus = null;
    state.bindings = new Map();
    state.primaryLockSelection = PRIMARY_LOCK_SELECTION_NONE;
    state.centerActive = false;
    state.lockPowerCutOverride = null;
    state.scnRoot = null;
    state.functionNames = {};
    state.vehicleCode = '';
    closeModal();
    bindRelayButtons();
    log('已退出账号');
    toast('已退出账号');
    showLoginOverlay();
  }

  async function doLoginFromUi() {
    if (!ensureLicensed()) return;
    if (state.loginBusy) return;
    const phone = $('loginPhone').value.trim();
    const password = $('loginPassword').value;
    const errorEl = $('loginError');
    if (!phone) {
      errorEl.textContent = '手机号不能为空';
      return;
    }
    if (!password) {
      errorEl.textContent = '密码不能为空';
      return;
    }
    state.loginBusy = true;
    const button = $('btnLogin');
    button.disabled = true;
    errorEl.textContent = '';
    log('正在登录…');
    try {
      await login(phone, password);
      log('登录成功');
      hideLoginOverlay();
      showLoading('正在获取设备列表…');
      let devices;
      try {
        devices = await fetchDeviceList();
      } catch (e) {
        closeModal();
        const message = errMsg(e);
        log('获取设备列表失败：' + message);
        toast(message);
        return;
      }
      state.devices = devices;
      log('设备列表查询成功，共 ' + devices.length + ' 台');
      showDeviceSelection(devices);
    } catch (e) {
      const message = errMsg(e);
      errorEl.textContent = message;
      log('登录失败：' + message);
    } finally {
      state.loginBusy = false;
      button.disabled = false;
    }
  }

  function bindLoginUi() {
    $('btnLogin').addEventListener('click', doLoginFromUi);
    $('loginPassword').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doLoginFromUi();
    });
  }

  function maybeShowDevicePrompt() {
    if (!ensureLicensed()) return;
    const savedDeviceId = String(storageGet(STORAGE.deviceId, '') || '').trim();
    if (savedDeviceId) {
      log('检测到本地设备码，开始自动加载设备');
      loadDevice(savedDeviceId);
      return;
    }
    if (state.token && state.token.access_token) {
      requestDeviceSelection();
    } else {
      showLoginOverlay();
    }
  }

  function onAppBecameVisible() {
    if (!state.runtime) return;
    if (state.mqtt && !state.mqtt.connected) {
      log('页面恢复显示，检查 MQTT 连接');
      if (state.mqtt.reconnectTimer) {
        clearTimeout(state.mqtt.reconnectTimer);
        state.mqtt.reconnectTimer = null;
      }
      state.mqtt.connectOnce();
    } else if (state.controller) {
      try {
        state.controller.requestSwitchSnapshot();
      } catch (ignored) {
      }
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    } catch (ignored) {
    }
  }

  function init() {
    $('batteryIcon').innerHTML = ICONS.battery;
    loadSession();
    applyCarModel(storageGet(STORAGE.carModel, 'cs55') || 'cs55', { animate: false });
    hookCarLongPress();
    for (const slot of VISIBLE_SLOTS) {
      const el = slot === 0 ? $('tile0') : slot === 1 ? $('tile1') : slot === 2 ? $('tile2') : slot === 3 ? $('tile3') : slot === 6 ? $('tile6') : $('tile7');
      if (el) attachPressHandlers(el, slot);
    }
    hookLongPress();
    $('btnMenu').addEventListener('click', showMainMenu);
    $('btnCenter').addEventListener('click', () => {
      if (state.centerRunning) return;
      if (!state.runtime) {
        toast('请先加载设备');
        return;
      }
      executeCenterScene(!state.centerActive);
    });
    $('btnClearLog').addEventListener('click', () => {
      state.logs = [];
      $('logContent').textContent = '';
    });
    bindLoginUi();
    bindLicenseUi();
    bindRelayButtons();
    initLicenseGate();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') onAppBecameVisible();
    });
    window.addEventListener('error', (event) => {
      if (event && event.message) log('页面异常：' + event.message);
    });
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
