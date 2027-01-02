import { 
  createBarcodeDataUrl, 
  getPrinterSettings, 
  formatCurrencyDz, 
  getStoreName, 
  LABEL_FORMATS, 
  printHtmlContent 
} from './printerHelper';
import { parseAppDate, formatTime } from './formatters';

/**
 * Génère le code HTML pour l'étiquette produit thermique (à coller sur l'appareil à réparer)
 * Conçu strictement pour tenir sur 1 SEULE ÉTIQUETTE (45x35, 50x30, 40x30, 30x30 mm) sans saut de page.
 */
export function generateRepairLabelHtml(rep, options = {}) {
  const opts = typeof options === 'string' ? { format: options } : (options || {});
  const {
    format = '45x35',
    customWidth = null,
    customHeight = null,
    offsetX = null,
    settings = null,
    copies = 1
  } = opts;

  const cfg = settings || getPrinterSettings();
  const isSpecialMode = Boolean(cfg.specialPrintMode);
  const labelFontScale = Math.min(1.5, Math.max(0.7, (Number(cfg.labelFontScale) || 100) / 100));
  const sc = (px) => `${(px * labelFontScale).toFixed(1)}px`;
  const fmt = (LABEL_FORMATS && LABEL_FORMATS[format]) || { width: 45, height: 35 };
  const widthMm = Number(customWidth || fmt.width || 45);
  const heightMm = Number(customHeight || fmt.height || 35);
  const effectiveOffsetX = offsetX !== null && offsetX !== undefined ? Number(offsetX) : (cfg.labelOffsetX ? Number(cfg.labelOffsetX) : 0);

  const storeHeader = (getStoreName(cfg) || 'SAV ATELIER').toUpperCase();
  const repNum = (rep?.numeroReparation || 'REP-0001').trim();
  const clientNom = (rep?.clientNom || 'Client Comptoir').trim();
  const clientTel = (rep?.clientTelephone || '').trim();
  const typedAppareil = [rep?.marque, rep?.modele].filter(Boolean).join(' ').trim();
  const appareil = isSpecialMode
    ? (typedAppareil || rep?.appareilType || 'Appareil')
    : ([rep?.appareilType, rep?.marque, rep?.modele].filter(Boolean).join(' ').trim() || 'Appareil');
  const pin = (rep?.motDePasseAppareil || '').trim();
  const sn = (rep?.numeroSerie || '').trim();
  const panne = (rep?.panneDeclaree || 'Diagnostic requis').trim();
  const rawDate = rep?.dateReception || Date.now();
  const dateStr = parseAppDate(rawDate).toLocaleDateString('fr-DZ', {
    day: '2-digit', month: '2-digit', year: 'numeric'
  });
  const timeStr = formatTime(rawDate);
  const dateTimeStr = timeStr ? `${dateStr} ${timeStr}` : dateStr;

  // Hauteur du code-barres compacte pour laisser un maximum d'espace aux coordonnées complètes
  const barHeight = heightMm <= 30 ? 18 : (heightMm <= 35 ? 20 : 25);
  const barcodeUrl = createBarcodeDataUrl(repNum, { 
    width: 1.5, 
    height: barHeight, 
    margin: 2 
  });

  const totalCopies = Math.max(1, Number(copies) || 1);
  const pagesHtml = [];

  for (let i = 0; i < totalCopies; i++) {
    if (isSpecialMode) {
      const savBarMaxH = heightMm <= 25 ? '6.2mm' : '8.8mm';
      pagesHtml.push(`
        <div class="label-page" style="padding: 0.7mm;">
          <table style="width: 100%; height: 100%; border-collapse: collapse; border: 1.5px solid #000; table-layout: fixed;">
            <tr>
              <td colspan="2" style="border: 1px solid #000; text-align: center; font-weight: 900; font-size: ${sc(heightMm <= 25 ? 8 : 9)}; padding: 0.6mm 1mm; text-transform: uppercase; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                ${appareil.toUpperCase()}
              </td>
            </tr>
            <tr>
              <td style="width: 38%; border: 1px solid #000; text-align: center; vertical-align: middle; font-weight: 800; font-size: ${sc(heightMm <= 25 ? 6.5 : 7.5)}; padding: 0.5mm; text-transform: uppercase; word-break: break-word; line-height: 1.1;">
                ${panne.toUpperCase()}
              </td>
              <td style="width: 62%; border: 1px solid #000; text-align: center; vertical-align: middle; padding: 0.4mm;">
                ${barcodeUrl ? `<img src="${barcodeUrl}" style="max-width: 96%; max-height: ${savBarMaxH}; object-fit: contain; display: block; margin: 0 auto;" alt="${repNum}" />` : ''}
                <div style="font-size: ${sc(7)}; font-weight: 800; letter-spacing: 0.4px; margin-top: 0.2mm; line-height: 1;">${repNum}</div>
              </td>
            </tr>
            <tr>
              <td colspan="2" style="border: 1px solid #000; text-align: center; padding: 0.5mm 1mm; font-size: ${sc(heightMm <= 25 ? 6.5 : 7.2)}; line-height: 1.15;">
                <div style="font-weight: 900; text-transform: uppercase; font-size: ${sc(heightMm <= 25 ? 7.5 : 8)};">${clientNom.toUpperCase()}${clientTel ? ` • ${clientTel}` : ''}</div>
                <div style="font-weight: 700;">${dateTimeStr}</div>
              </td>
            </tr>
          </table>
        </div>
      `);
    } else {
      pagesHtml.push(`
        <div class="label-page">
          <!-- En-tête : Nom du Magasin / Atelier -->
          <div class="label-header">
            <span class="store-title">${storeHeader}</span>
            <span class="date-badge">${dateStr}</span>
          </div>

          <!-- Numéro de réparation -->
          <div class="rep-num">${repNum}</div>

          <!-- Code-barres scannable compact -->
          ${barcodeUrl ? `
            <div class="barcode-container">
              <img src="${barcodeUrl}" class="barcode-img" alt="${repNum}" />
            </div>
          ` : ''}

          <!-- Détails appareil et client (100% complets sans coupure ni "...") -->
          <div class="details-box">
            <div class="detail-row">
              <span class="label-key">Client :</span>
              <span class="label-val font-bold">${clientNom}</span>
            </div>
            ${clientTel ? `
              <div class="detail-row">
                <span class="label-key">Tél :</span>
                <span class="label-val font-bold font-mono">${clientTel}</span>
              </div>
            ` : ''}
            <div class="detail-row">
              <span class="label-key">Appareil :</span>
              <span class="label-val font-bold">${appareil}</span>
            </div>
            ${(pin || sn) ? `
              <div class="detail-row">
                ${pin ? `<span class="label-key">PIN: <strong style="color:#000;">${pin}</strong></span>` : ''}
                ${(pin && sn) ? `<span style="margin: 0 4px; color:#555;">|</span>` : ''}
                ${sn ? `<span class="label-key">S/N: <strong>${sn}</strong></span>` : ''}
              </div>
            ` : ''}
            <div class="detail-row panne-row">
              <span class="label-key">Panne :</span>
              <span class="label-val font-medium">${panne}</span>
            </div>
          </div>
        </div>
      `);
    }
  }

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Etiquette - ${repNum}</title>
        <style>
          @page {
            size: ${widthMm}mm ${heightMm}mm;
            margin: 0mm;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            color: #000 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
          }
          html, body {
            background: #fff;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
          }
          .label-page {
            width: ${Math.max(10, Number((widthMm - 0.5).toFixed(2)))}mm;
            height: ${Math.max(10, Number((heightMm - 0.8).toFixed(2)))}mm;
            max-width: ${Math.max(10, Number((widthMm - 0.5).toFixed(2)))}mm;
            max-height: ${Math.max(10, Number((heightMm - 0.8).toFixed(2)))}mm;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding: 1mm 1.5mm 0.8mm 1.5mm;
            ${effectiveOffsetX ? `margin-left: ${effectiveOffsetX}mm;` : ''}
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .label-page:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
          .label-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #000;
            padding-bottom: 0.4mm;
            margin-bottom: 0.4mm;
            font-size: 8.5px;
            line-height: 1;
          }
          .store-title {
            font-weight: 900;
            letter-spacing: 0.3px;
            text-transform: uppercase;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            max-width: 65%;
          }
          .date-badge {
            font-size: 7.5px;
            font-weight: 700;
          }
          .rep-num {
            font-size: 10.5px;
            font-weight: 900;
            text-align: center;
            letter-spacing: 0.8px;
            margin: 0.3mm 0;
            line-height: 1;
          }
          .barcode-container {
            display: flex;
            justify-content: center;
            align-items: center;
            margin: 0 auto 0.4mm auto;
            max-width: 95%;
          }
          .barcode-img {
            max-width: 100%;
            height: ${barHeight}px;
            object-fit: contain;
            display: block;
          }
          .details-box {
            border-top: 1px dashed #000;
            padding-top: 0.6mm;
            margin-top: 0.3mm;
            display: flex;
            flex-direction: column;
            gap: 0.4mm;
            width: 100%;
          }
          .detail-row {
            display: flex;
            align-items: baseline;
            font-size: ${heightMm <= 30 ? '8px' : '8.5px'};
            line-height: 1.15;
            word-break: break-word;
            white-space: normal;
            width: 100%;
          }
          .label-key {
            font-weight: 800;
            margin-right: 3px;
            flex-shrink: 0;
            white-space: nowrap;
          }
          .label-val {
            font-weight: 700;
            word-break: break-word;
            white-space: normal;
            flex: 1;
          }
          .font-bold {
            font-weight: 800 !important;
          }
          .font-mono {
            font-family: monospace, Arial, sans-serif !important;
            letter-spacing: 0.3px;
          }
          .font-medium {
            font-weight: 600 !important;
          }
          .panne-row {
            font-size: ${heightMm <= 30 ? '7.5px' : '8px'};
            line-height: 1.1;
          }
        </style>
      </head>
      <body>
        ${pagesHtml.join('')}
      </body>
    </html>
  `;
}

/**
 * Imprime l'étiquette directement sur l'imprimante d'étiquettes (Xprinter XP-350B)
 * avec dimensions précises au micromètre pour caler le rouleau sans saut intempestif.
 */
export async function printRepairLabel(rep, options = {}) {
  const {
    format = '45x35',
    customWidth = null,
    customHeight = null,
    offsetX = null,
    copies = 1,
    silent = true,
    settings = null
  } = options;

  const cfg = settings || getPrinterSettings();
  const isSpecialMode = Boolean(cfg.specialPrintMode);
  const labelFontScale = Math.min(1.5, Math.max(0.7, (Number(cfg.labelFontScale) || 100) / 100));
  const sc = (px) => `${(px * labelFontScale).toFixed(1)}px`;
  const fmt = (LABEL_FORMATS && LABEL_FORMATS[format]) || { width: 45, height: 35 };
  const widthMm = Number(customWidth || fmt.width || 45);
  const heightMm = Number(customHeight || fmt.height || 35);

  const html = generateRepairLabelHtml(rep, {
    format,
    customWidth: widthMm,
    customHeight: heightMm,
    offsetX,
    settings: cfg,
    copies
  });

  return await printHtmlContent(html, {
    printerName: cfg.labelPrinter || '',
    pageSize: {
      width: Math.round(widthMm * 1000),
      height: Math.round(heightMm * 1000)
    },
    landscape: false,
    silent: silent !== undefined ? silent : true,
    copies: 1 // Les copies sont déjà incluses dans les pages HTML
  });
}

/**
 * Génère le Bon de Prise en Charge / Réception Réparation
 * Modèle conforme à la photo (ex: NOUNOU TELECOM)
 */
export function generateRepairReceiptHtml(rep, settings = null) {
  const cfg = settings || getPrinterSettings();

  // En-tête de la boutique (priorité aux réglages personnalisés, avec repli sur NOUNOU TELECOM)
  const storeName = (cfg.storeName && cfg.storeName.trim() && cfg.storeName.trim() !== 'COMMERCE PRO')
    ? cfg.storeName.trim().toUpperCase()
    : 'NOUNOU TELECOM';
  const storeSubtitle = (cfg.storeSubtitle && cfg.storeSubtitle.trim())
    ? cfg.storeSubtitle.trim().toUpperCase()
    : 'VENTE PIECE MOBILE ET REPARATION';
  const storeAddress = (cfg.storeAddress && cfg.storeAddress.trim())
    ? cfg.storeAddress.trim().toUpperCase()
    : "LAGARE A CÔTÉ DE L'ARRÊT DE BUS LA CITÉ(3)T";
  const rawPhone = (cfg.storePhone && cfg.storePhone.trim())
    ? cfg.storePhone.trim()
    : '0550793369 / 0550082685';
  const phoneText = (rawPhone.toUpperCase().startsWith('TEL') || rawPhone.toUpperCase().startsWith('EL:'))
    ? rawPhone
    : `TEL:${rawPhone}`;

  // Date format exact comme la photo : 17/11/2026 10:20:21 AM
  const dateObj = parseAppDate(rep?.dateReception || Date.now());
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  let hours = dateObj.getHours();
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  const seconds = String(dateObj.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const hours12 = hours % 12 || 12;
  const dateStr = `${day}/${month}/${year} ${String(hours12).padStart(2, '0')}:${minutes}:${seconds} ${ampm}`;

  // Numéro de Réception & Code-Barres
  const repNum = (rep?.numeroReparation || (rep?.id ? String(rep.id).padStart(6, '0') : '008661')).trim();
  const barcodeValue = (rep?.codeBarre || rep?.numeroReparation || repNum).trim();
  const barcodeUrl = createBarcodeDataUrl(barcodeValue, { width: 1.8, height: 40, margin: 2 });

  // Client
  const clientNom = (rep?.clientNom || 'Client Comptoir').trim().toUpperCase();
  const clientTel = (rep?.clientTelephone || '-').trim();

  // Appareil : Type Marque Modèle (ex: TELEPHONE OPPO A40)
  const rawType = (rep?.appareilType || 'TELEPHONE').trim().toUpperCase();
  const typeDisplay = rawType === 'SMARTPHONE' ? 'TELEPHONE' : rawType;
  const marque = (rep?.marque || '').trim().toUpperCase();
  const modele = (rep?.modele || '').trim().toUpperCase();
  const appareilNom = [typeDisplay, marque, modele].filter(Boolean).join(' ') || 'TELEPHONE';

  // Panne déclarée
  const panneStr = (rep?.panneDeclaree || rep?.panne || rep?.constatTechnique || 'Non spécifiée').trim();

  // Devis approximatif & Versement
  const devisVal = Number(rep?.estimationDevis || rep?.totalTTC || 0);
  const acompteVal = Number(rep?.acomptePaye || rep?.montantPaye || 0);

  const formatDzDec = (n) => {
    const parts = Number(n || 0).toFixed(2).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return `${parts.join('.')} DA`;
  };

  const devisStr = formatDzDec(devisVal);
  const versementStr = formatDzDec(acompteVal);

  const is58 = cfg.receiptPaperWidth === '58mm';
  const cWidth = is58 ? 48 : Math.min(Number(cfg.receiptContentWidth) || 68, 70);
  const mLeft = cfg.receiptMarginLeft !== undefined ? cfg.receiptMarginLeft : 0;
  const docTitle = cfg.repairReceptionTitle || `RECEPTION N°: ${repNum}`;

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Bon de Réception - ${repNum}</title>
        <style>
          @page {
            margin: 0;
            size: auto;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            color: #000 !important;
            font-family: Arial, "Helvetica Neue", Helvetica, sans-serif;
            -webkit-print-color-adjust: exact !important;
          }
          body {
            width: ${cWidth}mm !important;
            max-width: ${cWidth}mm !important;
            margin-left: ${mLeft ? `${mLeft}mm` : '0mm'} !important;
            margin-right: auto !important;
            padding: 3mm 3.5mm 4mm 1mm;
            background: #fff;
            font-size: 11.5px;
            font-weight: 700;
            line-height: 1.35;
            text-align: center;
            box-sizing: border-box !important;
            word-break: break-word !important;
          }
          .logo-wrapper {
            text-align: center;
            margin: 0 auto 3px auto;
          }
          .store-logo-img {
            max-width: 120px;
            max-height: 55px;
            object-fit: contain;
            margin: 0 auto;
            display: block;
          }
          .store-name {
            font-size: 16px;
            font-weight: 900 !important;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 2px;
          }
          .store-sub {
            font-size: 11px;
            font-weight: 800 !important;
            text-transform: uppercase;
            margin-bottom: 2px;
          }
          .store-contact {
            font-size: 11px;
            font-weight: 800 !important;
            text-transform: uppercase;
            line-height: 1.25;
            margin-bottom: 1px;
          }
          .divider-double {
            border-top: 1px solid #000;
            border-bottom: 1px solid #000;
            height: 3px;
            margin: 6px auto;
            width: 96%;
          }
          .reception-block {
            text-align: center;
            margin: 2px 0;
          }
          .reception-title {
            font-size: 14.5px;
            font-weight: 900 !important;
            letter-spacing: 0.5px;
            margin-bottom: 3px;
          }
          .reception-line {
            font-size: 12px;
            font-weight: 700;
            margin-bottom: 2px;
          }
          .reception-line b {
            font-weight: 900 !important;
          }
          .object-section {
            text-align: center;
            margin: 2px 0;
          }
          .object-title {
            font-size: 13px;
            font-weight: 900 !important;
            margin-bottom: 4px;
          }
          .barcode-wrapper {
            text-align: center;
            margin: 3px auto 4px auto;
          }
          .barcode-img {
            max-width: 90%;
            height: 38px;
            object-fit: contain;
            margin: 0 auto;
            display: block;
          }
          .barcode-num {
            font-family: Arial, "Helvetica Neue", monospace, sans-serif;
            font-size: 12px;
            font-weight: 800;
            letter-spacing: 1px;
            margin-top: 2px;
          }
          .device-name {
            font-size: 13.5px;
            font-weight: 900 !important;
            text-transform: uppercase;
            margin: 4px 0 2px 0;
          }
          .info-row {
            font-size: 12px;
            font-weight: 800;
            margin-bottom: 2px;
          }
          .divider-dashed {
            border-top: 1.5px dashed #000;
            margin: 8px 0 4px 0;
            width: 100%;
          }
          .cut-space {
            height: 6mm;
          }
        </style>
      </head>
      <body>
        ${(cfg.repairShowLogo !== false && cfg.showReceiptLogo && cfg.storeLogo) ? `
          <div class="logo-wrapper">
            <img src="${cfg.storeLogo}" alt="Logo" class="store-logo-img" />
          </div>
        ` : ''}

        ${cfg.repairShowStoreHeader !== false ? `
          <div>
            <div class="store-name">${storeName}</div>
            <div class="store-sub">${storeSubtitle}</div>
            <div class="store-contact">${storeAddress}</div>
            <div class="store-contact">${phoneText}</div>
          </div>
          <div class="divider-double"></div>
        ` : ''}

        <div class="reception-block">
          <div class="reception-title">${docTitle}</div>
          ${docTitle !== `RECEPTION N°: ${repNum}` ? `<div class="reception-line">N° : <b>${repNum}</b></div>` : ''}
          <div class="reception-line">Date : ${dateStr}</div>
          <div class="reception-line">Client : ${clientNom}</div>
          <div class="reception-line">Tél : ${clientTel}</div>
          ${(cfg.repairShowTechnician !== false && (rep?.reparateurNom || rep?.technicien)) ? `
            <div class="reception-line">Technicien : ${(rep.reparateurNom || rep.technicien).toUpperCase()}</div>
          ` : ''}
        </div>

        <div class="divider-double"></div>

        <div class="object-section">
          <div class="object-title">Objet N° 1</div>
          ${(cfg.repairShowBarcode !== false && barcodeUrl) ? `
            <div class="barcode-wrapper">
              <img src="${barcodeUrl}" class="barcode-img" alt="${barcodeValue}" />
              <div class="barcode-num">${barcodeValue}</div>
            </div>
          ` : ''}
          ${cfg.repairShowDeviceType !== false ? `
            <div class="device-name">${appareilNom}</div>
          ` : ''}
          ${(rep?.numeroSerie && cfg.repairShowDeviceType !== false) ? `
            <div class="info-row">N° Série / IMEI : ${rep.numeroSerie}</div>
          ` : ''}
          ${cfg.repairShowIssue !== false ? `
            <div class="info-row">Pannes : ${panneStr}</div>
          ` : ''}
          ${cfg.repairShowEstimate !== false ? `
            <div class="info-row">Devis approximatif : ${devisStr}</div>
          ` : ''}
          ${cfg.repairShowAcompte !== false ? `
            <div class="info-row">Versement : ${versementStr}</div>
          ` : ''}
          ${(cfg.repairShowCodePattern !== false && rep?.motDePasseAppareil && String(rep.motDePasseAppareil).trim()) ? `
            <div class="info-row">Code / Schéma : ${String(rep.motDePasseAppareil).trim()}</div>
          ` : ''}
        </div>

        ${(cfg.repairShowConditions !== false && cfg.repairReceptionNotes) ? `
          <div class="divider-dashed"></div>
          <div style="font-size: 10px; font-weight: 700; text-align: center; line-height: 1.25; margin-top: 4px;">
            ${cfg.repairReceptionNotes.replace(/\n/g, '<br/>')}
          </div>
        ` : ''}

        ${cfg.repairShowSignatures !== false ? `
          <div style="display: flex; justify-content: space-between; gap: 8px; margin-top: 8px; font-size: 10px; font-weight: 800;">
            <div style="width: 48%; text-align: left;">
              <div>Signature Client :</div>
              <div style="height: 25px; border-bottom: 1px solid #000; margin-top: 2px;"></div>
            </div>
            <div style="width: 48%; text-align: right;">
              <div>Cachet Atelier :</div>
              <div style="height: 25px; border-bottom: 1px solid #000; margin-top: 2px;"></div>
            </div>
          </div>
        ` : ''}

        <div class="divider-dashed"></div>

        <div class="cut-space"></div>
      </body>
    </html>
  `;
}

/**
 * Génère le Bon de Livraison / Restitution & Facture SAV (Remise appareil au client ou Bon de retour)
 */
export function generateRepairDeliveryHtml(rep, isReturn = false, settings = null) {
  const cfg = settings || getPrinterSettings();
  const barcodeUrl = createBarcodeDataUrl(rep.numeroReparation || 'REP-0001', { width: 2, height: 40 });
  const dateObj = parseAppDate(rep.dateLivraison || Date.now());
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  const dateStr = `${day}/${month}/${year} à ${formatTime(dateObj)}`;

  let userStoredName = '';
  try {
    const rawUser = localStorage.getItem('commercepost_auth_user');
    if (rawUser) {
      const u = JSON.parse(rawUser);
      userStoredName = u?.nom || u?.username || '';
    }
  } catch (e) {}

  const pieces = rep.pieces || [];
  let totalPieces = 0;

  const piecesRows = pieces.map((p) => {
    const qte = isReturn ? -Math.abs(p.quantite || 1) : (p.quantite || 1);
    const pu = Number(p.prixUnitaire || 0);
    const tot = qte * pu;
    totalPieces += tot;

    return `
      <tr>
        <td colspan="4" style="padding-top: 3px; font-size: 12px; font-weight: 900; text-align: left;">
          ${(p.nom || 'Pièce de rechange').toUpperCase()}
        </td>
      </tr>
      <tr style="border-bottom: 1px dotted #999;">
        <td style="width: 40%;"></td>
        <td style="width: 15%; text-align: center; font-weight: 900;">${qte}</td>
        <td style="width: 22%; text-align: right; font-weight: 900;">${formatCurrencyDz(pu)}</td>
        <td style="width: 23%; text-align: right; font-weight: 900;">${formatCurrencyDz(tot)}</td>
      </tr>
    `;
  }).join('');

  const coutMainOeuvre = Number(rep.coutMainOeuvre || 0);
  const totalTTC = Number(rep.totalTTC || (totalPieces + coutMainOeuvre));
  const acompte = Number(rep.acomptePaye || 0);
  const netAPayer = Math.max(0, totalTTC - acompte);
  const montantPaye = Number(rep.montantPaye || netAPayer);
  const soldeRestant = Number(rep.montantReste ?? Math.max(0, totalTTC - acompte - montantPaye));

  const docTitle = isReturn 
    ? 'BON DE RETOUR SAV (AVOIR)' 
    : (cfg.repairDeliveryTitle || 'BON DE LIVRAISON & RESTITUTION SAV');

  const is58 = cfg.receiptPaperWidth === '58mm';
  const cWidth = is58 ? 48 : Math.min(Number(cfg.receiptContentWidth) || 68, 70);
  const mLeft = cfg.receiptMarginLeft !== undefined ? cfg.receiptMarginLeft : 0;

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${docTitle} - ${rep.numeroReparation}</title>
        <style>
          @page { margin: 0; size: auto; }
          * { box-sizing: border-box; margin: 0; padding: 0; color: #000 !important; font-family: Arial, "Helvetica Neue", sans-serif; -webkit-print-color-adjust: exact !important; }
          body { 
            width: ${cWidth}mm !important; 
            max-width: ${cWidth}mm !important; 
            margin-left: ${mLeft ? `${mLeft}mm` : '0mm'} !important; 
            margin-right: auto !important; 
            padding: 2mm 3.5mm 4mm 1mm; 
            background: #fff; 
            font-size: 11.5px; 
            font-weight: 900 !important; 
            line-height: 1.25; 
            box-sizing: border-box !important;
            word-break: break-word !important;
          }
          .text-center { text-align: center; }
          .logo-wrapper { text-align: center; margin: 0 auto 4px auto; }
          .store-logo-img { max-width: 130px; max-height: 65px; object-fit: contain; margin: 0 auto; display: block; filter: grayscale(100%); }
          .store-title { font-size: 17px; font-weight: 900 !important; text-transform: uppercase; margin-bottom: 1px; }
          .store-sub { font-size: 12px; font-weight: 900 !important; text-transform: uppercase; margin-bottom: 2px; }
          .store-contact { font-size: 11px; font-weight: 900 !important; }
          .doc-title { font-size: 13px; font-weight: 900 !important; text-transform: uppercase; margin: 4px 0 2px 0; letter-spacing: 0.2px; }
          .rep-num { font-size: 15px; font-weight: 900 !important; letter-spacing: 0.8px; margin-bottom: 2px; }
          .divider-dashed { width: 100%; border-top: 1.5px dashed #000; margin: 4px 0; font-size: 0; }
          .section-title { font-size: 11.5px; font-weight: 900 !important; text-transform: uppercase; margin-bottom: 2px; text-decoration: underline; }
          .info-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 4px; padding: 1.5px 0; font-size: 11.5px; width: 100%; box-sizing: border-box; }
          .info-label { font-weight: 900 !important; text-transform: uppercase; white-space: nowrap; flex-shrink: 0; }
          .info-val { font-weight: 900 !important; text-align: right; word-break: break-word; max-width: 65%; }
          table.items-table { width: 100%; border-collapse: collapse; margin: 3px 0; font-size: 11.5px; box-sizing: border-box; }
          table.items-table th { padding: 3px 0; font-size: 10.5px; font-weight: 900 !important; text-transform: uppercase; border-bottom: 1px solid #000; }
          .totals-table { width: 100%; border-collapse: collapse; margin: 3px 0; box-sizing: border-box; }
          .totals-table td { padding: 2px 0; font-size: 12.5px; font-weight: 900 !important; }
          .barcode-wrapper { text-align: center; margin: 6px auto 3px auto; }
          .barcode-img { max-width: 85%; height: 40px; object-fit: contain; margin: 0 auto; display: block; }
          .barcode-num { font-family: monospace; font-size: 12.5px; letter-spacing: 1px; margin-top: 2px; }
          .signature-box { display: flex; justify-content: space-between; gap: 8px; margin-top: 8px; font-size: 10.5px; font-weight: 900 !important; width: 100%; box-sizing: border-box; }
          .signature-col { width: 48%; }
          .sign-line { width: 100%; height: 28px; border-bottom: 1px solid #000; margin-top: 2px; }
          .cut-space { height: 5mm; }
        </style>
      </head>
      <body>
        ${(cfg.repairShowLogo !== false && cfg.showReceiptLogo && cfg.storeLogo) ? `
          <div class="logo-wrapper">
            <img src="${cfg.storeLogo}" alt="Logo" class="store-logo-img" />
          </div>
        ` : ''}

        ${cfg.repairShowStoreHeader !== false ? `
          <div class="text-center">
            <div class="store-title">${cfg.storeName || 'COMMERCE PRO'}</div>
            ${cfg.storeSubtitle ? `<div class="store-sub">${cfg.storeSubtitle}</div>` : ''}
            ${cfg.storeAddress ? `<div class="store-contact">${cfg.storeAddress}</div>` : ''}
            ${cfg.storeCity ? `<div class="store-contact">${cfg.storeCity}</div>` : ''}
            ${cfg.storePhone ? `<div class="store-contact">Tél: ${cfg.storePhone}</div>` : ''}
          </div>
          <div class="divider-dashed"></div>
        ` : ''}

        <div class="text-center">
          <div class="doc-title">${docTitle}</div>
          <div class="rep-num">N° : ${rep.numeroReparation}</div>
          <div style="font-size: 11.5px; font-weight: 900;">Date de restitution : ${dateStr}</div>
        </div>

        <div class="divider-dashed"></div>

        <div>
          <div class="info-row">
            <span class="info-label">Client :</span>
            <span class="info-val">${(rep.clientNom || 'Client Comptoir').toUpperCase()}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Téléphone :</span>
            <span class="info-val">${rep.clientTelephone || '-'}</span>
          </div>
          ${cfg.repairShowDeviceType !== false ? `
            <div class="info-row">
              <span class="info-label">Appareil :</span>
              <span class="info-val">${rep.appareilType || 'Téléphone'} ${rep.marque || ''} ${rep.modele || ''}</span>
            </div>
            ${rep.numeroSerie ? `
              <div class="info-row">
                <span class="info-label">N° Série / IMEI :</span>
                <span class="info-val">${rep.numeroSerie}</span>
              </div>
            ` : ''}
          ` : ''}
          ${cfg.repairShowTechnician !== false ? `
            <div class="info-row">
              <span class="info-label">Technicien SAV :</span>
              <span class="info-val">${(rep.reparateurNom || rep.technicien || rep.creePar || userStoredName || 'Atelier SAV').toUpperCase()}</span>
            </div>
          ` : ''}
        </div>

        <div class="divider-dashed"></div>

        ${cfg.repairShowPartsTable !== false ? `
          <div>
            ${pieces.length > 0 ? `
              <div class="section-title">PIÈCES DE RECHANGE UTILISÉES</div>
              <table class="items-table">
                <thead>
                  <tr>
                    <th style="width: 40%; text-align: left;">LIBELLE</th>
                    <th style="width: 15%; text-align: center;">QTE</th>
                    <th style="width: 22%; text-align: right;">P.U</th>
                    <th style="width: 23%; text-align: right;">TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  ${piecesRows}
                </tbody>
              </table>
            ` : `
              <div style="font-size: 12px; font-weight: 800; padding: 2px 0;">
                Intervention technique & réparation en atelier (Sans pièce de rechange)
              </div>
            `}
          </div>
          <div class="divider-dashed"></div>
        ` : ''}

        <div>
          <table class="totals-table">
            <tr>
              <td>Total Général (TTC) :</td>
              <td style="text-align: right;">${formatCurrencyDz(totalTTC)} DA</td>
            </tr>
            ${cfg.repairShowAcompte !== false ? `
              <tr>
                <td>Acompte déjà versé :</td>
                <td style="text-align: right;">-${formatCurrencyDz(acompte)} DA</td>
              </tr>
            ` : ''}
            <tr style="font-size: 14.5px;">
              <td style="padding: 2px 0;">Net Réglé (Comptant) :</td>
              <td style="text-align: right;">${formatCurrencyDz(montantPaye)} DA</td>
            </tr>
            ${(cfg.repairShowSoldeDette !== false && soldeRestant > 0) ? `
              <tr style="border-top: 1.5px dashed #000; color: #b91c1c;">
                <td style="padding-top: 2px;">Reste à payer (Dette) :</td>
                <td style="text-align: right; padding-top: 2px; font-size: 14px;">${formatCurrencyDz(soldeRestant)} DA</td>
              </tr>
            ` : ''}
          </table>
        </div>

        <div class="divider-dashed"></div>

        ${(cfg.repairShowBarcode !== false && barcodeUrl) ? `
          <div class="barcode-wrapper">
            <img src="${barcodeUrl}" class="barcode-img" alt="${rep.numeroReparation}" />
            <div class="barcode-num">${rep.numeroReparation}</div>
          </div>
        ` : ''}

        ${(cfg.repairShowWarranty !== false && cfg.repairWarrantyText) ? `
          <div style="font-size: 11px; font-weight: 800; text-align: center; margin-top: 3px; line-height: 1.3;">
            ${cfg.repairWarrantyText.replace(/\n/g, '<br/>')}
          </div>
        ` : ''}

        ${cfg.repairShowSignatures !== false ? `
          <div class="signature-box">
            <div class="signature-col">
              <div>Bon pour restitution :</div>
              <div class="sign-line"></div>
            </div>
            <div class="signature-col" style="text-align: right;">
              <div>Responsable Atelier :</div>
              <div class="sign-line"></div>
            </div>
          </div>
        ` : ''}

        <div class="cut-space"></div>
      </body>
    </html>
  `;
}

/**
 * Génère le Devis Estimatif Client (Format Ticket 80mm ou Document SAV)
 */
export function generateRepairEstimateHtml(rep, settings = null) {
  const cfg = settings || getPrinterSettings();
  const barcodeUrl = createBarcodeDataUrl(rep.numeroReparation || 'REP-0001', { width: 2, height: 40 });
  const dateStr = parseAppDate(rep.dateReception || Date.now()).toLocaleDateString('fr-DZ');
  const pieces = Array.isArray(rep.pieces) ? rep.pieces : [];
  const coutPieces = Number(rep.coutPieces || 0);
  const coutMO = Number(rep.coutMainOeuvre || 0);
  const devis = Number(rep.estimationDevis || (coutPieces + coutMO) || 0);

  const is58 = cfg.receiptPaperWidth === '58mm';
  const cWidth = is58 ? 48 : Math.min(Number(cfg.receiptContentWidth) || 68, 70);
  const mLeft = cfg.receiptMarginLeft !== undefined ? cfg.receiptMarginLeft : 0;
  const docTitle = cfg.repairEstimateTitle || '★ DEVIS ESTIMATIF RÉPARATION ★';

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Devis Réparation - ${rep.numeroReparation}</title>
        <style>
          @page { margin: 0; size: auto; }
          * { box-sizing: border-box; margin: 0; padding: 0; color: #000 !important; font-family: Arial, "Helvetica Neue", sans-serif; -webkit-print-color-adjust: exact !important; }
          body { 
            width: ${cWidth}mm !important; 
            max-width: ${cWidth}mm !important; 
            margin-left: ${mLeft ? `${mLeft}mm` : '0mm'} !important; 
            margin-right: auto !important; 
            padding: 3mm 3.5mm 4mm 1mm; 
            background: #fff; 
            font-size: 11.5px; 
            font-weight: 800; 
            line-height: 1.3; 
            box-sizing: border-box !important;
            word-break: break-word !important;
          }
          .text-center { text-align: center; }
          .store-title { font-size: 16px; font-weight: 900; text-transform: uppercase; margin-bottom: 1px; }
          .doc-title { font-size: 13px; font-weight: 900; margin: 4px 0 2px 0; letter-spacing: 0.2px; word-break: break-word; }
          .divider { border-top: 1.5px dashed #000; margin: 4px 0; }
          .info-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 4px; margin-bottom: 2px; width: 100%; box-sizing: border-box; }
          .info-row span:first-child { font-weight: 900; text-transform: uppercase; white-space: nowrap; flex-shrink: 0; }
          .info-row span:last-child { text-align: right; word-break: break-word; max-width: 65%; font-weight: 800; }
          .table { width: 100%; border-collapse: collapse; margin: 4px 0; box-sizing: border-box; }
          .table th, .table td { border-bottom: 1px solid #ddd; padding: 2.5px 0; font-size: 11px; }
          .total-box { border: 1.5px solid #000; padding: 5px 3px; margin: 5px 0; text-align: center; font-size: 13.5px; font-weight: 900; word-break: break-word; }
        </style>
      </head>
      <body>
        ${(cfg.repairShowLogo !== false && cfg.showReceiptLogo && cfg.storeLogo) ? `
          <div style="text-align: center; margin-bottom: 4px;">
            <img src="${cfg.storeLogo}" alt="Logo" style="max-width: 120px; max-height: 50px; object-fit: contain; margin: 0 auto; display: block;" />
          </div>
        ` : ''}

        ${cfg.repairShowStoreHeader !== false ? `
          <div class="text-center">
            <div class="store-title">${cfg.storeName || 'COMMERCE PRO'}</div>
            <div>${cfg.storePhone ? 'Tél: ' + cfg.storePhone : ''}</div>
          </div>
          <div class="divider"></div>
        ` : ''}

        <div class="text-center">
          <div class="doc-title">${docTitle}</div>
          <div style="font-size: 14px; font-weight: 900;">${rep.numeroReparation}</div>
          <div>Date : ${dateStr}</div>
        </div>
        <div class="divider"></div>
        <div>
          <div class="info-row"><span>Client :</span><span>${rep.clientNom || 'Client'}</span></div>
          <div class="info-row"><span>Téléphone :</span><span>${rep.clientTelephone || '-'}</span></div>
          ${cfg.repairShowDeviceType !== false ? `
            <div class="info-row"><span>Appareil :</span><span>${rep.marque || ''} ${rep.modele || ''}</span></div>
          ` : ''}
          ${cfg.repairShowIssue !== false ? `
            <div class="info-row"><span>Panne :</span><span>${rep.panneDeclaree || '-'}</span></div>
          ` : ''}
        </div>
        <div class="divider"></div>
        <div class="total-box">
          TOTAL DEVIS ESTIMÉ : ${formatCurrencyDz(devis)} DA
        </div>
        ${(cfg.repairShowConditions !== false && cfg.repairEstimateText) ? `
          <div style="font-size: 10px; text-align: justify; margin-top: 5px; line-height: 1.25;">
            ${cfg.repairEstimateText.replace(/\n/g, '<br/>')}
          </div>
        ` : ''}
        ${(cfg.repairShowBarcode !== false && barcodeUrl) ? `
          <div class="text-center" style="margin-top: 6px;"><img src="${barcodeUrl}" style="max-width: 80%; height: 35px;" /></div>
        ` : ''}
      </body>
    </html>
  `;
}

/**
 * Génère la Fiche Atelier Interne de Réparation (Fiche Suivi Technicien)
 */
export function generateRepairWorkshopSheetHtml(rep, settings = null) {
  const cfg = settings || getPrinterSettings();
  const barcodeUrl = createBarcodeDataUrl(rep.numeroReparation || 'REP-0001', { width: 2, height: 40 });
  const pieces = Array.isArray(rep.pieces) ? rep.pieces : [];

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Fiche Atelier - ${rep.numeroReparation}</title>
        <style>
          @page { margin: 10mm; size: A4 portrait; }
          * { box-sizing: border-box; margin: 0; padding: 0; color: #000; font-family: Arial, sans-serif; }
          body { padding: 15px; font-size: 12px; line-height: 1.4; }
          .header { display: flex; justify-content: space-between; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 12px; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 12px; }
          .box { border: 1px solid #999; border-radius: 6px; padding: 8px; }
          .title { font-weight: 900; text-transform: uppercase; font-size: 13px; margin-bottom: 4px; border-bottom: 1px solid #ddd; padding-bottom: 3px; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th, td { border: 1px solid #999; padding: 5px; font-size: 11px; }
          th { background: #eee; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1 style="font-size: 20px; font-weight: 900;">${cfg.storeName || 'COMMERCE PRO'} - ATELIER SAV</h1>
            <p>FICHE TECHNIQUE DE SUIVI D'INTERVENTION</p>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 18px; font-weight: 900;">${rep.numeroReparation}</div>
            <div>Date : ${parseAppDate(rep.dateReception || Date.now()).toLocaleDateString('fr-DZ')}</div>
            ${barcodeUrl ? `<img src="${barcodeUrl}" style="height: 35px; margin-top: 4px;" />` : ''}
          </div>
        </div>

        <div class="grid">
          <div class="box">
            <div class="title">CLIENT</div>
            <div><strong>Nom :</strong> ${rep.clientNom || '-'}</div>
            <div><strong>Téléphone :</strong> ${rep.clientTelephone || '-'}</div>
          </div>
          <div class="box">
            <div class="title">ÉQUIPEMENT</div>
            <div><strong>Appareil :</strong> ${rep.appareilType || 'Smartphone'} ${rep.marque || ''} ${rep.modele || ''}</div>
            <div><strong>N° Série / IMEI :</strong> ${rep.numeroSerie || '-'}</div>
            <div><strong>Code PIN / Mot de passe :</strong> ${rep.motDePasseAppareil || 'Aucun'}</div>
            <div><strong>Accessoires :</strong> ${rep.accessoires || 'Aucun'}</div>
          </div>
        </div>

        <div class="box" style="margin-bottom: 12px;">
          <div class="title">SYMPTÔMES DÉCLARÉS & DIAGNOSTIC</div>
          <p><strong>Panne :</strong> ${rep.panneDeclaree || 'À diagnostiquer'}</p>
          ${rep.constatTechnique ? `<p style="margin-top: 5px;"><strong>Constat Technique :</strong> ${rep.constatTechnique}</p>` : ''}
        </div>

        <div class="box">
          <div class="title">TRAVAUX & PIÈCES UTILISÉES</div>
          <table>
            <thead>
              <tr>
                <th>Pièce / Opération</th>
                <th style="width: 15%; text-align: center;">Quantité</th>
                <th style="width: 20%; text-align: right;">P.U (DA)</th>
                <th style="width: 20%; text-align: right;">Total (DA)</th>
              </tr>
            </thead>
            <tbody>
              ${pieces.map(p => `
                <tr>
                  <td>${p.nom}</td>
                  <td style="text-align: center;">${p.quantite}</td>
                  <td style="text-align: right;">${formatCurrencyDz(p.prixUnitaire)}</td>
                  <td style="text-align: right;">${formatCurrencyDz(Number(p.quantite) * Number(p.prixUnitaire))}</td>
                </tr>
              `).join('')}
              <tr>
                <td colspan="3"><strong>Main d'œuvre atelier</strong></td>
                <td style="text-align: right;"><strong>${formatCurrencyDz(rep.coutMainOeuvre || 0)} DA</strong></td>
              </tr>
              <tr style="font-weight: 900; background: #eee;">
                <td colspan="3">TOTAL GÉNÉRAL TTC</td>
                <td style="text-align: right;">${formatCurrencyDz(rep.totalTTC || 0)} DA</td>
              </tr>
            </tbody>
          </table>
        </div>
      </body>
    </html>
  `;
}

