const { API_BASE, SHOP_ID, CLIENT_ID, CLIENT_SECRET, STORAGE } = require('./config');

function storageGet(key, fallback) {
  try {
    const value = wx.getStorageSync(key);
    return value === '' || value === undefined || value === null ? fallback : value;
  } catch (ignored) {
    return fallback;
  }
}

function storageSet(key, value) {
  try {
    if (value === null || value === undefined) wx.removeStorageSync(key);
    else wx.setStorageSync(key, value);
  } catch (ignored) {
  }
}

let session = null;

function loadSession() {
  const raw = storageGet(STORAGE.token, null);
  if (!raw) {
    session = null;
    return null;
  }
  try {
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!saved || !saved.token || !saved.token.access_token) {
      session = null;
      return null;
    }
    const expiresAt = Number(saved.expiresAt || 0);
    if (expiresAt && Date.now() >= expiresAt) {
      storageSet(STORAGE.token, null);
      session = null;
      return null;
    }
    session = saved;
    return saved;
  } catch (ignored) {
    storageSet(STORAGE.token, null);
    session = null;
    return null;
  }
}

function getSession() {
  return session || loadSession();
}

function clearSession() {
  session = null;
  storageSet(STORAGE.token, null);
}

function buildForm(body) {
  return Object.keys(body).map((key) => encodeURIComponent(key) + '=' + encodeURIComponent(body[key])).join('&');
}

function apiRequest(path, options) {
  const opts = options || {};
  const method = opts.method || 'POST';
  const auth = opts.auth !== false;
  const timeout = opts.timeout || 20000;
  const header = {};
  let data;

  return new Promise((resolve, reject) => {
    const current = getSession();
    if (auth) {
      if (!current || !current.token || !current.token.access_token) {
        reject(new Error('请先登录'));
        return;
      }
      header.Authorization = 'Bearer ' + current.token.access_token;
    }
    if (opts.body !== undefined) {
      if (method === 'GET') {
        data = opts.body;
      } else if (opts.form) {
        header['Content-Type'] = 'application/x-www-form-urlencoded';
        data = buildForm(opts.body);
      } else {
        header['Content-Type'] = 'application/json';
        data = JSON.stringify(opts.body);
      }
    }
    wx.request({
      url: API_BASE + path,
      method,
      header,
      data,
      timeout,
      dataType: 'json',
      success(res) {
        let json = res.data;
        if (typeof json === 'string') {
          try {
            json = JSON.parse(json);
          } catch (ignored) {
            json = null;
          }
        }
        if (res.statusCode < 200 || res.statusCode >= 300 || !json || String(json.code) !== '200') {
          const dataText = json && typeof json.data === 'string' ? json.data : '';
          const message = (json && (json.msg || dataText)) || ('请求失败（HTTP ' + res.statusCode + '）');
          reject(new Error(message));
          return;
        }
        resolve(json.data);
      },
      fail(err) {
        const msg = err && err.errMsg ? err.errMsg : '';
        reject(new Error(msg.indexOf('timeout') >= 0 ? '请求超时' : (auth ? '网络异常或登录已过期，请检查网络或重新登录' : '网络异常，请检查网络')));
      }
    });
  });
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
  session = saved;
  return saved;
}

async function fetchDeviceList() {
  const data = await apiRequest('device/listByApp', {
    body: { shopId: SHOP_ID, va13: 1, pageIndex: 1, pageSize: 10, type: 0 }
  });
  if (!Array.isArray(data) || data.length === 0) throw new Error('账号下没有可用设备');
  return data;
}

async function queryDeviceConfig(devId) {
  const data = await apiRequest('device/getDevsConf', {
    body: { shopId: SHOP_ID, id: devId, va13: 1, pageIndex: 1, pageSize: 10 }
  });
  const list = data && data.list;
  if (!Array.isArray(list) || list.length === 0) throw new Error('查询设备失败');
  return list[0];
}

async function loadScnConf(deviceId) {
  return apiRequest('device/getConfScn', {
    body: { targetId: deviceId, shopId: SHOP_ID }
  });
}

async function sendSceneRequest(body) {
  return apiRequest('scn/handle', { body });
}

async function saveConf(payload) {
  return apiRequest('device/saveConf', { body: payload });
}

async function saveDevConf(payload) {
  return apiRequest('device/saveDevConf', { body: payload });
}

async function showArticle(articleId) {
  return apiRequest('article/showContent', { body: { articleId } });
}

// ---------- 场景 ----------
async function getScenJobs(body) {
  return apiRequest('scn/getScenJobs', { body });
}

async function getJobInfo(body) {
  return apiRequest('scn/getJobInfo', { body });
}

async function saveJobConf(body) {
  return apiRequest('scn/saveJobConf', { body });
}

async function delScenJob(body) {
  return apiRequest('scn/delScenJob', { method: 'GET', body });
}

async function runJob(body) {
  return apiRequest('scn/runJob', { body });
}

async function getDevStatus(body) {
  return apiRequest('scn/getDevStatus', { body });
}

async function getAutoList(body) {
  return apiRequest('scn/getAutoList', { body });
}

async function getPlan(body) {
  return apiRequest('scn/getPlan', { body });
}

async function savePlan(body) {
  return apiRequest('scn/savePlan', { body });
}

async function delPlan(body) {
  return apiRequest('scn/delPlan', { body });
}

async function changePlan(body) {
  return apiRequest('scn/changePlan', { body });
}

async function testCron(body) {
  return apiRequest('scn/testCron', { body });
}

async function saveLianDo(body) {
  return apiRequest('scn/saveLianDo', { body });
}

async function getDevConf(body) {
  return apiRequest('device/getDevConf', { body });
}

async function getScenCateList(body) {
  return apiRequest('scn/getScenCateList', { body });
}

async function saveScen(body) {
  return apiRequest('scn/saveScen', { body });
}

async function delScenCate(body) {
  return apiRequest('scn/delScenCate', { method: 'GET', body });
}

async function getScnDevList(body) {
  return apiRequest('scn/getScnDevList', { body });
}

async function saveDevScen(body) {
  return apiRequest('scn/saveDevScen', { body });
}

module.exports = {
  loadSession, getSession, clearSession, apiRequest, login,
  fetchDeviceList, queryDeviceConfig, loadScnConf, sendSceneRequest, saveConf, saveDevConf, showArticle,
  getScenJobs, getJobInfo, saveJobConf, delScenJob, runJob, getDevStatus,
  getAutoList, getPlan, savePlan, delPlan, changePlan, testCron, saveLianDo, getDevConf,
  getScenCateList, saveScen, delScenCate, getScnDevList, saveDevScen,
  storageGet, storageSet
};
