(function () {
  'use strict';

  var CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var SECRET = '3a3e54e364fcddb9ecd717a872785cf2';
  var CODE_LENGTH = 8;
  var UID_KEY = 'fgc_install_id';
  var LICENSE_KEY = 'fgc_license_code';
  var UID_COOKIE = 'fgc_install_id';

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

  function readCookie(name) {
    var parts = document.cookie ? document.cookie.split(';') : [];
    for (var i = 0; i < parts.length; i++) {
      var item = parts[i].trim();
      if (item.indexOf(name + '=') === 0) {
        return decodeURIComponent(item.slice(name.length + 1));
      }
    }
    return '';
  }

  function writeCookie(name, value) {
    try {
      var secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = name + '=' + encodeURIComponent(value) + '; Max-Age=315360000; Path=/; SameSite=Lax' + secure;
    } catch (ignored) {
    }
  }

  function randomHex(bytes) {
    var arr = new Uint8Array(bytes);
    window.crypto.getRandomValues(arr);
    var out = '';
    for (var i = 0; i < arr.length; i++) {
      out += arr[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  function getInstallId() {
    var id = storageGet(UID_KEY) || readCookie(UID_COOKIE) || '';
    if (!/^[a-f0-9]{32}$/.test(id)) {
      id = randomHex(16);
    }
    var saved = storageSet(UID_KEY, id);
    writeCookie(UID_COOKIE, id);
    if (!saved && readCookie(UID_COOKIE) !== id) {
      throw new Error('无法保存设备标识，请关闭无痕模式或允许站点存储后重试');
    }
    return id;
  }

  function deviceFingerprint() {
    var nav = window.navigator || {};
    var scr = window.screen || {};
    var width = Number(scr.width) || 0;
    var height = Number(scr.height) || 0;
    var tz = '';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch (ignored) {
    }
    return [
      nav.platform || '',
      nav.language || '',
      Math.min(width, height) + 'x' + Math.max(width, height),
      scr.colorDepth || '',
      window.devicePixelRatio || 1,
      tz,
      nav.hardwareConcurrency || '',
      nav.maxTouchPoints || 0,
      nav.deviceMemory || ''
    ].join('|');
  }

  function toBase32(bytes, length) {
    var out = '';
    var value = 0;
    var bits = 0;
    for (var i = 0; i < bytes.length && out.length < length; i++) {
      value = (value << 8) | bytes[i];
      bits += 8;
      while (bits >= 5 && out.length < length) {
        out += CHARSET[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
      value &= (1 << bits) - 1;
    }
    return out;
  }

  function dashed(raw) {
    return raw.slice(0, 4) + '-' + raw.slice(4);
  }

  function normalizeCode(input) {
    var raw = String(input == null ? '' : input).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.length !== CODE_LENGTH) return '';
    for (var i = 0; i < raw.length; i++) {
      if (CHARSET.indexOf(raw.charAt(i)) < 0) return '';
    }
    return raw;
  }

  async function sha256Bytes(text) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('当前环境不支持授权校验，请使用 HTTPS 访问');
    }
    var data = new TextEncoder().encode(text);
    var buffer = await window.crypto.subtle.digest('SHA-256', data);
    return new Uint8Array(buffer);
  }

  async function computeDeviceCode() {
    var bytes = await sha256Bytes('device|' + getInstallId() + '|' + deviceFingerprint());
    return dashed(toBase32(bytes, CODE_LENGTH));
  }

  async function expectedLicense(deviceCode) {
    var raw = deviceCode.replace(/-/g, '');
    var bytes = await sha256Bytes('license|' + SECRET + '|' + raw);
    return toBase32(bytes, CODE_LENGTH);
  }

  function timingSafeEqual(a, b) {
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  var api = {
    licensed: false,
    deviceCode: '',

    async init() {
      var deviceCode = await computeDeviceCode();
      api.deviceCode = deviceCode;
      api.licensed = false;
      var stored = normalizeCode(storageGet(LICENSE_KEY));
      if (stored) {
        var expected = await expectedLicense(deviceCode);
        if (timingSafeEqual(stored, expected)) {
          api.licensed = true;
        }
      }
      return { licensed: api.licensed, deviceCode: deviceCode };
    },

    async activate(input) {
      var code = normalizeCode(input);
      if (!code) {
        return { ok: false, error: '授权码格式不正确' };
      }
      if (!api.deviceCode) {
        api.deviceCode = await computeDeviceCode();
      }
      var expected = await expectedLicense(api.deviceCode);
      if (!timingSafeEqual(code, expected)) {
        return { ok: false, error: '授权码无效或与当前设备不匹配' };
      }
      storageSet(LICENSE_KEY, code);
      api.licensed = true;
      return { ok: true, deviceCode: api.deviceCode };
    }
  };

  window.FgcLicense = api;
})();
