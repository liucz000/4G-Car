const { sha256Hex } = require('./sha256');
const conf = require('./config');

const STATIC_CODE_HASHES = [
  '3d716b5ea7655d4399aa67005006cec477044c3feda08b7c13d5d2dc743247d8',
  '1098b40e5ad685d267933478c380738a9989bd26c809777b7cb0520995332e1a',
  'a301e2b3f43f611d0d7d13498ae1b31423078dadd1f5749a15053f05cb993dd3',
  '9e0f500d9a9a7c1864f7c9294f6191b4e02d517f0fea96179ec1287bea0f02d4',
  'b45f43cf37839c8b229db50da12e0fb3e2213dfd273cfbda9d7c936ef1871092',
  '37f2489f5c4f59db855b7edca7802142f3c0086c809eb1f0a5ca72de11cfd8a7',
  'ca902e9da06834bb99c133264e0c50f28a5e25aecf9ad8227c6aa0ac04ff5032',
  '1f7e0e8aed6dc34b23b6c1e729baebd37ff2a32c10c1434f87ed96ebc032d6b7',
  '1106a25f28e201b0fe4f4ead70b957611dd7e1cacf7346630012a9b8fe32358b',
  '5975c5cca90f9f7bc6f26a353b1bf30ae308753cd632539110506f526634c754',
  '67f434b17926c4658fadd4d193a5c2dad9d4398f6880b369b62358bcf0c56735',
  '8d7ea53b078c145153f9fcd2ef4a1f70b232cbea28be8585b5e7f58df87ef160',
  '65edec098ffbc2135184cd43f105db6b1992cdd7ad4c648609122029e5b63829',
  '82a2c07191436bfd12aa95d2095a78f15082d7586f31f4e8b2fd1bf9e7427eb8',
  '12eea42b269653736bd13523410e0311fcf032014c2b7a7b5e056d33c504fd14',
  '81b02c029223011c9db748bdb3734ad1aec63da8768b717a3aa8309e533800eb',
  '08dc06c36cb0a09fa577dbea34fa121b585906984cfcc279d036448b8245cde5',
  '06a5fafe06c6e382d8b0561b57fa15e7f8d6b0e44aacc663b02dcce99b180d7b',
  '8fd12b32c7af261d027c2abd454268a065a4fcc148265d903c2f5d6301e3f40d',
  '0f8aff619f8be3e29377610198d5ca888a8f3616b951c99717922c108aedaf83',
  '283a4c829de68461c22ee101baff91af9be60f3fd75597837dd521b8df30eaa9',
  '2dbb443e907a0ff0e56eb9379b62197b70df595dc257a78e9e5dc7ffee8cb258',
  '21e5699c230ff2f002af492def4ddef2f23e213735a24c8111b50ca1986bf54c',
  'a71d70280fb108ee70b13adaaf8cc28d4ced92c9aeee8440ca0cda3c1036b639',
  'c417adb9dec2413b5bf2f949795b082f34da8e88d8d926a668f3c5be40a2d70e',
  'b6d0c23c41cdb2ea1e7ddded307cbac4192238e4901234457114057b589d8e96',
  '347f58c8eafd0537c51cf22d9029b62e82e36d5a71981716c8ace5755bfa98ab',
  '06a646731ca71ef2d74b93dba967b780918ed72b0e45c6cb622db954b1e30f67',
  'a99e1d151161b5e6e4ce46b8ae097dcca7495760f93aa95692cc3d77eb8e8d87',
  '9320e367ed3333b5568a7d05eb8d2496590a86136822eaa7247fae81d596231f',
  '959a8ae94d025f62b5d0fefe6dbd15eed1898367441499bbf7a66a82e3f6043d',
  '09c616e7b0c0f9187e0d07d449df30866f69916c00be6a926f700636206347c2',
  '101ce46817fba822c107c89a3c88a2b4adb0f53582e69e32c0dae1da55140a90',
  '9e881625298842856c5f45697c11323f219a688bde976e98c461c418aad9b522',
  '26c7f78cc2720b905010ae4a4ca11419688a90a889743e05b3460762afaf1849',
  'f014192d231d5d8d6ab3fde5b1a6c95703c548c8d984318e9f5ca14721862166',
  '7b5eedf96c254124604daefdc781fe8079147d36233d84e147000cdafb27b5c6',
  'e63fd604d4191382b01fc8f21dfdf393616a0f67f28f4680a4d0af60cd6737e6',
  'db1e1e66ff333912b24266dcd1729ee1b1fd95c5584ff12c67613c1a8b5a0e5a',
  'e892bb83d52d8e6e2553206da28d0148853c253f9ec349adf1d9b592294956bf',
  '41e68ae45e1e3305af961fc01244626d8c7f876ad55b137416bdab0e2fc69509',
  'a99fb2eb4c494d79851e88a1eaa03fab2ac8a5cf751927501faa4eb87aeb5701',
  '6e8697fa049ba03875c8237ceafe33b2d2bad89c9d532e8f040a7b381c4769df',
  '48fdf37ffffd5b7704e01d14f941c1764623b6eccc12b2401a146f9e45718b6c',
  '80f29cf3a079f83a91de7e187931aa0f42a269b3981dfb679ca1b39315544cb3',
  '4cd2fd7281b9213ab5693e94182a4fe3cf3d2ff6fe92cad7c92e22f1f58525f0',
  'd20ee4fbade7da0481ae0c24adcb327198a671120ef6735e52de288e585fe6fe',
  '3cd706730746d02ffd1978552b731ad8ebd5c6385a88680179b92f47fa4909fc',
  '2a478b534ef282c8325b64c2b9b2546a573d67e589f2e5a4e58ccaa63aa0c2b2',
  '7c541264861dd3faadbb676230a1fccc15672352eb337381cec526ba3211e0d5',
  '225bd67877ab3f619d26fb7041a3e989471528dff2e61bc29549a103e23b5ce3',
  '0299eddcc8a3ee4da1b909ce8a7a749096bb8a2e04ecc34bfd0deca6b2318a3f',
  '20220febbaed5bcc7f7d97ce898b54cd5851fb28556ea982af37fe81d304c88b',
  '2c13ee58dacd932c5630e27c7985da708c70d4dcf745a51984497e3b64942981',
  'f53ce9452c9df77f0463362fc2311f0f18bfade82627cd105f3b9635b6362015',
  'd6461c896e499f92402cce29db99d82f84910511ea6ce33cfeaa67259ca0ade5',
  '8f63a1dcabe2eb827946b742470bfcce15eaf5286241533c57fabf8e2ef8bb7b',
  'ebd6068e47f8755a6f0b3258544f998066e41d193a0b76397f2bdfd65ae3a4ba',
  'ce01523b85f53a2db502ec41d65868f4fbc1f47266c390e6ccaee38e260b5c70',
  '993e43f22f1cf4ed0ce6a9da3a5fecc5f35d204e061d239295b2f637f5304448'
];
const CODE_LENGTH = 8;
const LICENSE_KEY = 'fgc_license_code';
const USED_KEY = 'fgc_used_license_codes';
const SERVER_LICENSED_KEY = 'fgc_server_licensed';
const TRIAL_DEADLINE_KEY = 'fgc_trial_deadline';
const EXPERIENCE_USED_KEY = 'fgc_experience_used';
const TRIAL_MS = 12 * 60 * 60 * 1000;
// 固定体验码：不限设备，每个微信账号仅可兑换一次，兑换后 12 小时自动到期
const EXPERIENCE_CODE = '4G12HOUR';

function getStored(key, fallback) {
  try {
    const value = wx.getStorageSync(key);
    return value === '' || value === undefined || value === null ? fallback : value;
  } catch (ignored) {
    return fallback;
  }
}

function setStored(key, value) {
  try {
    wx.setStorageSync(key, value);
    return true;
  } catch (ignored) {
    return false;
  }
}

function removeStored(key) {
  try {
    wx.removeStorageSync(key);
  } catch (ignored) {
  }
}

function normalizeCode(input) {
  const raw = String(input == null ? '' : input).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return raw.length === CODE_LENGTH ? raw : '';
}

function isKnownHash(hash) {
  return STATIC_CODE_HASHES.indexOf(hash) >= 0;
}

function loadUsed() {
  const raw = getStored(USED_KEY, []);
  if (Array.isArray(raw)) return raw.filter((item) => typeof item === 'string' && item);
  return [];
}

function init() {
  const stored = getStored(LICENSE_KEY, '');
  return typeof stored === 'string' && isKnownHash(stored);
}

function callCloud(path, data) {
  return new Promise((resolve, reject) => {
    if (!wx.cloud || typeof wx.cloud.callContainer !== 'function') {
      reject(new Error('当前微信版本过低，请升级微信后重试'));
      return;
    }
    wx.cloud.callContainer({
      config: { env: conf.CLOUD_ENV },
      path,
      method: 'POST',
      header: {
        'X-WX-SERVICE': conf.CLOUD_SERVICE,
        'content-type': 'application/json'
      },
      data: data || {},
      timeout: 10000,
      success(res) {
        let body = res.data;
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body);
          } catch (ignored) {
            body = null;
          }
        }
        if (res.statusCode >= 200 && res.statusCode < 300 && body && body.code === 0) {
          resolve(body.data || {});
          return;
        }
        reject(new Error((body && body.message) || ('请求失败（HTTP ' + res.statusCode + '）')));
      },
      fail() {
        reject(new Error('网络异常，请检查网络后重试'));
      }
    });
  });
}

function getStatus() {
  if (init()) {
    return Promise.resolve({
      licensed: true,
      trialActive: false,
      expired: false,
      remainingSeconds: 0
    });
  }
  const cachedLicensed = getStored(SERVER_LICENSED_KEY, '') === '1';
  return callCloud('/license/status', {}).then((status) => {
    if (status && status.experienceUsed) {
      setStored(EXPERIENCE_USED_KEY, '1');
    }
    if (status && status.licensed) {
      setStored(SERVER_LICENSED_KEY, '1');
      removeStored(TRIAL_DEADLINE_KEY);
      return status;
    }
    removeStored(SERVER_LICENSED_KEY);
    if (status && status.trialActive) {
      const remainingMs = Math.max(0, Number(status.remainingSeconds) || 0) * 1000;
      setStored(TRIAL_DEADLINE_KEY, Date.now() + remainingMs);
      return status;
    }
    removeStored(TRIAL_DEADLINE_KEY);
    return status;
  }).catch((err) => {
    if (cachedLicensed) {
      return {
        licensed: true,
        trialActive: false,
        expired: false,
        remainingSeconds: 0
      };
    }
    let deadline = Number(getStored(TRIAL_DEADLINE_KEY, 0)) || 0;
    if (!deadline) {
      deadline = Date.now() + TRIAL_MS;
      setStored(TRIAL_DEADLINE_KEY, deadline);
    }
    const remainingMs = deadline - Date.now();
    if (remainingMs > 0) {
      return {
        licensed: false,
        trialActive: true,
        expired: false,
        remainingSeconds: Math.ceil(remainingMs / 1000),
        offline: true
      };
    }
    throw err;
  });
}

function activate(input) {
  const raw = normalizeCode(input);
  if (!raw) return Promise.resolve({ ok: false, error: '授权码格式不正确' });
  if (raw === EXPERIENCE_CODE) {
    if (getStored(EXPERIENCE_USED_KEY, '') === '1') {
      return Promise.resolve({ ok: false, error: '体验码已使用，不能重复使用' });
    }
    return callCloud('/license/experience', { code: raw }).then((data) => {
      const remainingSeconds = Math.max(1, Number(data && data.remainingSeconds) || Math.floor(TRIAL_MS / 1000));
      setStored(EXPERIENCE_USED_KEY, '1');
      setStored(TRIAL_DEADLINE_KEY, Date.now() + remainingSeconds * 1000);
      return { ok: true, trial: true, experience: true, remainingSeconds };
    }).catch((err) => {
      const message = (err && err.message) || '体验码激活失败，请稍后重试';
      if (message.indexOf('已使用') >= 0) {
        setStored(EXPERIENCE_USED_KEY, '1');
      }
      return { ok: false, error: message };
    });
  }
  const hash = sha256Hex('license|' + raw);
  return callCloud('/license/activate', { code: raw }).then(() => {
    if (!setStored(LICENSE_KEY, hash)) {
      return { ok: false, error: '无法保存授权状态，请检查小程序存储权限' };
    }
    setStored(SERVER_LICENSED_KEY, '1');
    removeStored(TRIAL_DEADLINE_KEY);
    const used = loadUsed();
    if (used.indexOf(hash) < 0) {
      used.push(hash);
      if (!setStored(USED_KEY, used)) {
        removeStored(LICENSE_KEY);
        return { ok: false, error: '无法保存授权状态，请检查小程序存储权限' };
      }
    }
    return { ok: true };
  }).catch((err) => ({
    ok: false,
    error: (err && err.message) || '激活失败，请稍后重试'
  }));
}

module.exports = { init, getStatus, activate, normalizeCode };