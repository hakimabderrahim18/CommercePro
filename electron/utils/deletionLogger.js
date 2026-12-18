function ensureDeletionLogsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS deletion_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entite TEXT NOT NULL,
      reference TEXT,
      tiers TEXT,
      montant REAL DEFAULT 0,
      verse REAL DEFAULT 0,
      reste REAL DEFAULT 0,
      caisse TEXT,
      details TEXT,
      dateSuppression TEXT DEFAULT CURRENT_TIMESTAMP,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function logDeletion(db, {
  entite = 'AUTRE',
  reference = '',
  tiers = '',
  montant = 0,
  verse = 0,
  reste = 0,
  caisse = '',
  details = ''
} = {}) {
  try {
    ensureDeletionLogsTable(db);
    db.prepare(`
      INSERT INTO deletion_logs (entite, reference, tiers, montant, verse, reste, caisse, details, dateSuppression)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(entite || 'AUTRE'),
      String(reference || ''),
      String(tiers || ''),
      Number(montant || 0),
      Number(verse || 0),
      Number(reste || 0),
      String(caisse || ''),
      String(details || ''),
      new Date().toISOString()
    );
  } catch (e) {
    console.warn('Erreur logDeletion:', e.message);
  }
}

function ensureModificationLogsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS modification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entite TEXT NOT NULL,
      reference TEXT,
      tiers TEXT,
      montant REAL DEFAULT 0,
      verse REAL DEFAULT 0,
      reste REAL DEFAULT 0,
      caisse TEXT,
      details TEXT,
      dateModification TEXT DEFAULT CURRENT_TIMESTAMP,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function logModification(db, {
  entite = 'AUTRE',
  reference = '',
  tiers = '',
  montant = 0,
  verse = 0,
  reste = 0,
  caisse = '',
  details = ''
} = {}) {
  try {
    ensureModificationLogsTable(db);
    db.prepare(`
      INSERT INTO modification_logs (entite, reference, tiers, montant, verse, reste, caisse, details, dateModification)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(entite || 'AUTRE'),
      String(reference || ''),
      String(tiers || ''),
      Number(montant || 0),
      Number(verse || 0),
      Number(reste || 0),
      String(caisse || ''),
      String(details || ''),
      new Date().toISOString()
    );
  } catch (e) {
    console.warn('Erreur logModification:', e.message);
  }
}

module.exports = { ensureDeletionLogsTable, logDeletion, ensureModificationLogsTable, logModification };
