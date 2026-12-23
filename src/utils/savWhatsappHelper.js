const STORAGE_KEY = 'commercepro_sav_whatsapp_settings';

export const DEFAULT_SAV_WHATSAPP_SETTINGS = {
  enabled: true,
  autoOpenOnRepaired: true,
  localisation: 'Notre boutique (Centre-Ville)',
  template:
    'Bonjour {nom},\nVotre appareil {appareil} (Panne : {panne}) est maintenant : {statut}.\nPrix : {prix} DA.\nLocalisation : {localisation}.',
};

const STATUT_LABELS = {
  RECEPTIONNE: 'Réceptionné',
  DIAGNOSTIC: 'En diagnostic',
  ATTENTE_PIECE: 'En attente de pièce',
  EN_REPARATION: 'En cours de réparation',
  REPARE: 'Réparé (Prêt pour récupération)',
  IRREPARABLE: 'Irréparable',
  LIVRE: 'Livré',
  RETOUR_GARANTIE: 'Retour garantie',
};

export function getSavWhatsappSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SAV_WHATSAPP_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (e) {}
  return { ...DEFAULT_SAV_WHATSAPP_SETTINGS };
}

export function saveSavWhatsappSettings(settings) {
  const merged = { ...DEFAULT_SAV_WHATSAPP_SETTINGS, ...settings };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  return merged;
}

export function normalizeWhatsappPhone(phone) {
  if (!phone) return '';
  let digits = String(phone).replace(/[^0-9+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 10) {
    digits = '213' + digits.slice(1);
  }
  return digits;
}

export function formatSavWhatsappMessage(rep, customSettings = null) {
  const cfg = customSettings || getSavWhatsappSettings();
  const nom = rep?.clientNom || 'Client';
  const appareil = [rep?.appareilType, rep?.marque, rep?.modele].filter(Boolean).join(' ') || 'Appareil';
  const panne = rep?.panneDeclaree || 'Réparation';
  const statut = STATUT_LABELS[rep?.statut] || rep?.statut || 'Prêt';
  const prix = Number(rep?.totalTTC || rep?.estimationDevis || 0).toLocaleString('fr-DZ');
  const localisation = cfg.localisation || DEFAULT_SAV_WHATSAPP_SETTINGS.localisation;

  return String(cfg.template || DEFAULT_SAV_WHATSAPP_SETTINGS.template)
    .replace(/\{nom\}/gi, nom)
    .replace(/\{appareil\}/gi, appareil)
    .replace(/\{panne\}/gi, panne)
    .replace(/\{statut\}/gi, statut)
    .replace(/\{localisation\}/gi, localisation)
    .replace(/\{prix\}/gi, prix);
}

export function buildSavWhatsappUrl(rep, customSettings = null) {
  const phone = normalizeWhatsappPhone(rep?.clientTelephone);
  if (!phone) return null;
  const msg = formatSavWhatsappMessage(rep, customSettings);
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export function sendSavWhatsappNotification(rep, customSettings = null) {
  const url = buildSavWhatsappUrl(rep, customSettings);
  if (!url) return { success: false, error: 'Numéro de téléphone client manquant.' };
  window.open(url, '_blank');
  return { success: true, url };
}
