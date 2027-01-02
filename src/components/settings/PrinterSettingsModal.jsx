import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import { 
  Printer, 
  Tag, 
  Receipt, 
  CheckCircle2, 
  Save, 
  RefreshCw, 
  HelpCircle,
  Sliders,
  Sparkles,
  Store,
  Phone,
  MapPin,
  FileText,
  AlertTriangle,
  Upload,
  Image as ImageIcon,
  Trash2,
  Palette,
  Check,
  Briefcase,
  Wrench,
  Boxes,
  ShoppingBag,
  Layers,
  Lock,
  Unlock,
  ShieldCheck,
  MessageCircle,
  Clock,
  Maximize2
} from 'lucide-react';
import {
  getSavWhatsappSettings,
  saveSavWhatsappSettings,
  DEFAULT_SAV_WHATSAPP_SETTINGS
} from '../../utils/savWhatsappHelper';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  getTimeFormat,
  setTimeFormat as saveAppTimeFormat,
  getTimeOffsetMs,
  getAppNow,
  toDateTimeLocalValue,
  setAppDateTime,
  resetAppDateTime
} from '../../utils/formatters';
import { 
  getPrinterSettings, 
  savePrinterSettings, 
  autoDetectPrinters, 
  LABEL_FORMATS, 
  generateLabelHtml, 
  generateReceiptHtml, 
  printHtmlContent,
  formatCurrencyDz
} from '../../utils/printerHelper';

export default function PrinterSettingsModal({ isOpen, onClose }) {
  const {
    currentColorId,
    changeThemeColor,
    colorsList,
    sidebarDisplayMode,
    setSidebarDisplayMode,
    sidebarCategorized,
    setSidebarCategorized,
    appFontSize,
    setAppFontSize
  } = useTheme();
  const {
    isAuthLockEnabled,
    setAuthLock,
    showDirectAccessButton,
    setShowDirectAccessButton,
    isSectionPinEnabled,
    setSectionPinEnabled,
    sectionPinCode,
    setSectionPinCode,
    isPinSessionUnlocked,
    lockSectionPin,
    logout
  } = useAuth();
  const [pinDraft, setPinDraft] = useState(sectionPinCode || '1234');
  const [posSeparatePackSearch, setPosSeparatePackSearch] = useState(() => {
    try {
      return localStorage.getItem('commercepost_pos_separate_pack_search') !== 'false';
    } catch (e) {
      return true;
    }
  });
  const [savModuleEnabled, setSavModuleEnabled] = useState(() => {
    try {
      return localStorage.getItem('commercepost_enable_sav_module') !== 'false';
    } catch (e) {
      return true;
    }
  });
  const [savWaSettings, setSavWaSettings] = useState(() => getSavWhatsappSettings());
  const [timeFormat, setTimeFormatState] = useState(() => getTimeFormat());
  const [appDateTimeDraft, setAppDateTimeDraft] = useState(() => toDateTimeLocalValue(getAppNow()));
  const [hasCustomClock, setHasCustomClock] = useState(() => getTimeOffsetMs() !== 0);
  const [activeTab, setActiveTab] = useState('printers'); // 'printers' | 'repair_print' | 'activity' | 'appearance' | 'security'
  const [printers, setPrinters] = useState([]);
  const [loadingPrinters, setLoadingPrinters] = useState(false);
  const [settings, setSettings] = useState(getPrinterSettings());
  const [saveStatus, setSaveStatus] = useState(null);
  const [testStatus, setTestStatus] = useState(null);

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Veuillez sélectionner un fichier image valide (PNG, JPG, SVG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setSettings(prev => ({ ...prev, storeLogo: ev.target?.result || '' }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setSettings(prev => ({ ...prev, storeLogo: '' }));
  };

  const fetchPrinters = async () => {
    try {
      setLoadingPrinters(true);
      const res = await api.print.getPrinters();
      if (res && res.success && Array.isArray(res.data)) {
        setPrinters(res.data);
        // Détecter automatiquement si pas encore de choix
        const detected = autoDetectPrinters(res.data);
        setSettings(prev => ({
          ...prev,
          labelPrinter: prev.labelPrinter || detected.detectedXprinter || '',
          receiptPrinter: prev.receiptPrinter || detected.detectedSprt || ''
        }));
      }
    } catch (e) {
      console.error('Erreur getPrinters:', e);
    } finally {
      setLoadingPrinters(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSettings(getPrinterSettings());
      fetchPrinters();
    }
  }, [isOpen]);

  const handleSave = () => {
    savePrinterSettings(settings);
    setSaveStatus('Paramètres d’impression enregistrés avec succès !');
    setTimeout(() => setSaveStatus(null), 3000);
  };

  const handleTestLabelXprinter = async () => {
    setTestStatus('Impression étiquette test en cours sur Xprinter 350B...');
    const testProduct = {
      reference: '0086',
      codeBarre: '0086',
      nom: 'CHOP SINARCO LUX',
      categorie: 'Ménage',
      prixVente: 250,
      barcodeImage: ''
    };

    const fmt = LABEL_FORMATS[settings.labelFormat] || LABEL_FORMATS['30x30'];
    const w = settings.labelWidth || fmt.width || 30;
    const h = settings.labelHeight || fmt.height || 30;

    const html = generateLabelHtml({
      product: testProduct,
      quantity: 1,
      format: settings.labelFormat || '30x30',
      settings,
      rotation: settings.labelRotation || 0,
      customWidth: w,
      customHeight: h
    });

    const res = await printHtmlContent(html, {
      printerName: settings.labelPrinter,
      pageSize: { width: w * 1000, height: h * 1000 },
      landscape: settings.labelOrientation === 'landscape',
      silent: settings.silentPrint
    });

    if (res.success) {
      setTestStatus('✅ Étiquette test envoyée avec succès à la Xprinter 350B !');
    } else {
      setTestStatus(`❌ Erreur d'impression : ${res.error || 'Vérifiez la connexion de l’imprimante'}`);
    }
    setTimeout(() => setTestStatus(null), 4000);
  };

  const handleTestReceiptSprt = async () => {
    setTestStatus('Impression Ticket / Bon de Commande test en cours sur SPRT 80...');
    const testInvoice = {
      numeroFacture: '036009',
      typeDocument: 'BON_COMMANDE',
      caisse: 'Caisse 1 (Comptoir)',
      caissier: 'ILYES',
      client: { nom: 'R MOHAMED YESREF', telephone: '0550245000', soldeDette: 0 },
      items: [
        { nom: 'LCD SAM A13/M13/F13 BLINDE', reference: 'LCD-A13-BLINDE', quantite: 1, prixUnitaire: 2000, totalLigne: 2000 }
      ],
      totalHT: 2000,
      remise: 0,
      totalTTC: 2000,
      montantPaye: 2000,
      montantReste: 0
    };

    const html = generateReceiptHtml({
      invoice: testInvoice,
      docType: 'BON_COMMANDE',
      settings,
      rotation: settings.receiptRotation || 0,
      marginLeft: settings.receiptMarginLeft !== undefined ? settings.receiptMarginLeft : 0,
      contentWidth: settings.receiptContentWidth || 80
    });

    const res = await printHtmlContent(html, {
      printerName: settings.receiptPrinter,
      pageSize: { width: (settings.receiptPaperWidth === '58mm' ? 58 : 80) * 1000, height: 297000 },
      landscape: settings.receiptOrientation === 'landscape',
      silent: settings.silentPrint !== undefined ? settings.silentPrint : true,
      margins: { marginType: 'none' }
    });

    if (res.success) {
      setTestStatus('✅ Bon de Commande test envoyé avec succès à la SPRT 80 !');
    } else {
      setTestStatus(`❌ Erreur d'impression : ${res.error || 'Vérifiez la connexion de la SPRT 80'}`);
    }
    setTimeout(() => setTestStatus(null), 4000);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Paramètres de l'Application & Matériel"
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6 text-slate-800">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('printers')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'printers'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Printer className="w-4 h-4" />
            <span>Matériel & Caisse</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('repair_print')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'repair_print'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>Impression SAV & Réparation</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'activity'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>Activité & Métier</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('appearance')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'appearance'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>Couleurs & Thème</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'security'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Sécurité & Verrouillage</span>
          </button>
        </div>

        {/* Global Save Notification Toast */}
        {saveStatus && (
          <div className="p-3 bg-emerald-600 text-white shadow-lg shadow-emerald-500/20 rounded-xl text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top duration-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-white" />
              <span>{saveStatus}</span>
            </div>
            <button
              type="button"
              onClick={() => setSaveStatus(null)}
              className="text-emerald-100 hover:text-white text-xs font-black px-1.5 py-0.5 rounded cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Tab : Impression SAV & Réparation (Tous attributs, titres et textes configurables) */}
        {activeTab === 'repair_print' && (
          <div className="space-y-5 animate-in fade-in duration-150">
            {/* Header info */}
            <div className="bg-blue-50/70 border border-blue-200 p-4 rounded-2xl flex items-start gap-3">
              <div className="p-2 bg-blue-600 text-white rounded-xl shrink-0 mt-0.5">
                <Wrench className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <h4 className="font-black text-slate-900 text-sm">
                  Personnalisation Complète des Impressions SAV & Atelier
                </h4>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  Tous les documents de réparation (Bon de Réception, Devis Estimatif, Bon de Restitution/Livraison et Fiche Atelier) sont 100% configurables ici. Modifiez les titres, cochez les éléments à afficher ou masquer, et adaptez vos mentions légales de garantie.
                </p>
              </div>
            </div>

            {/* SECTION 1 : TITRES PERSONNALISABLES DES DOCUMENTS */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Titres Personnalisables des Documents SAV
                  </h3>
                  <p className="text-xs text-slate-500">
                    Modifiez le grand titre imprimé en tête de chaque type de document de réparation.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Titre Bon de Réception (Prise en charge) :
                  </label>
                  <input
                    type="text"
                    value={settings.repairReceptionTitle ?? '★ BON DE RÉCEPTION SAV ★'}
                    onChange={(e) => {
                      const updated = { ...settings, repairReceptionTitle: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: ★ BON DE RÉCEPTION SAV ★"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Imprimé lors du dépôt de l'appareil par le client.</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Titre Devis Estimatif :
                  </label>
                  <input
                    type="text"
                    value={settings.repairEstimateTitle ?? '★ DEVIS ESTIMATIF RÉPARATION ★'}
                    onChange={(e) => {
                      const updated = { ...settings, repairEstimateTitle: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: ★ DEVIS ESTIMATIF RÉPARATION ★"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Imprimé avant réparation pour validation du coût.</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Titre Bon de Restitution & Livraison :
                  </label>
                  <input
                    type="text"
                    value={settings.repairDeliveryTitle ?? '★ BON DE LIVRAISON & RESTITUTION SAV ★'}
                    onChange={(e) => {
                      const updated = { ...settings, repairDeliveryTitle: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: ★ BON DE LIVRAISON & RESTITUTION SAV ★"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Facture / Bon remis lors du retrait de l'appareil.</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Titre Fiche d'Atelier (Interne A4) :
                  </label>
                  <input
                    type="text"
                    value={settings.repairWorkshopTitle ?? 'FICHE TECHNIQUE ATELIER'}
                    onChange={(e) => {
                      const updated = { ...settings, repairWorkshopTitle: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: FICHE TECHNIQUE ATELIER"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Fiche de suivi interne pour le technicien.</p>
                </div>
              </div>
            </div>

            {/* SECTION 2 : VISIBILITÉ DES BLOCS & ÉLÉMENTS SUR LES TICKETS */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Attributs & Blocs à Imprimer (Afficher / Masquer)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cochez ou décochez les données à inclure sur les tickets thermiques de réparation.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  { key: 'repairShowLogo', label: 'Logo du Magasin / Atelier', desc: 'Affiche le logo en tête de ticket' },
                  { key: 'repairShowStoreHeader', label: 'Coordonnées du Magasin', desc: 'Nom, adresse, ville et téléphones' },
                  { key: 'repairShowBarcode', label: 'Code-Barres Scannable', desc: 'Code scannable pour recherche directe' },
                  { key: 'repairShowTechnician', label: 'Nom du Technicien SAV', desc: 'Réparateur affecté au dossier' },
                  { key: 'repairShowDeviceType', label: 'Détails Appareil & IMEI', desc: 'Marque, modèle et numéro de série' },
                  { key: 'repairShowIssue', label: 'Panne Déclarée & Diagnostic', desc: 'Constat initial de la panne' },
                  { key: 'repairShowCodePattern', label: 'Code PIN & Schéma de Sécurité', desc: 'Code de déverrouillage de l’appareil' },
                  { key: 'repairShowPartsTable', label: 'Tableau des Pièces Détachées', desc: 'Détail des pièces posées et MO' },
                  { key: 'repairShowEstimate', label: 'Devis Estimatif Approximatif', desc: 'Estimation initiale sur le bon d’entrée' },
                  { key: 'repairShowAcompte', label: 'Acompte & Versement Réglé', desc: 'Montant versé d’avance par le client' },
                  { key: 'repairShowSoldeDette', label: 'Reste à Payer (Dette/Crédit)', desc: 'Solde restant dû après versement' },
                  { key: 'repairShowSignatures', label: 'Cadres de Signatures', desc: 'Signature Client et Cachet Atelier' },
                  { key: 'repairShowWarranty', label: 'Bloc de Garantie SAV', desc: 'Mention de garantie sur pièces et main d’œuvre' },
                  { key: 'repairShowConditions', label: 'Conditions & Avertissements', desc: 'Délais de garde et validité du devis' }
                ].map((item) => {
                  const isChecked = settings[item.key] !== false;
                  return (
                    <label
                      key={item.key}
                      className={`flex items-start gap-3 p-3 rounded-xl border transition cursor-pointer select-none ${
                        isChecked 
                          ? 'bg-blue-50/50 border-blue-200' 
                          : 'bg-slate-50 border-slate-200 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          const updated = { ...settings, [item.key]: e.target.checked };
                          setSettings(updated);
                          savePrinterSettings(updated);
                        }}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 mt-0.5 shrink-0"
                      />
                      <div className="flex-1">
                        <span className="font-bold text-slate-900 block leading-tight">{item.label}</span>
                        <span className="text-[11px] text-slate-500 block mt-0.5">{item.desc}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* SECTION 3 : TEXTES LÉGAUX, CLAUSES & CONDITIONS MODIFIABLES */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Mentions Légales, Garantie & Conditions Modifiables
                  </h3>
                  <p className="text-xs text-slate-500">
                    Modifiez librement les textes imprimés au bas de vos tickets de réparation.
                  </p>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Texte de Garantie SAV (Bon de Restitution / Livraison) :
                  </label>
                  <textarea
                    rows={2}
                    value={settings.repairWarrantyText ?? 'Garantie de 30 jours sur les pièces remplacées. Appareil testé et remis en parfait état de marche.'}
                    onChange={(e) => {
                      const updated = { ...settings, repairWarrantyText: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: Garantie de 30 jours sur les pièces remplacées. Appareil testé et remis en parfait état de marche."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 focus:bg-white focus:outline-blue-500 leading-relaxed"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Imprimé en bas du Bon de Restitution lors de la remise de l'appareil au client.</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Conditions et Validité du Devis Estimatif :
                  </label>
                  <textarea
                    rows={2}
                    value={settings.repairEstimateText ?? "Ce devis est valable 15 jours. L'accord du client est obligatoire avant intervention."}
                    onChange={(e) => {
                      const updated = { ...settings, repairEstimateText: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: Ce devis est valable 15 jours. L'accord du client est obligatoire avant intervention."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 focus:bg-white focus:outline-blue-500 leading-relaxed"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Imprimé en bas du Devis Estimatif pour clarifier la durée de validité des tarifs.</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Clauses & Avertissements du Bon de Réception (Entrée Atelier) :
                  </label>
                  <textarea
                    rows={2}
                    value={settings.repairReceptionNotes ?? "Veuillez présenter ce bon pour la restitution. Tout appareil non réclamé après 30 jours ne sera plus sous la responsabilité de l'atelier."}
                    onChange={(e) => {
                      const updated = { ...settings, repairReceptionNotes: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: Veuillez présenter ce bon pour la restitution. Tout appareil non réclamé après 30 jours ne sera plus sous la responsabilité de l'atelier."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 focus:bg-white focus:outline-blue-500 leading-relaxed"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Imprimé en bas du Bon de Prise en charge remis au client lors du dépôt.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3 : Activité, Métier, Formulaire Produit & SAV */}
        {activeTab === 'activity' && (
          <div className="space-y-5 animate-in fade-in duration-150">
            {/* Status notification */}
            {saveStatus && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{saveStatus}</span>
              </div>
            )}

            {/* SECTION 1: NOM DU MAGASIN SUR LES ÉTIQUETTES & TICKETS */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Nom de l'Établissement sur les Étiquettes & Tickets
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ce nom s'imprime en en-tête de toutes vos étiquettes code-barres et de vos tickets de caisse. Le code-barres reste intact.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nom du Magasin / Enseigne :
                  </label>
                  <input
                    type="text"
                    value={settings.storeName || ''}
                    onChange={(e) => {
                      const updated = { ...settings, storeName: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: NOUNOU TELECOM ou IYAD MENAGE"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Synchronisé en temps réel sur toutes vos étiquettes code-barres et bons de commande / tickets.
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Sous-titre / Spécialité :
                  </label>
                  <input
                    type="text"
                    value={settings.storeSubtitle || ''}
                    onChange={(e) => {
                      const updated = { ...settings, storeSubtitle: e.target.value };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    placeholder="Ex: VENTE PIECE MOBILE & RÉPARATION"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 2: TYPE D'ACTIVITÉ COMMERCIALE (FORMULAIRE PRODUIT ADAPTATIF) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Secteur d'Activité Commerciale (Formulaire Produit Adaptatif)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Le formulaire de création de produit s'adaptera automatiquement à l'activité sélectionnée ci-dessous.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'pieces_detachees',
                    icon: Wrench,
                    title: 'Pièces Détachées, Smartphones & IT',
                    badge: 'Recommandé Atelier',
                    desc: 'Optimisé pour Référence constructeur, Marque, Modèle, Compatibilité. Masque les tailles vestimentaires.'
                  },
                  {
                    id: 'vetements',
                    icon: ShoppingBag,
                    title: 'Vêtements, Chaussures & Mode',
                    badge: 'Prêt-à-porter',
                    desc: 'Affiche Tailles (S, M, L, XL...), Pointures (36, 37, 38...), Nuancier de Couleurs, et Genre (Homme/Femme/Enfant).'
                  },
                  {
                    id: 'alimentation',
                    icon: Boxes,
                    title: 'Alimentation Générale & Supérette',
                    badge: 'Épicerie / Agro',
                    desc: 'Priorité aux unités (kg, g, litre, carton, paquet), dates limites (DLC / DLUO) et conditionnement.'
                  },
                  {
                    id: 'general',
                    icon: Layers,
                    title: 'Commerce Standard / Quincaillerie',
                    badge: 'Polyvalent',
                    desc: 'Formulaire standard polyvalent adapté à la vente au détail sans champs spécifiques.'
                  }
                ].map((act) => {
                  const isSelected = (settings.activityType || 'pieces_detachees') === act.id;
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setSettings({ ...settings, activityType: act.id })}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2.5 ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/50 shadow-sm ring-2 ring-indigo-500/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className={`p-2 rounded-xl ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${
                          isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {act.badge}
                        </span>
                      </div>
                      <div>
                        <div className="font-black text-xs text-slate-900 flex items-center gap-1.5">
                          <span>{act.title}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 stroke-[3]" />}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          {act.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* OPTION PRIX DE SÉRIE */}
              <div className="pt-3 border-t border-slate-100">
                <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100/80 transition cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.enableSeriePricing !== false}
                    onChange={(e) => setSettings({ ...settings, enableSeriePricing: e.target.checked })}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 mt-0.5"
                  />
                  <div>
                    <span className="font-bold text-xs text-slate-900 block">
                      Activer la gestion du Prix de Série & Colis (Vente en lot)
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      Affiche dans la fiche produit les champs "Prix de la Série" et "Nombre de pièces par série" pour le calcul automatique du tarif de lot.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* SECTION 3: MODE DU SERVICE DE RÉPARATION (WORKFLOW SAV) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Mode d'Organisation du Service Réparation (SAV)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Choisissez la disposition de travail pour la gestion des réparations et de l'atelier.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Option Dinateck Pro */}
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, repairWorkflowMode: 'dinateck' })}
                  className={`p-4 rounded-2xl border-2 text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3 ${
                    (settings.repairWorkflowMode || 'dinateck') === 'dinateck'
                      ? 'border-blue-600 bg-blue-50/60 shadow-sm ring-2 ring-blue-500/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-blue-600 text-white uppercase">
                      ⭐ Mode Dinateck Pro (Photos Atelier)
                    </span>
                    {(settings.repairWorkflowMode || 'dinateck') === 'dinateck' && (
                      <Check className="w-4 h-4 text-blue-600 stroke-[3]" />
                    )}
                  </div>
                  <div>
                    <h4 className="font-black text-xs text-slate-900">Interface Dinateck Complète</h4>
                    <ul className="text-[11px] text-slate-600 space-y-1 mt-1.5 list-disc pl-4">
                      <li>Stepper 5 étapes (Reçu, Diagnostic, Réparation, Terminé, Livré)</li>
                      <li>5 Onglets : Informations, Travaux (MO + Pièces stock), Financier, Documents, Historique</li>
                      <li><strong>Données modifiables à tout moment et à toutes les étapes</strong></li>
                      <li>Impression directe Bon de réception, Fiche réparation, Devis, Facture</li>
                    </ul>
                  </div>
                </button>

                {/* Option Standard */}
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, repairWorkflowMode: 'standard' })}
                  className={`p-4 rounded-2xl border-2 text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3 ${
                    settings.repairWorkflowMode === 'standard'
                      ? 'border-blue-600 bg-blue-50/60 shadow-sm ring-2 ring-blue-500/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-slate-200 text-slate-700 uppercase">
                      Mode Standard (3 Sections)
                    </span>
                    {settings.repairWorkflowMode === 'standard' && (
                      <Check className="w-4 h-4 text-blue-600 stroke-[3]" />
                    )}
                  </div>
                  <div>
                    <h4 className="font-black text-xs text-slate-900">Workflow Standard Simplifié</h4>
                    <ul className="text-[11px] text-slate-600 space-y-1 mt-1.5 list-disc pl-4">
                      <li>Séparation en 3 écrans : Réception, Atelier en cours, Livraison & Caisse</li>
                      <li>Gestion rapide au comptoir</li>
                    </ul>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2 : Personnalisation des Couleurs de l'Application */}
        {activeTab === 'appearance' && (
          <div className="space-y-5 animate-in fade-in duration-150">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Palette de Couleurs & Thème Visuel
                  </h3>
                  <p className="text-xs text-slate-500">
                    Choisissez la couleur principale pour personnaliser les boutons, l'en-tête, les badges et l'interface de CommercePost.
                  </p>
                </div>
              </div>

              {/* Grille de sélection des thèmes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2">
                {colorsList.map((color) => {
                  const isSelected = currentColorId === color.id;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      onClick={() => changeThemeColor(color.id)}
                      className={`relative p-3.5 rounded-2xl border-2 text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3 group ${
                        isSelected 
                          ? 'border-slate-900 bg-slate-50/80 shadow-md scale-102 ring-2 ring-blue-500/20' 
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                      }`}
                    >
                      {/* Pastille de prévisualisation */}
                      <div className="flex items-center justify-between">
                        <div 
                          className="w-8 h-8 rounded-xl shadow-xs flex items-center justify-center text-white"
                          style={{ backgroundColor: color.primary }}
                        >
                          {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
                        </div>
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-slate-900 text-white uppercase tracking-wider">
                            Actif
                          </span>
                        )}
                      </div>

                      {/* Nom et détails */}
                      <div>
                        <div className="font-black text-xs text-slate-900">{color.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: color.primary }} />
                          {color.primary}
                        </div>
                      </div>

                      {/* Barre d'échantillons de dégradé */}
                      <div className="w-full h-1.5 rounded-full bg-gradient-to-r" style={{
                        background: `linear-gradient(to right, ${color.primary}, ${color.primaryHover})`
                      }} />
                    </button>
                  );
                })}
              </div>

              {/* Aperçu interactif immédiat */}
              <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full animate-ping" style={{ backgroundColor: 'var(--color-primary)' }} />
                  <span className="text-xs font-bold text-slate-700">
                    Aperçu de la couleur active appliquée sur le logiciel en direct
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    Badge dynamique
                  </span>
                  <button
                    type="button"
                    className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 shadow-xs"
                  >
                    Bouton Action
                  </button>
                </div>
              </div>
            </div>

            {/* Mode d'affichage du menu latéral, Sous-catégories & Taille de police */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-5">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Affichage du Menu, Sous-Catégories &amp; Taille de Police
                  </h3>
                  <p className="text-xs text-slate-500">
                    Choisissez entre le menu standard ou grandes icônes, regroupez par catégories et ajustez la taille du texte.
                  </p>
                </div>
              </div>

              {/* 1. Style d'affichage : Standard vs Grandes Icônes */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Style d&apos;affichage du menu latéral :
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSidebarDisplayMode('standard')}
                    className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3 ${
                      sidebarDisplayMode === 'standard'
                        ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${sidebarDisplayMode === 'standard' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      <Sliders className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Affichage Standard</div>
                      <div className="text-[11px] text-slate-500">Liste verticale classique avec icône compacte</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSidebarDisplayMode('large_icons')}
                    className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3 ${
                      sidebarDisplayMode === 'large_icons'
                        ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${sidebarDisplayMode === 'large_icons' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      <Maximize2 className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Grandes Icônes (Tuiles)</div>
                      <div className="text-[11px] text-slate-500">Grille 2 colonnes avec grandes icônes centrées</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 2. Option Sous-Catégories */}
              <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-slate-200 bg-slate-50">
                <div>
                  <div className="text-xs font-black text-slate-900">
                    Regrouper le menu par Sous-Catégories
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Classe chaque module dans sa catégorie (Ventes &amp; Caisse, Atelier &amp; SAV, Stock &amp; Achats, Finances &amp; Clients, Administration).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarCategorized(!sidebarCategorized)}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer shrink-0 ${
                    sidebarCategorized
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                      : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                  }`}
                >
                  {sidebarCategorized ? '✓ Activé' : 'Désactivé'}
                </button>
              </div>

              {/* 3. Taille de la police (Font Size) */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-black text-slate-900">
                      Taille de la police (Font Size)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Ajuste la taille globale du texte dans toute l&apos;application
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-blue-600 text-white text-xs font-black">
                    {appFontSize} px
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold text-slate-500">11px</span>
                  <input
                    type="range"
                    min="11"
                    max="20"
                    step="1"
                    value={appFontSize}
                    onChange={(e) => setAppFontSize(Number(e.target.value))}
                    className="flex-1 accent-blue-600 cursor-pointer"
                  />
                  <span className="text-[11px] font-bold text-slate-500">20px</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'Petit (12px)', size: 12 },
                    { label: 'Standard (14px)', size: 14 },
                    { label: 'Grand (16px)', size: 16 },
                    { label: 'Très Grand (18px)', size: 18 }
                  ].map((preset) => (
                    <button
                      key={preset.size}
                      type="button"
                      onClick={() => setAppFontSize(preset.size)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        appFontSize === preset.size
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 1 : Matériel d'impression & Coordonnées du Magasin */}
        {activeTab === 'printers' && (
          <div className="space-y-6 animate-in fade-in duration-150">
        {/* Status notification */}
        {saveStatus && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{saveStatus}</span>
          </div>
        )}

        {testStatus && (
          <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in ${
            testStatus.startsWith('✅') ? 'bg-blue-50 border border-blue-200 text-blue-800' : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}>
            <Printer className="w-4 h-4" />
            <span>{testStatus}</span>
          </div>
        )}

        {/* MODE SPÉCIAL D'IMPRESSION (SANS LOGO & MODÈLES PRO) */}
        <div className={`p-5 rounded-2xl border-2 transition shadow-xs space-y-4 ${
          settings.specialPrintMode
            ? 'bg-gradient-to-br from-indigo-50 via-white to-blue-50 border-indigo-400'
            : 'bg-white border-slate-200'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${settings.specialPrintMode ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600'}`}>
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                  <span>Mode Spécial d&apos;Impression</span>
                  {settings.specialPrintMode && (
                    <span className="px-2 py-0.5 bg-indigo-600 text-white text-[10px] font-black rounded-full">
                      ACTIVÉ AUTO
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500">
                  Configure automatiquement : Sans logo, sans en-tête magasin sur étiquettes, impression directe et modèles compacts Pro (Produits &amp; SAV Tableau).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !settings.specialPrintMode;
                const tpl = settings.specialLabelTemplate || '40x20_AVEC_PRIX';
                const fmt = tpl.startsWith('45x35') ? '45x35' : '40x20';
                const dim = fmt === '45x35' ? { labelWidth: 45, labelHeight: 35 } : { labelWidth: 40, labelHeight: 20 };
                const updated = next
                  ? {
                      ...settings,
                      specialPrintMode: true,
                      specialLabelTemplate: tpl,
                      showReceiptLogo: false,
                      repairShowLogo: false,
                      labelShowStore: false,
                      silentPrint: true,
                      labelFormat: fmt,
                      ...dim
                    }
                  : {
                      ...settings,
                      specialPrintMode: false
                    };
                setSettings(updated);
                savePrinterSettings(updated);
                setSaveStatus(next ? 'Mode Spécial d’Impression activé (paramètres appliqués automatiquement) !' : 'Mode Spécial d’Impression désactivé.');
                setTimeout(() => setSaveStatus(null), 3000);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer shrink-0 ${
                settings.specialPrintMode
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-500/20'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              {settings.specialPrintMode ? '✓ Mode Spécial Actif' : 'Activer Mode Spécial'}
            </button>
          </div>

          {settings.specialPrintMode && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800">✓ Sans Logo (Tickets &amp; SAV)</span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800">✓ Sans En-tête Magasin (Étiquettes)</span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800">✓ Impression Directe Silencieuse</span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800">✓ Modèle SAV Tableau Encadré</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Format / Modèle d&apos;étiquette produit :
                  </label>
                  <select
                    value={settings.specialLabelTemplate || '40x20_AVEC_PRIX'}
                    onChange={(e) => {
                      const tpl = e.target.value;
                      const fmt = tpl.startsWith('45x35') ? '45x35' : '40x20';
                      const dim = fmt === '45x35' ? { labelWidth: 45, labelHeight: 35 } : { labelWidth: 40, labelHeight: 20 };
                      const updated = {
                        ...settings,
                        specialLabelTemplate: tpl,
                        labelFormat: fmt,
                        ...dim
                      };
                      setSettings(updated);
                      savePrinterSettings(updated);
                    }}
                    className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-indigo-500 cursor-pointer"
                  >
                    <option value="40x20_SANS_PRIX">ET 40x20 — Sans Prix (Nom + Code-barres)</option>
                    <option value="40x20_AVEC_PRIX">ET 40x20 — Avec Prix (Nom + Code-barres + Prix)</option>
                    <option value="45x35_SANS_PRIX">ET 45x35 — Sans Prix (Nom + Code-barres)</option>
                    <option value="45x35_AVEC_PRIX">ET 45x35 — Avec Prix (Nom + Code-barres + Prix)</option>
                  </select>
                </div>

                {/* Aperçu en direct des deux modèles spéciaux (Produit + SAV) */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-white border border-slate-300 rounded-lg p-2 text-center shadow-2xs">
                    <div className="text-[9px] font-black text-slate-400 uppercase mb-1">Aperçu Produit</div>
                    <div className="border border-slate-800 p-1.5 bg-white text-black">
                      <div className="text-[9px] font-black uppercase truncate">AFFICHEUR REDMI 9</div>
                      <div className="my-1 h-4 bg-slate-900/85 mx-2 rounded-2xs" style={{ backgroundImage: 'repeating-linear-gradient(90deg, #000 0px, #000 2px, #fff 2px, #fff 4px)' }} />
                      <div className="text-[8px] font-mono">1000000000016</div>
                      {!(settings.specialLabelTemplate || '40x20_AVEC_PRIX').includes('SANS_PRIX') && (
                        <div className="text-[10px] font-black mt-0.5">Prix : {formatCurrencyDz(4000, settings.receiptDecimals)} DA</div>
                      )}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-300 rounded-lg p-2 text-center shadow-2xs">
                    <div className="text-[9px] font-black text-slate-400 uppercase mb-1">Aperçu SAV Réception</div>
                    <table className="w-full border-collapse border border-slate-900 text-black text-[7.5px]">
                      <tbody>
                        <tr>
                          <td colSpan={2} className="border border-slate-900 font-black py-0.5">TELEPHONE SAMSUNG A15</td>
                        </tr>
                        <tr>
                          <td className="border border-slate-900 font-bold px-1 py-1 w-2/5">AFFICHEUR</td>
                          <td className="border border-slate-900 px-1 py-1">
                            <div className="h-3 mx-1" style={{ backgroundImage: 'repeating-linear-gradient(90deg, #000 0px, #000 1.5px, #fff 1.5px, #fff 3px)' }} />
                            <div className="text-[6.5px] font-bold">REP-0001</div>
                          </td>
                        </tr>
                        <tr>
                          <td colSpan={2} className="border border-slate-900 py-0.5 leading-tight">
                            <div className="font-black">MOUADH</div>
                            <div>0550245000 Réception N° 0001</div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 1: XPRINTER XP-350B (ÉTIQUETTES CODE-BARRES) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                  <span>Imprimante Étiquettes Code-Barres</span>
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-black rounded-md">
                    Xprinter XP-350B
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  Impression thermique directe 203 DPI pour rouleaux d'étiquettes adhésives
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTestLabelXprinter}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Tester Étiquette</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Imprimante sélectionnée */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Périphérique Windows (Xprinter) :
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={settings.labelPrinter}
                  onChange={(e) => setSettings({ ...settings, labelPrinter: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-blue-500"
                >
                  <option value="">-- Sélectionner l'imprimante Xprinter --</option>
                  {printers.map((p, idx) => (
                    <option key={idx} value={p.name}>
                      {p.name} {p.isDefault ? '(Par défaut Windows)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={fetchPrinters}
                  disabled={loadingPrinters}
                  className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition cursor-pointer"
                  title="Actualiser les imprimantes"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingPrinters ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Format d'étiquette */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Format de l'étiquette :
              </label>
              <select
                value={settings.labelFormat}
                onChange={(e) => {
                  const newFmt = e.target.value;
                  const targetFmt = LABEL_FORMATS[newFmt];
                  setSettings({ 
                    ...settings, 
                    labelFormat: newFmt,
                    labelWidth: targetFmt?.width || settings.labelWidth || 30,
                    labelHeight: targetFmt?.height || settings.labelHeight || 30,
                    labelRotation: targetFmt?.rotation !== undefined ? targetFmt.rotation : settings.labelRotation
                  });
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-blue-500"
              >
                {Object.entries(LABEL_FORMATS).map(([key, fmt]) => (
                  <option key={key} value={key}>
                    {fmt.label}
                  </option>
                ))}
              </select>

              {/* Dimensions personnalisées en mm */}
              <div className="flex items-center gap-2 mt-2">
                <div className="flex items-center gap-1 flex-1">
                  <span className="text-[10px] text-slate-500 font-bold">Largeur :</span>
                  <input
                    type="number"
                    min="20"
                    max="120"
                    value={settings.labelWidth || 30}
                    onChange={(e) => setSettings({ ...settings, labelWidth: parseInt(e.target.value, 10) || 30 })}
                    className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-center font-bold text-xs"
                  />
                  <span className="text-[10px] text-slate-400">mm</span>
                </div>
                <div className="flex items-center gap-1 flex-1">
                  <span className="text-[10px] text-slate-500 font-bold">Hauteur :</span>
                  <input
                    type="number"
                    min="15"
                    max="150"
                    value={settings.labelHeight || 30}
                    onChange={(e) => setSettings({ ...settings, labelHeight: parseInt(e.target.value, 10) || 30 })}
                    className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-center font-bold text-xs"
                  />
                  <span className="text-[10px] text-slate-400">mm</span>
                </div>
              </div>
            </div>
          </div>

          {/* Orientation & Rotation Xprinter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Format rapide :
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, labelFormat: '30x30', labelWidth: 30, labelHeight: 30, labelRotation: 0 })}
                  className={`flex-1 min-w-[120px] py-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settings.labelFormat === '30x30'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  30 × 30 mm (⭐ Actuel)
                </button>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, labelFormat: '45x35', labelWidth: 45, labelHeight: 35, labelRotation: 0 })}
                  className={`flex-1 min-w-[120px] py-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settings.labelFormat === '45x35'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  45 × 35 mm
                </button>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, labelFormat: '35x45', labelWidth: 35, labelHeight: 45, labelRotation: 0 })}
                  className={`flex-1 min-w-[120px] py-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settings.labelFormat === '35x45'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  35 × 45 mm
                </button>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, labelFormat: '50x30', labelWidth: 50, labelHeight: 30, labelRotation: 0 })}
                  className={`flex-1 min-w-[120px] py-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settings.labelFormat === '50x30'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  50 × 30 mm
                </button>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, labelFormat: '40x30', labelWidth: 40, labelHeight: 30, labelRotation: 0 })}
                  className={`flex-1 min-w-[120px] py-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settings.labelFormat === '40x30'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  40 × 30 mm
                </button>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, labelFormat: '30x20', labelWidth: 30, labelHeight: 20, labelRotation: 0 })}
                  className={`flex-1 min-w-[100px] py-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settings.labelFormat === '30x20'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  30 × 20 mm
                </button>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Type de Code-Barres (Symbologie) :
              </label>
              <select
                value={settings.labelBarcodeType || 'CODE128'}
                onChange={(e) => setSettings({ ...settings, labelBarcodeType: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-blue-500"
              >
                <option value="CODE128">⭐ CODE 128 (Recommandé - Lecture instantanée toute douchette)</option>
                <option value="CODE39">CODE 39 (Standard alphanumérique)</option>
                <option value="EAN13">EAN-13 (Grandes surfaces 13 chiffres)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Rotation manuelle :
              </label>
              <select
                value={settings.labelRotation || 0}
                onChange={(e) => setSettings({ ...settings, labelRotation: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-blue-500"
              >
                <option value={0}>0° (Normal)</option>
                <option value={90}>90° (Rotation Verticale horaire)</option>
                <option value={180}>180° (Inversé tête-bêche)</option>
                <option value={270}>270° (Rotation anti-horaire)</option>
              </select>
            </div>
          </div>

          {/* Taille de police configurable pour les étiquettes */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-slate-800 block">Taille de la police sur les étiquettes (Font Size) :</span>
                <span className="text-[11px] text-slate-500">Ajuste la taille du texte sur les étiquettes Produit &amp; SAV (Mode Normal et Spécial)</span>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-black">{settings.labelFontScale || 100}%</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] font-bold text-slate-500">70%</span>
              <input
                type="range"
                min="70"
                max="150"
                step="5"
                value={settings.labelFontScale || 100}
                onChange={(e) => {
                  const updated = { ...settings, labelFontScale: Number(e.target.value) };
                  setSettings(updated);
                  savePrinterSettings(updated);
                }}
                className="flex-1 accent-blue-600 cursor-pointer"
              />
              <span className="text-[10px] font-bold text-slate-500">150%</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[80, 90, 100, 115, 130].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    const updated = { ...settings, labelFontScale: pct };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    (settings.labelFontScale || 100) === pct
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pct === 100 ? '100% (Standard)' : `${pct}%`}
                </button>
              ))}
            </div>
          </div>

          {/* Options d'affichage étiquette */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.labelShowStore}
                onChange={(e) => setSettings({ ...settings, labelShowStore: e.target.checked })}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
              />
              <span className="font-semibold text-slate-700">Afficher l'En-tête Magasin</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.labelShowCategory}
                onChange={(e) => setSettings({ ...settings, labelShowCategory: e.target.checked })}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
              />
              <span className="font-semibold text-slate-700">Afficher la Catégorie</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.labelShowAttributes}
                onChange={(e) => setSettings({ ...settings, labelShowAttributes: e.target.checked })}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
              />
              <span className="font-semibold text-slate-700">Afficher Taille / Pointure / Couleur</span>
            </label>
          </div>
        </div>

        {/* SECTION 2: SPRT 80 (BONS DE COMMANDE & TICKETS THERMIQUES 80MM) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                  <span>Imprimante Thermique Bons & Tickets</span>
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-black rounded-md">
                    SPRT 80 (80mm)
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  Rouleau thermique continu 80mm pour Bons de Commande (vente/achat) & Tickets de Caisse
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTestReceiptSprt}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Tester Bon de Commande</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Périphérique Windows */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700">
                  Périphérique Windows (SPRT / POS-80) :
                </label>
                <button
                  type="button"
                  onClick={fetchPrinters}
                  disabled={loadingPrinters}
                  className="text-[11px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                  title="Rafraîchir la liste des imprimantes connectées"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingPrinters ? 'animate-spin' : ''}`} />
                  <span>Actualiser</span>
                </button>
              </div>
              <select
                value={settings.receiptPrinter}
                onChange={(e) => setSettings({ ...settings, receiptPrinter: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-blue-500"
              >
                <option value="">-- Sélectionner l'imprimante SPRT 80 --</option>
                {printers.map((p, idx) => (
                  <option key={idx} value={p.name}>
                    {p.name} {p.isDefault ? '(Par défaut Windows)' : ''}
                  </option>
                ))}
              </select>

              {/* Guide si aucune imprimante thermique physique n'est détectée */}
              {printers.length > 0 && !printers.some(p => {
                const n = (p.name || '').toLowerCase();
                return !n.includes('pdf') && !n.includes('xps') && !n.includes('fax') && !n.includes('writer') && !n.includes('onenote');
              }) && (
                <div className="mt-2.5 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1.5">
                  <div className="font-black flex items-center gap-1.5 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Imprimante 80mm non reconnue par Windows</span>
                  </div>
                  <p className="text-[11px] text-amber-900 leading-relaxed">
                    Windows ne liste actuellement que des imprimantes virtuelles (PDF/XPS). Pour que l’impression directe du bon de commande fonctionne :
                  </p>
                  <ol className="list-decimal list-inside text-[11px] space-y-1 text-amber-950 font-medium">
                    <li>Branchez le câble USB de l’imprimante 80mm au PC et allumez-la.</li>
                    <li>Installez son pilote Windows (pilote <b>POS-80</b> ou <b>SPRT</b> fourni ou via Windows : <i>Paramètres &gt; Imprimantes &gt; Ajouter manuellement sur port USB001</i>).</li>
                    <li>Cliquez sur <b>Actualiser</b> ci-dessus pour la sélectionner.</li>
                  </ol>
                </div>
              )}
            </div>

            {/* Largeur papier */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Largeur du Rouleau :
              </label>
              <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-mono font-bold text-slate-700 text-xs">
                80 mm (Imprimantes SPRT 80 / POS-80)
              </div>
            </div>
          </div>

          {/* Orientation & Rotation SPRT 80 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1 border-t border-slate-100">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Orientation du Bon / Ticket :
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, receiptOrientation: 'portrait', receiptRotation: 0 })}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    (settings.receiptOrientation || 'portrait') === 'portrait'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Verticale (Portrait) ⭐
                </button>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, receiptOrientation: 'landscape' })}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    settings.receiptOrientation === 'landscape'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Horizontale
                </button>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Rotation manuelle (Correction pilote) :
              </label>
              <select
                value={settings.receiptRotation || 0}
                onChange={(e) => setSettings({ ...settings, receiptRotation: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-emerald-500"
              >
                <option value={0}>0° (Normal - Verticale)</option>
                <option value={90}>90° (Rotation 90° horaire)</option>
                <option value={180}>180° (Inversé tête-bêche)</option>
                <option value={270}>270° (Rotation 270° anti-horaire)</option>
              </select>
            </div>
          </div>

          {/* Centrage et Décalage SPRT 80 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1 border-t border-slate-100">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Décalage à gauche (Marge rouleau) :
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="35"
                  value={settings.receiptMarginLeft !== undefined ? settings.receiptMarginLeft : 0}
                  onChange={(e) => setSettings({ ...settings, receiptMarginLeft: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                  className="w-24 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-center focus:bg-white focus:outline-emerald-500"
                />
                <span className="text-slate-600 font-bold">mm</span>
                <span className="text-[11px] text-slate-400">(Recommandé : 0 mm pour pleine page)</span>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Largeur utile du texte :
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="40"
                  max="80"
                  value={settings.receiptContentWidth || 80}
                  onChange={(e) => setSettings({ ...settings, receiptContentWidth: Math.max(40, parseInt(e.target.value, 10) || 80) })}
                  className="w-24 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-center focus:bg-white focus:outline-emerald-500"
                />
                <span className="text-slate-600 font-bold">mm</span>
                <span className="text-[11px] text-slate-400">(Recommandé : 80 mm - Pleine largeur 100%)</span>
              </div>
            </div>
          </div>

          {/* Configuration des Décimales / Chiffres après la virgule */}
          <div className="pt-2 border-t border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Format des Prix (Chiffres après la virgule) :
                </label>
                <select
                  value={settings.receiptDecimals !== undefined ? String(settings.receiptDecimals) : '0'}
                  onChange={(e) => {
                    const val = e.target.value === 'auto' ? 'auto' : parseInt(e.target.value, 10);
                    const updated = { ...settings, receiptDecimals: val };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-emerald-500"
                >
                  <option value="0">0 décimale (Ex: 1 250 DA - Entier Dinar Algérien sans centimes) ⭐</option>
                  <option value="2">2 décimales (Ex: 1 250.00 DA - Affichage avec centimes)</option>
                  <option value="auto">Automatique (Ex: 1 250 DA si entier, 1 250.50 DA si décimales)</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Configure l'affichage de tous les montants et totaux sur les tickets, bons de commande et en caisse.
                </p>
              </div>

              <div className="flex items-center">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl w-full">
                  <span className="text-[11px] font-bold text-slate-500 block mb-0.5">Aperçu du prix affiché :</span>
                  <span className="text-base font-black text-slate-900">
                    {formatCurrencyDz(1250, settings.receiptDecimals)} DA
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    {settings.receiptDecimals === 2 ? 'Affichage précis avec deux zéros (.00)' : settings.receiptDecimals === 'auto' ? 'Affichage dynamique selon présence de centimes' : 'Affichage net et épuré sans centimes inutiles'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION : FORMAT D'IMPRESSION DES SITUATIONS (CLIENT & FOURNISSEUR) */}
          <div className="pt-3 border-t border-slate-100">
            <label className="block font-bold text-slate-800 text-xs mb-1.5 flex items-center gap-1.5">
              <Printer className="w-4 h-4 text-emerald-600" />
              <span>Format d'Impression de la Situation (Client / Fournisseur / Relevé) :</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                (settings.situationPrintFormat || '80mm') === '80mm'
                  ? 'bg-emerald-50/80 border-emerald-400 text-emerald-950 font-bold'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}>
                <input
                  type="radio"
                  name="situationPrintFormat"
                  value="80mm"
                  checked={(settings.situationPrintFormat || '80mm') === '80mm'}
                  onChange={() => {
                    const updated = { ...settings, situationPrintFormat: '80mm' };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <span className="block font-black">🧾 Ticket Thermique 80 mm (SPRT 80 / Rouleau) ⭐</span>
                  <span className="text-[10px] font-normal text-slate-500 block mt-0.5">
                    Impression directe sur ticket de caisse avec solde dette, coordonnées et historique des derniers bons.
                  </span>
                </div>
              </label>

              <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                settings.situationPrintFormat === 'A4'
                  ? 'bg-emerald-50/80 border-emerald-400 text-emerald-950 font-bold'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}>
                <input
                  type="radio"
                  name="situationPrintFormat"
                  value="A4"
                  checked={settings.situationPrintFormat === 'A4'}
                  onChange={() => {
                    const updated = { ...settings, situationPrintFormat: 'A4' };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <span className="block font-black">📄 Format Standard A4 (Pleine Page)</span>
                  <span className="text-[10px] font-normal text-slate-500 block mt-0.5">
                    Relevé officiel pleine page avec tableau des opérations et détail pour archivage.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* SECTION : CONFIGURATION DE TOUS LES ATTRIBUTS DES BONS DE COMMANDE & TICKETS */}
          <div className="pt-3 border-t border-slate-100">
            <div className="mb-2">
              <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-emerald-600" />
                <span>Attributs et Blocs Affichés sur les Bons de Commande & Tickets :</span>
              </label>
              <p className="text-[11px] text-slate-500">
                Activez ou désactivez les blocs et mentions qui doivent s'imprimer sur chaque bon :
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs">
              {/* En-tête magasin */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowStoreHeader !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowStoreHeader: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">En-tête Magasin</span>
              </label>

              {/* Ligne NBR ART */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowNbrArt !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowNbrArt: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Nombre d'articles (NBR ART)</span>
              </label>

              {/* Total brut */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowTotalBrut !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowTotalBrut: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Total Brut</span>
              </label>

              {/* Remise */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowRemise !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowRemise: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Ligne Remise</span>
              </label>

              {/* TTC A PAYER */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowTtcAPayer !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowTtcAPayer: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">TTC à Payer</span>
              </label>

              {/* Ancien Solde */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowAncienSolde !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowAncienSolde: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Ancien Solde Client</span>
              </label>

              {/* Total achat */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowTotalAchat !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowTotalAchat: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Total Achat du Bon</span>
              </label>

              {/* Versement */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowVersement !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowVersement: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Montant Versé / Reçu</span>
              </label>

              {/* Nouveau Solde */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowNouveauSolde !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowNouveauSolde: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Nouveau Solde Dette</span>
              </label>

              {/* Nom du Client */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowCustomerName !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowCustomerName: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Nom du Client</span>
              </label>

              {/* Téléphone Client */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowCustomerPhone !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowCustomerPhone: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Téléphone du Client</span>
              </label>

              {/* Adresse Client */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowCustomerAddress !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowCustomerAddress: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Adresse du Client</span>
              </label>

              {/* Code-barres */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowBarcode !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowBarcode: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Code-barres du Bon</span>
              </label>

              {/* Date & Heure */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowDate !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowDate: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Date et Heure</span>
              </label>

              {/* Nom du Caissier */}
              <label className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={settings.receiptShowCashier !== false}
                  onChange={(e) => {
                    const updated = { ...settings, receiptShowCashier: e.target.checked };
                    setSettings(updated);
                    savePrinterSettings(updated);
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-slate-800">Nom du Caissier</span>
              </label>
            </div>
          </div>

          {/* SECTION CONFIGURATION DU LOGO MAGASIN / ATELIER */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-emerald-600" />
                <span>Logo de l'Établissement (Haut des Tickets & Bons SAV) :</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showReceiptLogo !== false}
                  onChange={(e) => setSettings({ ...settings, showReceiptLogo: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Imprimer le logo sur les tickets & bons</span>
              </label>
            </div>

            <div className="flex items-center gap-4 bg-slate-50 p-3 rounded-xl border border-slate-200">
              {settings.storeLogo ? (
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white rounded-lg border border-slate-200 shadow-2xs">
                    <img
                      src={settings.storeLogo}
                      alt="Logo Magasin"
                      className="max-h-16 max-w-28 object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer border border-rose-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer le logo</span>
                  </button>
                </div>
              ) : (
                <div className="text-xs text-slate-500 italic">
                  Aucun logo configuré. Les tickets s'imprimeront avec l'en-tête texte uniquement.
                </div>
              )}

              <div className="ml-auto">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition shadow-2xs">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{settings.storeLogo ? 'Changer l\'image du logo' : 'Téléverser un logo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* En-tête et coordonnées du magasin */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Nom Établissement / Magasin :</label>
              <input
                type="text"
                value={settings.storeName || ''}
                onChange={(e) => {
                  const updated = { ...settings, storeName: e.target.value };
                  setSettings(updated);
                  savePrinterSettings(updated);
                }}
                placeholder="Ex: NOUNOU TELECOM"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Activité / Sous-titre :</label>
              <input
                type="text"
                value={settings.storeSubtitle || ''}
                onChange={(e) => {
                  const updated = { ...settings, storeSubtitle: e.target.value };
                  setSettings(updated);
                  savePrinterSettings(updated);
                }}
                placeholder="Ex: VENTE PIECE MOBILE"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ville / Wilaya :</label>
              <input
                type="text"
                value={settings.storeCity || ''}
                onChange={(e) => {
                  const updated = { ...settings, storeCity: e.target.value };
                  setSettings(updated);
                  savePrinterSettings(updated);
                }}
                placeholder="Ex: TIARET"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:bg-white focus:outline-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Adresse Complète :</label>
              <input
                type="text"
                value={settings.storeAddress}
                onChange={(e) => setSettings({ ...settings, storeAddress: e.target.value })}
                placeholder="Ex: LAGARE A CÔTÉ DE L'ARRÊT DE BUS LA CITÉ (3)"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Téléphone(s) Magasin & Atelier :</label>
              <input
                type="text"
                value={settings.storePhone}
                onChange={(e) => setSettings({ ...settings, storePhone: e.target.value })}
                placeholder="Ex: 0550793369/0550082685"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1 text-xs">Message Pied de Page du Ticket :</label>
            <input
              type="text"
              value={settings.receiptFooter}
              onChange={(e) => setSettings({ ...settings, receiptFooter: e.target.value })}
              placeholder="Ex: Merci pour votre confiance ! À bientôt."
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-blue-500"
            />
          </div>
        </div>
        </div>
        )}

        {/* Tab 4 : Sécurité & Verrouillage (Lock / Unlock Login) */}
        {activeTab === 'security' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Status Card */}
            <div className={`p-5 rounded-2xl border transition-all ${
              isAuthLockEnabled 
                ? 'bg-blue-50/60 border-blue-200' 
                : 'bg-emerald-50/60 border-emerald-200'
            }`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className={`p-3 rounded-2xl ${
                    isAuthLockEnabled 
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' 
                      : 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                  }`}>
                    {isAuthLockEnabled ? <Lock className="w-6 h-6" /> : <Unlock className="w-6 h-6" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-base text-slate-900">
                        {isAuthLockEnabled ? 'Verrouillage de Session Actif' : 'Accès Direct sans Mot de Passe'}
                      </h3>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        isAuthLockEnabled
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}>
                        {isAuthLockEnabled ? 'Sécurisé' : 'Direct'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 max-w-lg leading-relaxed">
                      {isAuthLockEnabled
                        ? "L'application exige une sélection d'utilisateur et un mot de passe à chaque lancement pour protéger les caisses et les données."
                        : "L'écran de connexion est désactivé. L'application démarre directement sur votre session sans demander de mot de passe."}
                    </p>
                  </div>
                </div>

                {/* Main Toggle Switch */}
                <div className="flex flex-col items-end">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!isAuthLockEnabled}
                      onChange={(e) => {
                        const newLockState = !e.target.checked;
                        setAuthLock(newLockState);
                        setSaveStatus(
                          newLockState 
                            ? '🔒 Verrouillage activé : Mot de passe requis au démarrage.' 
                            : '🔓 Accès direct activé : Connexion automatique sans mot de passe.'
                        );
                        setTimeout(() => setSaveStatus(null), 3500);
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-14 h-7 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[3px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-emerald-500"></div>
                  </label>
                  <span className="text-[11px] font-bold text-slate-500 mt-1.5">
                    {isAuthLockEnabled ? 'Verrouiller au démarrage' : 'Accès direct activé'}
                  </span>
                </div>
              </div>
            </div>

            {/* Options & Scenarios Explanation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Option 1: Mode Sécurisé */}
              <div 
                onClick={() => {
                  setAuthLock(true);
                  setSaveStatus('🔒 Mode Sécurisé activé avec succès.');
                  setTimeout(() => setSaveStatus(null), 3000);
                }}
                className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                  isAuthLockEnabled
                    ? 'border-blue-500 bg-white shadow-sm ring-2 ring-blue-500/10'
                    : 'border-slate-200 bg-white hover:border-slate-300 opacity-75 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                      <Lock className="w-4 h-4" />
                    </div>
                    <span className="font-bold text-xs text-slate-800">Mode Sécurisé (Recommandé)</span>
                  </div>
                  {isAuthLockEnabled && (
                    <CheckCircle2 className="w-4 h-4 text-blue-600" />
                  )}
                </div>
                <ul className="text-[11px] text-slate-600 space-y-1.5 list-disc list-inside">
                  <li>Demande le mot de passe à chaque lancement</li>
                  <li>Idéal pour plusieurs vendeurs ou caissiers</li>
                  <li>Protection des rapports et marges financières</li>
                </ul>
              </div>

              {/* Option 2: Mode Direct */}
              <div 
                onClick={() => {
                  setAuthLock(false);
                  setSaveStatus('🔓 Mode Direct sans mot de passe activé.');
                  setTimeout(() => setSaveStatus(null), 3000);
                }}
                className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                  !isAuthLockEnabled
                    ? 'border-emerald-500 bg-white shadow-sm ring-2 ring-emerald-500/10'
                    : 'border-slate-200 bg-white hover:border-slate-300 opacity-75 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                      <Unlock className="w-4 h-4" />
                    </div>
                    <span className="font-bold text-xs text-slate-800">Mode Direct (Mono-poste)</span>
                  </div>
                  {!isAuthLockEnabled && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  )}
                </div>
                <ul className="text-[11px] text-slate-600 space-y-1.5 list-disc list-inside">
                  <li>Démarrage instantané directement sur la caisse</li>
                  <li>Zéro mot de passe à taper à chaque ouverture</li>
                  <li>Bascule rapide disponible dans la barre latérale</li>
                </ul>
              </div>
            </div>

            {/* Option dédiée : Faire apparaître le bouton sur l'écran de connexion */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl ${showDirectAccessButton ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                  <Unlock className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900">
                    Bouton d'Accès Direct sur l'Écran de Connexion
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Activez cette option pour faire apparaître le bouton « Accès Direct sans mot de passe » sur la page de connexion.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={showDirectAccessButton}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setShowDirectAccessButton(val);
                    setSaveStatus(val ? '✅ Bouton d’accès direct activé sur l’écran de connexion.' : '🔒 Bouton d’accès direct masqué.');
                    setTimeout(() => setSaveStatus(null), 3500);
                  }}
                  className="sr-only peer"
                />
                <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>

            {/* Option Code PIN : Protection Tableau de Bord & Gestion de Stock */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${isSectionPinEnabled ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'}`}>
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">
                      Code PIN pour Tableau de Bord & Gestion de Stock
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Exige un Code PIN pour accéder au Tableau de Bord et à la Gestion des Stocks (activable / désactivable à tout moment).
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={isSectionPinEnabled}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setSectionPinEnabled(val);
                      setSaveStatus(val ? '🔐 Code PIN activé pour le Tableau de Bord & Stock.' : '🔓 Code PIN désactivé.');
                      setTimeout(() => setSaveStatus(null), 3500);
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
                <label className="font-bold text-slate-700">Code PIN actuel :</label>
                <input
                  type="password"
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value)}
                  placeholder="Ex: 1234"
                  maxLength={12}
                  className="w-36 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-black text-slate-900 focus:bg-white focus:outline-amber-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!pinDraft.trim()) return;
                    setSectionPinCode(pinDraft.trim());
                    setSaveStatus('✅ Nouveau Code PIN enregistré !');
                    setTimeout(() => setSaveStatus(null), 3000);
                  }}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl transition cursor-pointer"
                >
                  Enregistrer le PIN
                </button>

                {isSectionPinEnabled && isPinSessionUnlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      lockSectionPin();
                      setSaveStatus('🔒 Tableau de Bord & Stock re-verrouillés.');
                      setTimeout(() => setSaveStatus(null), 3000);
                    }}
                    className="ml-auto px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Verrouiller maintenant</span>
                  </button>
                )}
              </div>
            </div>

            {/* Option Moteur de recherche Packs séparé au POS */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${posSeparatePackSearch ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-500'}`}>
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">
                      Moteur de recherche séparé pour les Packs (POS)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Affiche deux barres de recherche au POS : une pour les Produits normaux et une dédiée aux Packs (activable / désactivable à tout moment).
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={posSeparatePackSearch}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setPosSeparatePackSearch(val);
                      localStorage.setItem('commercepost_pos_separate_pack_search', String(val));
                      window.dispatchEvent(new CustomEvent('pos-settings-updated'));
                      setSaveStatus(val ? '📦 Moteur de recherche Packs activé au POS.' : '🔍 Recherche unifiée Produits + Packs activée au POS.');
                      setTimeout(() => setSaveStatus(null), 3500);
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>

            {/* Option Activation / Désactivation Module SAV & Réparations */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${savModuleEnabled ? 'bg-cyan-50 text-cyan-600' : 'bg-slate-100 text-slate-500'}`}>
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">
                      Module SAV & Réparations
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Activez ou désactivez l'affichage du module SAV & Réparations dans le menu latéral et les onglets.
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={savModuleEnabled}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setSavModuleEnabled(val);
                      localStorage.setItem('commercepost_enable_sav_module', String(val));
                      window.dispatchEvent(new CustomEvent('app:sav-module-updated', { detail: { enabled: val } }));
                      setSaveStatus(val ? '🔧 Module SAV & Réparations activé.' : '🚫 Module SAV & Réparations désactivé.');
                      setTimeout(() => setSaveStatus(null), 3500);
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                </label>
              </div>
            </div>

            {/* Notification WhatsApp Automatique SAV */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${savWaSettings.enabled ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">
                      Message WhatsApp SAV (Réparation terminée)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Ouvre automatiquement WhatsApp vers le numéro du client lorsque la réparation passe au statut « Réparé ».
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={savWaSettings.enabled}
                    onChange={(e) => {
                      const next = saveSavWhatsappSettings({ ...savWaSettings, enabled: e.target.checked });
                      setSavWaSettings(next);
                      setSaveStatus(e.target.checked ? '💬 Notification WhatsApp SAV activée.' : '🚫 Notification WhatsApp SAV désactivée.');
                      setTimeout(() => setSaveStatus(null), 3000);
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {savWaSettings.enabled && (
                <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={savWaSettings.autoOpenOnRepaired}
                      onChange={(e) => {
                        const next = saveSavWhatsappSettings({ ...savWaSettings, autoOpenOnRepaired: e.target.checked });
                        setSavWaSettings(next);
                      }}
                      className="rounded text-emerald-600"
                    />
                    <span>Ouvrir WhatsApp automatiquement dès que le statut passe à « Réparé » ou « Livré »</span>
                  </label>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Localisation du magasin (variable {'{localisation}'})
                    </label>
                    <input
                      type="text"
                      value={savWaSettings.localisation}
                      onChange={(e) => {
                        const next = saveSavWhatsappSettings({ ...savWaSettings, localisation: e.target.value });
                        setSavWaSettings(next);
                      }}
                      placeholder="Ex: Magasin Centre-Ville, Rue Didouche Mourad (ou lien Google Maps)"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700">Modèle du message WhatsApp</label>
                      <button
                        type="button"
                        onClick={() => {
                          const next = saveSavWhatsappSettings({ ...savWaSettings, template: DEFAULT_SAV_WHATSAPP_SETTINGS.template });
                          setSavWaSettings(next);
                        }}
                        className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                      >
                        Réinitialiser par défaut
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={savWaSettings.template}
                      onChange={(e) => {
                        const next = saveSavWhatsappSettings({ ...savWaSettings, template: e.target.value });
                        setSavWaSettings(next);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-emerald-500"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {['{nom}', '{appareil}', '{panne}', '{statut}', '{localisation}', '{prix}'].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            const next = saveSavWhatsappSettings({
                              ...savWaSettings,
                              template: `${savWaSettings.template || ''} ${tag}`.trim()
                            });
                            setSavWaSettings(next);
                          }}
                          className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-mono text-[10px] font-bold cursor-pointer"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Option Plein Écran */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                    <Maximize2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">
                      Mode Plein Écran (F11)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Basculer l'application en mode plein écran ou fenêtre normale (raccourci clavier : F11).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await api.app?.toggleFullscreen?.();
                    setSaveStatus(res?.isFullScreen ? '🖥️ Mode plein écran activé.' : '🪟 Mode fenêtre normale restauré.');
                    setTimeout(() => setSaveStatus(null), 3000);
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
                >
                  Basculer Plein écran
                </button>
              </div>
            </div>

            {/* Option Format de l'heure (24h vs 12h AM/PM) & Date/Heure du logiciel */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">
                      Format d'affichage de l'heure (AM / PM ou 24h)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Format 24h (19:35) ou 12h AM/PM (07:35 PM) dans le logiciel et les impressions.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200 self-start">
                  <button
                    type="button"
                    onClick={() => {
                      saveAppTimeFormat('24h');
                      setTimeFormatState('24h');
                      setSaveStatus('🕒 Format de l’heure réglé sur 24h (ex: 19:35).');
                      setTimeout(() => setSaveStatus(null), 3000);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      timeFormat === '24h'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    24h (19:35)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveAppTimeFormat('12h');
                      setTimeFormatState('12h');
                      setSaveStatus('🕒 Format de l’heure réglé sur 12h AM / PM (ex: 07:35 PM).');
                      setTimeout(() => setSaveStatus(null), 3000);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      timeFormat === '12h'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    12h AM / PM
                  </button>
                </div>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl ${hasCustomClock ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'}`}>
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">
                        Date & Heure du logiciel
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {hasCustomClock ? 'Horloge personnalisée active' : 'Synchronisée sur l’heure du PC'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    value={appDateTimeDraft}
                    onChange={(e) => setAppDateTimeDraft(e.target.value)}
                    className="flex-1 min-w-[180px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-blue-500"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!appDateTimeDraft) return;
                      const offset = setAppDateTime(new Date(appDateTimeDraft));
                      await api.app.setTimeOffset(offset);
                      setHasCustomClock(true);
                      setSaveStatus('📅 Date & heure du logiciel mises à jour.');
                      setTimeout(() => setSaveStatus(null), 3500);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    Appliquer
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      resetAppDateTime();
                      await api.app.setTimeOffset(0);
                      setHasCustomClock(false);
                      setAppDateTimeDraft(toDateTimeLocalValue(new Date()));
                      setSaveStatus('🔄 Horloge réinitialisée sur l’heure du PC.');
                      setTimeout(() => setSaveStatus(null), 3500);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 transition cursor-pointer"
                    title="Revenir à l'heure du PC"
                  >
                    Heure PC
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Actions & Logout */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-slate-600">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  Vous pouvez aussi verrouiller ou déverrouiller à tout moment via le cadenas en bas de la barre latérale.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthLock(true);
                  onClose();
                  logout();
                }}
                className="w-full sm:w-auto px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl transition cursor-pointer shrink-0 flex items-center justify-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Verrouiller & Déconnecter</span>
              </button>
            </div>
          </div>
        )}

        {/* Global Save Button */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-200">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Les configurations sont mémorisées et appliquées à chaque impression.</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
            >
              Fermer
            </button>
            <button
              type="button"
              onClick={handleSave}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition shadow-md cursor-pointer ${
                saveStatus
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/25 ring-2 ring-emerald-300'
                  : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25'
              }`}
            >
              {saveStatus ? <CheckCircle2 className="w-4 h-4 text-white" /> : <Save className="w-4 h-4" />}
              <span>{saveStatus ? 'Configuration Enregistrée avec Succès !' : 'Enregistrer la Configuration'}</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
