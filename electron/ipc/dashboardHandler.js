const { ipcMain } = require('electron');
const { getDB } = require('../database/sqlite');
const { getAppDateSql, getAppMonthStartSql, getAppYearStartSql } = require('../utils/appClock');

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * Construit un filtre SQLite cohérent en heure locale pour n'importe quelle colonne date.
 */
function buildDateFilter(columnExpr, period, startDate, endDate) {
  const localDate = `date(${columnExpr}, 'localtime')`;
  switch (period) {
    case 'all':
      return { sql: '1=1', params: [] };
    case 'today':
      return { sql: `${localDate} = ?`, params: [getAppDateSql(0)] };
    case 'yesterday':
      return { sql: `${localDate} = ?`, params: [getAppDateSql(-1)] };
    case 'week':
      return { sql: `${localDate} >= ?`, params: [getAppDateSql(-6)] };
    case 'month':
      return { sql: `${localDate} >= ?`, params: [getAppMonthStartSql()] };
    case 'year':
      return { sql: `${localDate} >= ?`, params: [getAppYearStartSql()] };
    case 'custom':
      if (startDate && endDate) {
        return { sql: `${localDate} BETWEEN ? AND ?`, params: [startDate, endDate] };
      }
      return { sql: `${localDate} = ?`, params: [getAppDateSql(0)] };
    default:
      return { sql: `${localDate} = ?`, params: [getAppDateSql(0)] };
  }
}

/**
 * Normalise une date brute (ISO UTC ou locale) vers YYYY-MM-DD en heure locale.
 */
function toLocalDayKey(rawDateStr) {
  if (!rawDateStr) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  const str = String(rawDateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str.includes('T') || str.endsWith('Z') ? str : str.replace(' ', 'T') + 'Z');
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return str.slice(0, 10);
}

function registerDashboardHandlers(mainWindow) {
  const db = getDB();

  ipcMain.handle('dashboard:getStats', async (event, params = {}) => {
    try {
      const { period = 'today', startDate = null, endDate = null } = params;

      const invFilter = buildDateFilter('i.dateFacture', period, startDate, endDate);
      const repFilter = buildDateFilter('COALESCE(r.dateLivraison, r.updated_at)', period, startDate, endDate);
      const movFilter = buildDateFilter('dateMouvement', period, startDate, endDate);
      const retFilter = buildDateFilter('sr.dateRetour', period, startDate, endDate);
      const txFilter = buildDateFilter('dateTransaction', period, startDate, endDate);
      const lossFilter = buildDateFilter('dateDeclaration', period, startDate, endDate);

      // 1. Coûts d'achat pré-agrégés pour les factures de la période
      const invCostRows = db.prepare(`
        SELECT it.invoice_id,
               COALESCE(SUM(
                 (CASE WHEN it.quantite < 0 THEN it.quantite ELSE MAX(0, it.quantite - COALESCE(it.quantiteRetournee, 0)) END)
                 * COALESCE(NULLIF(it.prixAchatUnitaire, 0), p.prixAchat, 0)
               ), 0) as cost
        FROM invoice_items it
        JOIN invoices i ON it.invoice_id = i.id
        LEFT JOIN products p ON it.product_id = p.id
        WHERE ${invFilter.sql}
        GROUP BY it.invoice_id
      `).all(...invFilter.params);
      const invCostMap = new Map();
      invCostRows.forEach(r => invCostMap.set(r.invoice_id, Number(r.cost || 0)));

      // Factures / Bons de commande sur la période
      const invoices = db.prepare(`
        SELECT i.*, c.nom as client_nom, c.telephone as client_telephone
        FROM invoices i
        LEFT JOIN customers c ON i.client_id = c.id
        WHERE ${invFilter.sql}
        ORDER BY i.id DESC
      `).all(...invFilter.params).map(inv => {
        const cost = invCostMap.get(inv.id) || 0;
        const total = Number(inv.totalTTC || 0);
        const paye = Number(inv.montantPaye || 0);
        const reste = Number(inv.montantReste ?? Math.max(0, total - paye));
        const benefice = round2(total - cost);

        return {
          ...inv,
          _id: inv.id,
          totalTTC: total,
          montantPaye: paye,
          montantReste: reste,
          coutAchat: round2(cost),
          benefice,
          client: inv.client_id
            ? { _id: inv.client_id, nom: inv.client_nom, telephone: inv.client_telephone }
            : null
        };
      });

      let periodTotalFacture = 0;
      let periodEncaisseVentes = 0;
      let periodResteDu = 0;
      let totalInvoicesCost = 0;
      let realizedInvoicesMargin = 0;
      const salesByPaymentMode = {};
      const dailyResteMap = new Map();

      const addDailyReste = (rawDateStr, factured, paid, reste) => {
        const dayKey = toLocalDayKey(rawDateStr);
        const cur = dailyResteMap.get(dayKey) || { date: dayKey, totalFacture: 0, totalVerse: 0, resteJour: 0, count: 0 };
        cur.totalFacture += Number(factured || 0);
        cur.totalVerse += Number(paid || 0);
        cur.resteJour += Number(reste || 0);
        cur.count += 1;
        dailyResteMap.set(dayKey, cur);
      };

      for (const inv of invoices) {
        periodTotalFacture += inv.totalTTC;
        periodEncaisseVentes += inv.montantPaye;
        periodResteDu += inv.montantReste;
        totalInvoicesCost += inv.coutAchat;
        const fullMargin = inv.totalTTC - inv.coutAchat;
        realizedInvoicesMargin += fullMargin > 0 ? Math.min(fullMargin, Math.max(0, inv.montantPaye)) : fullMargin;
        addDailyReste(inv.dateFacture || inv.created_at, inv.totalTTC, inv.montantPaye, inv.montantReste);

        const mode = inv.modePaiement || 'ESPECES';
        salesByPaymentMode[mode] = (salesByPaymentMode[mode] || 0) + inv.montantPaye;
      }

      // 1b. Réparations livrées (Sorties d'atelier) sur la période
      const repCostRows = db.prepare(`
        SELECT rp.reparation_id,
               COALESCE(SUM(rp.quantite * COALESCE(rp.prixAchatUnitaire, 0)), 0) as cost
        FROM reparation_pieces rp
        JOIN reparations r ON rp.reparation_id = r.id
        WHERE r.statut = 'LIVRE' AND ${repFilter.sql}
        GROUP BY rp.reparation_id
      `).all(...repFilter.params);
      const repCostMap = new Map();
      repCostRows.forEach(r => repCostMap.set(r.reparation_id, Number(r.cost || 0)));

      const deliveredReparations = db.prepare(`
        SELECT r.*, c.nom as client_nom_db, c.telephone as client_tel_db
        FROM reparations r
        LEFT JOIN customers c ON r.client_id = c.id
        WHERE r.statut = 'LIVRE' AND ${repFilter.sql}
        ORDER BY r.id DESC
      `).all(...repFilter.params).map(rep => {
        const cost = repCostMap.get(rep.id) || 0;
        const total = Number(rep.totalTTC || rep.montantPaye || 0);
        const paye = Number(rep.montantPaye || 0);
        const reste = Number(rep.montantReste ?? Math.max(0, total - paye));
        const benefice = round2(total - cost);

        return {
          ...rep,
          _id: rep.id,
          totalTTC: total,
          montantPaye: paye,
          montantReste: reste,
          coutAchat: round2(cost),
          benefice,
          isReparation: true,
          client: rep.client_id
            ? { _id: rep.client_id, nom: rep.client_nom_db || rep.clientNom, telephone: rep.client_tel_db || rep.clientTelephone }
            : { nom: rep.clientNom, telephone: rep.clientTelephone }
        };
      });

      let totalReparationsCost = 0;
      let realizedReparationsMargin = 0;
      for (const rep of deliveredReparations) {
        periodTotalFacture += rep.totalTTC;
        periodEncaisseVentes += rep.montantPaye;
        periodResteDu += rep.montantReste;
        totalReparationsCost += rep.coutAchat;
        const fullMargin = rep.totalTTC - rep.coutAchat;
        realizedReparationsMargin += fullMargin > 0 ? Math.min(fullMargin, Math.max(0, rep.montantPaye)) : fullMargin;
        addDailyReste(rep.dateLivraison || rep.updated_at, rep.totalTTC, rep.montantPaye, rep.montantReste);

        const mode = rep.modePaiement || 'ESPECES';
        salesByPaymentMode[mode] = (salesByPaymentMode[mode] || 0) + rep.montantPaye;
      }

      // 1c. Versements des comptes clients (Règlements de dettes) -> séparés, NON ajoutés au bénéfice
      const accountVersementsRow = db.prepare(`
        SELECT COALESCE(SUM(montant), 0) as total
        FROM account_movements
        WHERE type IN ('ENCAISSEMENT_REGLEMENT', 'PAIEMENT_DETTE') AND ${movFilter.sql}
      `).get(...movFilter.params);
      const periodVersementsComptes = round2(accountVersementsRow?.total || 0);

      // 1d. Retours clients (Avoirs / Remboursements) -> éviter la double déduction quand la facture est dans la même période
      const periodInvoiceIds = new Set(invoices.map((inv) => inv.id));
      const saleReturnsRows = db.prepare(`
        SELECT sr.id,
               sr.invoice_id,
               COALESCE(sr.montantTotalRembourse, 0) as refunded,
               COALESCE(SUM(sri.totalLigne), 0) as itemsTotal,
               COALESCE(SUM(sri.quantiteRetournee * COALESCE(p.prixAchat, 0)), 0) as itemsCost
        FROM sale_returns sr
        LEFT JOIN sale_return_items sri ON sri.return_id = sr.id
        LEFT JOIN products p ON sri.product_id = p.id
        WHERE ${retFilter.sql}
        GROUP BY sr.id
      `).all(...retFilter.params);

      let periodRetoursVente = 0;
      let unlinkedRetoursVente = 0;
      let returnedCost = 0;
      let returnedMargin = 0;
      for (const r of saleReturnsRows) {
        const refunded = Number(r.refunded || 0);
        const itemsTotal = Number(r.itemsTotal || 0);
        const itemsCost = Number(r.itemsCost || 0);
        periodRetoursVente += refunded;
        // Si la facture liée est déjà dans la période, ses totaux (totalTTC, montantPaye, marge) ont déjà été ajustés : ne pas déduire 2 fois !
        const alreadyAdjustedInPeriod = Boolean(r.invoice_id && periodInvoiceIds.has(r.invoice_id));
        if (!alreadyAdjustedInPeriod) {
          unlinkedRetoursVente += refunded;
          returnedCost += itemsCost;
          if (refunded > 0) {
            const itemProfit = Math.max(0, itemsTotal - itemsCost);
            returnedMargin += Math.min(itemProfit, refunded);
          }
        }
      }
      periodRetoursVente = round2(periodRetoursVente);
      unlinkedRetoursVente = round2(unlinkedRetoursVente);
      returnedCost = round2(returnedCost);
      returnedMargin = round2(returnedMargin);

      const periodTotalFactureNet = round2(periodTotalFacture - unlinkedRetoursVente);
      const periodCA = round2(periodEncaisseVentes - unlinkedRetoursVente);
      const periodEncaisse = periodCA;
      periodResteDu = round2(periodResteDu);

      // 2. Chiffres d'aujourd'hui (toujours en heure locale cohérente)
      const todayInvFilter = buildDateFilter('dateFacture', 'today');
      const todayRepFilter = buildDateFilter('COALESCE(dateLivraison, updated_at)', 'today');
      const todayMovFilter = buildDateFilter('dateMouvement', 'today');
      const todayRetFilter = buildDateFilter('dateRetour', 'today');

      const todayStats = db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(montantPaye), 0) as ca, COALESCE(SUM(montantReste), 0) as reste
        FROM invoices
        WHERE ${todayInvFilter.sql}
      `).get();

      const todayRepStats = db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(montantPaye), 0) as ca, COALESCE(SUM(montantReste), 0) as reste
        FROM reparations
        WHERE statut = 'LIVRE' AND ${todayRepFilter.sql}
      `).get();

      const todayVersementsRow = db.prepare(`
        SELECT COALESCE(SUM(montant), 0) as total
        FROM account_movements
        WHERE type IN ('ENCAISSEMENT_REGLEMENT', 'PAIEMENT_DETTE') AND ${todayMovFilter.sql}
      `).get();

      const todayReturnsRow = db.prepare(`
        SELECT COALESCE(SUM(montantTotalRembourse), 0) as total
        FROM sale_returns
        WHERE ${todayRetFilter.sql}
          AND (invoice_id IS NULL OR invoice_id NOT IN (SELECT id FROM invoices WHERE ${todayInvFilter.sql}))
      `).get();

      const todayVersementsComptes = round2(todayVersementsRow?.total || 0);
      const todayCA = round2(
        Number(todayStats?.ca || 0) +
        Number(todayRepStats?.ca || 0) -
        Number(todayReturnsRow?.total || 0)
      );
      const todayResteDu = round2(Number(todayStats?.reste || 0) + Number(todayRepStats?.reste || 0));
      const todaySalesCount = Number(todayStats?.count || 0) + Number(todayRepStats?.count || 0);

      // Détail du reste du versement par jour
      const dailyResteBreakdown = Array.from(dailyResteMap.values())
        .sort((a, b) => b.date.localeCompare(a.date))
        .map(d => ({
          ...d,
          totalFacture: round2(d.totalFacture),
          totalVerse: round2(d.totalVerse),
          resteJour: round2(d.resteJour)
        }));

      // 3. Coût d'achat net & Marge Brute (seul le bénéfice des retours versés est retiré)
      const totalCost = round2(Math.max(0, totalInvoicesCost + totalReparationsCost - returnedCost));
      const margeBrute = round2(realizedInvoicesMargin + realizedReparationsMargin - returnedMargin);

      // 4. Charges d'exploitation de la période (hors règlements fournisseurs, achats, retours, règlements clients)
      const chargesRows = db.prepare(`
        SELECT categorie, COALESCE(SUM(montant), 0) as total
        FROM cash_transactions
        WHERE type = 'DECAISSEMENT'
          AND categorie NOT IN (
            'REGLEMENT_FOURNISSEUR',
            'ACOMPTE_COMMANDE_FOURNISSEUR',
            'ACHAT_DIRECT',
            'RETOUR_VENTE',
            'REMBOURSEMENT_CLIENT',
            'AVOIR_CLIENT',
            'DECAISSEMENT_AVOIR',
            'REGLEMENT_CLIENT'
          )
          AND ${txFilter.sql}
        GROUP BY categorie
      `).all(...txFilter.params);

      let totalCharges = 0;
      const chargesParCategorie = {};
      chargesRows.forEach(c => {
        const val = round2(c.total || 0);
        totalCharges += val;
        chargesParCategorie[c.categorie] = val;
      });
      totalCharges = round2(totalCharges);

      // 5. Pertes de stock sur la période
      const lossRow = db.prepare(`
        SELECT COALESCE(SUM(valeurPerte), 0) as totalPertes
        FROM product_losses
        WHERE ${lossFilter.sql}
      `).get(...lossFilter.params);
      const totalPertes = round2(lossRow?.totalPertes || 0);

      // 6. Bénéfice Net Réel de la période (Marge brute - Charges - Pertes)
      const beneficeNet = round2(margeBrute - totalCharges - totalPertes);
      const tauxMarge = periodTotalFactureNet > 0 ? Math.round((margeBrute / periodTotalFactureNet) * 1000) / 10 : 0;
      const tauxRentabilite = periodTotalFactureNet > 0 ? Math.round((beneficeNet / periodTotalFactureNet) * 1000) / 10 : 0;

      // 7. Alertes Stock & Valeur totale du stock (hors packs dont les composants sont déjà comptés en stock)
      const allProducts = db.prepare('SELECT * FROM products').all();
      const nonPackProducts = allProducts.filter(p => !p.isPack);
      const lowStockProducts = nonPackProducts.filter(p => Number(p.quantite || 0) <= Number(p.seuilAlerte ?? 0));
      const totalStockValue = round2(
        nonPackProducts.reduce((sum, p) => sum + (Math.max(0, Number(p.quantite || 0)) * Number(p.prixVente || 0)), 0)
      );

      // 8. Total des dettes clients & dettes fournisseurs
      const debtRow = db.prepare('SELECT COALESCE(SUM(soldeDette), 0) as totalDebt FROM customers').get();
      const totalDettesClients = round2(debtRow?.totalDebt || 0);

      const suppDebtRow = db.prepare('SELECT COALESCE(SUM(soldeDette), 0) as totalSuppDebt FROM suppliers').get();
      const totalDettesFournisseurs = round2(suppDebtRow?.totalSuppDebt || 0);

      // 8b. Argent en caisse sur la période sélectionnée + Solde Total Caisse actuel (inclut toutes les transactions + soldes initiaux)
      const periodCashRow = db.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'ENCAISSEMENT' THEN montant ELSE 0 END), 0) as totalEnc,
          COALESCE(SUM(CASE WHEN type = 'DECAISSEMENT' THEN montant ELSE 0 END), 0) as totalDec
        FROM cash_transactions
        WHERE ${txFilter.sql}
      `).get(...txFilter.params);
      const periodCaisseEncaisse = round2(periodCashRow?.totalEnc || 0);
      const periodCaisseDecaisse = round2(periodCashRow?.totalDec || 0);
      const periodCaisseNet = round2(periodCaisseEncaisse - periodCaisseDecaisse);

      const initialCaissesRow = db.prepare('SELECT COALESCE(SUM(soldeInitial), 0) as totalInit FROM cash_registers WHERE actif = 1').get();
      const globalCashRow = db.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'ENCAISSEMENT' THEN montant ELSE 0 END), 0) as totalEnc,
          COALESCE(SUM(CASE WHEN type = 'DECAISSEMENT' THEN montant ELSE 0 END), 0) as totalDec
        FROM cash_transactions
      `).get();
      const soldeCaisseTotal = round2(
        Number(initialCaissesRow?.totalInit || 0) +
        Number(globalCashRow?.totalEnc || 0) -
        Number(globalCashRow?.totalDec || 0)
      );

      // 9. Top 5 produits les plus vendus sur la période
      const topProducts = db.prepare(`
        SELECT it.nom, it.reference, it.unite,
               SUM(it.quantite) as totalQty,
               SUM(it.totalLigne) as totalCA
        FROM invoice_items it
        JOIN invoices i ON it.invoice_id = i.id
        WHERE ${invFilter.sql}
        GROUP BY it.reference, it.nom
        ORDER BY totalQty DESC
        LIMIT 5
      `).all(...invFilter.params);

      // 10. Bons d'achat récents (Purchase orders)
      const recentPurchases = db.prepare(`
        SELECT p.*, s.nom as supplier_nom, s.telephone as supplier_telephone
        FROM purchase_invoices p
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        ORDER BY p.id DESC
        LIMIT 500
      `).all().map(p => ({
        ...p,
        _id: p.id,
        dateFacture: p.dateAchat || p.dateFacture || p.created_at,
        totalTTC: Number(p.totalTTC || 0),
        montantPaye: Number(p.montantPaye || 0),
        montantReste: Number(p.montantReste || 0),
        fournisseur: p.fournisseur || p.supplier_nom || 'Fournisseur'
      }));

      const responseData = {
        period,
        kpis: {
          todayCA,
          todayResteDu,
          todaySalesCount,
          periodCA,
          periodTotalFacture: periodTotalFactureNet,
          periodVersementsComptes,
          todayVersementsComptes,
          periodRetoursVente,
          periodSalesCount: invoices.length + deliveredReparations.length,
          periodInvoicesCount: invoices.length,
          periodReparationsCount: deliveredReparations.length,
          periodEncaisse,
          periodResteDu,
          totalCost,
          margeBrute,
          totalCharges,
          totalPertes,
          beneficeNet,
          tauxMarge,
          tauxRentabilite,
          totalStockValue,
          totalActiveProducts: allProducts.length,
          lowStockCount: lowStockProducts.length,
          totalDettesClients,
          totalDettesFournisseurs,
          soldeCaisseTotal,
          periodCaisseEncaisse,
          periodCaisseDecaisse,
          periodCaisseNet
        },
        dailyResteBreakdown,
        chargesParCategorie,
        recentInvoices: invoices.slice(0, 500),
        recentReparations: deliveredReparations.slice(0, 15),
        recentPurchases,
        lowStockProducts: lowStockProducts.slice(0, 10),
        topProducts,
        salesByPaymentMode
      };

      return {
        success: true,
        data: responseData
      };
    } catch (error) {
      console.error('Erreur dashboard:getStats', error);
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerDashboardHandlers };
