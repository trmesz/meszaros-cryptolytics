/* UI core: router (spaces and side panels), beginner mode, "What does this mean?" boxes, glossary dialog, data-source panel. */

import { $, $$, esc, store, fmtTime, ago } from './util.js';
import { GLOSSARY } from './glossary.js';
import { SOURCES, onStatus, getStatus, statusText } from './data.js';
import { LANG, FR, tr, setLang, frType, tfShort } from './i18n.js';

/* ---------------- Beginner mode ---------------- */

export const isBeginner = () => store.get('beginner', true) !== false;

export function setBeginner(on) {
  store.set('beginner', on);
  document.body.classList.toggle('pro', !on);
  const b = $('#modeBtn');
  b.setAttribute('aria-pressed', String(on));
  $('#modeLbl').textContent = on ? tr('Beginner mode: on', 'Mode débutant : activé') : tr('Beginner mode: off', 'Mode débutant : désactivé');
  $$('details.explain').forEach((d) => (d.open = on));
  document.dispatchEvent(new CustomEvent('modechange', { detail: { beginner: on } }));
}

/**
 * "What does this mean?" box.
 * @param {string} key glossary key
 * @param {string} [now] optional sentence about the current value ("Right now: …")
 * @param {string} [label] optional custom summary text
 */
export function explain(key, now = '', label = tr('What does this mean?', 'Qu’est-ce que ça veut dire ?')) {
  const g = GLOSSARY[key];
  const text = g ? g.short : '';
  return `<details class="explain"${isBeginner() ? ' open' : ''}><summary>${esc(label)}</summary><div>${text ? `<p>${esc(text)}</p>` : ''}${
    now ? `<p class="now">${now}</p>` : ''
  }${g ? `<button type="button" class="linkbtn" data-term="${key}">${tr(`More about “${esc(g.term)}”`, `En savoir plus : « ${esc(g.term)} »`)}</button>` : ''}</div></details>`;
}

/** Free-text explanation box (when there is no single glossary term). */
export function explainText(html, label = tr('What does this mean?', 'Qu’est-ce que ça veut dire ?')) {
  return `<details class="explain"${isBeginner() ? ' open' : ''}><summary>${esc(label)}</summary><div>${html}</div></details>`;
}

/** Inline glossary term button. */
export const term = (key, text) => `<button type="button" class="term" data-term="${key}">${esc(text || GLOSSARY[key]?.term || key)}</button>`;

/* ---------------- Glossary dialog ---------------- */

export function openTerm(key) {
  const g = GLOSSARY[key];
  if (!g) return;
  const d = $('#termDlg');
  $('#termBody').innerHTML = `<h2 id="termTitle">${esc(g.term)}</h2><p>${esc(g.short)}</p>${g.more ? `<p>${esc(g.more)}</p>` : ''}${
    g.example ? `<p class="info"><b>${tr('Example:', 'Exemple :')}</b> ${esc(g.example)}</p>` : ''
  }`;
  if (typeof d.showModal === 'function') d.showModal();
  else d.setAttribute('open', '');
}

/* ---------------- Toast ---------------- */

let toastT;
export function toast(msg) {
  let t = $('#toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 3500);
}

/* ---------------- Router ---------------- */

/* A space is one entry of the menu: one page made of one or more sections, shown together. Every section
   keeps its own address (#/feargreed, #/analysis…), which opens its space and scrolls to it.
   A side panel (#/checklist, #/risk, #/glossary) opens on top of the space you are in, which stays as it is. */
const pages = new Map(); // id -> { mod, inited, space: [section ids] } or { mod, inited, over: default space } for a panel
const MOVED = { paper: 'signals' }; // old addresses that people may have bookmarked
let current = null; // first section of the space on screen
let backTo = ''; // address of that space, put back when a side panel closes
let firstRoute = true;
let stopLanding = null;

/** @param {Record<string, object>} mods section id -> module, in page order */
export function registerSpace(mods) {
  const space = Object.keys(mods);
  for (const id of space) pages.set(id, { mod: mods[id], inited: false, space });
}

/** @param {string} over space to show underneath when the panel is opened directly from a link */
export function registerPanel(id, mod, over) {
  pages.set(id, { mod, inited: false, over });
  const dlg = $('#page-' + id);
  dlg.addEventListener('click', (e) => (e.target === dlg || e.target.closest('[data-close]')) && dlg.close());
  dlg.addEventListener('close', () => {
    // Closed by hand: the address goes back to the page underneath. (If you went elsewhere, it already changed.)
    if (dlg.open || parseHash().id !== id) return;
    history.replaceState(null, '', backTo);
    setTitle(current);
  });
}

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#\/?/, '');
  const [id, qs] = raw.split('?');
  return { id: MOVED[id] || id || 'home', params: Object.fromEntries(new URLSearchParams(qs || '')) };
}

export function go(id, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const target = '#/' + id + (qs ? '?' + qs : '');
  if (location.hash === target) route();
  else location.hash = target;
}

const heading = (id) => $('#page-' + id).querySelector('h1, h2');
const setTitle = (id) => (document.title = heading(id).textContent + ' · Meszaros');

function start(id, params) {
  const p = pages.get(id);
  try {
    if (!p.inited) {
      p.inited = true;
      p.mod.init($('#page-' + id), params);
    }
    p.mod.show?.(params);
  } catch (e) {
    console.error(e);
  }
}

function route(e) {
  let { id, params } = parseHash();
  if (!pages.has(id)) id = 'home';
  stopLanding?.();
  const from = e?.oldURL ? new URL(e.oldURL).hash : '';
  const came = from && pages.get(parseHash(from).id);
  if (pages.get(id).space) {
    $$('dialog[open]').forEach((d) => d.close());
    if (came?.over && location.hash === backTo) return setTitle(current); // "back" out of a panel: the page never left
    return showSpace(id, params);
  }

  // A panel replaces another panel, but opens above a trade being prepared, which is still there afterwards.
  $$('dialog[open]:not(.ticket)').forEach((d) => d.close());
  if (came?.space) backTo = from;
  if (!current) {
    backTo = '#/' + pages.get(id).over;
    showSpace(pages.get(id).over, {});
  }
  setTitle(id);
  start(id, params);
  $('#page-' + id).showModal();
}

function showSpace(id, params) {
  const { space } = pages.get(id);
  const main = space[0];
  const changed = current !== main;
  if (current && changed)
    for (const s of pages.get(current).space) {
      pages.get(s).mod.hide?.();
      $('#page-' + s).hidden = true;
    }
  current = main;
  for (const s of space) $('#page-' + s).hidden = false;
  $$('.side a').forEach((a) => (a.dataset.page === main ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  setTitle(main);
  window.scrollTo({ top: 0, behavior: 'instant' });
  // Move focus to the new heading for keyboard/screen-reader users (not on first load).
  if (!firstRoute && (changed || id !== main)) heading(id).focus({ preventScroll: true });
  firstRoute = false;
  for (const s of space) start(s, params);
  if (id !== main) landOn($('#page-' + id));
}

/** Scroll to a section, and stay on it while what is above it is still loading and pushing it down. */
function landOn(sec) {
  const jump = () => sec.scrollIntoView({ block: 'start', behavior: 'instant' });
  const ro = new ResizeObserver(jump);
  const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const stop = () => {
    ro.disconnect();
    clearTimeout(timer);
    events.forEach((ev) => removeEventListener(ev, stop));
    stopLanding = null;
  };
  const timer = setTimeout(stop, 4000);
  events.forEach((ev) => addEventListener(ev, stop, { passive: true }));
  stopLanding = stop;
  jump();
  ro.observe($('#main'));
}

export function startRouter() {
  window.addEventListener('hashchange', route);
  route();
}

/* ---------------- Sources panel ---------------- */

function renderSources(st) {
  const keys = Object.keys(SOURCES);
  const bad = keys.filter((k) => st[k].ok === false).length;
  const good = keys.filter((k) => st[k].ok === true).length;
  // Sources a page never calls stay "not used yet" (grey), they do not keep the header on "Connecting…".
  $('#srcSum').innerHTML = keys
    .map((k) => `<span class="dot ${st[k].ok == null ? '' : st[k].ok ? 'ok' : 'bad'}" aria-hidden="true"></span>`)
    .join('') + `<span>${bad ? tr(bad + ' source' + (bad > 1 ? 's' : '') + ' failing', bad + ' source' + (bad > 1 ? 's' : '') + ' en échec') : good ? tr('Live data', 'Données en direct') : tr('Connecting…', 'Connexion…')}</span>`;
  $('#srcList').innerHTML = keys
    .map((k) => {
      const s = st[k];
      return `<li><div class="flex" style="gap:6px"><span class="dot ${s.ok == null ? 'wait' : s.ok ? 'ok' : 'bad'}" aria-hidden="true"></span><b>${esc(SOURCES[k].name)}</b><span class="muted">${esc(
        statusText(k)
      )}</span></div><div class="muted">${esc(SOURCES[k].long)}</div>${s.ts ? `<div class="muted">${tr('Last successful update:', 'Dernière mise à jour réussie :')} ${fmtTime(s.ts)}</div>` : ''}${
        s.ok === false ? `<div class="down">${esc(s.err)}</div>` : ''
      }</li>`;
    })
    .join('');
}

export function initChrome() {
  // Language: html lang, static texts (data-fr attributes), picker.
  document.documentElement.lang = LANG;
  if (FR) {
    document.querySelectorAll('[data-fr]').forEach((el) => (el.innerHTML = frType(el.dataset.fr)));
    document.querySelectorAll('[data-fr-label]').forEach((el) => el.setAttribute('aria-label', el.dataset.frLabel));
    document.querySelectorAll('[data-fr-ph]').forEach((el) => el.setAttribute('placeholder', el.dataset.frPh));
    const md = document.querySelector('meta[name="description"]');
    if (md && md.dataset.fr) md.setAttribute('content', md.dataset.fr);
  }
  const ls = $('#langSel');
  ls.value = LANG;
  ls.addEventListener('change', () => setLang(ls.value));

  // Beginner mode
  setBeginner(isBeginner());
  $('#modeBtn').addEventListener('click', () => setBeginner(!isBeginner()));

  // Sources
  onStatus(renderSources);
  setInterval(() => renderSources(getStatus()), 15000);
  document.addEventListener('click', (e) => {
    const d = $('#sources');
    if (d.open && !d.contains(e.target)) d.open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#sources').open) {
      $('#sources').open = false;
      $('#sources summary').focus();
    }
  });

  // Glossary links + navigation links anywhere
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-term]');
    if (t) {
      e.preventDefault();
      openTerm(t.dataset.term);
      return;
    }
    const g = e.target.closest('[data-go]');
    if (g) {
      e.preventDefault();
      const params = {};
      for (const [k, v] of Object.entries(g.dataset)) if (k.startsWith('p') && k.length > 1) params[k[1].toLowerCase() + k.slice(2)] = v;
      go(g.dataset.go, params);
    }
  });
  const dlg = $('#termDlg');
  $('#termClose').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });

  // Keep sticky offsets right when the header wraps.
  const hdr = $('.top');
  const setH = () => document.documentElement.style.setProperty('--hh', hdr.offsetHeight + 'px');
  setH();
  new ResizeObserver(setH).observe(hdr);
}

/* ---------------- shared bits ---------------- */

/** Coin <input> with datalist, validated against the Binance list. */
export function coinField(id, label, value = 'BTC', hint = tr('Type a coin symbol, e.g. BTC, ETH, SOL.', 'Tapez le symbole d’une crypto, par ex. BTC, ETH, SOL.')) {
  return `<div><label for="${id}">${esc(label)}</label><input id="${id}" list="coinList" value="${esc(value)}" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" aria-describedby="${id}-h"><div class="hint" id="${id}-h">${esc(hint)}</div></div>`;
}

export function normCoin(v) {
  return String(v || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/USDT$/, '');
}

export function tfSeg(name, selected = '1h', list = ['15m', '1h', '4h', '1d', '1w'], legend = tr('Timeframe (one candle =)', 'Unité de temps (une bougie =)')) {
  const names = FR
    ? { '15m': '15 minutes', '1h': '1 heure', '4h': '4 heures', '1d': '1 jour', '1w': '1 semaine' }
    : { '15m': '15 min', '1h': '1 hour', '4h': '4 hours', '1d': '1 day', '1w': '1 week' };
  return `<fieldset class="tfset" style="border:0;padding:0;margin:0"><legend class="lbl" style="padding:0">${esc(legend)}</legend><div class="seg" role="radiogroup">${list
    .map(
      (t) =>
        `<label title="${names[t]}"><input type="radio" name="${name}" value="${t}" aria-label="${names[t]}"${t === selected ? ' checked' : ''}><span aria-hidden="true">${tfShort(t)}</span></label>`
    )
    .join('')}</div></fieldset>`;
}

/** Short timeframe label shown to people (French: 1j, 1s). The internal value stays 1d / 1w. */
export { tfShort };

export const segValue = (root, name) => root.querySelector(`input[name="${name}"]:checked`)?.value;
