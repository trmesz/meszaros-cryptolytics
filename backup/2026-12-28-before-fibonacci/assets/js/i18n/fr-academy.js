import { currency, isDollar, sample, withSymbol } from '../currency.js';
import { term } from '../ui.js';

export const LESSONS_FR = [
  {
    id: 'basics',
    title: 'Ce que vous avez sous les yeux',
    mins: 3,
    body: `<p>Une cryptomonnaie est un actif numérique que l’on peut acheter et vendre sur une ${term('exchange', 'plateforme d’échange')}. Son prix, c’est simplement <b>le dernier prix sur lequel deux personnes se sont mises d’accord</b>. Il n’existe pas de prix officiel : il change à chaque seconde, parce que les acheteurs et les vendeurs échangent sans arrêt.</p>
      <p>Sur ce site, les prix viennent de Binance et sont exprimés en ${term('usdt', 'USDT')}, une crypto conçue pour valoir environ 1 $.${isDollar() ? '' : ` Ils sont ensuite convertis en ${currency.code}.`} Donc « BTC 95 000 » veut dire qu’un bitcoin s’est échangé en dernier pour environ ${withSymbol('95 000')}.</p>
      <div class="key"><b>À retenir :</b> la crypto s’échange 24 h/24, 7 j/7, et peut bouger de 10 % en une journée. C’est pour ça que tout, dans cette appli, commence par le <i>risque</i>, et pas par le gain.</div>
      <p>Vous allez croiser trois sortes de chiffres :</p><ul><li><b>Les prix</b> (ce que coûte une crypto maintenant),</li><li><b>Les variations</b> (de combien elle a bougé, par exemple +3 % en 24 h),</li><li><b>Les indicateurs</b> (des formules calculées à partir des prix passés, comme le ${term('rsi', 'RSI')}). Les indicateurs décrivent le passé ; ils ne voient pas l’avenir.</li></ul>`,
    quiz: [
      { q: 'D’où vient le prix affiché sur ce site ?', a: ['D’une prédiction faite par une IA', 'Du dernier échange sur Binance', 'D’un taux officiel fixé par l’État'], c: 1, why: 'Le prix, c’est le dernier échange entre un acheteur et un vendeur sur Binance.' },
      { q: 'Que vous apprend un indicateur comme le RSI ?', a: ['Ce qui va se passer ensuite', 'Quelque chose de calculé à partir des prix passés', 'La valeur officielle de la crypto'], c: 1, why: 'Les indicateurs résument les prix passés. C’est un contexte utile, jamais une garantie.' },
    ],
  },
  {
    id: 'candle',
    title: 'Comment lire une bougie',
    mins: 5,
    lab: true,
    body: `<p>Les graphiques sont faits de ${term('candle', 'bougies')}. Chaque bougie couvre une période (par exemple une heure) et montre quatre prix : <b>Ouverture</b>, <b>Plus haut</b>, <b>Plus bas</b>, <b>Clôture</b>.</p>
      <ul><li>Le <b>corps</b>, la partie épaisse, va de l’ouverture à la clôture. Il est <span class="up">vert</span> si le prix a clôturé plus haut qu’il n’a ouvert, <span class="down">rouge</span> s’il a clôturé plus bas.</li>
      <li>Les <b>mèches</b>, les traits fins, montrent les extrêmes : le prix le plus haut et le plus bas touchés.</li>
      <li>Une longue mèche veut dire que le prix est allé jusque-là, mais qu’il a été repoussé. C’est le signe d’un bras de fer entre acheteurs et vendeurs.</li></ul>
      <p><b>Essayez :</b> faites glisser les poignées ci-dessous et regardez l’explication changer.</p>`,
    quiz: [
      { q: `Une bougie a ouvert à ${sample(50)} et clôturé à ${sample(60)}. De quelle couleur est-elle ?`, a: ['Verte (hausse)', 'Rouge (baisse)', 'Impossible à dire'], c: 0, why: 'Une clôture au-dessus de l’ouverture donne une bougie en hausse (verte).' },
      { q: 'Que signifie une longue mèche haute ?', a: ['Le prix n’est jamais monté aussi haut', 'Les acheteurs ont fait monter le prix, mais les vendeurs l’ont fait redescendre', 'La bougie est cassée'], c: 1, why: 'La mèche montre que le prix a atteint ce sommet, mais qu’il n’y est pas resté.' },
      { q: 'L’ouverture et la clôture sont presque égales, avec de longues mèches des deux côtés. On appelle ça…', a: ['Un marteau', 'Un doji (indécision)', 'Une cassure'], c: 1, why: 'Un doji montre que ni les acheteurs ni les vendeurs n’ont gagné la période.' },
    ],
  },
  {
    id: 'timeframes',
    title: 'Unités de temps et tendances',
    mins: 3,
    body: `<p>Une même crypto peut avoir l’air complètement différente selon l’${term('timeframe', 'unité de temps')}. Un graphique en 15 minutes peut montrer une forte hausse alors que le graphique journalier est en nette tendance baissière.</p>
      <p>Une ${term('trend', 'tendance')}, c’est la direction générale. Une <b>tendance haussière</b> fait des sommets de plus en plus hauts et des creux de plus en plus hauts ; une <b>tendance baissière</b> fait des sommets de plus en plus bas et des creux de plus en plus bas.</p>
      <div class="key"><b>Règle simple :</b> décidez de la direction sur une grande unité de temps (le journalier), puis servez-vous d’une plus petite (4 h ou 1 h) uniquement pour affiner le moment. Les débutants devraient surtout utiliser les bougies journalières : moins de bruit, moins de trades impulsifs.</div>`,
    quiz: [
      { q: 'Quelle unité de temps montre le plus de bruit aléatoire ?', a: ['1 semaine', '1 jour', '15 minutes'], c: 2, why: 'Les petites unités de temps sont pleines de petits mouvements aléatoires.' },
      { q: 'Une tendance haussière, c’est une suite de…', a: ['Sommets plus hauts et creux plus hauts', 'Sommets plus bas et creux plus bas', 'Sommets et creux identiques'], c: 0, why: 'Chaque hausse va plus haut, et chaque baisse s’arrête plus haut.' },
    ],
  },
  {
    id: 'ema',
    title: 'Les moyennes mobiles : la tendance en une ligne',
    mins: 4,
    body: `<p>Une ${term('ema', 'EMA')} (moyenne mobile exponentielle) est la moyenne des prix de clôture des N dernières bougies, où les bougies récentes comptent davantage. Elle lisse le bruit.</p>
      <ul><li><b>EMA 20</b> : tendance à court terme. <b>EMA 50</b> : moyen terme. <b>EMA 200</b> : long terme.</li>
      <li>Un prix <b>au-dessus</b> d’une EMA qui monte suggère une tendance haussière ; <b>en dessous</b> d’une EMA qui baisse, une tendance baissière.</li>
      <li>Quand l’EMA 20 passe au-dessus de l’EMA 50, l’élan à court terme se retourne à la hausse (un ${term('crossover', 'croisement')}).</li></ul>
      <div class="key"><b>Attention :</b> les moyennes mobiles sont <i>en retard</i>. Elles confirment une tendance une fois qu’elle a commencé. Quand le marché fait du surplace, elles se croisent sans arrêt et donnent beaucoup de faux signaux.</div>
      <p>Ouvrez le <a href="#/chart">graphique</a> et activez ou désactivez les lignes EMA pour les voir.</p>`,
    quiz: [
      { q: 'Le prix est au-dessus de son EMA 200. Qu’est-ce que cela suggère en général ?', a: ['Une tendance haussière à long terme', 'La crypto va monter demain', 'Une tendance baissière à long terme'], c: 0, why: 'Être au-dessus de l’EMA 200 est le signe classique d’une tendance haussière à long terme. Aucune promesse pour demain.' },
      { q: 'Pourquoi dit-on que les moyennes mobiles sont « en retard » ?', a: ['Elles mettent du temps à charger', 'Elles sont calculées à partir des prix passés, donc elles réagissent après le mouvement', 'Elles ne fonctionnent que le week-end'], c: 1, why: 'Elles font la moyenne du passé, donc elles suivent toujours le prix avec un temps de retard.' },
    ],
  },
  {
    id: 'momentum',
    title: 'L’élan : RSI et MACD',
    mins: 4,
    body: `<p>Le <b>${term('rsi', 'RSI')}</b> note les hausses récentes face aux baisses récentes, de 0 à 100. Au-dessus de 70, on dit que c’est <i>suracheté</i> (le prix est monté beaucoup, et vite) ; en dessous de 30, <i>survendu</i>. Autour de 50, c’est neutre.</p>
      <p>Le <b>${term('macd', 'MACD')}</b> mesure l’écart entre une moyenne mobile rapide et une lente. Son histogramme au-dessus de zéro indique un élan haussier ; en dessous de zéro, un élan baissier.</p>
      <div class="key"><b>Le grand piège :</b> « suracheté » ne veut <i>pas</i> dire « vendez maintenant », et « survendu » ne veut pas dire « achetez maintenant ». Dans une tendance forte, le RSI peut rester au-dessus de 70 pendant des semaines. Servez-vous de l’élan pour éviter de <i>courir après</i> le prix, et cherchez plusieurs signaux qui vont dans le même sens (${term('confluence', 'confluence')}).</div>`,
    quiz: [
      { q: 'Le RSI est à 78. Quelle est la lecture la plus raisonnable ?', a: ['Vendre tout de suite, ça va forcément baisser', 'Le mouvement est étiré : évitez de courir après', 'Le RSI ne fonctionne plus au-dessus de 70'], c: 1, why: '« Suracheté » est un avertissement pour ne pas courir après le prix, pas un signal de vente.' },
      { q: 'L’histogramme du MACD passe du négatif au positif. Cela suggère…', a: ['Que l’élan se retourne à la hausse', 'Une hausse garantie', 'Que le volume baisse'], c: 0, why: 'Un histogramme positif veut dire que la moyenne rapide passe au-dessus de la lente.' },
    ],
  },
  {
    id: 'volatility',
    title: 'La volatilité : bandes de Bollinger et ATR',
    mins: 4,
    body: `<p>La ${term('volatility', 'volatilité')}, c’est l’ampleur des secousses du prix. Deux outils la mesurent :</p>
      <ul><li>Les <b>${term('bollinger', 'bandes de Bollinger')}</b> tracent un couloir autour de la moyenne des 20 dernières bougies. Bandes larges = marché agité ; bandes étroites (un « resserrement ») = calme, souvent avant un gros mouvement.</li>
      <li>L’<b>${term('atr', 'ATR')}</b> est la taille moyenne d’une bougie. Si l’ATR est de 3 %, une bougie typique bouge d’environ 3 %.</li></ul>
      <div class="key"><b>Pourquoi c’est important pour vous :</b> un stop-loss placé à moins d’environ 1 ATR sera souvent touché par le simple bruit normal. Plus de volatilité = placez le stop plus loin <i>et</i> achetez une plus petite quantité, pour que l’argent en jeu reste le même.</div>`,
    quiz: [
      { q: 'L’ATR sur le graphique 1 h est de 2 %. Vous placez un stop 0,3 % sous votre entrée. Que risque-t-il de se passer ?', a: ['Le stop sera touché par le bruit normal', 'Le stop est très sûr', 'L’ATR n’a rien à voir avec les stops'], c: 0, why: '0,3 %, c’est bien moins qu’une bougie typique de 2 %.' },
      { q: 'Les bandes de Bollinger deviennent très étroites. Cela veut souvent dire…', a: ['Que la crypto est morte pour toujours', 'Une période calme qui précède souvent un gros mouvement', 'Une hausse garantie'], c: 1, why: 'Les resserrements précèdent souvent de gros mouvements, mais sans que l’on sache dans quel sens.' },
    ],
  },
  {
    id: 'stop',
    title: 'Stop-loss et taille de position',
    mins: 5,
    body: `<p>Un ${term('stoploss', 'stop-loss')}, c’est votre sortie prévue à l’avance si vous vous trompez. Placez-le là où votre idée est démentie, par exemple sous un creux récent, et non à un « je peux supporter 5 % » choisi au hasard.</p>
      <p>Ensuite, choisissez la ${term('position', 'taille de position')} en fonction de ce que vous acceptez de perdre :</p>
      <div class="key"><b>La formule :</b> Position = (Compte × Risque %) ÷ Distance du stop %.<br>Exemple : compte de ${sample(1000)}, risque de 1 % = ${sample(10)}. Le stop est 5 % sous l’entrée. Position = ${sample(10)} ÷ 5 % = <b>${sample(200)}</b>. Si le stop est touché, vous perdez environ ${sample(10)}, pas ${sample(200)}.</div>
      <p>Le <a href="#/risk">calculateur de risque</a> fait ce calcul pour vous, frais compris.</p>`,
    quiz: [
      { q: `Compte de ${sample(2000)}, risque de 1 %, stop 10 % sous l’entrée. Combien devriez-vous acheter ?`, a: [sample(2000), sample(200), sample(20)], c: 1, why: `1 % de ${sample(2000)} = ${sample(20)} de risque. ${sample(20)} ÷ 10 % = une position de ${sample(200)}.` },
      { q: 'Où placer un stop-loss ?', a: ['Là où votre idée de trade est démentie', 'Le plus près possible de l’entrée', 'Nulle part, les stops c’est pour les débutants'], c: 0, why: 'Un stop marque le point où la raison de votre trade ne tient plus.' },
    ],
  },
  {
    id: 'rr',
    title: 'Le rapport risque/rendement : pourquoi vous pouvez souvent vous tromper',
    mins: 4,
    body: `<p>Le ${term('rr', 'rapport risque/rendement')} compare ce que vous pourriez gagner à ce que vous pourriez perdre. Risquer ${sample(10)} pour gagner ${sample(20)}, c’est 1:2.</p>
      <p>Il vous donne un ${term('breakeven', 'taux de réussite d’équilibre')} : la part de trades que vous devez gagner pour ne pas perdre d’argent.</p>
      <div class="tw"><table><thead><tr><th>Risque : rendement</th><th>Trades gagnants nécessaires, au minimum (avant frais)</th></tr></thead><tbody><tr><td>1 : 0,5</td><td>67 %</td></tr><tr><td>1 : 1</td><td>50 %</td></tr><tr><td>1 : 2</td><td>33 %</td></tr><tr><td>1 : 3</td><td>25 %</td></tr></tbody></table></div>
      <div class="key"><b>À retenir :</b> avec un plan à 1:2, vous pouvez vous tromper 6 fois sur 10 et rester à peu près à l’équilibre. Les bons traders n’ont pas raison tout le temps. Ils gardent leurs pertes plus petites que leurs gains.</div>`,
    quiz: [
      { q: 'Avec un rapport risque/rendement de 1:3, à peu près quelle part de trades devez-vous gagner pour être à l’équilibre (sans compter les frais) ?', a: ['75 % des trades', '50 % des trades', '25 % des trades'], c: 2, why: 'Équilibre = 1 ÷ (1 + 3) = 25 %.' },
      { q: `Vous risquez ${sample(50)} pour gagner ${sample(25)}. Quel est le rapport risque/rendement ?`, a: ['1 : 2', '1 : 0,5', '2 : 1 en votre faveur'], c: 1, why: 'Le gain vaut la moitié du risque : 1 : 0,5. Il faudrait gagner environ 2 trades sur 3.' },
    ],
  },
  {
    id: 'mood',
    title: 'L’humeur du marché : Fear & Greed, dominance, volume',
    mins: 4,
    body: `<p>Certains chiffres décrivent le marché dans son ensemble plutôt qu’une seule crypto :</p>
      <ul><li><b>${term('fng', 'Indice Fear & Greed (peur et avidité)')}</b> : les émotions de la foule, de 0 à 100.</li>
      <li><b>${term('btcdom', 'Dominance du Bitcoin')}</b> : la part du Bitcoin dans la valeur totale de la crypto. Une dominance qui monte veut souvent dire que l’argent se déplace vers la crypto jugée « plus sûre ».</li>
      <li><b>${term('volume', 'Volume')}</b> : la quantité échangée. Les gros mouvements sur un faible volume sont moins fiables.</li>
      <li><b>${term('mcap', 'Capitalisation')}</b> : la valeur totale de toutes les cryptos.</li></ul>
      <div class="key"><b>Servez-vous de l’humeur comme d’un contexte :</b> une avidité extrême est une raison d’être <i>encore plus prudent</i> avant d’acheter ; une peur extrême est une raison de ne pas vendre dans la panique. Aucun des deux n’est un bouton « acheter » ou « vendre ».</div>`,
    quiz: [
      { q: 'L’indice Fear & Greed est à 88 (avidité extrême). Quelle est la réaction la plus raisonnable pour un débutant ?', a: ['Acheter le plus possible, tout le monde gagne', 'Se méfier encore plus du FOMO et prévoir ses sorties', 'Tout vendre immédiatement'], c: 1, why: 'L’avidité extrême, c’est le moment où les gens achètent au plus haut. De la prudence, pas de la panique.' },
      { q: 'Une crypto bondit de 30 % sur un volume très faible. Qu’est-ce que cela suggère ?', a: ['Un mouvement très fort et fiable', 'Peu de gens échangeaient ; à prendre avec prudence', 'Le volume n’a aucune importance'], c: 1, why: 'Les mouvements sur un faible volume sont plus faciles à manipuler et à inverser.' },
    ],
  },
  {
    id: 'costs',
    title: 'Les coûts cachés : frais, spread, slippage',
    mins: 3,
    body: `<p>Chaque trade coûte un peu :</p><ul><li><b>${term('fee', 'Les frais')}</b> : environ 0,1 % à l’achat et encore 0,1 % à la vente sur le marché au comptant de Binance.</li><li><b>${term('spread', 'Le spread')}</b> : l’écart entre le meilleur prix d’achat et le meilleur prix de vente.</li><li><b>${term('slippage', 'Le slippage (glissement)')}</b> : obtenir un prix moins bon que prévu quand le marché va vite.</li></ul>
      <div class="key"><b>Pourquoi ça finit par peser :</b> 0,2 % par aller-retour, ça semble minuscule. Faites 5 allers-retours par jour (achat + vente, avec tout le compte à chaque fois) pendant un mois, et les frais à eux seuls mangent environ un quart de votre compte. Moins de trades, mieux préparés : c’est ce qui gagne.</div>`,
    quiz: [
      { q: 'Quel trader paie le plus de frais ?', a: ['Quelqu’un qui achète une fois par mois', 'Quelqu’un qui fait 20 trades par jour', 'Ils paient tous la même chose'], c: 1, why: 'Les frais sont prélevés à chaque trade. Trader souvent les multiplie.' },
    ],
  },
  {
    id: 'mind',
    title: 'Votre cerveau est le plus grand risque',
    mins: 4,
    body: `<p>La plupart des pertes des débutants ne viennent pas de mauvais indicateurs. Elles viennent des émotions :</p>
      <ul><li><b>${term('fomo', 'Le FOMO')}</b> : acheter parce que ça s’envole déjà.</li><li><b>${term('revenge', 'Le trading de revanche')}</b> : se jeter dans un nouveau trade pour rattraper une perte.</li><li><b>Déplacer le stop</b> plus loin « juste pour cette fois ».</li><li><b>L’excès de confiance</b> après quelques gains.</li></ul>
      <div class="key"><b>Comment vous protéger :</b> la <a href="#/checklist">check-list quotidienne</a> avant chaque trade, un pourcentage de risque fixe par trade, et un <a href="#/signals?view=journal">journal de trading</a> honnête où vous notez ce que vous avez ressenti.</div>`,
    quiz: [
      { q: 'Vous venez de perdre un trade et vous êtes en colère. Que faire ?', a: ['Ouvrir un trade plus gros pour vous refaire', 'Faire une pause et écrire dans votre journal', 'Retirer votre stop-loss'], c: 1, why: 'Le trading de revanche est une façon classique de transformer une petite perte en grosse perte.' },
      { q: 'Le prix descend vers votre stop. Vous avez envie de le déplacer plus bas. C’est…', a: ['Une bonne gestion du risque', 'Une erreur émotionnelle courante', 'Une obligation imposée par la plateforme'], c: 1, why: 'Déplacer son stop transforme de petites pertes prévues en grosses pertes imprévues.' },
    ],
  },
  {
    id: 'safety',
    title: 'Rester en sécurité : arnaques et phrases de récupération',
    mins: 3,
    body: `<p>La crypto est pleine d’arnaques qui visent les débutants. Quelques règles suffisent à presque toutes les éviter :</p>
      <ul><li><b>Ne partagez jamais votre ${term('wallet', 'phrase de récupération (seed phrase)')}</b> (les 12 à 24 mots de récupération). Ni avec un support client, ni avec un ami, ni avec une appli.</li><li><b>Les « rendements garantis » n’existent pas.</b> Quiconque vous en promet vous ment.</li><li><b>Les « cadeaux »</b> (« envoyez 1, recevez 2 »), même avec le visage d’une célébrité, sont des arnaques.</li><li>Méfiez-vous des toutes petites cryptos qui grimpent d’un coup : c’est souvent un ${term('pump', 'pump and dump')}.</li><li>Évitez l’${term('leverage', 'effet de levier')} tant que vous n’êtes pas régulièrement gagnant en trading fictif.</li></ul>`,
    quiz: [
      { q: 'Quelqu’un du « support de la plateforme » vous demande votre phrase de récupération pour régler un problème. Vous…', a: ['La donnez, c’est le support', 'Refusez : c’est une arnaque, toujours', 'N’envoyez que la moitié des mots'], c: 1, why: 'Aucun service légitime n’a jamais besoin de votre phrase de récupération.' },
      { q: 'Un site promet 3 % de rendement garanti par jour. C’est…', a: ['Une super affaire', 'Très certainement une arnaque', 'Normal dans la crypto'], c: 1, why: 'Des rendements élevés et garantis, c’est la signature d’une arnaque.' },
    ],
  },
];
