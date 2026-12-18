import React, { useState, useEffect, useRef } from 'react';
import {
  History,
  Search,
  RefreshCw,
  ShoppingBag,
  Truck,
  Users,
  Building,
  RotateCcw,
  Wrench,
  Wallet,
  AlertOctagon,
  ArrowLeftRight,
  Layers,
  Trash2,
  Pencil,
  Eye,
  X
} from 'lucide-react';
import DateFilter from '../common/DateFilter';
import Modal from '../common/Modal';
import PaginationBar, { usePagination } from '../common/PaginationBar';
import { api } from '../../services/api';

const TYPE_OPTIONS = [
  { id: 'ALL', label: 'Toutes Opérations', icon: Layers, color: 'slate' },
  { id: 'VENTE', label: 'Ventes / Bons', icon: ShoppingBag, color: 'blue' },
  { id: 'ACHAT', label: 'Achats / Réceptions', icon: Truck, color: 'indigo' },
  { id: 'VERSEMENT_CLIENT', label: 'Versements Clients', icon: Users, color: 'emerald' },
  { id: 'VERSEMENT_FOURNISSEUR', label: 'Versements Fournisseurs', icon: Building, color: 'amber' },
  { id: 'RETOUR', label: 'Retours / Avoirs', icon: RotateCcw, color: 'rose' },
  { id: 'SAV', label: 'Réparations SAV', icon: Wrench, color: 'cyan' },
  { id: 'CAISSE', label: 'Caisse & Charges', icon: Wallet, color: 'purple' },
  { id: 'PERTE', label: 'Pertes & Casse', icon: AlertOctagon, color: 'red' },
  { id: 'STOCK', label: 'Mouvements Stock', icon: ArrowLeftRight, color: 'teal' },
  { id: 'MODIFICATION', label: 'Modifications', icon: Pencil, color: 'amber' },
  { id: 'SUPPRESSION', label: 'Suppressions', icon: Trash2, color: 'rose' }
];

const BADGE_STYLES = {
  VENTE: 'bg-blue-100 text-blue-700 border-blue-200',
  ACHAT: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  VERSEMENT_CLIENT: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  VERSEMENT_FOURNISSEUR: 'bg-amber-100 text-amber-800 border-amber-200',
  RETOUR: 'bg-rose-100 text-rose-700 border-rose-200',
  SAV: 'bg-cyan-100 text-cyan-700 border-cyan-200',
  CAISSE: 'bg-purple-100 text-purple-700 border-purple-200',
  PERTE: 'bg-red-100 text-red-700 border-red-200',
  STOCK: 'bg-teal-100 text-teal-700 border-teal-200',
  MODIFICATION: 'bg-amber-200 text-amber-900 border-amber-300',
  SUPPRESSION: 'bg-rose-200 text-rose-900 border-rose-300'
};

export default function OperationsHistoryView({ isActive = true }) {
  const [period, setPeriod] = useState('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [search, setSearch] = useState('');
  const [operations, setOperations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailOp, setDetailOp] = useState(null);
  const [detailExtra, setDetailExtra] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const opsPagination = usePagination(operations, 50);

  const handleOpenDetail = async (op) => {
    setDetailOp(op);
    setDetailExtra(null);
    setDetailLoading(true);
    try {
      if (op.type === 'VENTE' || (op.type === 'MODIFICATION' && op.reference && /^(BC|FAC|TCK|BL)/i.test(op.reference))) {
        const idOrRef = op.uid?.startsWith('VENTE-') ? op.uid.replace('VENTE-', '') : op.reference;
        const res = await api.invoice.getById(idOrRef);
        if (res && res.success && res.data) {
          setDetailExtra({ kind: 'INVOICE', data: res.data });
        }
      } else if (op.type === 'ACHAT' || (op.type === 'MODIFICATION' && op.typeLabel?.includes('ACHAT'))) {
        const res = await api.purchase.getAll({ search: op.reference, limit: 10 });
        if (res && res.success && Array.isArray(res.data)) {
          const match = res.data.find((p) => p.numeroFactureAchat === op.reference || `ACHAT-${p.id}` === op.uid) || res.data[0];
          if (match) setDetailExtra({ kind: 'PURCHASE', data: match });
        }
      } else if (op.type === 'SAV' && op.uid?.startsWith('SAV-')) {
        const res = await api.reparation.getById(op.uid.replace('SAV-', ''));
        if (res && res.success && res.data) {
          setDetailExtra({ kind: 'SAV', data: res.data });
        }
      }
    } catch (e) {
      console.warn('Erreur chargement détail opération:', e);
    } finally {
      setDetailLoading(false);
    }
  };

  const fetchHistory = async (override = null) => {
    try {
      setLoading(true);
      const params = override || { period, startDate, endDate, type: selectedType, search };
      const res = await api.history.getAll(params);
      if (res && res.success) {
        setOperations(res.data || []);
      }
    } catch (err) {
      console.error('Erreur chargement historique global:', err);
    } finally {
      setLoading(false);
    }
  };

  const isActiveRef = useRef(isActive);
  const needsRefreshRef = useRef(false);

  useEffect(() => {
    isActiveRef.current = isActive;
    if (isActive && needsRefreshRef.current) {
      needsRefreshRef.current = false;
      fetchHistory();
    }
  }, [isActive]);

  useEffect(() => {
    fetchHistory();
  }, [selectedType]);

  useEffect(() => {
    const handleRefresh = () => {
      if (isActiveRef.current) {
        fetchHistory();
      } else {
        needsRefreshRef.current = true;
      }
    };
    window.addEventListener('app:refresh-data', handleRefresh);
    return () => window.removeEventListener('app:refresh-data', handleRefresh);
  }, [period, startDate, endDate, selectedType, search]);

  const handleFilterChange = (newFilters) => {
    fetchHistory({ ...newFilters, type: selectedType, search });
  };

  const isAuditOp = (o) => selectedType === 'ALL' && (o.type === 'SUPPRESSION' || o.type === 'MODIFICATION');
  const totalMontant = operations.reduce((s, o) => (o.type === 'STOCK' || isAuditOp(o) ? s : s + Number(o.montant || 0)), 0);
  const totalVerse = operations.reduce((s, o) => (isAuditOp(o) ? s : s + Number(o.verse || 0)), 0);
  const totalReste = operations.reduce((s, o) => (o.type === 'STOCK' || isAuditOp(o) ? s : s + Number(o.reste || 0)), 0);

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600 text-white rounded-2xl shadow-sm">
            <History className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-800 tracking-tight">
              Historique Global des Opérations
            </h2>
            <p className="text-xs text-slate-500 font-semibold">
              Suivi unifié de chaque opération (Ventes, Achats, Versements, Retours, SAV, Caisse, Pertes & Stock)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <DateFilter
            period={period}
            setPeriod={setPeriod}
            startDate={startDate}
            setStartDate={setStartDate}
            endDate={endDate}
            setEndDate={setEndDate}
            onFilterChange={handleFilterChange}
          />
          <button
            type="button"
            onClick={() => fetchHistory()}
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer shadow-xs"
            title="Rafraîchir"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filtres Type & Recherche */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {TYPE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = selectedType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedType(opt.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="relative flex-1 min-w-[260px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') fetchHistory();
              }}
              placeholder="Rechercher par N° document, client, fournisseur, article, motif..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-blue-500"
            />
          </div>

          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">
              {operations.length} opération(s)
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200">
              Total : {totalMontant.toLocaleString('fr-DZ')} DA
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              Versé : {totalVerse.toLocaleString('fr-DZ')} DA
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
              Reste : {totalReste.toLocaleString('fr-DZ')} DA
            </span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 uppercase">
              <tr>
                <th className="px-4 py-3">Date & Heure</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Référence</th>
                <th className="px-4 py-3">Client / Tiers / Article</th>
                <th className="px-4 py-3">Détails / Motif</th>
                <th className="px-4 py-3 text-right">Montant / Qté</th>
                <th className="px-4 py-3 text-right">Versé</th>
                <th className="px-4 py-3 text-right">Reste</th>
                <th className="px-4 py-3 text-center">Détails</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {opsPagination.paginatedItems.length > 0 ? (
                opsPagination.paginatedItems.map((op) => {
                  const dateFormatted = op.dateOperation
                    ? new Date(op.dateOperation).toLocaleString('fr-DZ', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })
                    : '-';
                  const badgeStyle = BADGE_STYLES[op.type] || 'bg-slate-100 text-slate-700 border-slate-200';
                  return (
                    <tr key={op.uid} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-2.5 text-slate-500 font-mono whitespace-nowrap">{dateFormatted}</td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${badgeStyle}`}>
                          {op.typeLabel}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-800 whitespace-nowrap">{op.reference}</td>
                      <td className="px-4 py-2.5 font-bold text-slate-800">{op.tiers}</td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate" title={op.details}>{op.details}</td>
                      <td className="px-4 py-2.5 text-right font-black text-slate-800 whitespace-nowrap">
                        {op.type === 'STOCK'
                          ? `${op.montant > 0 ? '+' : ''}${op.montant}`
                          : `${Number(op.montant || 0).toLocaleString('fr-DZ')} DA`}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-600 whitespace-nowrap">
                        {op.verse > 0 ? `${Number(op.verse).toLocaleString('fr-DZ')} DA` : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-rose-600 whitespace-nowrap">
                        {op.type === 'STOCK'
                          ? `Stock: ${op.reste}`
                          : op.reste > 0
                          ? `${Number(op.reste).toLocaleString('fr-DZ')} DA`
                          : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(op)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold transition cursor-pointer"
                          title="Afficher le maximum de détails"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Détails</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="9" className="py-12 text-center text-slate-400">
                    {loading ? 'Chargement des opérations...' : 'Aucune opération trouvée pour cette période.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar {...opsPagination} onPageChange={opsPagination.setPage} />
      </div>

      {/* Modal Détails Max de l'Opération */}
      <Modal
        isOpen={Boolean(detailOp)}
        onClose={() => { setDetailOp(null); setDetailExtra(null); }}
        title={`Détails de l'opération : ${detailOp?.reference || ''}`}
        maxWidth="max-w-3xl"
      >
        {detailOp && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Type d'opération</p>
                <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${BADGE_STYLES[detailOp.type] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                  {detailOp.typeLabel}
                </span>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Référence</p>
                <p className="font-mono font-black text-slate-800 mt-1">{detailOp.reference || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Date & Heure</p>
                <p className="font-semibold text-slate-700 mt-1">
                  {detailOp.dateOperation ? new Date(detailOp.dateOperation).toLocaleString('fr-DZ') : '-'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Client / Tiers / Article</p>
                <p className="font-bold text-slate-800 mt-1">{detailOp.tiers || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Caisse</p>
                <p className="font-semibold text-slate-700 mt-1">{detailOp.caisse || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Identifiant interne</p>
                <p className="font-mono text-slate-500 mt-1">{detailOp.uid}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <p className="text-[10px] font-bold uppercase text-blue-600">{detailOp.type === 'STOCK' ? 'Variation Quantité' : 'Montant Total'}</p>
                <p className="text-base font-black text-blue-900 mt-0.5">
                  {detailOp.type === 'STOCK'
                    ? `${detailOp.montant > 0 ? '+' : ''}${detailOp.montant}`
                    : `${Number(detailOp.montant || 0).toLocaleString('fr-DZ')} DA`}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <p className="text-[10px] font-bold uppercase text-emerald-600">Montant Versé / Payé</p>
                <p className="text-base font-black text-emerald-900 mt-0.5">
                  {Number(detailOp.verse || 0).toLocaleString('fr-DZ')} DA
                </p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <p className="text-[10px] font-bold uppercase text-rose-600">{detailOp.type === 'STOCK' ? 'Stock Après' : 'Reste / Dette'}</p>
                <p className="text-base font-black text-rose-900 mt-0.5">
                  {detailOp.type === 'STOCK'
                    ? `${detailOp.reste}`
                    : `${Number(detailOp.reste || 0).toLocaleString('fr-DZ')} DA`}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Détails / Motif complet</p>
              <p className="text-slate-700 font-medium whitespace-pre-wrap break-words">{detailOp.details || 'Aucun détail complémentaire.'}</p>
            </div>

            {detailLoading && (
              <div className="text-center py-4 text-slate-400 font-semibold">Chargement des détails complets du document...</div>
            )}

            {detailExtra?.kind === 'INVOICE' && detailExtra.data && (
              <div className="space-y-3 border-t border-slate-200 pt-3">
                <div className="flex flex-wrap gap-3 text-[11px] bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                  <span><strong>Vendeur :</strong> {detailExtra.data.vendeur || 'Admin'}</span>
                  <span><strong>Mode :</strong> {detailExtra.data.modePaiement || 'ESPECES'}</span>
                  <span><strong>Statut :</strong> {detailExtra.data.statutPaiement || '-'}</span>
                  {Number(detailExtra.data.remise || 0) > 0 && <span><strong>Remise :</strong> {Number(detailExtra.data.remise).toLocaleString('fr-DZ')} DA</span>}
                  {detailExtra.data.notes && <span><strong>Notes :</strong> {detailExtra.data.notes}</span>}
                </div>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2">Article</th>
                        <th className="px-3 py-2 text-center">Qté</th>
                        <th className="px-3 py-2 text-right">P.U.</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(detailExtra.data.items || []).map((it, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-semibold text-slate-800">
                            {it.nom} <span className="text-[10px] text-slate-400 font-mono">({it.reference})</span>
                          </td>
                          <td className="px-3 py-2 text-center font-bold">{it.quantite} {it.unite || 'pcs'}</td>
                          <td className="px-3 py-2 text-right">{Number(it.prixUnitaire || 0).toLocaleString('fr-DZ')} DA</td>
                          <td className="px-3 py-2 text-right font-black text-slate-900">{Number(it.totalLigne || 0).toLocaleString('fr-DZ')} DA</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {detailExtra?.kind === 'PURCHASE' && detailExtra.data && (
              <div className="space-y-3 border-t border-slate-200 pt-3">
                <div className="flex flex-wrap gap-3 text-[11px] bg-indigo-50/50 p-3 rounded-xl border border-indigo-100">
                  <span><strong>Fournisseur :</strong> {detailExtra.data.fournisseur || '-'}</span>
                  <span><strong>Mode :</strong> {detailExtra.data.modePaiement || 'ESPECES'}</span>
                  <span><strong>Statut :</strong> {detailExtra.data.statutPaiement || '-'}</span>
                  {detailExtra.data.notes && <span><strong>Notes :</strong> {detailExtra.data.notes}</span>}
                </div>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2">Article</th>
                        <th className="px-3 py-2 text-center">Qté</th>
                        <th className="px-3 py-2 text-right">P. Achat</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(detailExtra.data.items || []).map((it, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-semibold text-slate-800">
                            {it.nom} <span className="text-[10px] text-slate-400 font-mono">({it.reference})</span>
                          </td>
                          <td className="px-3 py-2 text-center font-bold">{it.quantite} {it.unite || 'pcs'}</td>
                          <td className="px-3 py-2 text-right">{Number(it.prixAchatUnitaire || 0).toLocaleString('fr-DZ')} DA</td>
                          <td className="px-3 py-2 text-right font-black text-slate-900">{Number(it.totalLigne || 0).toLocaleString('fr-DZ')} DA</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {detailExtra?.kind === 'SAV' && detailExtra.data && (
              <div className="space-y-2 border-t border-slate-200 pt-3 bg-cyan-50/50 p-3 rounded-xl border border-cyan-100">
                <p><strong>Appareil :</strong> {detailExtra.data.appareil || '-'} {detailExtra.data.modele || ''}</p>
                <p><strong>Panne déclarée :</strong> {detailExtra.data.panne || '-'}</p>
                {detailExtra.data.constatTechnique && <p><strong>Constat technique :</strong> {detailExtra.data.constatTechnique}</p>}
                <p><strong>Statut :</strong> {detailExtra.data.statut || '-'} • <strong>Technicien :</strong> {detailExtra.data.reparateurNom || 'Non assigné'}</p>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => { setDetailOp(null); setDetailExtra(null); }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
