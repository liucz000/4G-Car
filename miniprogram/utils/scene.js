const conf = require('./config');
const api = require('./api');
const { MiniMqtt } = require('./mqtt');

function clone(value) {
  return JSON.parse(JSON.stringify(value == null ? null : value));
}

function parseScnConf(raw) {
  if (Array.isArray(raw)) return clone(raw);
  if (!raw) return [];
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(value) ? value : (value && typeof value === 'object' ? clone(value) : []);
  } catch (ignored) {
    return [];
  }
}

function parseDelaySeconds(text) {
  const raw = String(text == null ? '' : text).trim();
  if (!raw) return 0;
  const parts = raw.split(':');
  if (parts.length < 2) return 0;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const s = parts.length > 2 ? parseInt(parts[2], 10) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return 0;
  return Math.max(0, h * 3600 + m * 60 + s);
}

function formatDelay(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return pad(h) + ':' + pad(m) + ':' + pad(s);
}

function udText(ud) {
  if (Number(ud) === 1) return '开';
  if (Number(ud) === 0) return '关';
  return '无';
}

function isOldVersion(version) {
  const text = String(version == null ? '' : version).trim();
  if (!text) return true;
  return text < 'v150';
}

function normalizeActions(lu) {
  if (!Array.isArray(lu)) return [];
  return lu.map((item, index) => ({
    name: item && item.name != null ? String(item.name) : ('通道' + (index + 1)),
    type: item && item.type != null ? Number(item.type) : index,
    ud: item && item.ud != null ? Number(item.ud) : 2,
    udstr: item && item.udstr ? String(item.udstr) : udText(item && item.ud),
    delaystr: item && item.delaystr ? String(item.delaystr) : '',
    delay: item && item.delay != null ? Number(item.delay) || 0 : 0
  }));
}

function normalizeSceneConf(raw) {
  const groups = parseScnConf(raw);
  if (!Array.isArray(groups)) return [];
  return groups.map((group) => ({
    delaystr: group && group.delaystr ? String(group.delaystr) : '',
    delay: group && group.delay != null ? Number(group.delay) || 0 : 0,
    list: (group && Array.isArray(group.list) ? group.list : []).map((dev) => ({
      devId: dev && dev.devId != null ? String(dev.devId) : '',
      devName: dev && dev.devName != null ? String(dev.devName) : '设备',
      code: dev && dev.code != null ? String(dev.code) : '',
      v: dev && dev.v != null ? String(dev.v) : '',
      lu: normalizeActions(dev && dev.lu)
    }))
  }));
}

// 与 LIDA 场景保存逻辑一致：动作 delaystr 表示“延时执行下一级动作”，
// 组 delaystr 表示进入该组前的等待时间，最终把绝对延时写入每个动作的 delay。
function computeSceneDelays(groups) {
  const list = clone(groups || []);
  list.forEach((group) => {
    if (!Array.isArray(group.list)) group.list = [];
    group.list.forEach((dev) => {
      const lu = Array.isArray(dev.lu) ? dev.lu : [];
      const own = lu.map((item) => parseDelaySeconds(item.delaystr));
      let elapsed = 0;
      for (let i = 0; i < lu.length; i++) {
        if (i > 0) elapsed += own[i - 1];
        lu[i].delay = elapsed;
      }
    });
  });
  let groupElapsed = 0;
  list.forEach((group) => {
    const gd = parseDelaySeconds(group.delaystr) || Number(group.delay) || 0;
    if (gd > 0) groupElapsed += gd;
    group.delay = gd;
    group.list.forEach((dev) => {
      (dev.lu || []).forEach((item) => {
        item.delay = (Number(item.delay) || 0) + groupElapsed;
      });
    });
  });
  return list;
}

function summarizeManualScene(raw) {
  const groups = normalizeSceneConf(raw);
  if (!groups.length) return '未配置动作';
  const parts = [];
  const first = groups[0];
  (first.list || []).forEach((dev) => {
    const actions = (dev.lu || [])
      .filter((a) => a.ud === 0 || a.ud === 1)
      .map((a) => a.name + (a.ud === 1 ? '开' : '关'));
    if (actions.length) parts.push(dev.devName + '：' + actions.join('、'));
  });
  if (groups.length > 1) parts.push('共 ' + groups.length + ' 组动作');
  return parts.join('；') || '未配置动作';
}

function summarizeLinkScene(raw) {
  let data = null;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (ignored) {
    data = null;
  }
  if (!data || !data.loc || !data.remote) return '未配置联动';
  const loc = data.loc;
  const remote = data.remote;
  const trigger = (loc.devName || '触发设备') + ' ' +
    (Number(loc.mod) === 1 ? ('通道' + (Number(loc.type) + 1)) : 'In信号') +
    (Number(loc.ud) === 1 ? '开' : '关');
  const target = (remote.devName || '目标设备') +
    (Number(remote.ud) === 1 ? '开' : '关');
  return trigger + ' → ' + target;
}

function planScheduleText(plan) {
  if (!plan) return '';
  const cycle = Number(plan.cycle);
  const type = Number(plan.type);
  const time = String(plan.time || '');
  if (type === 2) {
    const s1 = String(plan.s1 || '').split(',');
    const s2 = String(plan.s2 || '').split(',');
    const unitName = (code) => (Number(code) === 2 ? '秒' : (Number(code) === 4 ? '小时' : '分钟'));
    const span = time ? (' ' + time) : '';
    return '循环' + span + ' 开' + s1[0] + unitName(s1[1]) + ' / 关' + s2[0] + unitName(s2[1]);
  }
  if (type === 1) {
    const unitName = (code) => (Number(code) === 2 ? '秒' : (Number(code) === 4 ? '小时' : '分钟'));
    const base = cycle === 6 ? ('每周 ' + (plan.wval || '') + ' ' + time) : ('每天 ' + time);
    return base + ' 每' + plan.freq + unitName(plan.unit);
  }
  if (cycle === 5) return '每天 ' + time;
  if (cycle === 6) return '每周 ' + (plan.wval || '') + ' ' + time;
  if (cycle === 4) return '每小时 ' + time;
  if (cycle === 3) return '每分 ' + time;
  if (cycle === 2) return '每秒 ' + time;
  return time || '定时执行';
}

async function fetchDeviceChannels(device) {
  const data = await api.getDevConf({ code: device.code, shopId: conf.SHOP_ID });
  const prodCode = String(data && data.prodCode ? data.prodCode : '');
  let confObj = null;
  if (data && data.conf) {
    try {
      confObj = typeof data.conf === 'string' ? JSON.parse(data.conf) : data.conf;
    } catch (ignored) {
      confObj = null;
    }
  }
  let channels = [];
  if (prodCode === '4g_jdq_1') {
    channels = [{ name: (confObj && confObj.name) || device.devName || '1路', type: 0 }];
  } else if (confObj && Array.isArray(confObj.lu)) {
    channels = confObj.lu.map((item, index) => ({
      name: item && item.name ? String(item.name) : ((index + 1) + '路'),
      type: index
    }));
  } else {
    let count = 0;
    const match = prodCode.match(/(\d+)$/);
    if (match) count = parseInt(match[1], 10) || 0;
    if (!count || count > 12) count = 4;
    channels = Array.from({ length: count }, (_, i) => ({ name: (i + 1) + '路', type: i }));
  }
  return { channels, status: data && data.status != null ? Number(data.status) : null, prodCode };
}

function publishSceneMessages(messages) {
  return new Promise((resolve, reject) => {
    if (!messages || messages.length === 0) {
      resolve();
      return;
    }
    const mqtt = new MiniMqtt(conf.MQTT_URL, conf.MQTT_USERNAME, conf.MQTT_PASSWORD, () => {});
    let finished = false;
    let maxDelay = 0;
    const cleanup = (err) => {
      if (finished) return;
      finished = true;
      try {
        mqtt.disconnect();
      } catch (ignored) {
      }
      if (err) reject(err);
      else resolve();
    };
    mqtt.onLost = () => {};
    mqtt.onConnected = () => {
      if (finished) return;
      messages.forEach((item) => {
        const delay = Math.max(0, Number(item.delay) || 0);
        if (delay > maxDelay) maxDelay = delay;
        setTimeout(() => {
          try {
            mqtt.publish(item.topic, item.payload);
          } catch (ignored) {
          }
        }, delay * 1000);
      });
      setTimeout(() => cleanup(), maxDelay * 1000 + 1500);
    };
    mqtt.start();
    setTimeout(() => {
      if (!finished && !mqtt.connected) cleanup(new Error('MQTT 连接超时，请稍后重试'));
    }, 15000);
  });
}

async function runScene(scene) {
  const groups = normalizeSceneConf(scene && scene.scnConf);
  if (!groups.length) throw new Error('场景配置为空');
  const devIds = [];
  const actions = [];
  let oldCount = 0;
  let total = 0;
  groups.forEach((group) => {
    (group.list || []).forEach((dev) => {
      if (dev.devId) devIds.push(String(dev.devId));
      (dev.lu || []).forEach((action) => {
        if (action.ud !== 0 && action.ud !== 1) return;
        total++;
        if (isOldVersion(dev.v)) oldCount++;
        actions.push({ dev, action });
      });
    });
  });
  const uniqueIds = Array.from(new Set(devIds));
  if (!uniqueIds.length || !actions.length) throw new Error('无设备，请检查配置！');
  if (oldCount > 0 && oldCount < total) throw new Error('不支持新旧主板混合模式运行！');

  const statusData = await api.getDevStatus({ staList: uniqueIds, shopId: conf.SHOP_ID });
  let onlineCount = Number(statusData && statusData.num) || 0;
  if (!onlineCount && statusData && typeof statusData === 'object') {
    onlineCount = Object.keys(statusData).filter((key) => {
      if (key === 'num') return false;
      const item = statusData[key];
      return item && typeof item === 'object' && (item.pub || item.sid);
    }).length;
  }
  if (!onlineCount) throw new Error('设备未在线！');

  if (oldCount === total) {
    const messages = [];
    actions.forEach(({ dev, action }) => {
      const info = (statusData && (statusData[String(dev.devId)] || statusData[dev.devId])) || {};
      const topic = info.pub || '';
      if (!topic) throw new Error('设备 ' + (dev.devName || '') + ' 缺少发布主题');
      const channel = info.lu && info.lu[action.type] ? info.lu[action.type] : {};
      const payload = JSON.stringify({
        sid: info.sid || conf.DEFAULT_SID,
        code: dev.code,
        data: {
          op: channel.op,
          type: action.type,
          ud: action.ud,
          re: 1
        }
      });
      messages.push({ topic, payload, delay: Number(action.delay) || 0 });
    });
    await publishSceneMessages(messages);
    return { mode: 'local', count: messages.length };
  }

  await api.runJob({ id: scene.scnJobid, shopId: conf.SHOP_ID, type: 0 });
  return { mode: 'server' };
}

module.exports = {
  parseScnConf,
  parseDelaySeconds,
  formatDelay,
  udText,
  isOldVersion,
  normalizeActions,
  normalizeSceneConf,
  computeSceneDelays,
  summarizeManualScene,
  summarizeLinkScene,
  planScheduleText,
  fetchDeviceChannels,
  publishSceneMessages,
  runScene
};
