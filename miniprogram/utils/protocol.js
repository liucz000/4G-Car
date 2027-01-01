const { DEFAULT_SID, KEY_POWER_CHANNEL_TYPE } = require('./config');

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
    const value = typeof text === 'string' ? JSON.parse(text) : text;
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
  return { publish, subscribe: subs };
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
  return { freq, value, gt, type, ud, sav, fat, fix };
}

function formatVoltage(rawValue, config) {
  const value = rawValue == null ? '' : String(rawValue).trim();
  if (!value) return '-';
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric === 0) return '-';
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
  const controlSid = prdKey || defaultSid || DEFAULT_SID;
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
    controlSid,
    userCode: userCode || '',
    publishTopic: topics.publish,
    subscribeTopics: topics.subscribe,
    channels,
    voltageConfig,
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
    if (ch >= '0' && ch <= '9') digits += ch;
    else if (digits) break;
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

function appendSceneSteps(target, steps) {
  if (!Array.isArray(steps)) return;
  let elapsed = 0;
  let pulseEnd = 0;
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const type = intOrNull(step.type);
    if (type === null) continue;
    const delay = numOrNull(step.delay) || 0;
    const offTime = numOrNull(step.offtime) || 0;
    if (delay > 0) elapsed += delay;
    if (offTime > 0) pulseEnd = elapsed + offTime;
    const isOff = Array.isArray(step.ud) && step.ud.length > 0;
    const start = Math.round(elapsed * 10);
    if (isOff) target.push([type, 0, 0, start]);
    else if (offTime > 0) target.push([type, 1, start, Math.round(pulseEnd * 10)]);
    else target.push([type, 1, start, 0]);
  }
}

function parseEngineVersion(version) {
  if (version == null) return null;
  const match = String(version).trim().match(/(\d+)/);
  if (!match) return null;
  const value = parseInt(match[1], 10);
  return Number.isFinite(value) ? value : null;
}

function buildEngineScene(root, start, deviceVersion) {
  if (!root) return null;
  const version = parseEngineVersion(deviceVersion);
  const legacy = version === null || version < 345;
  const newFirmware = version !== null && version > 345;
  const entries = [];
  let count = null;
  if (start) {
    if (!Array.isArray(root.qidongList) || root.qidongList.length === 0) return null;
    appendSceneSteps(entries, root.qidongList);
    if (legacy) {
      count = entries.length;
      if (Array.isArray(root.stop)) appendSceneSteps(entries, root.stop);
    }
  } else if (newFirmware) {
    if (!Array.isArray(root.stop) || root.stop.length === 0) return null;
    appendSceneSteps(entries, root.stop);
  } else {
    if (Array.isArray(root.qidongList)) appendSceneSteps(entries, root.qidongList);
    if (legacy) {
      count = entries.length;
      if (Array.isArray(root.stop)) appendSceneSteps(entries, root.stop);
    }
  }
  if (entries.length === 0) return null;
  return { va13: JSON.stringify(entries), count };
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
  const section = root[unlock ? 'open' : 'close'];
  if (!section || typeof section !== 'object' || Array.isArray(section)) return null;
  const val0 = parsePositiveFloat(section.val0);
  if (val0 === null) return null;
  const entries = [];
  if (unlock) {
    entries.push([KEY_POWER_CHANNEL_TYPE, 1, 0, 0]);
    entries.push([0, 1, 2, Math.round(val0 * 10)]);
  } else {
    entries.push([1, 1, 0, Math.round(val0 * 10)]);
    if (lockPowerCutEnabled) entries.push([KEY_POWER_CHANNEL_TYPE, 0, 0, Math.round((val0 + 3) * 10)]);
  }
  return { va13: JSON.stringify(entries), count: null };
}

function buildWindowScene(root, up) {
  if (!root) return null;
  const section = root[up ? 'close' : 'open'];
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
  return { va13: JSON.stringify(entries), count: null };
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
function isBinary(value) { return value === 0 || value === 1; }
function isChannelSwitchFeedback(push) {
  return !!(push && push.data && push.data.type != null && push.data.type !== KEY_POWER_CHANNEL_TYPE && isBinary(push.data.ud) && push.data.op === 21);
}
function isInterlockFeedback(push) {
  return !!(push && push.data && push.data.type != null && push.data.op === 41);
}
function isChannelSnapshotFeedback(push) {
  return !!(push && push.data == null && Array.isArray(push.lu));
}
function isSceneCategoryFeedback(push) {
  return !!(push && push.data && push.data.op === 51 && push.data.catg && String(push.data.catg).trim() !== '');
}
function isDevCarIoFeedback(push) {
  return !!(push && push.data && push.data.op === 102 && push.data.cat && String(push.data.cat) !== '');
}
function isIoSnapshotFeedback(push) {
  return !!(push && push.data && push.data.op === 101 && push.data.io != null);
}
function isAnyChannelOperationFeedback(push) {
  return !!(push && push.data && push.data.type != null && push.data.op != null && push.data.ud != null);
}
function isModuleSignalFeedbackPush(push) {
  if (!push || !push.data) return false;
  const op = push.data.op;
  return (op === 311 || op === 61) && push.data.rssi != null;
}
function isStatusFeedbackPush(push) {
  if (!push) return false;
  return isVoltageFeedback(push) || isModuleSignalFeedbackPush(push) || isKeyPowerSwitchFeedback(push) ||
    isChannelSwitchFeedback(push) || isInterlockFeedback(push) || isSceneCategoryFeedback(push) ||
    isChannelSnapshotFeedback(push) || isDevCarIoFeedback(push) || isIoSnapshotFeedback(push) ||
    isAnyChannelOperationFeedback(push);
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

function setLockStates(runtime, unlocked) {
  let changed = false;
  const unlockChannel = runtime.channels[0] || null;
  const lockChannel = runtime.channels[1] || null;
  if (unlockChannel) {
    const next = unlocked ? 1 : 0;
    if (unlockChannel.sta !== next) { unlockChannel.sta = next; changed = true; }
  }
  if (lockChannel) {
    const next = unlocked ? 0 : 1;
    if (lockChannel.sta !== next) { lockChannel.sta = next; changed = true; }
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
  const unlockChannel = runtime.channels[0] || null;
  const lockChannel = runtime.channels[1] || null;
  if (unlockChannel) {
    const next = cat.charAt(0) === '1' ? 1 : 0;
    if (unlockChannel.sta !== next) { unlockChannel.sta = next; changed = true; }
  }
  if (lockChannel) {
    const next = cat.charAt(1) === '1' ? 1 : 0;
    if (lockChannel.sta !== next) { lockChannel.sta = next; changed = true; }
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
    const nextState = value === '1' ? 1 : 0;
    if (runtime.channels[i].sta !== nextState) {
      runtime.channels[i].sta = nextState;
      changed = true;
    }
  }
  return changed;
}

function applyOnlineState(runtime, push) {
  if (!push || push.data != null) return false;
  if (push.sta == null) return false;
  const nextState = push.sta === 1 ? 1 : 0;
  if (runtime.onlineState === nextState) return false;
  runtime.onlineState = nextState;
  return true;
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

  if (isModuleSignalFeedbackPush(push)) return applyModuleSignal(runtime, data.rssi);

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

  if (isKeyPowerSwitchFeedback(push)) return applyKeyPowerState(runtime, data.ud === 1 ? 1 : 0);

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
    const cat = String(data.cat || '');
    let ioChanged = applySceneCategoryMask(runtime, cat);
    if (cat && data.io != null) {
      const bit = String(data.io).charAt(KEY_POWER_CHANNEL_TYPE);
      ioChanged = applyKeyPowerState(runtime, bit === '1' ? 1 : 0) || ioChanged;
    }
    return ioChanged;
  }

  if (isIoSnapshotFeedback(push)) return applyIoSnapshot(runtime, data.io);
  return false;
}

class RelayController {
  constructor(publishFn, runtime, loggerFn, isCurrentFn) {
    this.publishFn = publishFn;
    this.runtime = runtime;
    this.loggerFn = loggerFn;
    this.isCurrentFn = isCurrentFn || function () { return true; };
  }

  publish(sid, data) {
    const payload = JSON.stringify({ sid, code: this.runtime.deviceCode, data });
    this.publishFn(this.runtime.publishTopic, payload);
    if (this.loggerFn) this.loggerFn('发送 [' + sid + '] ' + payload);
  }

  publishManagement(data) { this.publish(DEFAULT_SID, data); }
  publishControl(data) { this.publish(this.runtime.controlSid, data); }
  requestSwitchSnapshot() { this.publishManagement({ op: 10, ctr: 2 }); }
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
    const runtime = this.runtime;
    const isCurrent = this.isCurrentFn;
    setTimeout(() => {
      if (!isCurrent(runtime)) return;
      try {
        this.publishHomeConfig();
        this.requestModuleSignal();
      } catch (e) {
        if (this.loggerFn) this.loggerFn('发送初始化配置失败：' + (e && e.message ? e.message : e));
      }
    }, 200);
  }
  requestModuleSignal() { this.publishManagement({ op: 31 }); }
  queryStatus() { this.initAfterSubscribe(); }
  resetDevice() { this.publishManagement({ op: 14 }); }
  applyDeviceConfig(powerFailureMemory, rememberMomentaryState) {
    this.publishManagement({ op: 7, jy: powerFailureMemory ? 1 : 0, cat: rememberMomentaryState ? '1' : '0' });
  }
  applyChannelOffTime(channels) {
    const off0 = channels[0] && channels[0].offTime ? channels[0].offTime : 0;
    const off1 = channels[1] && channels[1].offTime ? channels[1].offTime : 0;
    if (off0 <= 0 && off1 <= 0) return;
    this.publishManagement({ op: 24, off0: off0 > 0 ? off0 : 0, off1: off1 > 0 ? off1 : 0 });
  }
  reboot() { this.publish(DEFAULT_SID, { op: 33 }); }
  setKeyPowerCut(enabled) { this.publishManagement({ op: 16, inf: enabled ? 4 : 5 }); }
  baseControl(channel) { return { op: 2, type: channel.type, ur: this.runtime.userCode }; }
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
    const isCurrent = this.isCurrentFn;
    let on = true;
    let index = 0;
    const step = () => {
      if (!isCurrent(runtime) || index >= count) return;
      const data = this.baseControl(channel);
      data.ud = on ? 1 : 0;
      try {
        this.publishControl(data);
      } catch (e) {
        if (this.loggerFn) this.loggerFn('智能点动发送失败：' + (e && e.message ? e.message : e));
        return;
      }
      on = !on;
      index++;
      setTimeout(step, intervalMs);
    };
    setTimeout(step, Math.max(delayMs, 0));
  }
  onChannelTap(channel) {
    if (channel.mode === 'SELF_LOCK') this.toggleSelfLock(channel);
    else if (channel.mode === 'MOMENTARY') {
      if (isMomentaryNewFirmware(this.runtime)) {
        this.pulseMomentary(channel);
      } else {
        this.pressDown(channel);
        const runtime = this.runtime;
        const isCurrent = this.isCurrentFn;
        setTimeout(() => {
          if (!isCurrent(runtime)) return;
          try { this.pressUp(channel); } catch (ignored) {}
        }, 200);
      }
    } else if (channel.mode === 'INTERLOCK') {
      this.triggerInterlock(channel);
    } else if (channel.mode === 'SMART_MOMENTARY') {
      this.smartMomentary(channel);
    }
  }
}

function normalizeChannelName(value) {
  return String(value == null ? '' : value).trim().toLowerCase();
}

function matchesChannelAction(rawName, action) {
  const name = normalizeChannelName(rawName);
  if (!name) return false;
  if (action === 'unlock') return name.indexOf('开锁') >= 0 || name.indexOf('解锁') >= 0 || name.indexOf('unlock') >= 0;
  if (action === 'lock') return (name.indexOf('关锁') >= 0 || name.indexOf('锁车') >= 0 || name.indexOf('上锁') >= 0 || name.indexOf('lock') >= 0) && name.indexOf('开锁') < 0;
  if (action === 'window') return name.indexOf('升窗') >= 0 || name.indexOf('降窗') >= 0 || name.indexOf('窗') >= 0 || name.indexOf('window') >= 0;
  if (action === 'trunk') return name.indexOf('尾箱') >= 0 || name.indexOf('后备箱') >= 0 || name.indexOf('trunk') >= 0;
  if (action === 'power') return name.indexOf('通电') >= 0 || name.indexOf('电源') >= 0 || name.indexOf('power') >= 0;
  if (action === 'ignition') return name.indexOf('点火') >= 0 || name.indexOf('启动') >= 0 || name.indexOf('ignition') >= 0;
  if (action === 'aircon') return name.indexOf('空调') >= 0 || name.indexOf('aircon') >= 0;
  if (action === 'mult') return name.indexOf('多功能') >= 0 || name.indexOf('multi') >= 0;
  return false;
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
  if (fallbackIndex >= 0 && channels && fallbackIndex < channels.length) {
    const fallback = channels[fallbackIndex];
    if (fallback && !occupied.has(fallback.type)) {
      occupied.add(fallback.type);
      return fallback;
    }
  }
  return null;
}

function resolveChannelByActionSimple(runtime, action, fallbackIndex) {
  const channels = runtime ? runtime.channels : null;
  if (!channels) return null;
  return resolveChannelByAction(channels, new Set(), action, fallbackIndex);
}

module.exports = {
  numOrNull, intOrNull, parseJsonObject, resolveTopics, mergeTpsTopics,
  buildRuntime, formatVoltage, isMomentaryNewFirmware,
  buildEngineScene, buildLockScene, buildWindowScene, buildWashScene, isLockPowerCutEnabled,
  parsePushRaw, isStatusFeedbackPush, isModuleSignalFeedbackPush,
  applyOnlineState, applyIncomingPayload, applyKeyPowerState,
  RelayController, resolveChannelByAction, resolveChannelByActionSimple,
  matchesChannelAction, isBinary
};
