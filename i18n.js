// Mini-i18n: Texte über data-i18n, Sprache in localStorage, Standard aus dem Browser.
let dict = {};
let lang = localStorage.getItem('nc-lang') || (navigator.language || 'de').slice(0, 2);
const subs = [];
const LOCALE = { de: 'de-DE', en: 'en-GB' };

export const t = (key) => (key === '_locale' ? LOCALE[lang] : (dict[lang] && dict[lang][key]) || (dict.de && dict.de[key]) || '');
export const onLang = (fn) => subs.push(fn);

function apply() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const v = t(el.dataset.i18n);
    if (v) el.textContent = v;
  });
  const btn = document.getElementById('lang');
  if (btn) btn.textContent = lang === 'de' ? 'EN' : 'DE';
  subs.forEach((fn) => fn(lang));
}

export function setupLang(strings) {
  dict = strings;
  if (!dict[lang]) lang = 'de';
  const btn = document.getElementById('lang');
  if (btn) btn.addEventListener('click', () => {
    lang = lang === 'de' ? 'en' : 'de';
    localStorage.setItem('nc-lang', lang);
    apply();
  });
  apply();
}
