/* Searchable glossary. */

import { $, esc, debounce } from '../util.js';
import { GLOSSARY, glossaryKeys } from '../glossary.js';
import { tr } from '../i18n.js';

const TAGS = { analysis: tr('analysis', 'analyse'), basics: tr('basics', 'bases'), chart: tr('chart', 'graphique'), indicator: tr('indicator', 'indicateur'), market: tr('market', 'marché'), psychology: tr('psychology', 'psychologie'), risk: tr('risk', 'risque'), safety: tr('safety', 'sécurité'), sentiment: tr('sentiment', 'sentiment'), strategy: tr('strategy', 'stratégie') };

let root;

// Lower-case, no accents, non-breaking spaces as spaces (keeps length, so highlighting offsets stay valid).
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[  ]/g, ' ');

function hl(text, q) {
  const t = esc(text);
  if (!q) return t;
  const i = norm(text).indexOf(q);
  if (i < 0) return t;
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}

export const glossaryPage = {
  init(sec) {
    root = sec;
    const tags = [...new Set(Object.values(GLOSSARY).flatMap((g) => g.tags || []))].sort();
    $('.body', root).innerHTML = `
      <div class="card"><div class="row" style="margin:0"><div><label for="gQ">${tr(`Search ${Object.keys(GLOSSARY).length} terms`, `Rechercher parmi ${Object.keys(GLOSSARY).length} termes`)}</label><input id="gQ" type="search" placeholder="${tr('e.g. stop, RSI, fear…', 'ex. stop, RSI, peur…')}" autocomplete="off" aria-describedby="gCount"></div>
        <div><label for="gTag">${tr('Topic', 'Thème')}</label><select id="gTag"><option value="">${tr('All topics', 'Tous les thèmes')}</option>${tags.map((t) => `<option value="${esc(t)}">${esc(TAGS[t] || t)}</option>`).join('')}</select></div></div>
        <p class="note" id="gCount" role="status"></p></div>
      <div class="gl" id="gList"></div>`;
    $('#gQ').addEventListener('input', debounce(render, 120));
    $('#gTag').addEventListener('change', render);
    render();
  },
  show(p) {
    if (p.q) {
      $('#gQ').value = p.q;
      render();
    }
  },
};

function render() {
  const q = norm($('#gQ').value.trim()),
    tag = $('#gTag').value;
  const keys = glossaryKeys().filter((k) => {
    const g = GLOSSARY[k];
    if (tag && !(g.tags || []).includes(tag)) return false;
    if (!q) return true;
    return [g.term, g.short, g.more || '', g.example || '', ...(g.aka || []), k].some((s) => norm(s).includes(q));
  });
  // Term-name matches first.
  if (q) keys.sort((a, b) => (norm(GLOSSARY[b].term).includes(q) ? 1 : 0) - (norm(GLOSSARY[a].term).includes(q) ? 1 : 0));
  $('#gCount').textContent = keys.length
    ? tr(`${keys.length} term${keys.length > 1 ? 's' : ''}`, `${keys.length} terme${keys.length > 1 ? 's' : ''}`)
    : tr('No matching term. Try a simpler word.', 'Aucun terme trouvé. Essayez un mot plus simple.');
  $('#gList').innerHTML = keys
    .map((k) => {
      const g = GLOSSARY[k];
      return `<article id="term-${k}"><h2>${hl(g.term, q)}</h2><p>${hl(g.short, q)}</p>${g.more ? `<p class="muted">${hl(g.more, q)}</p>` : ''}${
        g.example ? `<p class="note"><b>${tr('Example:', 'Exemple :')}</b> ${esc(g.example)}</p>` : ''
      }${(g.akaShow || g.aka)?.length ? `<p class="note">${tr('Also:', 'Aussi :')} ${(g.akaShow || g.aka).map(esc).join(', ')}</p>` : ''}</article>`;
    })
    .join('');
}
