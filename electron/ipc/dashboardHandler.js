const { ipcMain } = require('electron');
const { getDB } = require('../database/sqlite');

function registerDashboardHandlers(mainWindow) {
  const db = getDB();

  ipcMain.handle('dashboard:getStats', async (event, params = {}) => {
    try {
      const { period = 'today', startDate = null, endDate = null } = params;

      let dateFilter = '';
      let txDateFilter = '';
      let lossDateFilter = '';
      const queryParams = [];
      const txQueryParams = [];
      const lossQueryParams = [];

      if (period === 'all') {
        dateFilter = "1=1";
        txDateFilter = "1=1";
        lossDateFilter = "1=1";
      } else if (period === 'today') {
        dateFilter = "(date(dateFacture, 'localtime') = date('now', 'localtime') OR substr(dateFacture, 1, 10) = date('now', 'localtime') OR date(dateFacture) = date('now'))";
        txDateFilter = "(date(dateTransaction, 'localtime') = date('now', 'localtime') OR substr(dateTransaction, 1, 10) = date('now', 'localtime') OR date(dateTransaction) = date('now'))";
        lossDateFilter = "(date(dateDeclaration, 'localtime') = date('now', 'localtime') OR substr(dateDeclaration, 1, 10) = date('now', 'localtime') OR date(dateDeclaration) = date('now'))";
      } else if (period === 'yesterday') {
        dateFilter = "(date(dateFacture, 'localtime') = date('now', '-1 day', 'localtime') OR date(dateFacture) = date('now', '-1 day'))";
        txDateFilter = "(date(dateTransaction, 'localtime') = date('now', '-1 day', 'localtime') OR date(dateTransaction) = date('now', '-1 day'))";
        lossDateFilter = "(date(dateDeclaration, 'localtime') = date('now', '-1 day', 'localtime') OR date(dateDeclaration) = date('now', '-1 day'))";
      } else if (period === 'week') {
        dateFilter = "(date(dateFacture, 'localtime') >= date('now', '-7 days', 'localtime') OR date(dateFacture) >= date('now', '-7 days'))";
        txDateFilter = "(date(dateTransaction, 'localtime') >= date('now', '-7 days', 'localtime') OR date(dateTransaction) >= date('now', '-7 days'))";
        lossDateFilter = "(date(dateDeclaration, 'localtime') >= date('now', '-7 days', 'localtime') OR date(dateDeclaration) >= date('now', '-7 days'))";
      } else if (period === 'month') {
        dateFilter = "(date(dateFacture, 'localtime') >= date('now', 'start of month', 'localtime') OR date(dateFacture) >= date('now', 'start of month'))";
        txDateFilter = "(date(dateTransaction, 'localtime') >= date('now', 'start of month', 'localtime') OR date(dateTransaction) >= date('now', 'start of month'))";
        lossDateFilter = "(date(dateDeclaration, 'localtime') >= date('now', 'start of month', 'localtime') OR date(dateDeclaration) >= date('now', 'start of month'))";
      } else if (period === 'year') {
        dateFilter = "(date(dateFacture, 'localtime') >= date('now', 'start of year', 'localtime') OR date(dateFacture) >= date('now', 'start of year'))";
        txDateFilter = "(date(dateTransaction, 'localtime') >= date('now', 'start of year', 'localtime') OR date(dateTransaction) >= date('now', 'start of year'))";
        lossDateFilter = "(date(dateDeclaration, 'localtime') >= date('now', 'start of year', 'localtime') OR date(dateDeclaration) >= date('now', 'start of year'))";
      } else if (period === 'custom' && startDate && endDate) {
        dateFilter = "date(dateFacture, 'localtime') BETWEEN ? AND ?";
        txDateFilter = "date(dateTransaction, 'localtime') BETWEEN ? AND ?";
        lossDateFilter = "date(dateDeclaration, 'localtime') BETWEEN ? AND ?";
        queryParams.push(startDate, endDate);
        txQueryParams.push(startDate, endDate);
        lossQueryParams.push(startDate, endDate);
      } else {
        dateFilter = "(date(dateFacture, 'localtime') = date('now', 'localtime') OR substr(dateFacture, 1, 10) = date('now', 'localtime') OR date(dateFacture) = date('now'))";
        txDateFilter = "(date(dateTransaction, 'localtime') = date('now', 'localtime') OR substr(dateTransaction, 1, 10) = date('now', 'localtime') OR date(dateTransaction) = date('now'))";
        lossDateFilter = "(date(dateDeclaration, 'localtime') = date('now', 'localtime') OR substr(dateDeclaration, 1, 10) = date('now', 'localtime') OR date(dateDeclaration) = date('now'))";
      }

      // 1. Coûts d'achat pré-agrégés (évite N+1 requêtes pour une rapidité maximale)
      const invCostRows = db.prepare(`
        SELECT it.invoice_id, COALESCE(SUM(it.quantite * COALESCE(NULLIF(it.prixAchatUnitaire, 0), p.prixAchat, 0)), 0) as cost
        FROM invoice_items it
        JOIN invoices i ON it.invoice_id = i.id
        LEFT JOIN products p ON it.product_id = p.id
        WHERE ${dateFilter}
        GROUP BY it.invoice_id
      `).all(...queryParams);
      const invCostMap = new Map();
      invCostRows.forEach(r => invCostMap.set(r.invoice_id, Number(r.cost || 0)));

      // Factures sur la période
      const invoices = db.prepare(`
        SELECT i.*, c.nom as client_nom, c.telephone as client_telephone
        FROM invoices i
        LEFT JOIN customers c ON i.client_id = c.id
        WHERE ${dateFilter}
        ORDER BY i.id DESC
      `).all(...queryParams).map(inv => {
        const cost = invCostMap.get(inv.id) || 0;
        const total = Number(inv.totalTTC || 0);
        const paye = Number(inv.montantPaye || 0);
        const reste = Number(inv.montantReste ?? Math.max(0, total - paye));
        const benefice = Math.round((total - cost) * 100) / 100;

        return {
          ...inv,
          _id: inv.id,
          totalTTC: total,
          montantPaye: paye,
          montantReste: reste,
          coutAchat: cost,
          benefice,
          client: inv.client_id ? { _id: inv.client_id, nom: inv.client_nom, telephone: inv.client_telephone } : null
        };
      });

      // Totaux période : CA = uniquement le montant versé (payé), Reste = montantReste
      let periodCA = 0;
      let periodTotalFacture = 0;
      let periodEncaisse = 0;
      let periodResteDu = 0;
      const salesByPaymentMode = {};
      const dailyResteMap = new Map();

      const addDailyReste = (rawDateStr, factured, paid, reste) => {
        const dayKey = rawDateStr ? String(rawDateStr).slice(0, 10) : new Date().toISOString().slice(0, 10);
        const cur = dailyResteMap.get(dayKey) || { date: dayKey, totalFacture: 0, totalVerse: 0, resteJour: 0, count: 0 };
        cur.totalFacture += Number(factured || 0);
        cur.totalVerse += Number(paid || 0);
        cur.resteJour += Number(reste || 0);
        cur.count += 1;
        dailyResteMap.set(dayKey, cur);
      };

      for (const inv of invoices) {
        const total = Number(inv.totalTTC || 0);
        const verse = Number(inv.montantPaye || 0);
        const reste = Number(inv.montantReste || 0);
        periodTotalFacture += total;
        periodCA += verse;
        periodEncaisse += verse;
        periodResteDu += reste;
        addDailyReste(inv.dateFacture || inv.created_at, total, verse, reste);

        const mode = inv.modePaiement || 'ESPECES';
        salesByPaymentMode[mode] = (salesByPaymentMode[mode] || 0) + verse;
      }

      // 1b. Réparations livrées (Sorties d'atelier) sur la période
      const repDateFilter = dateFilter.replace(/dateFacture/g, "COALESCE(r.dateLivraison, r.updated_at)");
      const repCostRows = db.prepare(`
        SELECT rp.reparation_id, COALESCE(SUM(rp.quantite * COALESCE(rp.prixAchatUnitaire, 0)), 0) as cost
        FROM reparation_pieces rp
        JOIN reparations r ON rp.reparation_id = r.id
        WHERE r.statut = 'LIVRE' AND ${repDateFilter}
        GROUP BY rp.reparation_id
      `).all(...queryParams);
      const repCostMap = new Map();
      repCostRows.forEach(r => repCostMap.set(r.reparation_id, Number(r.cost || 0)));

      const deliveredReparations = db.prepare(`
        SELECT r.*, c.nom as client_nom_db, c.telephone as client_tel_db
        FROM reparations r
        LEFT JOIN customers c ON r.client_id = c.id
        WHERE r.statut = 'LIVRE' AND ${repDateFilter}
        ORDER BY r.id DESC
      `).all(...queryParams).map(rep => {
        const cost = repCostMap.get(rep.id) || 0;
        const total = Number(rep.totalTTC || rep.montantPaye || 0);
        const paye = Number(rep.montantPaye || 0);
        const reste = Number(rep.montantReste ?? Math.max(0, total - paye));
        const benefice = Math.round((total - cost) * 100) / 100;

        return {
          ...rep,
          _id: rep.id,
          totalTTC: total,
          montantPaye: paye,
          montantReste: reste,
          coutAchat: cost,
          benefice,
          isReparation: true,
          client: rep.client_id ? { _id: rep.client_id, nom: rep.client_nom_db || rep.clientNom, telephone: rep.client_tel_db || rep.clientTelephone } : { nom: rep.clientNom, telephone: rep.clientTelephone }
        };
      });

      for (const rep of deliveredReparations) {
        const total = Number(rep.totalTTC || 0);
        const verse = Number(rep.montantPaye || 0);
        const reste = Number(rep.montantReste || 0);
        periodTotalFacture += total;
        periodCA += verse;
        periodEncaisse += verse;
        periodResteDu += reste;
        addDailyReste(rep.dateLivraison || rep.updated_at, total, verse, reste);

        const mode = rep.modePaiement || 'ESPECES';
        salesByPaymentMode[mode] = (salesByPaymentMode[mode] || 0) + verse;
      }

      // 1c. Versements des comptes clients (Règlements de dettes) -> gardés séparés (non ajoutés au bénéfice)
      const movDateFilter = dateFilter.replace(/dateFacture/g, "dateMouvement");
      const accountVersementsRow = db.prepare(`
        SELECT COALESCE(SUM(montant), 0) as total
        FROM account_movements
        WHERE type IN ('ENCAISSEMENT_REGLEMENT', 'PAIEMENT_DETTE') AND ${movDateFilter}
      `).get(...queryParams);
      const periodVersementsComptes = Number(accountVersementsRow?.total || 0);

      // 1d. Retours clients (Avoirs / Remboursements) -> déduits du Chiffre d'Affaires (pas dans les Charges !)
      const retDateFilter = dateFilter.replace(/dateFacture/g, "dateRetour");
      const saleReturnsRow = db.prepare(`
        SELECT COALESCE(SUM(montantTotalRembourse), 0) as total
        FROM sale_returns
        WHERE ${retDateFilter}
      `).get(...queryParams);
      const periodRetoursVente = Number(saleReturnsRow?.total || 0);
      periodCA = Math.round((periodCA - periodRetoursVente) * 100) / 100;
      periodEncaisse = Math.round((periodEncaisse - periodRetoursVente) * 100) / 100;
      periodResteDu = Math.round(periodResteDu * 100) / 100;

      // 2. CA, Versements et Reste d'aujourd'hui
      const todayStats = db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(montantPaye), 0) as ca, COALESCE(SUM(montantReste), 0) as reste
        FROM invoices 
        WHERE (date(dateFacture, 'localtime') = date('now', 'localtime') OR substr(dateFacture, 1, 10) = date('now', 'localtime') OR date(dateFacture) = date('now'))
      `).get();

      const todayRepStats = db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(montantPaye), 0) as ca, COALESCE(SUM(montantReste), 0) as reste
        FROM reparations 
        WHERE statut = 'LIVRE' AND (date(COALESCE(dateLivraison, updated_at), 'localtime') = date('now', 'localtime') OR substr(COALESCE(dateLivraison, updated_at), 1, 10) = date('now', 'localtime') OR date(COALESCE(dateLivraison, updated_at)) = date('now'))
      `).get();

      const todayVersementsRow = db.prepare(`
        SELECT COALESCE(SUM(montant), 0) as total
        FROM account_movements
        WHERE type IN ('ENCAISSEMENT_REGLEMENT', 'PAIEMENT_DETTE')
          AND (date(dateMouvement, 'localtime') = date('now', 'localtime') OR substr(dateMouvement, 1, 10) = date('now', 'localtime') OR date(dateMouvement) = date('now'))
      `).get();

      const todayReturnsRow = db.prepare(`
        SELECT COALESCE(SUM(montantTotalRembourse), 0) as total
        FROM sale_returns
        WHERE (date(dateRetour, 'localtime') = date('now', 'localtime') OR substr(dateRetour, 1, 10) = date('now', 'localtime') OR date(dateRetour) = date('now'))
      `).get();

      const todayVersementsComptes = Math.round(Number(todayVersementsRow?.total || 0) * 100) / 100;
      const todayCA = Math.round((
        Number(todayStats?.ca || 0) +
        Number(todayRepStats?.ca || 0) -
        Number(todayReturnsRow?.total || 0)
      ) * 100) / 100;
      const todayResteDu = Math.round((Number(todayStats?.reste || 0) + Number(todayRepStats?.reste || 0)) * 100) / 100;
      const todaySalesCount = Number(todayStats?.count || 0) + Number(todayRepStats?.count || 0);

      // Détail du reste du versement par jour (tous les jours récents + période)
      const dailyResteBreakdown = Array.from(dailyResteMap.values())
        .sort((a, b) => b.date.localeCompare(a.date))
        .map(d => ({
          ...d,
          totalFacture: Math.round(d.totalFacture * 100) / 100,
          totalVerse: Math.round(d.totalVerse * 100) / 100,
          resteJour: Math.round(d.resteJour * 100) / 100
        }));

      // 3. Marge brute sur la période (Bénéfice commercial sur les ventes & réparations)
      const costRow = db.prepare(`
        SELECT COALESCE(SUM(it.quantite * COALESCE(NULLIF(it.prixAchatUnitaire, 0), p.prixAchat, 0)), 0) as totalCost
        FROM invoice_items it
        JOIN invoices i ON it.invoice_id = i.id
        LEFT JOIN products p ON it.product_id = p.id
        WHERE ${dateFilter}
      `).get(...queryParams);

      const repPiecesCostRow = db.prepare(`
        SELECT COALESCE(SUM(rp.quantite * COALESCE(rp.prixAchatUnitaire, 0)), 0) as totalCost
        FROM reparation_pieces rp
        JOIN reparations r ON rp.reparation_id = r.id
        WHERE r.statut = 'LIVRE' AND ${repDateFilter}
      `).get(...queryParams);

      const totalCost = Math.round((Number(costRow.totalCost || 0) + Number(repPiecesCostRow?.totalCost || 0)) * 100) / 100;
      const margeBrute = Math.round((periodCA - totalCost) * 100) / 100;

      // 4. Charges d'exploitation de la période (Loyer, salaires, etc. - hors règlements fournisseurs, retours clients et mouvements de comptes)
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
          AND ${txDateFilter}
        GROUP BY categorie
      `).all(...txQueryParams);

      let totalCharges = 0;
      const chargesParCategorie = {};
      chargesRows.forEach(c => {
        const val = Number(c.total || 0);
        totalCharges += val;
        chargesParCategorie[c.categorie] = val;
      });

      // 5. Pertes de stock sur la période
      const lossRow = db.prepare(`
        SELECT COALESCE(SUM(valeurPerte), 0) as totalPertes
        FROM product_losses
        WHERE ${lossDateFilter}
      `).get(...lossQueryParams);
      const totalPertes = Number(lossRow?.totalPertes || 0);

      // 6. Bénéfice Net Réel de la période (Marge brute - Charges)
      const beneficeNet = Math.round((margeBrute - totalCharges - totalPertes) * 100) / 100;
      const tauxMarge = periodCA > 0 ? Math.round((margeBrute / periodCA) * 1000) / 10 : 0;
      const tauxRentabilite = periodCA > 0 ? Math.round((beneficeNet / periodCA) * 1000) / 10 : 0;

      // 7. Alertes Stock & Valeur totale du stock
      const allProducts = db.prepare('SELECT * FROM products').all();
      const lowStockProducts = allProducts.filter(p => p.quantite <= (p.seuilAlerte || 5));
      const totalStockValue = allProducts.reduce((sum, p) => sum + (Number(p.quantite) * Number(p.prixVente)), 0);

      // 8. Total des dettes clients & dettes fournisseurs
      const debtRow = db.prepare('SELECT COALESCE(SUM(soldeDette), 0) as totalDebt FROM customers').get();
      const totalDettesClients = Number(debtRow.totalDebt || 0);

      const suppDebtRow = db.prepare('SELECT COALESCE(SUM(soldeDette), 0) as totalSuppDebt FROM suppliers').get();
      const totalDettesFournisseurs = Number(suppDebtRow?.totalSuppDebt || 0);

      // 8b. Argent en caisse sur la période sélectionnée + Solde Total Caisse actuel
      const periodCashRow = db.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'ENCAISSEMENT' THEN montant ELSE 0 END), 0) as totalEnc,
          COALESCE(SUM(CASE WHEN type = 'DECAISSEMENT' THEN montant ELSE 0 END), 0) as totalDec
        FROM cash_transactions
        WHERE ${txDateFilter}
      `).get(...txQueryParams);
      const periodCaisseEncaisse = Math.round(Number(periodCashRow?.totalEnc || 0) * 100) / 100;
      const periodCaisseDecaisse = Math.round(Number(periodCashRow?.totalDec || 0) * 100) / 100;
      const periodCaisseNet = Math.round((periodCaisseEncaisse - periodCaisseDecaisse) * 100) / 100;

      const activeCaisses = db.prepare('SELECT id, nom, soldeInitial FROM cash_registers WHERE actif = 1 ORDER BY id ASC').all();
      let soldeCaisseTotal = 0;
      if (activeCaisses.length > 0) {
        const caisseTotalsRows = db.prepare(`
          SELECT caisse,
            COALESCE(SUM(CASE WHEN type = 'ENCAISSEMENT' THEN montant ELSE 0 END), 0) as totalEnc,
            COALESCE(SUM(CASE WHEN type = 'DECAISSEMENT' THEN montant ELSE 0 END), 0) as totalDec
          FROM cash_transactions
          GROUP BY caisse
        `).all();
        const caisseMap = new Map();
        caisseTotalsRows.forEach(r => caisseMap.set(r.caisse, r));
        for (const c of activeCaisses) {
          const stats = caisseMap.get(c.nom) || { totalEnc: 0, totalDec: 0 };
          soldeCaisseTotal += Number(c.soldeInitial || 0) + Number(stats.totalEnc || 0) - Number(stats.totalDec || 0);
        }
      } else {
        const globalCashRow = db.prepare(`
          SELECT
            COALESCE(SUM(CASE WHEN type = 'ENCAISSEMENT' THEN montant ELSE 0 END), 0) as totalEnc,
            COALESCE(SUM(CASE WHEN type = 'DECAISSEMENT' THEN montant ELSE 0 END), 0) as totalDec
          FROM cash_transactions
        `).get();
        soldeCaisseTotal = Number(globalCashRow?.totalEnc || 0) - Number(globalCashRow?.totalDec || 0);
      }
      soldeCaisseTotal = Math.round(soldeCaisseTotal * 100) / 100;

      // 9. Top 5 produits les plus vendus
      const topProducts = db.prepare(`
        SELECT it.nom, it.reference, it.unite,
               SUM(it.quantite) as totalQty,
               SUM(it.totalLigne) as totalCA
        FROM invoice_items it
        JOIN invoices i ON it.invoice_id = i.id
        WHERE ${dateFilter}
        GROUP BY it.reference, it.nom
        ORDER BY totalQty DESC
        LIMIT 5
      `).all(...queryParams);

      // 10. Bons d'achat récents (Purchase orders)
      const recentPurchases = db.prepare(`
        SELECT p.*, s.nom as supplier_nom, s.telephone as supplier_telephone
        FROM purchase_invoices p
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        ORDER BY p.id DESC
        LIMIT 15
      `).all().map(p => ({
        ...p,
        _id: p.id,
        totalTTC: Number(p.totalTTC || 0),
        montantPaye: Number(p.montantPaye || 0),
        montantReste: Number(p.montantReste || 0),
        fournisseur: p.fournisseur || p.supplier_nom || 'Fournisseur'
      }));

      const responseData = {
        period,
        kpis: {
          todayCA: todayCA,
          todayResteDu: todayResteDu,
          todaySalesCount: todaySalesCount,
          periodCA,
          periodTotalFacture: Math.round(periodTotalFacture * 100) / 100,
          periodVersementsComptes: Math.round(periodVersementsComptes * 100) / 100,
          todayVersementsComptes,
          periodRetoursVente: Math.round(periodRetoursVente * 100) / 100,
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
        recentInvoices: invoices.slice(0, 15),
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
