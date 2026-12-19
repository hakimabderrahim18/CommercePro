const { ipcMain } = require('electron');
const { getDB } = require('../database/sqlite');

let cachedOffsetMs = null;

function ensureAppSettingsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);
}

function getTimeOffsetMs(db = null) {
  if (cachedOffsetMs !== null) return cachedOffsetMs;
  try {
    const database = db || getDB();
    ensureAppSettingsTable(database);
    const row = database.prepare("SELECT value FROM app_settings WHERE key = 'time_offset_ms'").get();
    cachedOffsetMs = row ? (Number(row.value) || 0) : 0;
  } catch (e) {
    cachedOffsetMs = 0;
  }
  return cachedOffsetMs;
}

function setTimeOffsetMs(offsetMs, db = null) {
  const clean = Number(offsetMs) || 0;
  cachedOffsetMs = clean;
  try {
    const database = db || getDB();
    ensureAppSettingsTable(database);
    database.prepare(`
      INSERT INTO app_settings (key, value) VALUES ('time_offset_ms', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(String(clean));
  } catch (e) {
    console.warn('Erreur sauvegarde time_offset_ms:', e.message);
  }
  return clean;
}

function getAppNow(db = null) {
  return new Date(Date.now() + getTimeOffsetMs(db));
}

function getAppNowIso(db = null) {
  return getAppNow(db).toISOString();
}

function formatLocalSqlDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getAppDateSql(offsetDays = 0, db = null) {
  const d = getAppNow(db);
  if (offsetDays !== 0) {
    d.setDate(d.getDate() + offsetDays);
  }
  return formatLocalSqlDate(d);
}

function getAppMonthStartSql(db = null) {
  const d = getAppNow(db);
  d.setDate(1);
  return formatLocalSqlDate(d);
}

function getAppYearStartSql(db = null) {
  const d = getAppNow(db);
  d.setMonth(0, 1);
  return formatLocalSqlDate(d);
}

function registerAppClockHandlers() {
  ipcMain.handle('app:getTimeOffset', async () => {
    return { success: true, offsetMs: getTimeOffsetMs() };
  });

  ipcMain.handle('app:setTimeOffset', async (event, offsetMs) => {
    const saved = setTimeOffsetMs(offsetMs);
    return { success: true, offsetMs: saved, appNowIso: getAppNowIso() };
  });
}

module.exports = {
  getTimeOffsetMs,
  setTimeOffsetMs,
  getAppNow,
  getAppNowIso,
  getAppDateSql,
  getAppMonthStartSql,
  getAppYearStartSql,
  registerAppClockHandlers
};
