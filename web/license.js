(function () {
  'use strict';

  var STATIC_CODE_HASHES = [
    '3d716b5ea7655d4399aa67005006cec477044c3feda08b7c13d5d2dc743247d8',
    '1098b40e5ad685d267933478c380738a9989bd26c809777b7cb0520995332e1a',
    'a301e2b3f43f611d0d7d13498ae1b31423078dadd1f5749a15053f05cb993dd3',
    '9e0f500d9a9a7c1864f7c9294f6191b4e02d517f0fea96179ec1287bea0f02d4',
    'b45f43cf37839c8b229db50da12e0fb3e2213dfd273cfbda9d7c936ef1871092',
    '37f2489f5c4f59db855b7edca7802142f3c0086c809eb1f0a5ca72de11cfd8a7',
    'ca902e9da06834bb99c133264e0c50f28a5e25aecf9ad8227c6aa0ac04ff5032',
    '1f7e0e8aed6dc34b23b6c1e729baebd37ff2a32c10c1434f87ed96ebc032d6b7',
    '1106a25f28e201b0fe4f4ead70b957611dd7e1cacf7346630012a9b8fe32358b',
    '5975c5cca90f9f7bc6f26a353b1bf30ae308753cd632539110506f526634c754'
  ];
  var CODE_LENGTH = 8;
  var LICENSE_KEY = 'fgc_license_code';
  var USED_KEY = 'fgc_used_license_codes';
  var STORAGE_ERROR = '无法保存授权状态，请关闭无痕模式或允许站点存储后重试';

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (ignored) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (ignored) {
      return false;
    }
  }

  function normalizeCode(input) {
    var raw = String(input == null ? '' : input).toUpperCase().replace(/[^A-Z0-9]/g, '');
    return raw.length === CODE_LENGTH ? raw : '';
  }

  async function hashCode(raw) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('当前环境不支持授权校验，请使用 HTTPS 访问');
    }
    var data = new TextEncoder().encode('license|' + raw);
    var buffer = await window.crypto.subtle.digest('SHA-256', data);
    var bytes = new Uint8Array(buffer);
    var hex = '';
    for (var i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  function isKnownHash(hash) {
    for (var i = 0; i < STATIC_CODE_HASHES.length; i++) {
      if (STATIC_CODE_HASHES[i] === hash) return true;
    }
    return false;
  }

  function loadUsed() {
    var raw = storageGet(USED_KEY);
    if (!raw) return [];
    try {
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      return list.filter(function (item) {
        return typeof item === 'string' && item.length > 0;
      });
    } catch (ignored) {
      return [];
    }
  }

  function isUsed(used, hash) {
    for (var i = 0; i < used.length; i++) {
      if (used[i] === hash) return true;
    }
    return false;
  }

  var api = {
    licensed: false,

    async init() {
      api.licensed = false;
      var stored = storageGet(LICENSE_KEY) || '';
      if (stored && isKnownHash(stored)) {
        api.licensed = true;
      }
      return { licensed: api.licensed };
    },

    async activate(input) {
      var raw = normalizeCode(input);
      if (!raw) {
        return { ok: false, error: '授权码格式不正确' };
      }
      var hash = await hashCode(raw);
      if (!isKnownHash(hash)) {
        return { ok: false, error: '授权码无效' };
      }
      var used = loadUsed();
      if (isUsed(used, hash)) {
        return { ok: false, error: '该授权码已被使用' };
      }
      if (!storageSet(LICENSE_KEY, hash)) {
        return { ok: false, error: STORAGE_ERROR };
      }
      used.push(hash);
      if (!storageSet(USED_KEY, JSON.stringify(used))) {
        try {
          window.localStorage.removeItem(LICENSE_KEY);
        } catch (ignored) {
        }
        return { ok: false, error: STORAGE_ERROR };
      }
      api.licensed = true;
      return { ok: true };
    }
  };

  window.FgcLicense = api;
})();
