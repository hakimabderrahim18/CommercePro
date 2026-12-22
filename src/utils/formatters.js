export const CURRENCY = 'DA'; // Dinar Algérien (DZD)

/**
 * Formate un montant numérique en Dinars Algériens (DA) avec 3 décimales
 * @param {number|string} amount 
 * @param {boolean} withSymbol 
 * @param {number} decimals 
 * @returns {string} Ex: "15 000,000 DA" ou "15 000,000"
 */
export function formatMoney(amount, withSymbol = true, decimals = 3) {
  const val = Number(amount) || 0;
  const formatted = val.toLocaleString('fr-DZ', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return withSymbol ? `${formatted} ${CURRENCY}` : formatted;
}

export function formatPrice(amount, decimals = 3) {
  const val = Number(amount) || 0;
  return val.toLocaleString('fr-DZ', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export const TIME_FORMAT_STORAGE_KEY = 'commercepost_time_format';
export const TIME_OFFSET_STORAGE_KEY = 'commercepost_time_offset_ms';

export function getTimeOffsetMs() {
  try {
    return Number(localStorage.getItem(TIME_OFFSET_STORAGE_KEY)) || 0;
  } catch (e) {
    return 0;
  }
}

export function getAppNow() {
  return new Date(Date.now() + getTimeOffsetMs());
}

export function getAppNowIso() {
  return getAppNow().toISOString();
}

export function parseAppDate(dateInput) {
  if (!dateInput) return new Date(NaN);
  if (dateInput instanceof Date) return dateInput;
  const str = String(dateInput).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(str)) {
    return new Date(str.replace(' ', 'T') + 'Z');
  }
  return new Date(str);
}

export function toDateTimeLocalValue(dateInput = getAppNow()) {
  const d = parseAppDate(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function setAppDateTime(targetDate) {
  const target = targetDate instanceof Date ? targetDate : new Date(targetDate);
  if (Number.isNaN(target.getTime())) return 0;
  const offsetMs = target.getTime() - Date.now();
  try {
    localStorage.setItem(TIME_OFFSET_STORAGE_KEY, String(offsetMs));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('app:time-format-updated', { detail: { offsetMs } }));
      window.dispatchEvent(new CustomEvent('app:refresh-data', { detail: { type: 'clock-updated' } }));
    }
  } catch (e) {}
  return offsetMs;
}

export function resetAppDateTime() {
  try {
    localStorage.setItem(TIME_OFFSET_STORAGE_KEY, '0');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('app:time-format-updated', { detail: { offsetMs: 0 } }));
      window.dispatchEvent(new CustomEvent('app:refresh-data', { detail: { type: 'clock-updated' } }));
    }
  } catch (e) {}
  return 0;
}

export function getTimeFormat() {
  try {
    return localStorage.getItem(TIME_FORMAT_STORAGE_KEY) === '12h' ? '12h' : '24h';
  } catch (e) {
    return '24h';
  }
}

export function setTimeFormat(format) {
  const clean = format === '12h' ? '12h' : '24h';
  try {
    localStorage.setItem(TIME_FORMAT_STORAGE_KEY, clean);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('app:time-format-updated', { detail: { timeFormat: clean } }));
    }
  } catch (e) {}
  return clean;
}

export function formatTime(dateInput) {
  if (!dateInput) return '-';
  const d = parseAppDate(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const fmt = getTimeFormat();
  const mins = String(d.getMinutes()).padStart(2, '0');
  if (fmt === '12h') {
    const h24 = d.getHours();
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 || 12;
    return `${String(h12).padStart(2, '0')}:${mins} ${ampm}`;
  }
  return `${String(d.getHours()).padStart(2, '0')}:${mins}`;
}

export function formatDateTime(dateInput, locale = 'fr-FR', dateOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }) {
  if (!dateInput) return '-';
  const d = parseAppDate(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return `${d.toLocaleDateString(locale, dateOptions)} ${formatTime(d)}`;
}
