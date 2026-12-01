/* Language support (English / French). Each UI string is written once in each language right where
   it is used: tr('English', 'Français'). The language is chosen once at page load; switching reloads. */

const KEY = 'cl_lang';

function detect() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v === 'en' || v === 'fr') return v;
  } catch {}
  return /^fr\b/i.test(navigator.language || '') ? 'fr' : 'en';
}

export const LANG = detect();
export const FR = LANG === 'fr';
/** Locale for numbers and dates. */
export const LOCALE = FR ? 'fr-FR' : 'en-US';

/** French typography: no-break space before : ; ? ! and inside « ». Skips HTML tags/attributes. */
export function frType(s) {
  if (!FR || typeof s !== 'string') return s;
  return s.replace(/(<[^>]*>)|([^<]+)/g, (m, tag, text) =>
    tag ? tag : text.replace(/ ([:;?!»%$])/g, ' $1').replace(/« /g, '« ')
  );
}

/** Pick the string for the current language. */
export const tr = (en, fr) => (FR ? frType(fr) : en);

export function setLang(l) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {}
  location.reload();
}

/** Short timeframe label shown to people (French: 1j = jour, 1sem = semaine). Internal values stay 1d / 1w. */
export const tfShort = (t) => (FR ? { '1d': '1j', '1w': '1sem' }[t] || t : t);
