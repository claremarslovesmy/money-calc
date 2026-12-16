// 저장소. node:sqlite 하나로 쇼핑몰 토큰, 상품 스냅샷, 변경 이력, 알림을 보관한다.
import { DatabaseSync } from 'node:sqlite';
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';

// 토큰은 AES-256-GCM으로 암호화해서 저장한다. secret이 없으면 (테스트용) 그대로 둔다.
function makeCipher(secret) {
  if (!secret) return { seal: (v) => v, open: (v) => v };
  const key = createHash('sha256').update(secret).digest();
  return {
    seal(v) {
      if (v == null) return null;
      const iv = randomBytes(12);
      const c = createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([c.update(String(v), 'utf8'), c.final()]);
      return 'v1:' + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
    },
    open(v) {
      if (v == null || !String(v).startsWith('v1:')) return v;
      const raw = Buffer.from(String(v).slice(3), 'base64');
      const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
      d.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
    },
  };
}

export function openStore(path = ':memory:', { tokenSecret } = {}) {
  const cipher = makeCipher(tokenSecret);
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS malls (
      mall_id TEXT PRIMARY KEY,
      access_token TEXT, refresh_token TEXT,
      expires_at TEXT, refresh_expires_at TEXT,
      settings TEXT NOT NULL DEFAULT '{}',
      alert_email TEXT,
      last_scan_at TEXT,
      baseline_done INTEGER NOT NULL DEFAULT 0,
      installed_at TEXT NOT NULL,
      uninstalled_at TEXT
    );
    CREATE TABLE IF NOT EXISTS snapshots (
      mall_id TEXT NOT NULL, product_no INTEGER NOT NULL,
      data TEXT NOT NULL, seen_at TEXT NOT NULL,
      PRIMARY KEY (mall_id, product_no)
    );
    CREATE TABLE IF NOT EXISTS changes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mall_id TEXT NOT NULL, product_no INTEGER NOT NULL,
      field TEXT NOT NULL, before TEXT, after TEXT, at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS changes_mall_at ON changes (mall_id, at DESC);
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mall_id TEXT NOT NULL, product_no INTEGER NOT NULL,
      rule TEXT NOT NULL, severity TEXT NOT NULL, message TEXT NOT NULL,
      at TEXT NOT NULL, notified_at TEXT, dismissed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS alerts_mall_at ON alerts (mall_id, at DESC);
    CREATE TABLE IF NOT EXISTS oauth_states (state TEXT PRIMARY KEY, mall_id TEXT NOT NULL, at TEXT NOT NULL);
  `);

  // 이전 버전 DB에 없는 열을 추가한다.
  const cols = db.prepare('PRAGMA table_info(malls)').all().map((c) => c.name);
  if (!cols.includes('paid_until')) db.exec('ALTER TABLE malls ADD COLUMN paid_until TEXT');
  if (!cols.includes('payments_synced_at')) db.exec('ALTER TABLE malls ADD COLUMN payments_synced_at TEXT');

  const q = (sql) => db.prepare(sql);
  return {
    db,
    close: () => db.close(),

    saveState: (state, mallId, at) => q('INSERT INTO oauth_states VALUES (?,?,?)').run(state, mallId, at),
    takeState(state) {
      const row = q('SELECT mall_id, at FROM oauth_states WHERE state = ?').get(state);
      if (row) q('DELETE FROM oauth_states WHERE state = ?').run(state);
      return row ?? null;
    },

    upsertMall(mallId, t, now) {
      q(`INSERT INTO malls (mall_id, access_token, refresh_token, expires_at, refresh_expires_at, installed_at)
         VALUES (?,?,?,?,?,?)
         ON CONFLICT(mall_id) DO UPDATE SET access_token=excluded.access_token, refresh_token=excluded.refresh_token,
           expires_at=excluded.expires_at, refresh_expires_at=excluded.refresh_expires_at, uninstalled_at=NULL`)
        .run(mallId, cipher.seal(t.access_token), cipher.seal(t.refresh_token), t.expires_at ?? null, t.refresh_token_expires_at ?? null, now);
    },
    getMall(mallId) {
      const m = q('SELECT * FROM malls WHERE mall_id = ?').get(mallId);
      return m ? { ...m, access_token: cipher.open(m.access_token), refresh_token: cipher.open(m.refresh_token), settings: JSON.parse(m.settings) } : null;
    },
    activeMalls: () => q('SELECT mall_id FROM malls WHERE uninstalled_at IS NULL').all().map((r) => r.mall_id),
    saveSettings: (mallId, settings, email) =>
      q('UPDATE malls SET settings = ?, alert_email = ? WHERE mall_id = ?').run(JSON.stringify(settings), email ?? null, mallId),
    markScanned: (mallId, at) => q('UPDATE malls SET last_scan_at = ?, baseline_done = 1 WHERE mall_id = ?').run(at, mallId),
    setPaidUntil: (mallId, paidUntil, at) =>
      q('UPDATE malls SET paid_until = ?, payments_synced_at = ? WHERE mall_id = ?').run(paidUntil, at, mallId),
    pruneChanges: (mallId, before) => q('DELETE FROM changes WHERE mall_id = ? AND at < ?').run(mallId, before),
    markUninstalled(mallId, at) {
      // 삭제 시 토큰과 상품 데이터를 함께 지운다.
      q('UPDATE malls SET uninstalled_at = ?, access_token = NULL, refresh_token = NULL WHERE mall_id = ?').run(at, mallId);
      for (const t of ['snapshots', 'changes', 'alerts']) q(`DELETE FROM ${t} WHERE mall_id = ?`).run(mallId);
    },

    getSnapshot(mallId, productNo) {
      const r = q('SELECT data FROM snapshots WHERE mall_id = ? AND product_no = ?').get(mallId, productNo);
      return r ? JSON.parse(r.data) : null;
    },
    putSnapshot: (mallId, productNo, data, at) =>
      q(`INSERT INTO snapshots VALUES (?,?,?,?)
         ON CONFLICT(mall_id, product_no) DO UPDATE SET data=excluded.data, seen_at=excluded.seen_at`)
        .run(mallId, productNo, JSON.stringify(data), at),

    addChange: (mallId, productNo, c, at) =>
      q('INSERT INTO changes (mall_id, product_no, field, before, after, at) VALUES (?,?,?,?,?,?)')
        .run(mallId, productNo, c.field, c.before === null ? null : String(c.before), c.after === null ? null : String(c.after), at),
    listChanges: (mallId, limit = 100) => q('SELECT * FROM changes WHERE mall_id = ? ORDER BY id DESC LIMIT ?').all(mallId, limit),

    addAlert: (mallId, productNo, a, at) =>
      Number(q('INSERT INTO alerts (mall_id, product_no, rule, severity, message, at) VALUES (?,?,?,?,?,?)')
        .run(mallId, productNo, a.rule, a.severity, a.message, at).lastInsertRowid),
    listAlerts: (mallId, limit = 100) => q('SELECT * FROM alerts WHERE mall_id = ? ORDER BY id DESC LIMIT ?').all(mallId, limit),
    pendingAlerts: (mallId) => q('SELECT * FROM alerts WHERE mall_id = ? AND notified_at IS NULL ORDER BY id').all(mallId),
    markNotified: (ids, at) => { for (const id of ids) q('UPDATE alerts SET notified_at = ? WHERE id = ?').run(at, id); },
  };
}
