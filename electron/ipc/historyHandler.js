const { ipcMain } = require('electron');
const { getDB } = require('../database/sqlite');
const { ensureDeletionLogsTable, ensureModificationLogsTable } = require('../utils/deletionLogger');
const { getAppDateSql, getAppMonthStartSql } = require('../utils/appClock');

function buildDateCondition(colExpr, period, startDate, endDate, params) {
  if (!period || period === 'all') return '1=1';
  if (period === 'today') {
    const d = getAppDateSql(0);
    params.push(d, d);
    return `(date(${colExpr}, 'localtime') = ? OR substr(${colExpr}, 1, 10) = ?)`;
  }
  if (period === 'yesterday') {
    const d = getAppDateSql(-1);
    params.push(d, d);
    return `(date(${colExpr}, 'localtime') = ? OR substr(${colExpr}, 1, 10) = ?)`;
  }
  if (period === 'week') {
    const d = getAppDateSql(-7);
    params.push(d, d);
    return `(date(${colExpr}, 'localtime') >= ? OR substr(${colExpr}, 1, 10) >= ?)`;
  }
  if (period === 'month') {
    const d = getAppMonthStartSql();
    params.push(d, d);
    return `(date(${colExpr}, 'localtime') >= ? OR substr(${colExpr}, 1, 10) >= ?)`;
  }
  if (period === 'custom' && startDate && endDate) {
    params.push(startDate, endDate);
    return `date(${colExpr}, 'localtime') BETWEEN ? AND ?`;
  }
  return '1=1';
}

function registerHistoryHandlers() {
  const db = getDB();

  ipcMain.handle('history:getAll', async (event, filters = {}) => {
    try {
      const { period = 'today', startDate = null, endDate = null, type = 'ALL', search = '' } = filters;
      const operations = [];

      const wants = (t) => !type || type === 'ALL' || type === t;

      // 1. Ventes / Factures / Bons
      if (wants('VENTE')) {
        const p = [];
        const cond = buildDateCondition('i.dateFacture', period, startDate, endDate, p);
        const rows = db.prepare(`
          SELECT i.*, c.nom as client_nom
          FROM invoices i
          LEFT JOIN customers c ON i.client_id = c.id
          WHERE ${cond}
          ORDER BY i.id DESC LIMIT 500
        `).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `VENTE-${r.id}`,
            type: 'VENTE',
            typeLabel: r.typeDocument || 'VENTE',
            reference: r.numeroFacture || `FAC-${r.id}`,
            tiers: r.client_nom || r.clientLibre || 'Client Comptoir',
            montant: Number(r.totalTTC || 0),
            verse: Number(r.montantPaye || 0),
            reste: Number(r.montantReste || 0),
            caisse: r.caisse || 'Caisse 1',
            details: `${r.modePaiement || 'ESPECES'} • ${r.statutPaiement || ''}${r.notes ? ' • ' + r.notes : ''}`,
            dateOperation: r.dateFacture || r.created_at
          });
        }
      }

      // 2. Achats / Bons de Réception
      if (wants('ACHAT')) {
        const p = [];
        const cond = buildDateCondition('dateFactureAchat', period, startDate, endDate, p);
        const rows = db.prepare(`
          SELECT * FROM purchase_invoices
          WHERE ${cond}
          ORDER BY id DESC LIMIT 500
        `).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `ACHAT-${r.id}`,
            type: 'ACHAT',
            typeLabel: r.typeDocument || 'ACHAT',
            reference: r.numeroFactureAchat || `ACH-${r.id}`,
            tiers: r.fournisseur || 'Fournisseur',
            montant: Number(r.totalTTC || 0),
            verse: Number(r.montantPaye || 0),
            reste: Number(r.montantReste || 0),
            caisse: r.caisse || 'Caisse 1',
            details: `${r.modePaiement || 'ESPECES'} • ${r.statutPaiement || ''}${r.notes ? ' • ' + r.notes : ''}`,
            dateOperation: r.dateFactureAchat || r.created_at
          });
        }
      }

      // 3. Versements & Mouvements Clients
      if (wants('VERSEMENT_CLIENT')) {
        const p = [];
        const cond = buildDateCondition('m.dateMouvement', period, startDate, endDate, p);
        const rows = db.prepare(`
          SELECT m.*, c.nom as client_nom
          FROM account_movements m
          LEFT JOIN customers c ON m.client_id = c.id
          WHERE ${cond}
          ORDER BY m.id DESC LIMIT 500
        `).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `VC-${r.id}`,
            type: 'VERSEMENT_CLIENT',
            typeLabel: r.type || 'COMPTE CLIENT',
            reference: r.referenceFacture || `MOV-C-${r.id}`,
            tiers: r.client_nom || 'Client',
            montant: Number(r.montant || 0),
            verse: ['ENCAISSEMENT_REGLEMENT', 'PAIEMENT_DETTE'].includes(r.type) ? Number(r.montant || 0) : 0,
            reste: Number(r.soldeApres || 0),
            caisse: '-',
            details: r.motif || `Solde: ${r.soldeAvant} -> ${r.soldeApres} DA`,
            dateOperation: r.dateMouvement || r.created_at
          });
        }
      }

      // 4. Versements & Mouvements Fournisseurs
      if (wants('VERSEMENT_FOURNISSEUR')) {
        const p = [];
        const cond = buildDateCondition('m.dateMouvement', period, startDate, endDate, p);
        const rows = db.prepare(`
          SELECT m.*, s.nom as supplier_nom
          FROM supplier_movements m
          LEFT JOIN suppliers s ON m.supplier_id = s.id
          WHERE ${cond}
          ORDER BY m.id DESC LIMIT 500
        `).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `VF-${r.id}`,
            type: 'VERSEMENT_FOURNISSEUR',
            typeLabel: r.type || 'COMPTE FOURN.',
            reference: r.referenceFacture || `MOV-F-${r.id}`,
            tiers: r.supplier_nom || 'Fournisseur',
            montant: Number(r.montant || 0),
            verse: Number(r.montant || 0),
            reste: Number(r.soldeApres || 0),
            caisse: '-',
            details: r.motif || `Solde: ${r.soldeAvant} -> ${r.soldeApres} DA`,
            dateOperation: r.dateMouvement || r.created_at
          });
        }
      }

      // 5. Retours Vente & Achat
      if (wants('RETOUR')) {
        const p1 = [];
        const cond1 = buildDateCondition('COALESCE(dateRetour, created_at)', period, startDate, endDate, p1);
        const sRows = db.prepare(`SELECT * FROM sale_returns WHERE ${cond1} ORDER BY id DESC LIMIT 300`).all(...p1);
        for (const r of sRows) {
          operations.push({
            uid: `RETV-${r.id}`,
            type: 'RETOUR',
            typeLabel: 'RETOUR VENTE',
            reference: r.numeroRetour || `RET-${r.id}`,
            tiers: r.clientNom || 'Client',
            montant: Number(r.totalRembourse || 0),
            verse: Number(r.totalRembourse || 0),
            reste: 0,
            caisse: r.caisse || '-',
            details: r.motif || 'Retour client',
            dateOperation: r.dateRetour || r.created_at
          });
        }

        const p2 = [];
        const cond2 = buildDateCondition('COALESCE(dateAvoirAchat, created_at)', period, startDate, endDate, p2);
        const pRows = db.prepare(`SELECT * FROM purchase_returns WHERE ${cond2} ORDER BY id DESC LIMIT 300`).all(...p2);
        for (const r of pRows) {
          operations.push({
            uid: `RETA-${r.id}`,
            type: 'RETOUR',
            typeLabel: 'AVOIR ACHAT',
            reference: r.numeroAvoirAchat || `AVR-${r.id}`,
            tiers: r.fournisseur || 'Fournisseur',
            montant: Number(r.totalAvoir || 0),
            verse: Number(r.totalAvoir || 0),
            reste: 0,
            caisse: '-',
            details: r.motif || 'Retour fournisseur',
            dateOperation: r.dateAvoirAchat || r.created_at
          });
        }
      }

      // 6. Réparations SAV
      if (wants('SAV')) {
        const p = [];
        const cond = buildDateCondition('dateReception', period, startDate, endDate, p);
        const rows = db.prepare(`SELECT * FROM reparations WHERE ${cond} ORDER BY id DESC LIMIT 300`).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `SAV-${r.id}`,
            type: 'SAV',
            typeLabel: `SAV (${r.statut || 'RECU'})`,
            reference: r.numeroReparation || `REP-${r.id}`,
            tiers: r.clientNom || 'Client',
            montant: Number(r.totalTTC || r.estimationDevis || 0),
            verse: Number(r.montantPaye || 0) + Number(r.acomptePaye || 0),
            reste: Number(r.montantReste || 0),
            caisse: 'Caisse Atelier',
            details: `${r.appareilType || ''} ${r.marque || ''} ${r.modele || ''} • ${r.panneDeclaree || ''}`.trim(),
            dateOperation: r.dateReception || r.created_at
          });
        }
      }

      // 7. Caisse / Trésorerie / Charges
      if (wants('CAISSE')) {
        const p = [];
        const cond = buildDateCondition('dateTransaction', period, startDate, endDate, p);
        const rows = db.prepare(`SELECT * FROM cash_transactions WHERE ${cond} ORDER BY id DESC LIMIT 500`).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `TX-${r.id}`,
            type: 'CAISSE',
            typeLabel: r.type === 'ENCAISSEMENT' ? 'ENCAISSEMENT' : 'DÉCAISSEMENT',
            reference: r.numeroTransaction || `TX-${r.id}`,
            tiers: r.tiers || r.fournisseur || r.categorie || '-',
            montant: Number(r.montant || 0),
            verse: r.type === 'ENCAISSEMENT' ? Number(r.montant || 0) : 0,
            reste: 0,
            caisse: r.caisse || 'Caisse 1',
            details: `${r.categorie || ''} • ${r.motif || ''}`.trim(),
            dateOperation: r.dateTransaction || r.created_at
          });
        }
      }

      // 8. Pertes & Casse
      if (wants('PERTE')) {
        const p = [];
        const cond = buildDateCondition('dateDeclaration', period, startDate, endDate, p);
        const rows = db.prepare(`SELECT * FROM product_losses WHERE ${cond} ORDER BY id DESC LIMIT 300`).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `LOSS-${r.id}`,
            type: 'PERTE',
            typeLabel: r.typePerte || 'PERTE',
            reference: r.numeroDeclaration || `PRT-${r.id}`,
            tiers: r.nom || r.reference || '-',
            montant: Number(r.valeurPerte || 0),
            verse: 0,
            reste: 0,
            caisse: '-',
            details: `Qté: ${r.quantite} • ${r.motif || ''}`,
            dateOperation: r.dateDeclaration || r.created_at
          });
        }
      }

      // 9. Mouvements de Stock
      if (wants('STOCK')) {
        const p = [];
        const cond = buildDateCondition('m.dateMouvement', period, startDate, endDate, p);
        const rows = db.prepare(`
          SELECT m.*, p.nom as product_nom, p.reference as product_ref
          FROM stock_movements m
          LEFT JOIN products p ON m.product_id = p.id
          WHERE ${cond}
          ORDER BY m.id DESC LIMIT 500
        `).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `STK-${r.id}`,
            type: 'STOCK',
            typeLabel: `STOCK (${r.type || 'MOUV'})`,
            reference: r.referenceDocument || r.product_ref || `STK-${r.id}`,
            tiers: r.product_nom || 'Article',
            montant: Number(r.quantite || 0),
            verse: 0,
            reste: Number(r.quantiteApres || 0),
            caisse: '-',
            details: `Variation: ${r.quantite > 0 ? '+' : ''}${r.quantite} (${r.quantiteAvant} -> ${r.quantiteApres}) • ${r.motif || ''}`,
            dateOperation: r.dateMouvement || r.created_at
          });
        }
      }

      // 10. Journal des Suppressions
      if (wants('SUPPRESSION')) {
        ensureDeletionLogsTable(db);
        const p = [];
        const cond = buildDateCondition('dateSuppression', period, startDate, endDate, p);
        const rows = db.prepare(`
          SELECT * FROM deletion_logs
          WHERE ${cond}
          ORDER BY id DESC LIMIT 500
        `).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `DEL-${r.id}`,
            type: 'SUPPRESSION',
            typeLabel: `SUPPRESSION (${r.entite || 'OP'})`,
            reference: r.reference || `DEL-${r.id}`,
            tiers: r.tiers || '-',
            montant: Number(r.montant || 0),
            verse: Number(r.verse || 0),
            reste: Number(r.reste || 0),
            caisse: r.caisse || '-',
            details: r.details || 'Élément supprimé',
            dateOperation: r.dateSuppression || r.created_at
          });
        }
      }

      // 11. Journal des Modifications
      if (wants('MODIFICATION')) {
        ensureModificationLogsTable(db);
        const p = [];
        const cond = buildDateCondition('dateModification', period, startDate, endDate, p);
        const rows = db.prepare(`
          SELECT * FROM modification_logs
          WHERE ${cond}
          ORDER BY id DESC LIMIT 500
        `).all(...p);
        for (const r of rows) {
          operations.push({
            uid: `MOD-${r.id}`,
            type: 'MODIFICATION',
            typeLabel: `MODIFICATION (${r.entite || 'OP'})`,
            reference: r.reference || `MOD-${r.id}`,
            tiers: r.tiers || '-',
            montant: Number(r.montant || 0),
            verse: Number(r.verse || 0),
            reste: Number(r.reste || 0),
            caisse: r.caisse || '-',
            details: r.details || 'Élément modifié',
            dateOperation: r.dateModification || r.created_at
          });
        }
      }

      // Filtrage par recherche texte
      let filtered = operations;
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        filtered = operations.filter((op) =>
          (op.reference && op.reference.toLowerCase().includes(q)) ||
          (op.tiers && op.tiers.toLowerCase().includes(q)) ||
          (op.details && op.details.toLowerCase().includes(q)) ||
          (op.typeLabel && op.typeLabel.toLowerCase().includes(q))
        );
      }

      // Tri chronologique décroissant
      filtered.sort((a, b) => String(b.dateOperation || '').localeCompare(String(a.dateOperation || '')));

      return { success: true, data: filtered };
    } catch (error) {
      console.error('Erreur history:getAll', error);
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerHistoryHandlers };
