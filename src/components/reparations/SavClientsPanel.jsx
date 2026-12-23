import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Plus,
  Edit3,
  Trash2,
  History,
  DollarSign,
  X,
  Phone,
  MapPin,
  Wrench,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

const formatCurrency = (v) => `${Number(v || 0).toLocaleString('fr-DZ')} DA`;

export default function SavClientsPanel({ currentUser, caisses = [], onNotify, onSelectClient = null }) {
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Create / Edit modal
  const [editModal, setEditModal] = useState({ open: false, client: null });
  const [form, setForm] = useState({ nom: '', telephone: '', adresse: '', notes: '', soldeDette: 0 });

  // Payment modal
  const [payModal, setPayModal] = useState({ open: false, client: null });
  const [payForm, setPayForm] = useState({
    montant: '',
    modePaiement: 'ESPECES',
    caisse: currentUser?.caisse || 'Caisse 1 (Magasin)',
    motif: '',
  });

  // History modal
  const [historyModal, setHistoryModal] = useState({ open: false, data: null, loading: false });

  const loadClients = async () => {
    setLoading(true);
    try {
      const res = await api.reparation.getSavClients({ search });
      if (res.success) setClients(res.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, [search]);

  const openCreate = () => {
    setForm({ nom: '', telephone: '', adresse: '', notes: '', soldeDette: 0 });
    setEditModal({ open: true, client: null });
  };

  const openEdit = (c) => {
    setForm({
      nom: c.nom || '',
      telephone: c.telephone || '',
      adresse: c.adresse || '',
      notes: c.notes || '',
      soldeDette: Number(c.soldeDette || 0),
    });
    setEditModal({ open: true, client: c });
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    if (!form.nom.trim()) return;
    const res = editModal.client
      ? await api.reparation.updateSavClient({ id: editModal.client.id, ...form }, currentUser)
      : await api.reparation.createSavClient(form, currentUser);

    if (res.success) {
      setEditModal({ open: false, client: null });
      loadClients();
      if (onNotify) onNotify(editModal.client ? 'Client SAV modifié.' : 'Client SAV créé.');
    } else if (onNotify) {
      onNotify(res.error || 'Erreur lors de la sauvegarde', true);
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Supprimer le client SAV "${c.nom}" et son historique ?`)) return;
    const res = await api.reparation.deleteSavClient(c.id, currentUser);
    if (res.success) {
      loadClients();
      if (onNotify) onNotify('Client SAV supprimé.');
    }
  };

  const openPay = (c) => {
    setPayForm({
      montant: c.soldeDette > 0 ? String(c.soldeDette) : '',
      modePaiement: 'ESPECES',
      caisse: currentUser?.caisse || caisses[0]?.nom || 'Caisse 1 (Magasin)',
      motif: '',
    });
    setPayModal({ open: true, client: c });
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!payModal.client) return;
    const res = await api.reparation.addSavClientPayment(
      { savClientId: payModal.client.id, ...payForm },
      currentUser
    );
    if (res.success) {
      setPayModal({ open: false, client: null });
      loadClients();
      if (onNotify) onNotify('Versement client SAV enregistré.');
    } else if (onNotify) {
      onNotify(res.error || 'Erreur lors du versement', true);
    }
  };

  const openHistory = async (c) => {
    setHistoryModal({ open: true, data: null, loading: true });
    const res = await api.reparation.getSavClientHistory(c.id);
    if (res.success) {
      setHistoryModal({ open: true, data: res.data, loading: false });
    } else {
      setHistoryModal({ open: false, data: null, loading: false });
    }
  };

  const totalDettes = clients.reduce((s, c) => s + Number(c.soldeDette || 0), 0);

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900">
              Clients Réparation (SAV) — Base dédiée ({clients.length})
            </h3>
            <p className="text-xs text-slate-500">
              Indépendants des clients de vente POS • Total Soldes SAV :{' '}
              <span className="font-bold text-rose-600">{formatCurrency(totalDettes)}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher client SAV..."
              className="pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:outline-blue-500 w-56"
            />
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nouveau Client SAV</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Client SAV</th>
                <th className="px-4 py-3">Téléphone / Adresse</th>
                <th className="px-4 py-3 text-center">Réparations</th>
                <th className="px-4 py-3 text-right">Total Facturé</th>
                <th className="px-4 py-3 text-right">Solde / Dette</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    Chargement...
                  </td>
                </tr>
              ) : clients.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    Aucun client SAV enregistré. Ils sont créés automatiquement lors des réceptions ou via « Nouveau Client SAV ».
                  </td>
                </tr>
              ) : (
                clients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3 font-bold text-slate-900">{c.nom}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{c.telephone || '-'}</span>
                      </div>
                      {c.adresse && (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                          <MapPin className="w-3 h-3" />
                          <span>{c.adresse}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">
                        {c.nbReparations || 0}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">
                      {formatCurrency(c.totalFacture || 0)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`font-black ${
                          Number(c.soldeDette || 0) > 0 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {formatCurrency(c.soldeDette || 0)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {onSelectClient && (
                          <button
                            type="button"
                            onClick={() => onSelectClient(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition cursor-pointer"
                            title="Sélectionner ce client pour la réparation"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Choisir</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openHistory(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold transition cursor-pointer"
                          title="Historique réparations & opérations"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Historique</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openPay(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold transition cursor-pointer"
                          title="Enregistrer un versement"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          <span>Versement</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 transition cursor-pointer"
                          title="Modifier client / solde"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {editModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveClient}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">
                {editModal.client ? 'Modifier Client SAV' : 'Nouveau Client SAV'}
              </h3>
              <button
                type="button"
                onClick={() => setEditModal({ open: false, client: null })}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nom complet *</label>
                <input
                  type="text"
                  required
                  value={form.nom}
                  onChange={(e) => setForm({ ...form, nom: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Téléphone</label>
                <input
                  type="text"
                  value={form.telephone}
                  onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Adresse</label>
                <input
                  type="text"
                  value={form.adresse}
                  onChange={(e) => setForm({ ...form, adresse: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Solde / Dette SAV (DA)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.soldeDette}
                  onChange={(e) => setForm({ ...form, soldeDette: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-blue-500 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditModal({ open: false, client: null })}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Modal */}
      {payModal.open && payModal.client && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePayment}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">Versement Client SAV — {payModal.client.nom}</h3>
              <button
                type="button"
                onClick={() => setPayModal({ open: false, client: null })}
                className="text-emerald-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-600">Solde actuel :</span>
                <span className="font-black text-rose-600 text-sm">
                  {formatCurrency(payModal.client.soldeDette || 0)}
                </span>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Montant versé (DA) *</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={payForm.montant}
                  onChange={(e) => setPayForm({ ...payForm, montant: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-sm focus:outline-emerald-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mode</label>
                  <select
                    value={payForm.modePaiement}
                    onChange={(e) => setPayForm({ ...payForm, modePaiement: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="ESPECES">Espèces</option>
                    <option value="CARTE">Carte / CIB</option>
                    <option value="VIREMENT">Virement</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Caisse</label>
                  <select
                    value={payForm.caisse}
                    onChange={(e) => setPayForm({ ...payForm, caisse: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    {caisses.length > 0 ? (
                      caisses.map((cs) => (
                        <option key={cs.id || cs.nom} value={cs.nom}>
                          {cs.nom}
                        </option>
                      ))
                    ) : (
                      <option value="Caisse 1 (Magasin)">Caisse 1 (Magasin)</option>
                    )}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Motif / Note</label>
                <input
                  type="text"
                  value={payForm.motif}
                  onChange={(e) => setPayForm({ ...payForm, motif: e.target.value })}
                  placeholder="Règlement réparation..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayModal({ open: false, client: null })}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Valider le versement</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* History Modal */}
      {historyModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">
                  Historique & Opérations SAV — {historyModal.data?.client?.nom || '...'}
                </h3>
                {historyModal.data?.client && (
                  <p className="text-[11px] text-slate-300">
                    Tél : {historyModal.data.client.telephone || '-'} • Solde actuel :{' '}
                    <span className="font-black text-amber-300">
                      {formatCurrency(historyModal.data.client.soldeDette || 0)}
                    </span>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setHistoryModal({ open: false, data: null, loading: false })}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {historyModal.loading ? (
                <p className="text-center text-slate-400 py-8">Chargement de l’historique...</p>
              ) : (
                <>
                  {/* Réparations */}
                  <div>
                    <h4 className="font-black text-slate-800 mb-2 flex items-center gap-1.5">
                      <Wrench className="w-4 h-4 text-blue-600" />
                      <span>Réparations ({historyModal.data?.reparations?.length || 0})</span>
                    </h4>
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-bold border-b">
                          <tr>
                            <th className="px-3 py-2">N° OR</th>
                            <th className="px-3 py-2">Appareil</th>
                            <th className="px-3 py-2">Statut</th>
                            <th className="px-3 py-2 text-right">Total</th>
                            <th className="px-3 py-2 text-right">Payé</th>
                            <th className="px-3 py-2 text-right">Reste</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(historyModal.data?.reparations || []).map((r) => (
                            <tr key={r.id}>
                              <td className="px-3 py-2 font-mono font-bold text-slate-800">{r.numeroReparation}</td>
                              <td className="px-3 py-2">{r.marque} {r.modele}</td>
                              <td className="px-3 py-2">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-[10px]">
                                  {r.statut}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right font-semibold">{formatCurrency(r.totalTTC)}</td>
                              <td className="px-3 py-2 text-right text-emerald-600 font-semibold">{formatCurrency(r.montantPaye)}</td>
                              <td className="px-3 py-2 text-right text-rose-600 font-bold">{formatCurrency(r.montantReste)}</td>
                            </tr>
                          ))}
                          {(!historyModal.data?.reparations || historyModal.data.reparations.length === 0) && (
                            <tr>
                              <td colSpan={6} className="p-4 text-center text-slate-400">
                                Aucune réparation enregistrée.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Opérations / Mouvements de solde */}
                  <div>
                    <h4 className="font-black text-slate-800 mb-2 flex items-center gap-1.5">
                      <History className="w-4 h-4 text-indigo-600" />
                      <span>Journal des Opérations & Soldes ({historyModal.data?.movements?.length || 0})</span>
                    </h4>
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-bold border-b">
                          <tr>
                            <th className="px-3 py-2">Date</th>
                            <th className="px-3 py-2">Type</th>
                            <th className="px-3 py-2">Réf / Motif</th>
                            <th className="px-3 py-2 text-right">Montant</th>
                            <th className="px-3 py-2 text-right">Solde Avant → Après</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(historyModal.data?.movements || []).map((m) => (
                            <tr key={m.id}>
                              <td className="px-3 py-2 text-slate-500">{formatDateTime(m.created_at)}</td>
                              <td className="px-3 py-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    m.type === 'VERSEMENT'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : m.type === 'MODIFICATION'
                                      ? 'bg-amber-100 text-amber-700'
                                      : 'bg-blue-100 text-blue-700'
                                  }`}
                                >
                                  {m.type}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-slate-700">
                                <span className="font-mono font-bold mr-1.5">{m.referenceDocument}</span>
                                <span>{m.motif}</span>
                              </td>
                              <td className="px-3 py-2 text-right font-bold">{formatCurrency(m.montant)}</td>
                              <td className="px-3 py-2 text-right font-mono">
                                {formatCurrency(m.soldeAvant)} →{' '}
                                <span className="font-bold text-slate-900">{formatCurrency(m.soldeApres)}</span>
                              </td>
                            </tr>
                          ))}
                          {(!historyModal.data?.movements || historyModal.data.movements.length === 0) && (
                            <tr>
                              <td colSpan={5} className="p-4 text-center text-slate-400">
                                Aucune opération enregistrée.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SavClientsModal({ isOpen, onClose, currentUser, caisses = [], onNotify, onSelectClient }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-50 rounded-3xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-400" />
            <h3 className="font-black text-sm">
              Clients de Réparation (SAV) — Soldes, Dettes & Gestion
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">
          <SavClientsPanel
            currentUser={currentUser}
            caisses={caisses}
            onNotify={onNotify}
            onSelectClient={(client) => {
              if (onSelectClient) onSelectClient(client);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
