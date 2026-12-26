const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

let SQL = null;
let db = null;
let dbPath = null;
let inTransaction = false;
let isDirty = false;
let saveTimer = null;
let isWriting = false;
let pendingSaveAfterWrite = false;
let suppressAutoSave = false;

const SQLITE_HEADER = Buffer.from('SQLite format 3\0', 'utf8');

function isValidSqliteBuffer(buf) {
  if (!buf || buf.length < 4096) return false;
  return buf.subarray(0, 16).equals(SQLITE_HEADER);
}

function getUserDataDbPath() {
  try {
    const { app } = require('electron');
    if (app && app.getPath) {
      const userDataDir = path.join(app.getPath('userData'), 'data');
      if (!fs.existsSync(userDataDir)) {
        fs.mkdirSync(userDataDir, { recursive: true });
      }
      return path.join(userDataDir, 'commercepost.db');
    }
  } catch (e) {}
  return null;
}

function getDbPath() {
  if (dbPath) return dbPath;

  const projectDataDir = path.join(__dirname, '../../data');
  if (!fs.existsSync(projectDataDir)) {
    try { fs.mkdirSync(projectDataDir, { recursive: true }); } catch (e) {}
  }
  const projectDbFile = path.join(projectDataDir, 'commercepost.db');
  const userDataDbFile = getUserDataDbPath();

  // Si on est dans Electron, toujours utiliser la base de données principale persistante
  if (userDataDbFile) {
    // Migration sécurisée : si la base principale n'existe pas ou est vide/corrompue, chercher une copie valide
    const userExists = fs.existsSync(userDataDbFile) && fs.statSync(userDataDbFile).size >= 4096;
    if (!userExists) {
      const fallbackCandidates = [
        projectDbFile,
        process.env.APPDATA ? path.join(process.env.APPDATA, 'commercepost', 'data', 'commercepost.db') : null,
        process.env.APPDATA ? path.join(process.env.APPDATA, 'commercepro', 'data', 'commercepost.db') : null
      ].filter(Boolean);

      for (const candidate of fallbackCandidates) {
        try {
          if (candidate !== userDataDbFile && fs.existsSync(candidate) && fs.statSync(candidate).size >= 4096) {
            fs.copyFileSync(candidate, userDataDbFile);
            console.log('[SQLite] Base migrée automatiquement depuis :', candidate);
            break;
          }
        } catch (err) {}
      }
    }
    dbPath = userDataDbFile;
    return dbPath;
  }

  dbPath = projectDbFile;
  return dbPath;
}

/**
 * Vérifie si la base en mémoire contient des données métier (produits, factures, clients ou réparations)
 */
function hasBusinessData(rawDbInstance) {
  if (!rawDbInstance) return false;
  try {
    const tables = ['products', 'invoices', 'customers', 'reparations', 'purchase_invoices'];
    for (const t of tables) {
      try {
        const res = rawDbInstance.exec(`SELECT COUNT(*) FROM ${t}`);
        if (res && res[0] && res[0].values && res[0].values[0] && Number(res[0].values[0][0]) > 0) {
          return true;
        }
      } catch (e) {}
    }
  } catch (e) {}
  return false;
}

/**
 * Écriture atomique sécurisée : écrit d'abord dans un fichier .tmp, vérifie l'intégrité,
 * puis remplace la cible sans jamais tronquer le fichier original à 0 octet.
 */
function atomicWriteFileSync(targetPath, buffer) {
  if (!isValidSqliteBuffer(buffer)) {
    throw new Error('Buffer SQLite invalide ou vide, écriture annulée pour protéger les données.');
  }
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, buffer);

  const writtenStat = fs.statSync(tmpPath);
  if (writtenStat.size !== buffer.length) {
    try { fs.unlinkSync(tmpPath); } catch (e) {}
    throw new Error(`Écriture incomplète sur ${tmpPath} (${writtenStat.size} != ${buffer.length})`);
  }

  // Sauvegarder la version précédente en .bak avant remplacement si la cible est valide
  try {
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).size >= 4096) {
      fs.copyFileSync(targetPath, `${targetPath}.bak`);
    }
  } catch (e) {}

  fs.renameSync(tmpPath, targetPath);
}

async function atomicWriteFileAsync(targetPath, buffer) {
  if (!isValidSqliteBuffer(buffer)) {
    throw new Error('Buffer SQLite invalide ou vide, écriture annulée pour protéger les données.');
  }
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    await fs.promises.mkdir(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.tmp`;
  await fs.promises.writeFile(tmpPath, buffer);

  const writtenStat = await fs.promises.stat(tmpPath);
  if (writtenStat.size !== buffer.length) {
    try { await fs.promises.unlink(tmpPath); } catch (e) {}
    throw new Error(`Écriture incomplète sur ${tmpPath}`);
  }

  try {
    if (fs.existsSync(targetPath)) {
      const existingStat = await fs.promises.stat(targetPath);
      if (existingStat.size >= 4096) {
        await fs.promises.copyFile(targetPath, `${targetPath}.bak`);
      }
    }
  } catch (e) {}

  await fs.promises.rename(tmpPath, targetPath);
}

/**
 * Crée une sauvegarde datée dans data/backups/ (conserve les 10 derniers jours)
 */
function ensureDailyBackup(primaryPath, buffer) {
  try {
    if (!isValidSqliteBuffer(buffer)) return;
    const backupDir = path.join(path.dirname(primaryPath), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const today = new Date().toISOString().slice(0, 10);
    const dailyFile = path.join(backupDir, `commercepost_${today}.db.bak`);
    if (!fs.existsSync(dailyFile)) {
      fs.writeFileSync(dailyFile, buffer);
    }

    // Nettoyage : garder les 10 sauvegardes les plus récentes
    const files = fs.readdirSync(backupDir)
      .filter(f => f.startsWith('commercepost_') && f.endsWith('.db.bak'))
      .sort()
      .reverse();
    for (let i = 10; i < files.length; i++) {
      try { fs.unlinkSync(path.join(backupDir, files[i])); } catch (e) {}
    }
  } catch (e) {
    console.warn('[SQLite Backup] Erreur sauvegarde journalière:', e.message);
  }
}

/**
 * Vérifie qu'on ne va pas écraser une base existante contenant des données par une base vide
 */
function canSafelyOverwrite(primaryPath, rawDbInstance) {
  try {
    if (fs.existsSync(primaryPath)) {
      const existingSize = fs.statSync(primaryPath).size;
      if (existingSize > 65536 && !hasBusinessData(rawDbInstance)) {
        console.error('[SQLite GUARD] ALERTE : Tentative d’écrasement d’une base existante (' + existingSize + ' octets) par une base vide bloquée !');
        return false;
      }
    }
  } catch (e) {}
  return true;
}

function syncSecondaryMirrorsSync(primaryPath, buffer) {
  try {
    const projPath = path.resolve(__dirname, '../../data/commercepost.db');
    if (projPath !== primaryPath && fs.existsSync(path.dirname(projPath))) {
      atomicWriteFileSync(projPath, buffer);
    }
  } catch (e) {}

  try {
    if (process.env.APPDATA) {
      const uPathPro = path.join(process.env.APPDATA, 'commercepro', 'data', 'commercepost.db');
      if (uPathPro !== primaryPath && fs.existsSync(path.dirname(uPathPro))) {
        atomicWriteFileSync(uPathPro, buffer);
      }
      const uPathOld = path.join(process.env.APPDATA, 'commercepost', 'data', 'commercepost.db');
      if (uPathOld !== primaryPath && fs.existsSync(path.dirname(uPathOld))) {
        atomicWriteFileSync(uPathOld, buffer);
      }
    }
  } catch (e) {}
}

function persistToDisk() {
  if (!db) return;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    const primaryPath = getDbPath();
    if (!canSafelyOverwrite(primaryPath, db)) {
      isDirty = false;
      return;
    }
    const data = db.export();
    const buffer = Buffer.from(data);
    atomicWriteFileSync(primaryPath, buffer);
    ensureDailyBackup(primaryPath, buffer);
    syncSecondaryMirrorsSync(primaryPath, buffer);
    isDirty = false;
  } catch (err) {
    console.error('[SQLite] Erreur de sauvegarde sur disque:', err);
  }
}

async function persistToDiskAsync() {
  if (!db) return;
  if (isWriting) {
    pendingSaveAfterWrite = true;
    return;
  }
  isWriting = true;
  try {
    const primaryPath = getDbPath();
    if (!canSafelyOverwrite(primaryPath, db)) {
      isDirty = false;
      return;
    }
    const data = db.export();
    const buffer = Buffer.from(data);
    isDirty = false;
    await atomicWriteFileAsync(primaryPath, buffer);
    ensureDailyBackup(primaryPath, buffer);
  } catch (err) {
    console.error('[SQLite] Erreur de sauvegarde asynchrone sur disque:', err);
    isDirty = true;
  } finally {
    isWriting = false;
    if (pendingSaveAfterWrite || isDirty) {
      pendingSaveAfterWrite = false;
      scheduleSave(150);
    }
  }
}

function scheduleSave(delayMs = 1000) {
  if (suppressAutoSave || inTransaction) return;
  isDirty = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistToDiskAsync();
  }, delayMs);
}

function flushSync() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (db && isDirty) {
    persistToDisk();
  }
}

class SQLiteAdapter {
  constructor(rawDb) {
    this.rawDb = rawDb;
    this.open = true;
  }

  exec(sql) {
    this.rawDb.exec(sql);
    scheduleSave();
  }

  prepare(sql) {
    const self = this;
    return {
      all(...params) {
        const results = [];
        try {
          const stmt = self.rawDb.prepare(sql);
          if (params.length > 0) stmt.bind(params);
          while (stmt.step()) {
            results.push(stmt.getAsObject());
          }
          stmt.free();
        } catch (err) {
          console.error('[SQLite prepare.all error]', sql, params, err);
          throw err;
        }
        return results;
      },

      get(...params) {
        let result = null;
        try {
          const stmt = self.rawDb.prepare(sql);
          if (params.length > 0) stmt.bind(params);
          if (stmt.step()) {
            result = stmt.getAsObject();
          }
          stmt.free();
        } catch (err) {
          console.error('[SQLite prepare.get error]', sql, params, err);
          throw err;
        }
        return result;
      },

      run(...params) {
        try {
          self.rawDb.run(sql, params);
          const lastIdRes = self.rawDb.exec('SELECT last_insert_rowid() as id');
          const lastInsertRowid = (lastIdRes[0] && lastIdRes[0].values[0]) ? lastIdRes[0].values[0][0] : 0;
          scheduleSave();
          return { lastInsertRowid };
        } catch (err) {
          console.error('[SQLite prepare.run error]', sql, params, err);
          throw err;
        }
      }
    };
  }

  transaction(fn) {
    const self = this;
    return (...args) => {
      const wasInTx = inTransaction;
      inTransaction = true;
      if (!wasInTx) {
        try {
          self.rawDb.exec('BEGIN TRANSACTION');
        } catch (e) {}
      }

      try {
        const res = fn(...args);
        if (!wasInTx) {
          try {
            self.rawDb.exec('COMMIT');
          } catch (commitErr) {
            console.warn('[SQLite Commit Warning]', commitErr.message);
          }
          inTransaction = false;
          scheduleSave(100);
        }
        return res;
      } catch (err) {
        if (!wasInTx) {
          inTransaction = false;
          try {
            self.rawDb.exec('ROLLBACK');
          } catch (rollbackErr) {}
        }
        console.error('[SQLite Transaction Error]', err);
        throw err;
      }
    };
  }
}

let wrappedDb = null;

function checkDbIntegrity(rawDbInstance) {
  try {
    const res = rawDbInstance.exec('PRAGMA integrity_check(1)');
    if (res && res[0] && res[0].values && res[0].values[0]) {
      return String(res[0].values[0][0]).toLowerCase() === 'ok';
    }
    return false;
  } catch (e) {
    return false;
  }
}

function tryLoadDbFile(SQLCtor, candidatePath, allowMalformed = false) {
  try {
    if (!candidatePath || !fs.existsSync(candidatePath)) return null;
    const stat = fs.statSync(candidatePath);
    if (stat.size < 4096) return null;
    const fileBuffer = fs.readFileSync(candidatePath);
    if (!isValidSqliteBuffer(fileBuffer)) return null;
    const testDb = new SQLCtor.Database(fileBuffer);
    testDb.exec("SELECT name FROM sqlite_master WHERE type='table' LIMIT 1");

    if (checkDbIntegrity(testDb)) {
      return testDb;
    }

    // Si la base a un index corrompu, tenter REINDEX immédiatement
    try {
      testDb.exec('REINDEX');
      if (checkDbIntegrity(testDb)) {
        console.log('[SQLite REPAIR] Index réparé avec succès via REINDEX sur :', candidatePath);
        return testDb;
      }
    } catch (reindexErr) {}

    if (allowMalformed) {
      return testDb;
    }
    console.warn('[SQLite] Base corrompue détectée (integrity_check échoué) :', candidatePath);
    try { testDb.close(); } catch (e) {}
    return null;
  } catch (err) {
    console.warn('[SQLite] Fichier ignoré (corrompu ou illisible) :', candidatePath, err.message);
    return null;
  }
}

/**
 * Récupère toutes les lignes lisibles d'une base SQLite partiellement corrompue ("database disk image is malformed")
 * vers une nouvelle base SQLite 100% saine.
 */
function salvageCorruptedDatabase(SQLCtor, sourcePath) {
  let corruptedDb = null;
  try {
    corruptedDb = tryLoadDbFile(SQLCtor, sourcePath, true);
    if (!corruptedDb) return null;

    const cleanDb = new SQLCtor.Database();
    const cleanAdapter = new SQLiteAdapter(cleanDb);

    suppressAutoSave = true;
    try {
      initTables(cleanAdapter);
    } finally {
      suppressAutoSave = false;
    }

    const tablesToSalvage = [
      'users',
      'cash_registers',
      'custom_categories',
      'customers',
      'suppliers',
      'products',
      'invoices',
      'invoice_items',
      'purchase_invoices',
      'purchase_items',
      'sale_returns',
      'sale_return_items',
      'purchase_returns',
      'purchase_return_items',
      'stock_movements',
      'account_movements',
      'supplier_movements',
      'cash_transactions',
      'product_losses',
      'reparations',
      'reparation_pieces',
      'technician_movements',
      'audit_logs'
    ];

    let totalRecoveredRows = 0;

    for (const table of tablesToSalvage) {
      try {
        // Obtenir les colonnes de la table cible propre
        const cleanColsRes = cleanDb.exec(`PRAGMA table_info(${table})`);
        if (!cleanColsRes || !cleanColsRes[0]) continue;
        const cleanCols = new Set(cleanColsRes[0].values.map(r => r[1]));

        // Obtenir les colonnes de la table source
        let srcRows = [];
        try {
          const stmt = corruptedDb.prepare(`SELECT * FROM ${table}`);
          while (stmt.step()) {
            srcRows.push(stmt.getAsObject());
          }
          stmt.free();
        } catch (scanErr) {
          // Si le scan complet échoue sur une page corrompue, récupérer ligne par ligne via id
          try {
            const idStmt = corruptedDb.prepare(`SELECT id FROM ${table} ORDER BY id ASC`);
            const ids = [];
            while (idStmt.step()) {
              const row = idStmt.getAsObject();
              if (row && row.id !== undefined) ids.push(row.id);
            }
            idStmt.free();
            for (const rowId of ids) {
              try {
                const rStmt = corruptedDb.prepare(`SELECT * FROM ${table} WHERE id = ?`);
                rStmt.bind([rowId]);
                if (rStmt.step()) srcRows.push(rStmt.getAsObject());
                rStmt.free();
              } catch (e) {}
            }
          } catch (e2) {}
        }

        if (srcRows.length === 0) continue;

        cleanDb.exec('BEGIN TRANSACTION');
        for (const row of srcRows) {
          const cols = Object.keys(row).filter(c => cleanCols.has(c));
          if (cols.length === 0) continue;
          const placeholders = cols.map(() => '?').join(', ');
          const values = cols.map(c => row[c]);
          try {
            cleanDb.run(
              `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
              values
            );
            totalRecoveredRows++;
          } catch (insertErr) {}
        }
        cleanDb.exec('COMMIT');
      } catch (tableErr) {
        try { cleanDb.exec('ROLLBACK'); } catch (e) {}
      }
    }

    // Archiver le fichier corrompu original par sécurité
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      fs.copyFileSync(sourcePath, `${sourcePath}.corrupted_${stamp}.bak`);
    } catch (e) {}

    console.log(`[SQLite SALVAGE] Base reconstruite proprement ! ${totalRecoveredRows} enregistrements récupérés depuis ${sourcePath}`);
    return cleanDb;
  } catch (err) {
    console.error('[SQLite SALVAGE] Échec de la récupération :', err);
    return null;
  } finally {
    if (corruptedDb) {
      try { corruptedDb.close(); } catch (e) {}
    }
  }
}

async function initDatabase() {
  if (wrappedDb) return wrappedDb;

  if (!SQL) {
    SQL = await initSqlJs();
  }

  const filePath = getDbPath();
  console.log('[SQLite] Chargement de la base de données locale :', filePath);

  let rawDb = tryLoadDbFile(SQL, filePath);

  // Si le fichier principal est absent, vide (0 octet) ou corrompu, restaurer depuis la meilleure sauvegarde saine !
  if (!rawDb) {
    const backupDir = path.join(path.dirname(filePath), 'backups');
    let dailyBackups = [];
    try {
      if (fs.existsSync(backupDir)) {
        dailyBackups = fs.readdirSync(backupDir)
          .filter(f => f.startsWith('commercepost_') && f.endsWith('.db.bak'))
          .sort()
          .reverse()
          .map(f => path.join(backupDir, f));
      }
    } catch (e) {}

    const recoveryCandidates = [
      `${filePath}.bak`,
      ...dailyBackups,
      process.env.APPDATA ? path.join(process.env.APPDATA, 'commercepost', 'data', 'commercepost.db') : null,
      process.env.APPDATA ? path.join(process.env.APPDATA, 'commercepost', 'data', 'commercepost.db.bak') : null,
      path.resolve(__dirname, '../../data/commercepost.db')
    ].filter(Boolean);

    for (const candidate of recoveryCandidates) {
      if (candidate === filePath) continue;
      const recovered = tryLoadDbFile(SQL, candidate);
      if (recovered) {
        rawDb = recovered;
        console.log('[SQLite RECOVERY] Base de données saine restaurée automatiquement depuis :', candidate);
        try {
          const buf = Buffer.from(rawDb.export());
          atomicWriteFileSync(filePath, buf);
        } catch (e) {}
        break;
      }
    }

    // Si aucune sauvegarde saine n'existe mais que le fichier principal est partiellement lisible, le réparer automatiquement !
    if (!rawDb && fs.existsSync(filePath) && fs.statSync(filePath).size >= 4096) {
      const salvaged = salvageCorruptedDatabase(SQL, filePath);
      if (salvaged && checkDbIntegrity(salvaged)) {
        rawDb = salvaged;
        try {
          const buf = Buffer.from(rawDb.export());
          atomicWriteFileSync(filePath, buf);
        } catch (e) {}
      }
    }

    if (!rawDb) {
      rawDb = new SQL.Database();
      console.log('[SQLite] Nouvelle base de données initialisée.');
    }
  } else if (hasBusinessData(rawDb)) {
    // Sauvegarde de sécurité au démarrage si la base chargée contient des données
    try {
      const buf = Buffer.from(rawDb.export());
      ensureDailyBackup(filePath, buf);
    } catch (e) {}
  }

  wrappedDb = new SQLiteAdapter(rawDb);
  db = rawDb;

  // Exécuter les migrations/tables sans déclencher 30 sauvegardes synchrones au démarrage
  suppressAutoSave = true;
  try {
    initTables(wrappedDb);
  } finally {
    suppressAutoSave = false;
  }

  // Sauvegarder proprement une seule fois si nécessaire (ou si nouveau fichier)
  if (!fs.existsSync(filePath) || fs.statSync(filePath).size < 4096) {
    persistToDisk();
  }
  return wrappedDb;
}

function getDB() {
  if (!wrappedDb) {
    throw new Error('Database not yet initialized. Call initDatabase() on app ready.');
  }
  return wrappedDb;
}

function initTables(database) {
  database.exec(`
    -- 1. Table Produits
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference TEXT UNIQUE NOT NULL,
      codeBarre TEXT,
      nom TEXT NOT NULL,
      categorie TEXT DEFAULT 'Général',
      taille TEXT DEFAULT '',
      pointure TEXT DEFAULT '',
      couleur TEXT DEFAULT '',
      genre TEXT DEFAULT '',
      prixAchat REAL DEFAULT 0,
      prixVente REAL NOT NULL DEFAULT 0,
      prixDemiGros REAL DEFAULT 0,
      prixGros REAL DEFAULT 0,
      prixSuperGros REAL DEFAULT 0,
      prixSerie REAL DEFAULT 0,
      piecesParSerie REAL DEFAULT 1,
      quantite REAL DEFAULT 0,
      unite TEXT DEFAULT 'pcs',
      seuilAlerte REAL DEFAULT 5,
      fournisseur TEXT DEFAULT '',
      codesBarres TEXT DEFAULT '',
      barcodeData TEXT DEFAULT '',
      barcodeImage TEXT DEFAULT '',
      qrCodeData TEXT DEFAULT '',
      qrCodeImage TEXT DEFAULT '',
      image TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 2. Table Clients
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT NOT NULL,
      telephone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      adresse TEXT DEFAULT '',
      plafondCredit REAL DEFAULT 0,
      soldeDette REAL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 3. Table Factures de Vente
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numeroFacture TEXT UNIQUE NOT NULL,
      typeDocument TEXT DEFAULT 'FACTURE',
      caisse TEXT DEFAULT 'Caisse 1',
      vendeur TEXT DEFAULT 'ILYES',
      client_id INTEGER,
      clientLibre TEXT DEFAULT 'Client Comptoir',
      totalHT REAL DEFAULT 0,
      tauxTva REAL DEFAULT 0,
      montantTva REAL DEFAULT 0,
      remise REAL DEFAULT 0,
      totalTTC REAL NOT NULL DEFAULT 0,
      montantPaye REAL DEFAULT 0,
      montantReste REAL DEFAULT 0,
      modePaiement TEXT DEFAULT 'ESPECES',
      statutPaiement TEXT DEFAULT 'PAYE',
      notes TEXT DEFAULT '',
      qrCodeData TEXT DEFAULT '',
      qrCodeImage TEXT DEFAULT '',
      dateFacture DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 4. Table Lignes de Vente (Items)
    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      product_id INTEGER,
      reference TEXT NOT NULL,
      nom TEXT NOT NULL,
      quantite REAL NOT NULL DEFAULT 1,
      prixUnitaire REAL NOT NULL DEFAULT 0,
      prixAchatUnitaire REAL NOT NULL DEFAULT 0,
      unite TEXT DEFAULT 'pcs',
      isSerie INTEGER DEFAULT 0,
      piecesParSerie REAL DEFAULT 1,
      totalLigne REAL NOT NULL DEFAULT 0
    );

    -- 5. Table Factures d'Achat Fournisseurs
    CREATE TABLE IF NOT EXISTS purchase_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numeroFactureAchat TEXT UNIQUE NOT NULL,
      fournisseur TEXT NOT NULL,
      contactFournisseur TEXT DEFAULT '',
      totalHT REAL DEFAULT 0,
      tauxTva REAL DEFAULT 0,
      montantTva REAL DEFAULT 0,
      totalTTC REAL NOT NULL DEFAULT 0,
      montantPaye REAL DEFAULT 0,
      modePaiement TEXT DEFAULT 'ESPECES',
      dateFactureAchat DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 6. Table Lignes d'Achat (Purchase Items)
    CREATE TABLE IF NOT EXISTS purchase_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL,
      product_id INTEGER,
      reference TEXT NOT NULL,
      nom TEXT NOT NULL,
      quantite REAL NOT NULL DEFAULT 1,
      prixAchatUnitaire REAL NOT NULL DEFAULT 0,
      prixVente REAL DEFAULT 0,
      prixDemiGros REAL DEFAULT 0,
      prixGros REAL DEFAULT 0,
      prixSuperGros REAL DEFAULT 0,
      unite TEXT DEFAULT 'pcs',
      totalLigne REAL NOT NULL DEFAULT 0
    );

    -- 7. Table Mouvements de Stock
    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER,
      type TEXT NOT NULL,
      quantite REAL NOT NULL,
      quantiteAvant REAL DEFAULT 0,
      quantiteApres REAL DEFAULT 0,
      prixAchatUnitaire REAL DEFAULT 0,
      fournisseur TEXT DEFAULT '',
      referenceDocument TEXT DEFAULT '',
      motif TEXT DEFAULT '',
      dateMouvement DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 8. Table Mouvements de Compte Client (Dettes & Règlements)
    CREATE TABLE IF NOT EXISTS account_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      montant REAL NOT NULL,
      soldeAvant REAL DEFAULT 0,
      soldeApres REAL DEFAULT 0,
      referenceFacture TEXT DEFAULT '',
      motif TEXT DEFAULT '',
      dateMouvement DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 9. Table Retours de Vente / Avoirs Ventes & Bons de Livraison
    CREATE TABLE IF NOT EXISTS sale_returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numeroRetour TEXT UNIQUE NOT NULL,
      typeDocument TEXT DEFAULT 'AVOIR_VENTE',
      invoice_id INTEGER,
      client_id INTEGER,
      clientLibre TEXT DEFAULT 'Client Comptoir',
      montantTotalRembourse REAL DEFAULT 0,
      modeRemboursement TEXT DEFAULT 'ESPECES',
      motif TEXT DEFAULT '',
      dateRetour DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sale_return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_id INTEGER NOT NULL,
      product_id INTEGER,
      reference TEXT NOT NULL,
      nom TEXT NOT NULL,
      quantiteRetournee REAL NOT NULL,
      prixUnitaire REAL NOT NULL,
      unite TEXT DEFAULT 'pcs',
      totalLigne REAL NOT NULL
    );

    -- 10. Table Avoirs / Retours Achats Fournisseurs
    CREATE TABLE IF NOT EXISTS purchase_returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numeroAvoirAchat TEXT UNIQUE NOT NULL,
      purchase_id INTEGER,
      fournisseur TEXT NOT NULL,
      contactFournisseur TEXT DEFAULT '',
      montantTotal REAL DEFAULT 0,
      modeRemboursement TEXT DEFAULT 'ESPECES',
      motif TEXT DEFAULT '',
      dateAvoirAchat DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS purchase_return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_return_id INTEGER NOT NULL,
      product_id INTEGER,
      reference TEXT NOT NULL,
      nom TEXT NOT NULL,
      quantiteRetournee REAL NOT NULL,
      prixAchatUnitaire REAL NOT NULL,
      unite TEXT DEFAULT 'pcs',
      totalLigne REAL NOT NULL
    );

    -- 11. Table Encaissements & Décaissements (Trésorerie & Caisse)
    CREATE TABLE IF NOT EXISTS cash_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numeroTransaction TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      categorie TEXT NOT NULL,
      montant REAL NOT NULL DEFAULT 0,
      modePaiement TEXT DEFAULT 'ESPECES',
      client_id INTEGER,
      fournisseur TEXT DEFAULT '',
      tiers TEXT DEFAULT '',
      referenceDocument TEXT DEFAULT '',
      motif TEXT DEFAULT '',
      dateTransaction DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 12. Table Pertes & Casse des Produits (Damages & Losses)
    CREATE TABLE IF NOT EXISTS product_losses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numeroDeclaration TEXT UNIQUE NOT NULL,
      product_id INTEGER NOT NULL,
      reference TEXT NOT NULL,
      nom TEXT NOT NULL,
      categorie TEXT DEFAULT '',
      taille TEXT DEFAULT '',
      pointure TEXT DEFAULT '',
      couleur TEXT DEFAULT '',
      genre TEXT DEFAULT '',
      quantite REAL NOT NULL,
      prixAchatUnitaire REAL DEFAULT 0,
      prixVenteUnitaire REAL DEFAULT 0,
      valeurPerte REAL NOT NULL DEFAULT 0,
      typePerte TEXT NOT NULL DEFAULT 'CASSE',
      motif TEXT DEFAULT '',
      declarePar TEXT DEFAULT 'Responsable Stock',
      dateDeclaration DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 13. Table des Caisses (Multi-caisses magasin)
    CREATE TABLE IF NOT EXISTS cash_registers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      soldeInitial REAL DEFAULT 0,
      actif INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 14. Table des Fournisseurs
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT NOT NULL,
      telephone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      adresse TEXT DEFAULT '',
      soldeDette REAL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 15. Table des Mouvements de Compte Fournisseur (Dettes & Versements)
    CREATE TABLE IF NOT EXISTS supplier_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      montant REAL NOT NULL,
      soldeAvant REAL DEFAULT 0,
      soldeApres REAL DEFAULT 0,
      referenceFacture TEXT DEFAULT '',
      motif TEXT DEFAULT '',
      dateMouvement DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 16. Table des Catégories Libres (Charges / Dépenses)
    CREATE TABLE IF NOT EXISTS custom_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT UNIQUE NOT NULL,
      type TEXT DEFAULT 'DEPENSE',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 17. Table Utilisateurs & Rôles
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      nom TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'VENDEUR', -- ADMIN, REPARATEUR, VENDEUR
      caisse TEXT DEFAULT 'Caisse 1 (Magasin)',
      actif INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 18. Table Journal d'Audit & Historique des Modifications
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      reference TEXT DEFAULT '',
      details TEXT DEFAULT '',
      caisse TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 19. Table des Réparations (SAV / Atelier)
    CREATE TABLE IF NOT EXISTS reparations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numeroReparation TEXT UNIQUE NOT NULL,
      client_id INTEGER,
      sav_client_id INTEGER,
      clientNom TEXT NOT NULL,
      clientTelephone TEXT DEFAULT '',
      appareilType TEXT NOT NULL DEFAULT 'Smartphone',
      marque TEXT NOT NULL,
      modele TEXT NOT NULL,
      numeroSerie TEXT DEFAULT '',
      motDePasseAppareil TEXT DEFAULT '',
      schemaVerrouillage TEXT DEFAULT '',
      photos TEXT DEFAULT '[]',
      accessoires TEXT DEFAULT '',
      panneDeclaree TEXT NOT NULL,
      constatTechnique TEXT DEFAULT '',
      statut TEXT NOT NULL DEFAULT 'RECEPTIONNE', -- RECEPTIONNE, DIAGNOSTIC, ATTENTE_PIECE, EN_REPARATION, REPARE, IRREPARABLE, LIVRE, RETOUR_GARANTIE
      reparateur_id INTEGER,
      reparateurNom TEXT DEFAULT '',
      estimationDevis REAL DEFAULT 0,
      coutMainOeuvre REAL DEFAULT 0,
      coutPieces REAL DEFAULT 0,
      totalTTC REAL DEFAULT 0,
      acomptePaye REAL DEFAULT 0,
      montantPaye REAL DEFAULT 0,
      montantReste REAL DEFAULT 0,
      modePaiement TEXT DEFAULT 'ESPECES',
      caisse TEXT DEFAULT 'Caisse 1 (Magasin)',
      priorite TEXT DEFAULT 'Normale',
      delaiEstime TEXT DEFAULT '',
      etatReception TEXT DEFAULT 'Bon état',
      sousGarantie INTEGER DEFAULT 0,
      dateReception DATETIME DEFAULT CURRENT_TIMESTAMP,
      dateDiagnostic DATETIME,
      dateReparation DATETIME,
      dateLivraison DATETIME,
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 20. Table des Pièces Utilisées en Réparation
    CREATE TABLE IF NOT EXISTS reparation_pieces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reparation_id INTEGER NOT NULL,
      product_id INTEGER,
      reference TEXT DEFAULT '',
      nom TEXT NOT NULL,
      quantite REAL NOT NULL DEFAULT 1,
      prixUnitaire REAL NOT NULL DEFAULT 0,
      prixAchatUnitaire REAL DEFAULT 0,
      totalLigne REAL NOT NULL DEFAULT 0,
      retireDuStock INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 21. Table des Mouvements et Comptes des Techniciens
    CREATE TABLE IF NOT EXISTS technician_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      technician_id INTEGER NOT NULL,
      reparation_id INTEGER,
      type TEXT NOT NULL, -- 'GAIN_REPARATION', 'RETRAIT', 'AJUSTEMENT', 'ANNULATION'
      montant REAL NOT NULL,
      soldeAvant REAL DEFAULT 0,
      soldeApres REAL DEFAULT 0,
      referenceDocument TEXT DEFAULT '',
      motif TEXT DEFAULT '',
      caisse TEXT DEFAULT '',
      dateMouvement DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 22. Table dédiée aux Clients de Réparation (SAV) — séparée des clients de vente
    CREATE TABLE IF NOT EXISTS sav_clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT NOT NULL,
      telephone TEXT DEFAULT '',
      adresse TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      soldeDette REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 23. Table des Opérations & Historique de Solde des Clients SAV
    CREATE TABLE IF NOT EXISTS sav_client_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sav_client_id INTEGER NOT NULL,
      reparation_id INTEGER,
      type TEXT NOT NULL,
      montant REAL NOT NULL DEFAULT 0,
      soldeAvant REAL DEFAULT 0,
      soldeApres REAL DEFAULT 0,
      modePaiement TEXT DEFAULT 'ESPECES',
      caisse TEXT DEFAULT 'Caisse 1 (Magasin)',
      referenceDocument TEXT DEFAULT '',
      motif TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Migrations légères pour colonnes optionnelles & nouvelles fonctionnalités
  try {
    database.exec("ALTER TABLE products ADD COLUMN taille TEXT DEFAULT '';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN pointure TEXT DEFAULT '';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN couleur TEXT DEFAULT '';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN genre TEXT DEFAULT '';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN image TEXT DEFAULT '';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE sale_returns ADD COLUMN typeDocument TEXT DEFAULT 'AVOIR_VENTE';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE sale_returns ADD COLUMN clientLibre TEXT DEFAULT 'Client Comptoir';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE sale_returns ADD COLUMN modeRemboursement TEXT DEFAULT 'ESPECES';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE sale_returns ADD COLUMN dateRetour DATETIME DEFAULT CURRENT_TIMESTAMP;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE sale_return_items ADD COLUMN unite TEXT DEFAULT 'pcs';");
  } catch (e) {}

  // 1. Multi-prix produits (Gros, Demi-gros, Super gros)
  try {
    database.exec("ALTER TABLE users ADD COLUMN soldeTechnicien REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN commissionTechnicien REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN technicienCredite INTEGER DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN schemaVerrouillage TEXT DEFAULT '';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN sav_client_id INTEGER;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN photos TEXT DEFAULT '[]';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN priorite TEXT DEFAULT 'Normale';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN delaiEstime TEXT DEFAULT '';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN etatReception TEXT DEFAULT 'Bon état';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE reparations ADD COLUMN sousGarantie INTEGER DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS sav_clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom TEXT NOT NULL,
        telephone TEXT DEFAULT '',
        adresse TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        soldeDette REAL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS sav_client_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sav_client_id INTEGER NOT NULL,
        reparation_id INTEGER,
        type TEXT NOT NULL,
        montant REAL NOT NULL DEFAULT 0,
        soldeAvant REAL DEFAULT 0,
        soldeApres REAL DEFAULT 0,
        modePaiement TEXT DEFAULT 'ESPECES',
        caisse TEXT DEFAULT 'Caisse 1 (Magasin)',
        referenceDocument TEXT DEFAULT '',
        motif TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } catch (e) {}
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS technician_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        technician_id INTEGER NOT NULL,
        reparation_id INTEGER,
        type TEXT NOT NULL,
        montant REAL NOT NULL,
        soldeAvant REAL DEFAULT 0,
        soldeApres REAL DEFAULT 0,
        referenceDocument TEXT DEFAULT '',
        motif TEXT DEFAULT '',
        caisse TEXT DEFAULT '',
        dateMouvement DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN prixDemiGros REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN prixGros REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN prixSuperGros REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN codesBarres TEXT DEFAULT '';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN prixSerie REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE products ADD COLUMN piecesParSerie REAL DEFAULT 1;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE invoice_items ADD COLUMN isSerie INTEGER DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE invoice_items ADD COLUMN piecesParSerie REAL DEFAULT 1;");
  } catch (e) {}

  // 2. Multi-caisses
  try {
    database.exec("ALTER TABLE cash_transactions ADD COLUMN caisse TEXT DEFAULT 'Caisse 1';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE invoices ADD COLUMN caisse TEXT DEFAULT 'Caisse 1';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE invoices ADD COLUMN vendeur TEXT DEFAULT 'ILYES';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE purchase_invoices ADD COLUMN caisse TEXT DEFAULT 'Caisse 1';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE purchase_invoices ADD COLUMN typeDocument TEXT DEFAULT 'FACTURE_ACHAT';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE purchase_invoices ADD COLUMN supplier_id INTEGER;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE purchase_invoices ADD COLUMN montantReste REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE purchase_invoices ADD COLUMN statutPaiement TEXT DEFAULT 'PAYE';");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE purchase_invoices ADD COLUMN montantTimbre REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE purchase_invoices ADD COLUMN remise REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE purchase_invoices ADD COLUMN notes TEXT DEFAULT '';");
  } catch (e) {}

  // Migration prixAchatUnitaire & quantiteRetournee sur invoice_items
  try {
    database.exec("ALTER TABLE invoice_items ADD COLUMN prixAchatUnitaire REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec("ALTER TABLE invoice_items ADD COLUMN quantiteRetournee REAL DEFAULT 0;");
  } catch (e) {}
  try {
    database.exec(`
      UPDATE invoice_items 
      SET prixAchatUnitaire = (SELECT p.prixAchat FROM products p WHERE p.id = invoice_items.product_id)
      WHERE (prixAchatUnitaire IS NULL OR prixAchatUnitaire = 0) AND product_id IS NOT NULL;
    `);
  } catch (e) {}

  // Migration universelle updated_at sur toutes les tables
  const tablesWithUpdatedAt = [
    'invoices',
    'purchase_invoices',
    'sale_returns',
    'purchase_returns',
    'cash_transactions',
    'product_losses',
    'customers',
    'suppliers',
    'products'
  ];
  for (const t of tablesWithUpdatedAt) {
    try {
      database.exec(`ALTER TABLE ${t} ADD COLUMN updated_at DATETIME;`);
    } catch (e) {}
    try {
      database.exec(`UPDATE ${t} SET updated_at = CURRENT_TIMESTAMP WHERE updated_at IS NULL;`);
    } catch (e) {}
  }

  // Migration colonnes multi-prix pour purchase_items
  const purchaseItemCols = ['prixVente', 'prixDemiGros', 'prixGros', 'prixSuperGros'];
  for (const col of purchaseItemCols) {
    try {
      database.exec(`ALTER TABLE purchase_items ADD COLUMN ${col} REAL DEFAULT 0;`);
    } catch (e) {}
  }

  // Migration colonnes Pack multi-produits
  try { database.exec(`ALTER TABLE products ADD COLUMN isPack INTEGER DEFAULT 0;`); } catch (e) {}
  try { database.exec(`ALTER TABLE products ADD COLUMN packItems TEXT DEFAULT '[]';`); } catch (e) {}
  try { database.exec(`ALTER TABLE invoice_items ADD COLUMN packItems TEXT DEFAULT '[]';`); } catch (e) {}

  // Nettoyage des écritures de caisse orphelines liées à des bons/factures déjà supprimés avant la v1.0.20
  try {
    database.exec(`
      DELETE FROM cash_transactions
      WHERE referenceDocument IS NOT NULL
        AND TRIM(referenceDocument) != ''
        AND (
          referenceDocument LIKE 'BC-%'
          OR referenceDocument LIKE 'FAC-%'
          OR referenceDocument LIKE 'TCK-%'
          OR referenceDocument LIKE 'BL-%'
        )
        AND categorie IN ('VENTE_DIRECTE', 'ACOMPTE_COMMANDE', 'REGLEMENT_CLIENT', 'RETOUR_VENTE')
        AND referenceDocument NOT IN (SELECT numeroFacture FROM invoices WHERE numeroFacture IS NOT NULL)
    `);
  } catch (e) {}

  // Initialisation des Caisses par défaut si table vide ou caisses manquantes
  try {
    const regCount = database.prepare("SELECT COUNT(*) as count FROM cash_registers").get();
    if (!regCount || regCount.count === 0) {
      database.exec(`
        INSERT INTO cash_registers (nom, code, soldeInitial, actif) VALUES 
        ('Caisse 1 (Magasin)', 'CAISSE-1', 0, 1),
        ('Caisse Maison', 'CAISSE-MAISON', 0, 1),
        ('Caisse Dette', 'CAISSE-DETTE', 0, 1),
        ('Caisse Atelier', 'CAISSE-ATELIER', 0, 1);
      `);
    } else {
      // S'assurer que Caisse Maison, Caisse Dette et Caisse Atelier existent
      const hasMaison = database.prepare("SELECT id FROM cash_registers WHERE code = 'CAISSE-MAISON' OR nom LIKE '%Maison%'").get();
      if (!hasMaison) {
        database.prepare("INSERT INTO cash_registers (nom, code, soldeInitial, actif) VALUES ('Caisse Maison', 'CAISSE-MAISON', 0, 1)").run();
      }
      const hasDette = database.prepare("SELECT id FROM cash_registers WHERE code = 'CAISSE-DETTE' OR nom LIKE '%Dette%'").get();
      if (!hasDette) {
        database.prepare("INSERT INTO cash_registers (nom, code, soldeInitial, actif) VALUES ('Caisse Dette', 'CAISSE-DETTE', 0, 1)").run();
      }
      const hasAtelier = database.prepare("SELECT id FROM cash_registers WHERE code = 'CAISSE-ATELIER' OR nom LIKE '%Atelier%'").get();
      if (!hasAtelier) {
        database.prepare("INSERT INTO cash_registers (nom, code, soldeInitial, actif) VALUES ('Caisse Atelier', 'CAISSE-ATELIER', 0, 1)").run();
      }
    }
  } catch (e) {}

  // Initialisation des Comptes Utilisateurs par défaut si table vide
  try {
    const userCount = database.prepare("SELECT COUNT(*) as count FROM users").get();
    if (!userCount || userCount.count === 0) {
      database.exec(`
        INSERT INTO users (username, password, nom, role, caisse, actif) VALUES 
        ('admin', 'admin123', 'Administrateur Général', 'ADMIN', 'Caisse 1 (Magasin)', 1),
        ('reparateur', '1234', 'Technicien SAV Atelier', 'REPARATEUR', 'Caisse Atelier', 1),
        ('vendeur', '1234', 'Caissier Vendeur', 'VENDEUR', 'Caisse 1 (Magasin)', 1);
      `);
    }
  } catch (e) {}

  // Initialisation des catégories libres par défaut si table vide
  try {
    const catCount = database.prepare("SELECT COUNT(*) as count FROM custom_categories").get();
    if (!catCount || catCount.count === 0) {
      database.exec(`
        INSERT INTO custom_categories (nom, type) VALUES 
        ('Loyer', 'DEPENSE'),
        ('Salaires & Rémunérations', 'DEPENSE'),
        ('Électricité & Eau', 'DEPENSE'),
        ('Transport & Livraison', 'DEPENSE'),
        ('Fournitures & Entretien', 'DEPENSE'),
        ('Marketing & Publicité', 'DEPENSE'),
        ('Frais bancaires & Divers', 'DEPENSE');
      `);
    }
  } catch (e) {}

  // Synchronisation des fournisseurs depuis purchase_invoices existants
  try {
    const existingSuppliers = database.prepare("SELECT DISTINCT fournisseur, contactFournisseur FROM purchase_invoices WHERE fournisseur IS NOT NULL AND fournisseur != ''").all();
    for (const s of existingSuppliers) {
      const exists = database.prepare("SELECT id FROM suppliers WHERE UPPER(nom) = ?").get(s.fournisseur.trim().toUpperCase());
      if (!exists) {
        database.prepare("INSERT INTO suppliers (nom, telephone) VALUES (?, ?)").run(s.fournisseur.trim(), s.contactFournisseur || '');
      }
    }
  } catch (e) {}

  // Synchronisation des mouvements de stock pour les pièces de réparation consommées
  try {
    // 1. Normaliser les anciennes sorties réparation enregistrées en quantité positive
    database.prepare(`
      UPDATE stock_movements 
      SET quantite = -ABS(quantite), type = 'PIECE_REPARATION_SAV' 
      WHERE (type = 'SORTIE_REPARATION' OR type = 'PIECE_REPARATION_SAV') AND quantite > 0
    `).run();

    // 2. Insérer les mouvements de stock manquants pour les pièces de réparation
    const unrecordedPieces = database.prepare(`
      SELECT rp.*, r.numeroReparation, r.clientNom, p.quantite as currentStock
      FROM reparation_pieces rp
      LEFT JOIN reparations r ON rp.reparation_id = r.id
      LEFT JOIN products p ON rp.product_id = p.id
      WHERE rp.retireDuStock = 1
        AND NOT EXISTS (
          SELECT 1 FROM stock_movements sm 
          WHERE sm.product_id = rp.product_id 
            AND (sm.type = 'PIECE_REPARATION_SAV' OR sm.type = 'SORTIE_REPARATION')
            AND sm.referenceDocument = r.numeroReparation
        )
    `).all();

    for (const piece of unrecordedPieces) {
      const qte = Math.abs(Number(piece.quantite) || 1);
      const docRef = piece.numeroReparation || `REP-${piece.reparation_id}`;
      const motif = `Pièce atelier utilisée pour réparation ${docRef} (${piece.nom})`;
      database.prepare(`
        INSERT INTO stock_movements (
          product_id, type, quantite, quantiteAvant, quantiteApres,
          prixAchatUnitaire, referenceDocument, motif, dateMouvement
        ) VALUES (?, 'PIECE_REPARATION_SAV', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        piece.product_id,
        -qte, // Sortie: variation négative
        (piece.currentStock || 0) + qte,
        piece.currentStock || 0,
        piece.prixAchatUnitaire || 0,
        docRef,
        motif,
        piece.created_at || new Date().toISOString()
      );
    }
  } catch (e) {
    console.error('Erreur synchronisation stock_movements pièces réparation:', e);
  }

  // Indexation haute performance pour la lecture ultra-rapide des codes-barres
  try {
    database.exec(`
      CREATE INDEX IF NOT EXISTS idx_products_codebarre ON products(codeBarre);
      CREATE INDEX IF NOT EXISTS idx_products_reference ON products(reference);
      CREATE INDEX IF NOT EXISTS idx_products_nom ON products(nom);
      CREATE INDEX IF NOT EXISTS idx_reparations_numero ON reparations(numeroReparation);
      CREATE INDEX IF NOT EXISTS idx_reparations_statut ON reparations(statut);
      CREATE INDEX IF NOT EXISTS idx_reparations_client ON reparations(clientNom);
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
    `);
  } catch (e) {}
}

module.exports = {
  initDatabase,
  getDB,
  getDbPath,
  persistToDisk,
  flushSync
};
