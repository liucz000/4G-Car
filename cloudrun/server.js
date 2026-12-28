const crypto = require('crypto');
const express = require('express');
const mysql = require('mysql2/promise');
const { CODE_HASHES } = require('./codes');

const PORT = Number(process.env.PORT || 80);
const TRIAL_MS = Number(process.env.TRIAL_HOURS || 12) * 60 * 60 * 1000;
const CODE_LENGTH = 8;
const HASH_SET = new Set(CODE_HASHES);

const app = express();
app.use(express.json({ limit: '64kb' }));

let pool = null;

function parseMysqlConfig() {
  const address = String(process.env.MYSQL_ADDRESS || '').trim();
  let hostFromAddress = '';
  let portFromAddress = '';
  if (address) {
    const idx = address.lastIndexOf(':');
    if (idx > 0) {
      hostFromAddress = address.slice(0, idx);
      portFromAddress = address.slice(idx + 1);
    } else {
      hostFromAddress = address;
    }
  }
  return {
    host: process.env.MYSQL_HOST || hostFromAddress || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || portFromAddress || 3306),
    user: process.env.MYSQL_USER || process.env.MYSQL_USERNAME || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'fgc_license',
  };
}

async function initDatabase() {
  const cfg = parseMysqlConfig();
  const database = cfg.database.replace(/`/g, '``');
  const admin = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
  });
  try {
    await admin.query(
      'CREATE DATABASE IF NOT EXISTS `' + database + '` DEFAULT CHARACTER SET utf8mb4'
    );
  } catch (err) {
    console.warn('[license-server] create database skipped:', err && err.message);
  } finally {
    await admin.end();
  }

  const createdPool = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  await createdPool.query(
    'CREATE TABLE IF NOT EXISTS trial_license (' +
      'openid VARCHAR(128) NOT NULL PRIMARY KEY,' +
      'trial_start_at BIGINT NOT NULL,' +
      'activated_at BIGINT NULL,' +
      'activated_code_hash CHAR(64) NULL,' +
      'created_at BIGINT NOT NULL,' +
      'updated_at BIGINT NOT NULL' +
      ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
  );
  await createdPool.query(
    'CREATE TABLE IF NOT EXISTS license_code_usage (' +
      'code_hash CHAR(64) NOT NULL PRIMARY KEY,' +
      'openid VARCHAR(128) NOT NULL,' +
      'activated_at BIGINT NOT NULL,' +
      'KEY idx_openid (openid)' +
      ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
  );
  return createdPool;
}

async function initDatabaseWithRetry() {
  let lastError = null;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      return await initDatabase();
    } catch (err) {
      lastError = err;
      console.error('[license-server] database init failed, attempt ' + attempt + ':', err && err.message);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  throw lastError;
}

function getOpenid(req) {
  return String(req.headers['x-wx-openid'] || '').trim();
}

function normalizeCode(input) {
  const raw = String(input == null ? '' : input).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return raw.length === CODE_LENGTH ? raw : '';
}

function fail(res, status, message) {
  res.status(status).json({ code: status, message });
}

function buildStatus(row, now) {
  const licensed = row.activated_at != null;
  const endsAt = Number(row.trial_start_at) + TRIAL_MS;
  const remainingMs = Math.max(0, endsAt - now);
  return {
    licensed,
    trialActive: !licensed && remainingMs > 0,
    expired: !licensed && remainingMs <= 0,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    trialEndsAt: endsAt,
    serverNow: now,
  };
}

app.get('/health', (req, res) => {
  res.json({ code: 0, data: { ok: true } });
});

app.post('/license/status', async (req, res) => {
  const openid = getOpenid(req);
  if (!openid) {
    fail(res, 401, '无法识别用户身份');
    return;
  }
  try {
    const now = Date.now();
    await pool.query(
      'INSERT IGNORE INTO trial_license (openid, trial_start_at, created_at, updated_at) VALUES (?, ?, ?, ?)',
      [openid, now, now, now]
    );
    const [rows] = await pool.query(
      'SELECT openid, trial_start_at, activated_at FROM trial_license WHERE openid = ? LIMIT 1',
      [openid]
    );
    if (!rows.length) {
      fail(res, 500, '读取试用状态失败');
      return;
    }
    res.json({ code: 0, data: buildStatus(rows[0], now) });
  } catch (err) {
    console.error('[license-server] status failed:', err && err.message);
    fail(res, 500, '服务异常，请稍后重试');
  }
});

app.post('/license/activate', async (req, res) => {
  const openid = getOpenid(req);
  if (!openid) {
    fail(res, 401, '无法识别用户身份');
    return;
  }
  const raw = normalizeCode(req.body && req.body.code);
  if (!raw) {
    fail(res, 400, '授权码格式不正确');
    return;
  }
  const hash = crypto.createHash('sha256').update('license|' + raw).digest('hex');
  if (!HASH_SET.has(hash)) {
    fail(res, 400, '授权码无效');
    return;
  }

  let conn = null;
  try {
    const now = Date.now();
    conn = await pool.getConnection();
    await conn.beginTransaction();
    await conn.query(
      'INSERT IGNORE INTO trial_license (openid, trial_start_at, created_at, updated_at) VALUES (?, ?, ?, ?)',
      [openid, now, now, now]
    );
    const [usage] = await conn.query(
      'SELECT openid FROM license_code_usage WHERE code_hash = ? FOR UPDATE',
      [hash]
    );
    if (usage.length && usage[0].openid !== openid) {
      await conn.rollback();
      fail(res, 409, '该授权码已被使用');
      return;
    }
    if (!usage.length) {
      await conn.query(
        'INSERT INTO license_code_usage (code_hash, openid, activated_at) VALUES (?, ?, ?)',
        [hash, openid, now]
      );
    }
    await conn.query(
      'UPDATE trial_license SET activated_at = ?, activated_code_hash = ?, updated_at = ? WHERE openid = ?',
      [now, hash, now, openid]
    );
    await conn.commit();
    res.json({ code: 0, data: { ok: true, licensed: true } });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (ignored) {
      }
    }
    console.error('[license-server] activate failed:', err && err.message);
    fail(res, 500, '激活失败，请稍后重试');
  } finally {
    if (conn) conn.release();
  }
});

app.use((req, res) => {
  fail(res, 404, '接口不存在');
});

(async () => {
  try {
    pool = await initDatabaseWithRetry();
    app.listen(PORT, () => {
      console.log('[license-server] listening on port ' + PORT + ', trial hours: ' + (TRIAL_MS / 3600000));
    });
  } catch (err) {
    console.error('[license-server] startup failed:', err && err.message);
    process.exit(1);
  }
})();
