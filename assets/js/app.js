/* Entry point. */

import { initChrome, registerSpace, registerPanel, startRouter } from './ui.js';
import { getUniverse, cachedCoinList } from './data.js';
import { home } from './pages/home.js';
import { feargreed } from './pages/feargreed.js';
import { chartPage } from './pages/chart.js';
import { analysis } from './pages/analysis.js';
import { risk } from './pages/risk.js';
import { whatif } from './pages/whatif.js';
import { signals } from './pages/signals.js';
import { checklist } from './pages/checklist.js';
import { academy, LESSONS } from './pages/academy.js';
import { glossaryPage } from './pages/glossary-page.js';
import { account, onAccount, startAccountWatch } from './account.js';
import { store } from './util.js';

document.getElementById('bootWarn')?.remove();
initChrome();

// The four entries of the menu, and the tools that open on top of them.
registerSpace({ home, feargreed });
registerSpace({ chart: chartPage, analysis, whatif });
registerSpace({ signals });
registerSpace({ academy });
registerPanel('checklist', checklist, 'signals');
registerPanel('risk', risk, 'signals');
registerPanel('glossary', glossaryPage, 'academy');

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
  document.getElementById('bTrades').textContent = account().pos.length || '';
}
badges();
document.addEventListener('academy', badges);
onAccount(badges);

startRouter();
startAccountWatch();
