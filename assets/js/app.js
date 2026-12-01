/* Entry point. */

import { initChrome, registerPage, startRouter } from './ui.js';
import { getUniverse, cachedCoinList } from './data.js';
import { home } from './pages/home.js';
import { feargreed } from './pages/feargreed.js';
import { chartPage } from './pages/chart.js';
import { analysis } from './pages/analysis.js';
import { risk } from './pages/risk.js';
import { paper, startPaperWatch } from './pages/paper.js';
import { whatif } from './pages/whatif.js';
import { signals } from './pages/signals.js';
import { checklist, checklistStatus } from './pages/checklist.js';
import { academy, LESSONS } from './pages/academy.js';
import { glossaryPage } from './pages/glossary-page.js';
import { store } from './util.js';

document.getElementById('bootWarn')?.remove();
initChrome();

registerPage('home', home);
registerPage('feargreed', feargreed);
registerPage('chart', chartPage);
registerPage('analysis', analysis);
registerPage('signals', signals);
registerPage('whatif', whatif);
registerPage('checklist', checklist);
registerPage('risk', risk);
registerPage('paper', paper);
registerPage('academy', academy);
registerPage('glossary', glossaryPage);

// Coin suggestions for every coin input (shared <datalist>).
const dl = document.getElementById('coinList');
const fill = (list) => (dl.innerHTML = list.map((c) => `<option value="${c}"></option>`).join(''));
fill(cachedCoinList());
getUniverse()
  .then((u) => fill(u.list.map((x) => x.base)))
  .catch(() => {});

// Small progress badges in the nav.
function badges() {
  const done = Object.keys(store.get('academy', { done: {} }).done || {}).length;
  document.getElementById('bAcademy').textContent = `${done}/${LESSONS.length}`;
  const c = checklistStatus();
  document.getElementById('bCheck').textContent = c.done === c.total ? '✓' : `${c.done}/${c.total}`;
}
badges();
document.addEventListener('academy', badges);
document.addEventListener('change', (e) => e.target.closest && e.target.closest('#clList') && badges());
document.addEventListener('click', (e) => e.target.id === 'clReset' && setTimeout(badges));

startRouter();
startPaperWatch();
