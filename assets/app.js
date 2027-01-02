const $ = q => document.querySelector(q), H = 3600e3;
const esc = x => String(x).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = x => Math.floor(x).toLocaleString('it-IT');
const dur = h => { const m = Math.max(1, Math.round(h * 60)); return m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} g ${Math.floor(m % 1440 / 60)} h`; };
const brief = x => x < 1e4 ? num(x) : x < 1e6 ? `${(x / 1e3).toLocaleString('it-IT', { maximumFractionDigits: x < 1e5 ? 1 : 0 })}k` : `${(x / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 1 })}M`;
const when = t => new Date(t).toLocaleString('it-IT', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const label = st => st.id === 'colonize' ? `Fonda il pianeta ${st.n}` : I[st.id].q === 's' ? `${num(st.n)} × ${I[st.id].n}` : `${I[st.id].n} livello ${st.n}`;
const costText = c => ['metallo', 'cristallo', 'deuterio'].map((n, i) => c[i] ? `${num(c[i])} ${n}` : '').filter(Boolean).join(', ');
const newPlanet = (name, temp) => ({ name, temp, l: {}, res: [500, 500, 0], at: Date.now() });

const native = window.Coach; // ponte Android, assente nel browser
const lite = !!native?.lite && native.lite(); // APK leggero: senza accessibilità e lettura notifiche
let st = null, tab = 'diary', pi = 0;
try { st = JSON.parse(native ? native.load() : localStorage.coach || 'null'); } catch (e) { st = null; }

// il pianeta madre ha l'id più basso, l'ordine dell'elenco dipende dalle preferenze del giocatore
const home = () => st.auto ? st.planets.reduce((m, p, i) => +p.pid < +st.planets[m].pid ? i : m, 0) : 0;
const mine = i => { const p = st.planets[i], l = p.l; return msu([(l.metal || 0) ** 2, (l.crystal || 0) ** 2 * .7, (l.deut || 0) ** 2 * .3]) || .01; }; // peso di un pianeta rispetto agli altri
// Preso di mira: un attacco o due spiate nelle ultime 72 ore su quel pianeta.
const threatened = i => { const f = (st.foes || []).filter(x => x.to === st.planets[i]?.coord && Date.now() - x.at < 72 * H); return f.some(x => x.m !== 6) || f.length >= 2; };
const perDay = () => { const v = (st.visits || []).filter(t => Date.now() - t < 7 * 24 * H); return v.length < 3 || Date.now() - v[0] < 24 * H ? 0 : v.length / Math.max(1, (Date.now() - v[0]) / 24 / H); };
// Chi abbiamo intorno e a che cosa serve la flotta: si ricalcola a ogni lettura del gioco, al massimo ogni 10 minuti, e il piano ne tiene conto.
let guards = {}, need = null, tuned = 0;
const ownerAt = at => holder(st.scan, at);
const SAY = { 1: 'Ciao, sono online e ho visto il tuo attacco.', 2: 'Attacco visto: flotta e risorse partono prima che arrivi, non troverai niente.', 3: 'Ciao! Ti ho visto arrivare. Ti conviene richiamare la flotta.', 4: 'Mi attaccano su [{at}], impatto alle {h}. Se puoi, manda una difesa che arrivi 3-5 secondi prima: i detriti li dividiamo.' }; // stesso elenco in read.js
// Archivio di chi si incontra: resta solo sul telefono. Le navi viste valgono 14 giorni, per tipo si tiene il numero più alto.
function meet(at, seen, tech, cls) {
  const x = ownerAt(at); if (!x || x[0] === st.scan.me.id) return null;
  const all = (st.known ||= {}), k = (all[x[0]] ||= { a: 0, y: 0, r: 0 }), now = Date.now(); Object.assign(k, { n: x[1], at, last: now });
  if (seen && total(seen)) { const old = now - (k.ts || 0) < 14 * 24 * H ? k.s || {} : {}; k.s = Object.fromEntries([...new Set([...Object.keys(old), ...Object.keys(seen)])].map(id => [id, Math.max(old[id] || 0, seen[id] || 0)])); k.ts = now; }
  if (tech && total(tech)) { k.tech = tech; k.cls = cls; }
  const ids = Object.keys(all); if (ids.length > 60) delete all[ids.reduce((a, b) => all[a].last < all[b].last ? a : b)];
  return k;
}
const profile = at => { const x = ownerAt(at); return x && st.known?.[x[0]]; };
const freshShips = k => k?.s && Date.now() - k.ts < 14 * 24 * H ? known(k.s) : null;
// Navi di una flotta in arrivo, solo se il gioco dice tipi e quantità di tutte (Spionaggio 8).
function shipsOf(t) {
  const l = Object.entries(t.ships || {}), out = {}; if (!l.length) return null;
  for (const [n, q] of l) { const id = NAMES[n.toLowerCase()]; if (id && q) out[id] = (out[id] || 0) + q; else if (!RES_NAME.test(n)) return null; }
  return total(out) ? out : null;
}
const techOf = at => { const k = profile(at), m = military(st.tech, st.cls); return k?.tech ? military(k.tech, k.cls) : { w: m.w + 3, s: m.s + 3, a: m.a + 3 }; }; // ricerche ignote: le suppongo migliori delle mie
// Le difese da sole respingono questo attacco? Solo con la flotta nemica conosciuta per intero, altrimenti no.
let heldMemo = {};
function holds(t) {
  const i = st.planets.findIndex(p => p.coord === t.to), f = t.m === 1 && shipsOf(t); if (!f || i < 0 || st.planets[i].moon) return false;
  const units = known(ground(i, st.planets[i].l, false)), key = JSON.stringify([t.id, f, units]); if (!total(units)) return false;
  if (heldMemo.key !== key) { const b = simulate({ units: f, ...techOf(t.from) }, { units, ...military(st.tech, st.cls), b: st.perks }, 12); heldMemo = { key, ok: b.lose > .999 && msu(worth(b.lostD)) < .1 * msu(worth(units)) }; }
  return heldMemo.ok;
}
// Quando si può aspettare prima di far partire la flotta: le difese bastano, oppure il messaggio è partito e manca ancora abbastanza.
const MARGIN = 360000, assault = x => x.m !== 6 && x.m !== 10;
const burnt = () => Date.now() - (st.caught || 0) < 14 * 24 * H; // una flotta trovata a terra: per due settimane non si rischia più, si parte subito
const waits = (t, now = Date.now()) => !burnt() && holds(t) || (!burnt() && does('msg') && !!native?.pilotState && st.warned?.[t.id] > 0 && t.at - now > MARGIN);
const patient = (at, now) => { const T = threats().filter(x => assault(x) && x.to === at); return T.length > 0 && T.every(t => waits(t, now)); };
function warnNext(now) { // il prossimo messaggio da mandare: uno per attacco, e non più di uno ogni 6 ore allo stesso giocatore
  if (!does('msg') && !(now - (st.msgNow || 0) < 10 * MINUTE)) return null;
  for (const t of threats().filter(x => [1, 2, 9].includes(x.m) && x.at - now > 2 * MINUTE && !ambush(x, now) && !(st.warned ||= {})[x.id])) {
    const x = ownerAt(t.from), k = x && meet(t.from); if (!k) { st.warned[t.id] = -1; continue; }
    if (now - (k.msg || 0) < 6 * H && !st.msgNow) { st.warned[t.id] = k.msg; continue; }
    st.warned = { ...Object.fromEntries(Object.entries(st.warned).slice(-30)), [t.id]: -1 }; tour.pend = { msg: t.id, who: x[0], n: x[1] }; tour.here = '';
    return { fly: `&cp=${int(st.planets[home()].pid)}&type=8&type=${SAY[st.msgText] ? st.msgText : 1}&type=${int(x[0])}&type=${now % 1e9}&type=1&mission=3` };
  }
  return null;
}
let spyAim = 0, blind = 0; // blind = sonde che servono per i rapporti incompleti
const probesOf = r => probesFor(st.pn?.[r.at] || 3, r.hidFleet, r.hidDef, noTech(r));
// Laboratori delle colonie che conviene alzare per la Rete di ricerca. Uno alla volta: il primo che rende.
let links = {};
function tuneLabs() {
  links = {}; const h = home(); if (st.planets.length < 2 || !st.planets[h]?.seen?.metal) return; const s = sim(h);
  const cs = st.planets.map((_, i) => i).filter(i => i !== h && st.planets[i].seen?.metal).sort((a, b) => (st.planets[b].l.lab || 0) - (st.planets[a].l.lab || 0) || mine(b) - mine(a));
  for (const i of cs) { const n = linkLab(s, { ...sim(i), at: others(h).findIndex(p => p.pid === st.planets[i].pid) }); if (n > (st.planets[i].l.lab || 0)) { links[st.planets[i].pid] = n; return; } }
}
// ---- bilancio dell'impero: un solo conto per tutti i pianeti. Miniere, stiva e difese di ognuno, misurate su ciò che serve al suo livello ----
let crews = {}, urges = {}, counted = 0, waiting = []; // counted = pianeti già nel bilancio: uno appena atterrato frena subito il prossimo
// waiting = colonie da sistemare prima di aprirne un'altra
const canBuild = i => { const y = st.planets[i].l.shipyard || 0, c = st.tech.combustion || 0; return (c >= 6 ? y >= 4 : c >= 2 && y >= 2) && does('s'); };
const builds = k => !autoOn() || !!st.pilot?.[k]?.m; // su Manuale il coach non le costruisce: aspettarle fermerebbe i pianeti per sempre
function ledger() {
  const h = home(), M = st.planets[h]?.l || {};
  return st.planets.map((p, i) => {
    if (!p.seen?.metal || p.drop || doomed(i)) return { i, skip: true };
    const s = sim(i), w = wall(s), want = i === h ? 0 : crewWant(i), lack = i === h ? 0 : crewLack(i), up = i === h || grownUp(s, M), L = [];
    if (!up) L.push('miniere'); if (lack > .3 * want && builds('s')) L.push('Cargo'); if (i !== h && w.part < .6 && builds('d')) L.push('difese');
    return { i, want, lack, extra: i === h ? 0 : crewExtra(i), wall: w, up, L };
  });
}
// La flotta da guerra di tutto l'impero contro quella che la produzione di oggi e i bersagli visti giustificano, in valore: qui contano solo le navi già sbloccate.
function army() {
  const s = { ...sim(home()), need: null }, val = f => msu(worth(Object.fromEntries(FIGHT.map(id => [id, f(id)])))), want = val(id => missing(s, I[id].p || {}).length ? 0 : (need?.t[id] || 0) * fleetShare(s)), have = val(id => st.planets.reduce((a, p) => a + (p.l[id] || 0) + (p.moon?.l?.[id] || 0), 0));
  return { want, have, part: want ? Math.min(1, have / want) : 1 };
}
// Ogni colonia frena la prossima una volta sola: finché non è a posto, e comunque per un giorno a velocità 10. La misura delle difese sale con miniere, armi sbloccate e vicini: riaprendo l'attesa ogni volta, il pianeta nuovo non arriverebbe mai.
const FRESH = 240 * H, unripe = p => !p.ready && Date.now() - (p.born || 0) < FRESH / (st.speed || 1);
function balance() {
  const h = home(); if (!st.planets[h]?.seen?.metal) return; const next = {};
  const B = ledger(); for (const x of B) if (!x.skip && x.i !== h) next[st.planets[x.i].pid] = { want: x.want, lack: x.lack, hold: CARGO.reduce((a, id) => a + room(sim(x.i), id) * (st.planets[x.i].l[id] || 0), 0) }; crews = next;
  urges = {}; st.planets.forEach((p, i) => { if (p.seen?.metal) urges[p.pid] = urge(sim(i)); }); // ore in cui si ripaga la spesa migliore di ogni pianeta: chi ha il numero più basso riceve per primo
  for (const x of B) if (!x.skip && x.i !== h && !x.L.length) st.planets[x.i].ready = true;
  counted = st.planets.length; waiting = B.filter(x => x.i !== h && (x.skip ? !st.planets[x.i].drop && !doomed(x.i) : x.L.length && unripe(st.planets[x.i]))).map(x => ({ n: st.planets[x.i].name, l: x.skip ? ['da leggere'] : x.L }));
  if (st.planets.length > 2 && builds('s') && army().part < .4 && st.planets.some((p, i) => i !== h && Date.now() - (p.born || 0) < FRESH / (st.speed || 1))) waiting.push({ n: st.planets[h].name, l: ['flotta'] }); // con tre pianeti la flotta deve tenere il passo
}
function tune(force) {
  if (!st.scan || !st.planets.length || (!force && Date.now() - tuned < 600000)) return; tuned = Date.now(); tuneLabs(); balance();
  const u = st.server || {}, fi = mainFleet(), s = seat(fi), idle = (st.pilot?.pvp?.m && canRaid()) || 0;
  const W = outlook(); if (W.k !== W.k1) { if (st.calmTo !== W.k1) pilotNote(`Tra pochi giorni i tuoi punti superano la soglia della protezione: da ora difese e Porto Spaziale si preparano a chi potrà attaccarti.`); st.calm = Date.now(); st.calmTo = W.k1; }
  guards = {}; need = null; let near = 0; const force4 = at => { const k = profile(at), units = freshShips(k); return units ? { units, m: techOf(at) } : {}; };
  st.planets.forEach((p, i) => {
    if (!p.seen?.metal) return; const list = new Map();
    for (const x of dangers(sim(i), st.scan, u, 4)) list.set(x.name, { name: x.name, mil: x.mil, p: .05, ...force4(x.at) });
    for (const f of (st.foes || []).filter(f => f.to === p.coord && f.from)) { const x = ownerAt(f.from); if (x && x[0] !== st.scan.me.id) list.set(x[1], { name: x[1], mil: x[6], p: .5, ...force4(f.from) }); } // chi ti ha spiato o attaccato conta dieci volte un vicino
    near += list.size; const now = guardLevel(sim(i), [...list.values()].filter(x => x.mil > 0), u);
    // Tutti quelli che possono, o potranno fra pochi giorni, dal più piccolo al più grande: guardando solo i più forti,
    // che vincono comunque, la misura scenderebbe proprio quando gli attaccanti aumentano.
    // I vicini della stessa alleanza contano anche come un attacco di gruppo. Tutto questo può solo alzare la misura.
    const all = dangers(sim(i), st.scan, u, 999, W.pts, st.scan.me.mil / st.planets.length / 2).sort((a, b) => a.mil - b.mil), step = Math.max(1, all.length / 10), band = {}; for (const x of all) if (x.al) (band[x.al] ||= []).push(x.mil);
    const L = [...Array.from({ length: Math.min(10, all.length) }, (_, j) => all[Math.floor(j * step)]).filter(x => !list.has(x.name)).map(x => ({ name: x.name, mil: x.mil, p: .05 * step, ...force4(x.at) })), ...Object.values(band).filter(x => x.length > 1).map(x => ({ name: 'gruppo', mil: x.slice(-3).reduce((a, v) => a + v, 0), p: .02 })).sort((a, b) => b.mil - a.mil).slice(0, 3)];
    const next = L.length ? guardLevel(sim(i), [...list.values(), ...L].filter(x => x.mil > 0), u) : now, top = next.k > now.k ? next : now; guards[p.pid] = { ...top, k: Math.max(top.k, !all.length ? 0 : thinning(st.scan, u) ? 1.5 : 1) }; // poche difese attirano: con qualcuno in grado di attaccare mai sotto la misura piena, e mezza in più quando la protezione cala
  });
  // rapporti incompleti: il numero di sonde si calcola, e se ne comprano solo se il bottino vale molto più di loro. La ricerca sale quando non ne basterebbero nemmeno 28
  const dim = (st.reports || []).filter(r => (r.hidFleet || r.hidDef || noTech(r)) && Date.now() - r.time < 72 * H), few = r => probesOf(r) <= MANY;
  blind = Math.max(0, ...dim.filter(r => few(r) && msu(r.res) * r.pct / 100 > 3 * msu(cost('probe', probesOf(r)))).map(probesOf));
  const hid = dim.filter(r => !few(r) && !(r.idle && bare(r.at))).length, cur = st.tech.spy || 0;
  spyAim = Math.max(Object.values(st.known || {}).some(k => k.a || k.y) ? 8 : near ? 4 : 0, hid >= 2 ? Math.min(12, cur + 1) : 0);
  const wants = k => !autoOn() || st.pilot?.[k]?.m || (k === 'raid' && (st.hits || []).length > 0); // cargo solo per le attività che fai o che fa l'autopilota
  const ex = wants('exp') ? trips(s) : 0, slots = Math.max(1, 1 + (st.tech.computer || 0) + (st.cls === 'general' ? 2 : 0) - 1 - ex), raids = !wants('raid') ? [] : targets(s, st.scan, u).filter(x => x.risk === 0).slice(0, Math.min(5, slots)).map(x => x.loot.reduce((a, b) => a + b, 0));
  // con almeno quattro spiate del giorno contano le risorse viste davvero, non le stime dalla classifica: di solito sono molte meno
  const seen = (st.reports || []).filter(r => r.idle && !r.moon && Date.now() - r.time < 24 * H && ['go', 'build'].includes(verdict(r, fi).v)).map(r => (st.hits || []).some(h => h.to === r.at && h.at > r.time) ? refill(r, Date.now()) : r.res.reduce((a, b) => a + b, 0) * r.pct / 100).sort((a, b) => b - a); // dopo un attacco conta solo quello che è rimasto
  if (seen.length > 3) raids.splice(0, raids.length, ...seen.slice(0, raids.length));
  const debris = Math.max(0, ...(st.debris || []).filter(x => Date.now() - x.seen < 12 * H).map(x => x.v[0] + x.v[1] + (x.v[2] || 0)));
  // navi da guerra solo se un bersaglio già spiato le ripaga prima della prossima miniera, contando un attacco al giorno
  const mine = bestMine(sim(home())).payback, packs = []; let war = null;
  for (const r of (st.reports || []).filter(r => !r.moon && !r.vac && Date.now() - r.time < 72 * H && (idleAt(r.at) || (idle && activeAt(r.at)))).slice(0, 12)) {
    { const L = verdict(r, fi).ways || [], can = L.filter(y => !missing(s, I[y.id].p).length); packs.push({ at: r.at, need: can.length ? can : L }); }
  }
  // conta quello che aprono tutti insieme; adesso servono risorse, quindi si accetta anche chi si ripaga in due giorni
  const w = warPack(packs, 3 * slots); if (w && w.pay < Math.max(mine * 1.5, 48)) war = { id: w.id, n: (s.p.l[w.id] || 0) + w.n, pay: w.pay, t: `per ${w.open.length === 1 ? w.open[0] : `${w.open.length} bersagli con difese`}, si ripagano in ${days(w.pay)}` };
  const crowd = wants('raid') ? targets(s, st.scan, u, new Set(), 12).filter(x => x.risk === 0 && x.sec < 3 * 3600).length : 0;
  need = fleetNeed(s, { slots: crowd ? Math.min(11, crowd + ex + 2) : 0, army: true, df: st.server?.debrisFactor, raids, exp: ex, each: Math.min(expedition(s, u).find, Math.max(2 * room(s, 'largeCargo'), 50 * explore(Object.fromEntries(FIGHT.map(id => [id, s.p.l[id] || 0]))) / Math.max(1, ex))), debris, war, guard: st.planets.reduce((a, _, i) => a + (canBuild(i) ? 0 : crewLack(i)), 0) }); // chi ha il Cantiere i Cargo se li fa da solo
  // obiettivo di stagione a un passo: le ultime navi da guerra si fanno se costano al massimo tre ore di produzione. Servono comunque alle spedizioni
  { const r = seasonOn() && SEASON.find(x => x[0].startsWith('Navi')), v = r ? seasonSeen(r) : null, gap = v === null ? 0 : (r[1].find(x => x > v) || v) - v, pr = production(sim(home())); if (gap > 0 && msu(cost('lightFighter', gap)) <= (lastDays() ? 10 : 3) * msu(pr)) need.t.lightFighter = Math.max(need.t.lightFighter || 0, (s.p.l.lightFighter || 0) + gap); }
  balance(); // adesso si conoscono anche i vicini pericolosi
}
const wealth = () => ({ prod: st.planets.map(p => production({ speed: st.speed, cls: st.cls, tech: st.tech, p })).reduce((a, b) => a.map((x, k) => x + b[k]), [0, 0, 0]), res: st.planets.reduce((a, p) => a.map((x, k) => x + p.res[k]), [0, 0, 0]) }); // tutto l'impero
// 2 = hai già ricevuto missili nell'ultima settimana, 1 = vicino a questo pianeta c'è qualcuno molto più forte delle tue difese
const missilesAt = i => (st.foes || []).some(f => f.m === 10 && Date.now() - f.at < 168 * H) ? 2 : guards[st.planets[i].pid]?.k >= 2 ? 1 : 0;
const lostSats = p => (p.sl || []).filter(x => Date.now() - x.at < 14 * 24 * H).reduce((a, x) => a + x.f, 0) * 30 / 14; // perdite totali di satelliti attese in 30 giorni
// step: con gli edifici in Manuale l'automatico non deve aspettare le miniere per fare navi, difese e ricerche
// Cargo già fermi a terra che bastano per i prossimi raid: comprarne altri adesso lascerebbe ferme miniere e ricerche.
function wanted() {
  const i = home(), away = st.planets.reduce((a, _, k) => a + crewExtra(k), 0) + (st.events || []).filter(e => !e.foe && !e.back && e.m === 4 && e.to === st.planets[i].coord && e.at > Date.now()).reduce((a, e) => a + (Object.entries(e.ships || {}).find(y => NAMES[y[0].toLowerCase()] === 'largeCargo')?.[1] || 0), 0);
  const w = enough(i); return away ? { ...w, t: { ...w.t, ...(w.t.largeCargo ? { largeCargo: Math.max(Math.min(w.t.largeCargo, st.planets[i].l.largeCargo || 0), w.t.largeCargo - away) } : {}) } } : w; // quelli in più sulle colonie, o già in viaggio verso la madre, non si ricomprano
}
function enough(i) {
  const s = { cls: st.cls, tech: st.tech, p: st.planets[i] }, l = ground(i, s.p.l, true), hold = CARGO.reduce((a, id) => a + (l[id] || 0) * room(s, id), 0);
  return need.loads.length && hold >= need.loads.slice(0, Math.max(1, (st.slotsFree ?? 1) - 1)).reduce((a, b) => a + b, 0) ? { ...need, now: need.now.filter(id => !CARGO.includes(id)), t: Object.fromEntries(Object.entries(need.t).map(([id, n]) => [id, CARGO.includes(id) ? Math.min(n, s.p.l[id] || 0) : n])) } : need;
}
const settling = () => (st.events || []).some(x => !x.foe && !x.back && x.m === 7 && x.at > Date.now()) ? 1 : 0; // la Colonizzatrice in volo è già un pianeta: non se ne costruisce né se ne manda un'altra
// Bottino all'ora per risorsa, media di un giorno intero e ridotta di un terzo: gli attacchi di ieri non sono garantiti. Arriva dove sta la flotta.
const lootRate = () => (st.fights || []).reduce((a, f) => f.me === 'A' && f.loot > 0 && Date.now() - f.t < 24 * H ? a.map((x, k) => x + (f.res || f.film?.loot || [f.loot * .55, f.loot * .15, f.loot * .075])[k] / 36) : a, [0, 0, 0]);
// Posizione 16: pirati e alieni incontrati in spedizione. Non è un attacco a un pianeta e non dice niente sui giocatori.
const wild = f => coord(f.at)?.[2] > 15, WILD = 'pirati o alieni incontrati in spedizione';
// Rischio di attacchi imparato dalla partita: pieno se nell'ultima settimana sei stato attaccato, sale con le spiate degli ultimi tre giorni, scende piano se nessuno si fa vivo. Mai sotto la metà, e solo per le difese oltre la quota minima (SAFE).
function dread(now = Date.now()) {
  const from = Math.max(st.born || 0, st.calm || 0); // una soglia appena passata porta attaccanti nuovi: la calma di prima non dice niente su di loro
  if (!st.born || (st.foes || []).some(f => f.m !== 6) || (st.fights || []).some(f => f.me === 'D' && !wild(f) && now - f.t < 168 * H)) return 1;
  const days = Math.min(7, Math.max(0, now - from) / (24 * H)), spied = (st.foes || []).filter(f => f.m === 6).length; return Math.min(1, Math.max(.5, 1 / (1 + days)) + .15 * spied);
}
// Punti al giorno dalla classifica, e dove porta la protezione fra SCOUT giorni. k = quante volte più forte può essere chi attacca, 0 = nessun limite.
const SCOUT = 4;
function climb(days) { const L = (st.log || []).filter(x => Date.now() - x.at < days * 24 * H), a = L[0], z = L.at(-1); return a && z.at - a.at > 2 * H ? Math.max(0, (z.pts - a.pts) / ((z.at - a.at) / (24 * H))) : 0; }
function outlook() { const me = st.scan?.me, u = st.server || {}, pts = (me?.pts || 0) + SCOUT * climb(3); return { pts, k: me ? protection(me.pts, u) : 0, k1: me ? protection(pts, u) : 0 }; }
const awayFleet = () => { const o = {}; st.planets.forEach((p, k) => { for (const l of [k !== home() && p.l, p.moon?.l]) for (const id of FIGHT) if (l?.[id]) o[id] = (o[id] || 0) + l[id]; }); return o; };
const sim = (i, extra) => ({ away: i === home() ? awayFleet() : null, orion: !!st.planets[i].seen?.scanner, dread: dread(), ward: !!st.scan?.me && thinning(st.scan, st.server || {}), loot: i === mainFleet() ? lootRate() : null, crew: crews[st.planets[i].pid], hold: i === home() && (waiting.length > 0 || settling() > 0 || counted < st.planets.length), step: autoOn() && !st.pilot?.b?.m ? 12 : 0, ally: !!st.allyOn, wreck: !!st.planets[i].wreck, lost: lostSats(st.planets[i]), missiles: missilesAt(i), bunker: i === bunkerAt(), pool: st.planets.length > 1 ? wealth() : null, link: links[st.planets[i].pid] || 0, labs: st.planets.filter((_, k) => k !== i).map(p => p.l.lab || 0), guard: guards[st.planets[i].pid], need: need && i === home() ? wanted() : null, spyAim: i === home() ? spyAim : 0, blind: i === home() ? blind : 0,  threat: threatened(i),  emp: st.planets.reduce((a, _, k) => a + mine(k), 0) / mine(i),  speed: st.speed, rspeed: st.rspeed, cls: st.cls, goal: st.goal, nPlanets: st.planets.length + settling(), tech: st.tech, p: { ...st.planets[i], main: i === home(), ...(settling() && st.planets[i].l.colony ? { l: { ...st.planets[i].l, colony: st.planets[i].l.colony - 1 } } : {}) }, ...extra });
function accrue(i) { // aggiorna le risorse stimate con la produzione
  const p = st.planets[i], now = Date.now(), h = Math.max(0, now - p.at) / H, pr = production(sim(i)), cap = STORES.map(x => capacity(p.l[x]));
  p.res = p.res.map((x, k) => Math.max(0, x >= cap[k] ? x : Math.min(cap[k], x + pr[k] * h))); p.at = now;
}
// Diario: tutto quello che succede, fatto da te o dall'automatico. k: b costruzioni, f voli, x attacchi e spiate subiti, m messaggi, a automatico
const DIARY = { b: 'Costruzioni', f: 'Voli tuoi', x: 'Contro di te', m: 'Messaggi', a: 'Automatico' };
function note(k, t, at = Date.now(), n = 1) { st.diary = [{ at, k, t, n, ...(Date.now() - at > MINUTE ? { got: Date.now() } : {}) }, ...(st.diary || [])].sort((a, b) => b.at - a.at).filter(x => Date.now() - x.at < 14 * 24 * H); let auto = 0; st.diary = st.diary.filter(x => x.k !== 'a' || ++auto <= 200).slice(0, 400); }
const spot = at => { const p = st.planets.find(p => p.coord === at); return p ? p.name : at || 'posizione sconosciuta'; };
const DONE = { 1: ['Hai attaccato', 'ti ha attaccato'], 2: ['Hai attaccato in gruppo', 'ti ha attaccato in gruppo'], 6: ['Hai spiato', 'ti ha spiato'], 9: ['Hai colpito la luna di', 'ha colpito la tua luna'], 10: ['Hai lanciato missili su', 'ti ha lanciato missili'] };
const whose = at => { const x = st.scan && ownerAt(at); return x?.[1] ? `${x[1]} (${at})` : at || 'un giocatore sconosciuto'; };
// Uno schieramento arrivato: le navi adesso sono del pianeta di arrivo. Senza questo la colonia sembrerebbe ancora vuota e se ne manderebbero altre.
function settle(x) { // navi già lette dopo l'atterraggio (shipAt; shipOk = anche quelle in volo erano note): lì il numero è già giusto, sommarle ancora raddoppierebbe la flotta
  const to = st.planets.find(p => p.coord === x.to), from = st.planets.find(p => p.coord === x.from); if (x.foe || x.back || x.m !== 4 || !to || to === from || onMoon(st.planets.indexOf(to))) return;
  for (const [n, q] of Object.entries(x.ships || {})) { const id = NAMES[n.toLowerCase()]; if (!id || !(q > 0)) continue; if (!(to.shipAt > x.at)) to.l[id] = (to.l[id] || 0) + q; if (from && !(from.shipOk > x.at)) from.l[id] = Math.max(0, (from.l[id] || 0) - q); }
}
function flown(x) { // un volo finito tra una lettura e l'altra
  const s = Object.entries(x.ships || {}).map(([n, q]) => [NAMES[n.toLowerCase()], q]).filter(y => y[0] && y[1]), w = s.length ? `: ${shipText(Object.fromEntries(s))}` : '';
  if (x.foe) { if (HOSTILE[x.m]) note('x', `${whose(x.from)} ${DONE[x.m][1]} su ${spot(x.to)}${x.m === 6 ? '' : w}`, x.at, 0); }
  else if (x.back) { if (x.m !== 6) note('f', `La tua flotta è rientrata su ${spot(x.from)} (${(FLIGHT[x.m] || 'volo').toLowerCase()})${w}`, x.at, 0); }
  else note('f', DONE[x.m] ? `${DONE[x.m][0]} ${whose(x.to)}${x.m === 6 ? '' : w}` : `${FLIGHT[x.m] || 'Volo'}: la tua flotta è arrivata a ${spot(x.to)}${w}`, x.at);
}
function finish(j) { note('b', `Finito ${label(j)}${st.planets.length > 1 && I[j.id].q !== 'r' ? `, ${st.planets[j.pi].name}` : ''}`, j.end); accrue(j.pi); const o = I[j.id].q === 'r' ? st.tech : st.planets[j.pi].l; o[j.id] = I[j.id].q === 's' ? (o[j.id] || 0) + j.n : Math.max(o[j.id] || 0, j.n); st.jobs = st.jobs.filter(x => x !== j); }
function tick() { let c = 0; for (const j of [...st.jobs].sort((a, b) => a.end - b.end)) if (j.end <= Date.now()) { finish(j); c++; } st.planets.forEach((_, i) => accrue(i)); return c; }
// Ricerche veloci: il gioco scrive inizio e fine di ogni ricerca, quindi la velocità vera si misura. Il confronto è con le ricerche normali di prima, che contengono già i bonus fissi.
function timeResearch(j) {
  const L = st.lab ||= [], k = `${j.id}.${j.n}`, h = duration(sim(home()), j.id, j.n); if (!(j.span > 60) || !(h > 0) || L.some(x => x.k === k)) return; // solo la prima misura: poi un acceleratore può averla accorciata
  const f = j.span / 3600 / h, base = usual(); if (!(f > .1 && f < 3)) return; L.push({ k, at: Date.now(), f, fast: f < base * .88 ? f / base : 0 }); st.lab = L.slice(-20);
  if (st.lab.at(-1).fast && !st.lab.at(-2)?.fast) pilotNote(`Ricerche più veloci del ${Math.round((1 - st.lab.at(-1).fast) * 100)}%: finché dura le metto davanti.`);
}
const usual = () => { const L = (st.lab || []).filter(x => !x.fast).map(x => x.f).sort((a, b) => a - b); return L.length ? L[L.length >> 1] : 1; };
const fastLab = (now = Date.now()) => { const x = (st.lab || []).at(-1); return x?.fast && now - x.at < 24 * H ? x.fast : eventOn('research', now) ? .75 : 1; }; // senza misura si stima un quarto in meno
// Nei giorni veloci la prossima ricerca passa davanti, se si può pagare entro quattro ore. Prima di un evento annunciato non se ne avvia una lunga: partirebbe a velocità normale.
function labDay(P, i, s, now = Date.now()) {
  if (i !== home()) return P; const soon = (eventSoon('research', now) - now) / H, k = P.findIndex(x => I[x.id]?.q === 'r'); if (soon < 6) return P.filter(x => I[x.id]?.q !== 'r' || (x.start || 0) + x.dur <= soon + 1 || (x.start || 0) >= soon);
  if (fastLab(now) === 1 || k < 1 || (P[k].start || 0) > 4 || st.jobs.some(j => j.q === 'r' && j.end - now > 2 * H)) return P; const pr = income(s), at = Math.max(s.free?.r || 0, ...P[k].cost.map((c, j) => c > s.p.res[j] ? (c - s.p.res[j]) / Math.max(pr[j], 1e-9) : 0)); return [{ ...P[k], start: at }, ...P.slice(0, k), ...P.slice(k + 1)];
}
function planFor(i, count) {
  let s = sim(i); const free = { b: 0, r: 0, s: 0 }, done = {};
  for (const j of [...st.jobs].sort((a, b) => a.end - b.end)) {
    if (j.q !== 'r' && j.pi !== i) continue;
    const h = Math.max(0, j.end - Date.now()) / H; free[j.q] = Math.max(free[j.q], h); done[j.id] = h; s = apply(s, j);
  }
  s = { ...s, free, done, rspeed: s.rspeed / fastLab() }; const P = plan(s, count); return forced(dutied(labDay(count < 20 ? P : allQueues(s, P), i, s), i, s, count), i, s);
}
// ---- Direttive e obiettivi a premio ----
// Che cosa chiede un compito: voce e livello, o quantità. Nomi del gioco diversi da quelli del coach; singolare e plurale contano uguale.
const ALSO = { crystal: 'miniera di cristalli', cStore: 'deposito di cristalli', dStore: 'cisterna di deuterio', depot: 'base di appoggio', plasma: 'tecnologia del plasma', network: 'rete interplanetaria di ricerca', terraformer: 'terraformer', recycler: 'riciclatrici', battleship: 'navi da battaglia' };
const stem = t => ` ${String(t).toLowerCase().replace(/[`’']/g, ' ').replace(/[^\p{L}\d. ]/gu, ' ').replace(/\.(?!\d)/g, ' ').trim().split(/\s+/).map(w => w.length > 3 && !/\d/.test(w) ? w.slice(0, -1) : w).join(' ')} `;
let stems = null;
function aim(t) {
  stems ||= Object.keys(I).flatMap(id => [I[id].n, ALSO[id]].filter(Boolean).map(n => [stem(n), id])).sort((a, b) => b[0].length - a[0].length);
  const x = stem(t), id = stems.find(y => x.includes(y[0]))?.[1], n = id && Number((I[id].q === 's' ? t.match(/(\d[\d.]*)/) : t.match(/livello\s+(\d+)/i))?.[1]?.replace(/\./g, '') || (I[id].q === 's' ? 1 : 0)); return id && n > 0 ? { id, n } : null;
}
// I compiti che si completano costruendo o ricercando, con quello che manca e quanto costano al netto del premio. In ore di produzione dell'impero.
// shortcut: gli edifici si alzano sul pianeta madre; se un compito ne chiede uno altrove resta nell'elenco
const lastDays = () => seasonOn() && st.season.end - Date.now() < 14 * 24 * H;
function dutyList(s = sim(home())) {
  const hour = Math.max(1, msu(s.pool?.prod || production(s))), now = Date.now(), own = id => lvl(s, id);
  const L = (st.dir?.L || []).flatMap(x => { const g = (x.g || []).filter(y => own(y.id) < y.n); return g.length && g.length === x.a.length ? [{ k: `d${x.id}`, t: x.t, g, prize: msu(x.r), max: .5 + Math.min(3, (now - (st.dir.seen?.[x.id] || now)) / (48 * H)) }] : []; }); // un compito vecchio vale una spesa un po' più alta: prima o poi si completa
  if (seasonOn() && st.season.plasma > 0) { const r = SEASON.find(x => x[0].startsWith('Cannoni')), v = seasonSeen(r), gap = v === null ? 0 : (r[1].find(x => x > v) || v) - v; if (gap > 0) L.push({ k: 'plasma', t: 'Cannoni al plasma', g: [{ id: 'plasmaCannon', n: st.season.plasma - 1 + gap }], prize: 0, max: lastDays() ? 10 : 3 }); }
  // Scanner: cinque livelli costano poche migliaia di risorse e alzano premi e litio. Oltre si decide sui premi veri che si leggono.
  if (own('scanner') > 0 && own('scanner') < 5) L.push({ k: 'scan', t: 'Scanner', g: [{ id: 'scanner', n: own('scanner') + 1 }], prize: 0, max: .1 });
  return L.map(x => { const m = missing(s, Object.fromEntries(x.g.map(y => [y.id, y.n]))); return { ...x, m, h: Math.max(0, m.reduce((a, y) => a + msu(cost(y.id, y.n)), 0) - x.prize) / hour }; }).filter(x => x.m.length && !x.m.some(y => y.id === 'graviton' || y.id === 'colonize')).sort((a, b) => a.h - b.h);
}
// Entrano nel piano in due modi. Di regola in fondo: partono solo se non ritardano nessun passo che viene prima. Davanti solo se costano poco, sono già pagabili e la coda è libera.
function dutied(P, i, s, count) {
  if (count < 20 || i !== home() || !does('rew') || threatened(i) || exposed(i) || !(st.dir?.L?.length || seasonOn() || lvl(s, 'scanner') > 0)) return P;
  const pr = income(s), room = (s.p.fields?.max || 999) - (s.p.fields?.used || 0), out = [...P], seen = new Set(P.map(x => `${x.id}.${x.n}`)); let front = 0;
  for (const d of dutyList(s).slice(0, 8)) { const y = d.m[0], q = I[y.id].q, c = cost(y.id, y.n); if (!q || s.skip?.has(q) || (q === 'b' && y.id !== 'dock' && room < 10) || !fits(s, c) || (d.k === 'plasma' && d.h > d.max)) continue;
    const start = Math.max(s.free?.[q] || 0, ...c.map((v, k) => v > s.p.res[k] ? (v - s.p.res[k]) / Math.max(pr[k], 1e-9) : 0)), x = { id: y.id, n: y.n, cost: c, dur: duration(s, y.id, y.n), start, duty: d.k, why: `Completa ${d.k === 'plasma' ? 'un obiettivo di stagione' : d.k === 'scan' ? 'un livello che trova anomalie con premi più alti' : `la Direttiva "${d.t}"`}` };
    if (MINES.includes(y.id) && (e => e.made < e.used)(energy(withLevel(s, y.id, y.n)))) continue;
    if (!front && d.h <= d.max && start < .01 && x.dur <= Math.max(.5, d.max) && P[0] && !I[P[0].id]?.d) { out.splice(0, out.length, x, ...out.filter(z => z.id !== x.id || z.n !== x.n)); front = 1; } else if (!seen.has(`${y.id}.${y.n}`)) { seen.add(`${y.id}.${y.n}`); out.push(x); } }
  return out;
}
// L'investimento che l'ispettore ha trovato trascurato passa davanti a tutto finché non parte, qualunque regola lo tenesse indietro. Le altre code lavorano solo se non lo ritardano.
function forced(P, i, s, now = Date.now()) {
  const f = st.force; if (!f || f.pid !== st.planets[i].pid || f.until < now || f.n !== lvl(s, f.id) + 1 || P[0]?.id === f.id || threatened(i) || missing(s, I[f.id].p || {}).length) return P;
  const c = cost(f.id, f.n), pr = income(s), start = Math.max(s.free?.[I[f.id].q] || 0, ...c.map((v, k) => v > s.p.res[k] ? (v - s.p.res[k]) / Math.max(pr[k], 1e-9) : 0));
  return [{ id: f.id, n: f.n, cost: c, dur: duration(s, f.id, f.n), start, pay: f.pay, why: 'Rende più di ogni altra spesa e aspettava da troppo: adesso passa davanti' }, ...P.filter(x => x.id !== f.id || x.n !== f.n)];
}
// L'investimento che rende di più su un pianeta, guardato senza i freni del piano, e se il piano lo lascia indietro. Aspettare le risorse è normale; non comparire, o aspettare molto oltre, no. Con meno di 20 passi il piano non aggiunge in fondo la ricerca con un orario che vale solo a risorse libere.
function neglected(i) {
  const P = planFor(i, 19), s = { ...sim(i), hold: false }, b = bestMine(s), q = I[b.id]?.q; if (!['b', 'r'].includes(q) || (q === 'r' && i !== home()) || !does(q) || b.n !== lvl(s, b.id) + 1 || settling() || missing(s, I[b.id].p || {}).length || st.jobs.some(j => j.id === b.id && (j.q === 'r' || j.pi === i))) return null;
  const c = cost(b.id, b.n), pr = income(s), e = energy(withLevel(s, b.id, b.n)); if (!fits(s, c) || e.made < e.used) return null; // prima servono deposito o energia: ci pensa il piano
  const wait = Math.max(0, ...c.map((v, k) => v > s.p.res[k] ? (v - s.p.res[k]) / Math.max(pr[k], 1e-9) : 0)), x = P.find(x => x.id === b.id && x.n === b.n); return x && x.start <= 2 * wait + 20 / (st.speed || 1) ? null : { ...b, gate: !x || !P.some(y => y.pay < b.payback && y.start < x.start) };
}
function save() {
  if (!native) { localStorage.coach = JSON.stringify(st); return; }
  st.calm = calm();
  native.save(JSON.stringify(st));
  const now = Date.now(), a = [], next = [], on = autoOn();
  // quello che fa l'autopilota non diventa mai un promemoria: qui restano solo le attività lasciate su Manuale, e senza suono finché l'automazione è accesa
  // suona solo quando la mossa successiva si può avviare davvero: coda libera e risorse sufficienti, con un minuto di margine sulla stima
  st.planets.forEach((p, i) => {
    if (st.auto && !p.seen?.metal) return;
    const n = fresh(planFor(i, 8), i).find(x => !handled(part(x.id), now + x.start * H)); if (!n) return; const at = now + n.start * H + 60000;
    if (n.start > 1 / 720 && Number.isFinite(at)) { next.push({ i, at }); a.push({ at, quiet: on, title: `Puoi avviare: ${label(n)}`, text: `${p.name}. Hai tutto quello che serve.` }); }
  });
  // fine di un lavoro quando non puoi ancora proseguire: solo notifica, senza suono
  for (const j of st.jobs) if (j.end > now && !handled(part(j.id), j.end) && !next.some(x => x.i === j.pi && Math.abs(x.at - j.end) < 120000)) a.push({ at: j.end, quiet: true, title: `${label(j)}: finito`, text: `${st.planets[j.pi].name}. Ti avviso quando puoi avviare la prossima mossa.` });
  for (const t of (st.events || []).filter(x => x.at > now)) {
    if (t.foe && HOSTILE[t.m] && t.m !== 6 && t.at - 600000 > now) a.push({ at: t.at - 600000, ring: 2, calm: st.calm, title: 'Attacco tra 10 minuti', text: `Su ${t.to}. ${st.calm ? 'Ci pensa l\'autopilota.' : 'Apri il coach: ti dico cosa salvare.'}` });
    if (!t.foe && (t.back || t.m === 4)) a.push({ at: t.at, quiet: on, title: 'Flotta arrivata', text: `${t.back ? t.from : t.to}.${on ? '' : ' Non lasciarla ferma: usala o falla ripartire.'}` });
  }
  if (st.sleep && !handled('save')) { const d = new Date(), [h, m] = st.sleep.split(':'); d.setHours(h, m, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); a.push({ at: +d, daily: true, ring: 1, quiet: on, title: 'Metti al sicuro la flotta', text: nightText() }); }
  if (st.daily && !handled('rew')) { const d = new Date(), [h, m] = st.daily.split(':'); d.setHours(h, m, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); a.push({ at: +d, daily: true, quiet: on, title: 'Cose gratis di oggi', text: 'Direttive, spedizioni, premi e inattivi: apri il coach, Piano, Cose gratis di oggi.' }); }
  if (st.timer > now) a.push({ at: st.timer, ring: 2, always: true, title: 'Timer finito', text: st.auto && yours()[0] ? `Adesso: ${yours()[0].t}.` : 'Torna al gioco.' });
  if (st.test > now) a.push({ at: st.test, ring: 2, always: true, title: 'Prova sveglia', text: 'Se la senti anche con il telefono in silenzioso, è tutto a posto.' });
  if (st.say > now - 1500 && st.pilotLog?.[0]) a.push({ at: st.say, nid: 907, quiet: true, title: `Autopilota: ${st.pilotLog[0].t}`, text: st.pilotLog.filter(x => now - x.at < H).slice(0, 6).map(x => `${clock(x.at).slice(0, 5)} ${x.t}`).join('\n') });
  const post = (st.inbox || []).filter(x => x.at > now - 1500), who = [...new Set(post.map(x => x.who || 'Chat'))];
  if (post.length && st.chat !== 'off') a.push({ at: Math.max(...post.map(x => x.at)), nid: 908, quiet: true, title: who.length > 1 ? `${post.length} messaggi da ${who.join(', ')}` : post[0].who ? `Messaggio da ${who[0]}` : 'Nuovi messaggi nel gioco', text: post.map(x => `${who.length > 1 && x.who ? `${x.who}: ` : ''}${x.t || 'Apri la chat del gioco per leggerli.'}`).join('\n') });
  native.alarms(JSON.stringify(rings(a)));
}
// Quali avvisi suonano come sveglia. Mentre dormi solo gli attacchi e il timer; almeno 10 minuti tra una sveglia e l'altra.
function rings(a) {
  const mode = st.ring || 'all', at = t => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); }, min = (x, d) => { const [h, m] = (x || d).split(':'); return +h * 60 + +m; };
  const from = min(st.sleep, '23:00'), to = min(st.wake, '07:30'), asleep = t => from < to ? at(t) > from && at(t) < to : at(t) > from || at(t) < to; let last = 0;
  return a.sort((x, y) => x.at - y.at).map(x => {
    let ring = mode === 'off' && !x.always ? 0 : x.ring || (mode === 'all' || (mode === 'fleet' && x.title === 'Flotta arrivata') ? 1 : 0);
    if (x.calm) ring = 0;
    if (ring === 1 && (asleep(x.at) || x.quiet || (!x.ring && x.at - last < 600000))) ring = 0;
    if (ring) last = x.at;
    return { ...x, ring };
  });
}
const listens = () => native?.listens ? native.listens() : !!native?.lite && !lite; // il pacchetto sa leggere le notifiche dell'app ufficiale?
// L'app ufficiale Android non ha il permesso di mandare notifiche (scheda Play Store, dicembre 2026): da lì un attacco non si può sapere.
function attackAlarm() {
  const base = 'Prima di staccare fai comunque partire la flotta e spendi le risorse.';
  if (!native?.guard) return `<p><b>Attacchi:</b> se l'attacco è già partito quando apri il gioco qui dentro, la sveglia suona 10 minuti prima dell'impatto, anche ad app chiusa. Per scoprire anche quelli che partono dopo serve il pacchetto <b>3.8</b>. ${base}</p>`;
  let g = null; try { g = JSON.parse(native.guardState() || 'null'); } catch (e) { /* mai partita */ }
  const late = g && Date.now() - g.at > Math.max(30, st.guard * 3) * 60000;
  return `<label>Guardia attacchi ad app chiusa<select data-ch="guard">${[[0, 'Spenta'], [5, 'Controlla ogni 5 minuti'], [10, 'Controlla ogni 10 minuti'], [15, 'Controlla ogni 15 minuti']].map(([v, t]) => `<option value="${v}" ${(st.guard || 0) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  ${st.guard ? `<p>${!g ? 'Primo controllo tra pochi secondi.' : `<b style="color:${g.ok && !late ? '#7bd88f' : '#ff9b9b'}">${late ? 'Il telefono la sta bloccando.' : g.ok ? 'Attiva.' : 'Ferma.'}</b> ${esc(g.msg)} Ultimo controllo ${when(g.at)}.`}</p>${late ? '<p>Impostazioni, App, Coach OGame, Batteria: scegli Senza restrizioni.</p>' : ''}<p class="mut">Suona appena scopre un attacco e di nuovo sotto i 10 minuti, anche di notte. Le spiate danno solo una notifica. Con lo schermo spento Android può allungare gli intervalli.</p>` : '<p class="mut">Legge i tuoi eventi anche ad app chiusa. OGame vieta questi controlli automatici: puoi essere bannato.</p>'}`;
}
// Code occupate di un pianeta, in ore. La ricerca è una sola per tutto l'impero.
function busyOn(i) {
  const busy = {}, now = Date.now();
  for (const j of st.jobs) if (j.end > now && j.id === 'lab') busy.lab = 1; // un laboratorio in ampliamento ferma le ricerche di tutto l'impero
  for (const j of st.jobs) if (j.end > now && (j.q === 'r' || j.pi === i)) { busy[j.q] = (j.end - now) / H; if (['shipyard', 'nanite'].includes(j.id)) busy.site = 1; }
  return busy;
}

// ---- autopilota: per ogni attività 0 = manuale, 1 = sempre, 2 = solo in una fascia oraria ----
const pagesText = () => `Pagine per il coach OGame, gioco ${st.game || ''}\n${Object.values(st.pages).join('\n\n')}`;
const JOBS = {
  save: ['Proteggi flotta e risorse', 'Se ti attaccano la flotta parte con le risorse a bordo. Di notte, e se le spiate fanno temere un attacco, volano anche le navi da combattimento.'],
  msg: ['Messaggio a chi ti attacca', 'Scrive in chat che l\'hai visto, una volta per attacco. Se non si ritira, la flotta parte 6 minuti prima dell\'impatto.'],
  b: ['Edifici', 'Miniere, depositi, strutture.'], r: ['Ricerche', 'Una alla volta, nell\'ordine del Piano.'], s: ['Navi', 'Cargo, sonde, flotta e satelliti.'], d: ['Difese', 'Quelle che chiede il Piano.'],
  exp: ['Spedizioni', 'Riempie i posti liberi.'], trans: ['Trasporti', 'Dal centro alle colonie quello che serve, dalle colonie al centro quello che avanza.'], deb: ['Detriti', 'Cerca detriti nei sistemi vicini e manda le Riciclatrici.'], col: ['Colonie', 'Fonda il nuovo pianeta nel posto migliore.'],
  spy: ['Spiate agli inattivi', 'Manda le sonde sui bersagli migliori e legge i rapporti.'], raid: ['Attacchi agli inattivi', 'Con un rapporto fresco, vittoria sicura e guadagno. Chi in classifica risulta senza navi né difese si attacca anche se la spiata non mostra tutto, e se non ci sono rapporti anche senza spiarlo. Se resta bottino manda altre ondate, che arrivano subito dopo. Rispetta il limite di attacchi del tuo universo.'],
  pvp: ['Spiate e attacchi ai giocatori attivi', 'Impara a che ora sono collegati e li colpisce quando dormono: due spiate, vittoria sicura, mai chi ti toglierebbe la protezione. Lascialo lavorare anche di notte. Possono rispondere: tieni accesa la protezione.'],
  fix: ['Riparazioni e rifornimenti', 'Ripara le navi dal campo relitti e le rimette in servizio. Se ti attaccano, dà deuterio agli alleati che ti difendono perché restino fino all\'impatto.'],
  rew: ['Premi', 'Ritira i premi delle Direttive appena li completi e quelli gratuiti dell\'evento Ricompense, un premio per ogni grado sbloccato. Quando ci sono, attacca i pianeti con oggetti. Usa lo Scanner di anomalie: litio dal deuterio che avanza, scansioni e premi, mai con Materia Oscura. Due volte al giorno controlla se il gioco ha novità.'],
  mer: ['Mercante e oggetti', 'Ogni giorno compra il contenitore se costa al massimo un\'ora di produzione. All\'asta guarda soltanto finché manca poco, poi punta il più tardi possibile e rilancia solo se lo superano, fino a un tetto: chi perde non riavrà le risorse. Il tetto è quanto l\'oggetto rende, o la metà se è solo di scorta, mai più di un\'ora di produzione. Usa solo risorse che non servono ai prossimi lavori. Poi usa gli oggetti dove rendono di più. Mai Materia Oscura.'],
  amb: ['Imboscata e rinforzi', 'Se vede tutta la flotta che ti attacca e, con le difese, la tua vince e ci guadagna, la fa uscire e la fa rientrare circa 3 secondi prima dell\'impatto. Se la tua flotta sta rientrando o è altrove, manda un rinforzo da un altro pianeta solo se vince e vale più di quanto costa. Altrimenti salva quello che può. Serve Spionaggio 8.'],
  acs: ['Attacchi di gruppo', 'Cerca i gruppi dell\'alleanza e si unisce se arriva in tempo, vince e ci guadagna. Se un bersaglio si batte solo in due, parte, invita i compagni vicini e torna indietro se nessuno si unisce. Se ti attaccano chiede una difesa al compagno più vicino.'],
  back: ['Contrattacco', 'Se ti attaccano, spia il pianeta da cui sono partiti e lo colpisce mentre la loro flotta è ancora via. Solo se batte le difese, ci guadagna e arriva prima del rientro. Altrimenti richiama. Chi ti attacca due volte in una settimana resta sorvegliato: una spiata ogni tre ore, e un attacco appena conviene.'],
  ipm: ['Missili interplanetari', 'Li costruisce e li lancia solo se, tolte le difese, il bottino ripaga missili e attacco. Serve la Base missilistica 4.'],
  look: ['Falange', 'Se un giocatore ti attacca ed è nel raggio della tua luna, guarda quando rientra la sua flotta e ti dice a che ora colpirlo.'],
  lf: ['Forme di vita', 'Specie, edifici, ricerche e missioni di scoperta.'], moon: ['Luna', 'Edifici della luna, se ne hai una.'],
};
const GROUPS = [['Protezione', ['save', 'amb', 'msg', 'fix', 'look']], ['Crescita', ['b', 'r', 's', 'd', 'lf', 'moon']], ['Flotta', ['exp', 'trans', 'deb', 'col']], ['Attacchi', ['spy', 'raid', 'pvp', 'back', 'acs', 'ipm']], ['Premi e scambi', ['rew', 'mer']]];
const part = id => I[id]?.q === 's' ? (I[id].d ? 'd' : 's') : I[id]?.q, minutes = (x, d) => { const [h, m] = (x || d).split(':'); return +h * 60 + +m; };
const nowIn = (a, z, t = Date.now()) => { const d = new Date(t), n = d.getHours() * 60 + d.getMinutes(), x = minutes(a, '23:00'), y = minutes(z, '07:30'); return x < y ? n >= x && n < y : n >= x || n < y; };
// Fermo di notte: una sola scelta che scrive la fascia di tutte le attività accese. Protezione, messaggio e riparazioni restano attive, a meno che si chieda il fermo totale.
const GUARDS = ['save', 'msg', 'fix'], NIGHT = { a: '00:00', z: '07:00' };
const dayBand = () => ({ a: st.rest?.z || NIGHT.z, z: st.rest?.a || NIGHT.a }); // le ore in cui lavora sono quelle fuori dal riposo
function setRest(o) {
  const was = st.rest, on = o && { ...NIGHT, ...was, ...o }, all = k => !GUARDS.includes(k) || on?.all; st.rest = on || null; if (on) { st.sleep = on.a; st.wake = on.z; } // la flotta va messa al sicuro prima del riposo, non a un'altra ora
  for (const [k, c] of Object.entries(st.pilot || {})) if (c.m && JOBS[k]) st.pilot[k] = on && all(k) ? { ...c, ...dayBand(), m: 2 } : on ? (was?.all ? { ...c, m: 1 } : c) : { ...c, m: 1 };
  st.full = 0; st.due = 0; native?.pilot?.(autoOn() ? 1 : -1); best = null; commit();
}
const spoken = t => t === '12:00' ? '12:00 (mezzogiorno)' : t === '00:00' ? '00:00 (mezzanotte)' : t;
// Elenco al posto dell'orologio del telefono: con AM e PM mezzanotte e mezzogiorno si confondono.
const pickTime = (attrs, v, off) => `<select ${attrs}>${[...new Set([...(off ? [''] : []), ...Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`), v])].sort().map(t => `<option value="${t}" ${t === v ? 'selected' : ''}>${spoken(t) || 'Mai'}</option>`).join('')}</select>`;
function bandText(c) {
  const h = ((minutes(c.z) - minutes(c.a) + 1440) % 1440 || 1440) / 60;
  return `Lavora dalle ${spoken(c.a)} alle ${spoken(c.z)}, ${+h.toFixed(1)} ore al giorno. Adesso ${nowIn(c.a, c.z) ? '<span class="ok">lavora</span>' : '<b>è fermo</b>'}.`;
}
const RAID = { spy: 1, raid: 1, pvp: 1, back: 1, acs: 1 }, canRaid = () => !!native?.pilotRaids; // spiate, attacchi e Galassia: dal pacchetto 3.10
const does = (k, t) => { const c = st.pilot?.[k]; return !st.pilotPause && !!c && (!RAID[k] || canRaid()) && (c.m === 1 || (c.m === 2 && nowIn(c.a, c.z, t))); };
// Se ne occupa l'autopilota, ora o alla ripresa dopo il riposo notturno
const handled = (k, t) => autoOn() && !!st.pilot?.[k]?.m && (!!st.rest || does(k, t));
// Protezione sempre accesa: un attacco lo gestisce l'autopilota, quindi basta una notifica muta. La guardia suona lo stesso se nessun giro è riuscito.
const watched = () => autoOn() && st.pilot?.save?.m === 1; // protezione accesa giorno e notte: la flotta si sposta solo per un attacco vero
const calm = () => watched() && !!st.guard && st.siren !== 'on';
const auto = x => does(part(x.id)), autoOn = () => !st.pilotPause && Object.keys(JOBS).some(k => st.pilot?.[k]?.m && (!RAID[k] || canRaid()));
// Inattivo secondo l'ultimo rapporto o, se manca, secondo i dati pubblici. Chi è in vacanza non conta.
function idleAt(at) {
  if (friend(st.scan, ownerAt(at))) return false;
  const r = (st.reports || []).find(r => r.at === at && !r.moon); if (r) return r.idle && !r.vac;
  const c = coord(at), x = c && st.scan?.ps.find(x => x[0] === c[0] && x[1] === c[1] && x[2] === c[2]), f = x && st.scan.pl[x[3]][2]; return !!f && /i/i.test(f) && !/[vba]/.test(f);
}
function activeAt(at) { const c = coord(at), x = c && st.scan?.ps.find(x => x[0] === c[0] && x[1] === c[1] && x[2] === c[2]); return !!x && prey(st.scan, st.scan.pl[x[3]], st.server || {}, st.prey); }
// ---- strategia d'attacco ----
const foeW = r => msu(worth({ ...r.fleet, ...r.def })), MINUTE = 60000;
const scouts = (at, now = Date.now()) => (st.scout?.[at] || []).filter(x => now - x.t < 90 * MINUTE);
// Anche le mie sonde accendono il segnale di attività: a 17 minuti di distanza un'attività più recente della sonda di prima è per forza sua.
const GAP = 17 * MINUTE, live = (x, l) => x.a >= 0 && (x.a <= 15 || l.some(y => y.t < x.t && x.a * MINUTE < x.t - y.t - 2 * MINUTE));
// Un attivo si attacca solo dopo due spiate ad almeno 17 minuti: non è collegato, non ha aggiunto navi o difese e non ha speso le risorse.
function sleepy(at) {
  const l = scouts(at), b = l.at(-1); if (b && dormant(at) && Date.now() - b.t < 10 * MINUTE && !live(b, l)) return true; // punti fermi da più di un giorno: basta una spiata
  return !!b && Date.now() - b.t < 10 * MINUTE && l.every(x => !live(x, l)) && l.some(x => b.t - x.t >= GAP && b.w <= x.w * 1.02 && b.res >= x.res * .97) && quiet(at);
}
// Attivo per il gioco, ma i suoi punti non si muovono da oltre un giorno: con ogni probabilità ha smesso, e non è ancora segnato come inattivo.
const dormant = at => { const x = ownerAt(at), k = x && st.still?.[x[0]]; return !!k && k[0] === x[4] && st.scan.at - k[1] > 26 * H; };
const recheck = r => { const l = scouts(r.at), b = l.at(-1); return !!b && l.length < 4 && !sleepy(r.at) && l.every(x => !live(x, l)) && activeAt(r.at) && quiet(r.at) ? b.t + GAP : 0; }; // quando serve la seconda spiata
// ---- abitudini: a che ora ogni giocatore attivo è collegato, imparato da rapporti e Galassia ----
// Le mie sonde e i miei attacchi accendono lo stesso segnale: se sono arrivati da poco, l'attività non prova niente.
const mineAct = (at, t, min) => [...(st.scout?.[at] || []).map(x => x.t), ...(st.hits || []).filter(x => x.to === at).map(x => x.at), ...(st.events || []).filter(x => !x.foe && !x.back && x.to === at).map(x => x.at)].some(y => y < t - 5000 && t - y < (Math.max(min, 15) + 3) * MINUTE);
function habit(at, t, min) { // min = minuti dall'ultima attività, negativo se non se ne vede
  const x = ownerAt(at); if (!x || x[0] === st.scan.me.id || /[ivba]/i.test(x[2]) || (min >= 0 && mineAct(at, t, min))) return;
  const on = min >= 0 ? 1 : 0, when = on ? t - min * MINUTE : t, all = (st.hab ||= {}), k = (all[x[0]] ||= { s: [] });
  if (k.s.some(y => y[1] === on && Math.abs(y[0] - when) < (on ? 10 : 30) * MINUTE)) return;
  k.s = [...k.s, [when, on]].filter(y => t - y[0] < 14 * 24 * H).sort((a, b) => a[0] - b[0]).slice(-80);
  const ids = Object.keys(all); if (ids.length > 60) delete all[ids.reduce((a, b) => (all[a].s.at(-1)?.[0] || 0) < (all[b].s.at(-1)?.[0] || 0) ? a : b)];
}
// Probabilità che sia collegato a quell'ora: parte dalle ore in cui si dorme, poi contano le osservazioni.
function odds(id, t) {
  const h = new Date(t).getHours(); let n = 2, on = 2 * (h > 0 && h < 7 ? .12 : h && h < 9 ? .35 : h ? .5 : .4);
  for (const [y, v] of st.hab?.[id]?.s || []) { const d = Math.abs(new Date(y).getHours() - h), w = [1, .5][Math.min(d, 24 - d)] || 0; n += w; on += w * v; } return on / n;
}
// Quando conviene colpirlo: adesso se non l'ho mai visto collegato a quest'ora, altrimenti la prima ora in cui di solito dorme e l'automatico può lavorare.
function quietAt(at, fly = 0) {
  const x = ownerAt(at), s = x && st.hab?.[x[0]]?.s, now = Date.now(); if (!s?.some(y => y[1])) return now; // mai visto collegato
  const last = s.filter(y => y[1]).at(-1)?.[0] || 0, from = Math.max(now, last + 75 * MINUTE), T = Array.from({ length: 48 }, (_, i) => from + i * 30 * MINUTE).filter(t => !st.pilot?.pvp || st.pilot.pvp.m !== 2 || does('pvp', new Date(t))); if (!T.length) return from;
  const p = T.map(t => odds(x[0], t + fly)), lim = Math.max(.35, Math.min(...p) + .1); return T[p.findIndex(v => v <= lim)];
}
const quiet = at => quietAt(at) <= Date.now() + 10 * MINUTE;
function habitText(at) {
  const x = ownerAt(at), s = x && st.hab?.[x[0]]?.s; if (!s?.length) return ''; const on = s.filter(y => y[1]).at(-1), t = quietAt(at), day = new Date(); day.setMinutes(0, 0, 0);
  const calm = [...Array(24).keys()].filter(h => odds(x[0], new Date(day).setHours(h)) <= .3), runs = []; for (const h of calm) runs.at(-1)?.[1] === h ? runs.at(-1)[1]++ : runs.push([h, h + 1]); if (runs.length > 1 && !runs[0][0] && runs.at(-1)[1] === 24) runs[0][0] = runs.pop()[0];
  return `${on ? `Visto collegato ${when(on[0])}.` : 'Mai visto collegato finora.'} ${s.length < 6 ? 'Sto ancora imparando i suoi orari.' : runs.length ? `Di solito è offline ${runs.map(([a, b]) => `dalle ${a} alle ${b % 24}`).join(' e ')}.` : 'Non ha un orario fisso.'}${t > Date.now() + 10 * MINUTE ? ` <b>Adesso no: conviene riprovare ${when(t)}.</b>` : ''}`;
}
// Punti onore: li danno solo i bersagli che il gioco segna onorevoli (po). Chi la Galassia mostra senza il segno li farebbe perdere: va in fondo.
const worthy = x => x.hon ? 3 : st.sign?.[ownerAt(x.at)?.[0]] ? .4 : 1;
// ---- caccia notturna: gli attivi si colpiscono mentre dormono, cioè nelle stesse ore in cui la flotta volerebbe al sicuro ----
// La sera la protezione dura solo fino all'inizio della caccia. Poi la flotta resta pronta finché ci sono spiate o attacchi agli attivi in corso: dopo 45 minuti a vuoto, tre ore in tutto o una sola spiata ricevuta torna in volo.
function hunt(now = Date.now()) {
  const c = st.pilot?.pvp, d = new Date(now); if (!c?.m || !autoOn() || st.pilotPause || !canRaid()) return null;
  const on = c.m === 2 ? does('pvp', d) : d.getHours() < 6; return { on, wait: on ? 0 : c.m === 2 ? minutesTo(c.a) / 60 : 24 - d.getHours() - d.getMinutes() / 60 };
}
function stalking(now) {
  if (!hunt(now)?.on) return false; const s = st.stalk; if (!(now - s?.from < 12 * H)) st.stalk = { from: now };
  return now - st.stalk.from < 3 * H && now - Math.max(st.stalk.from, st.gone?.pvp || 0) < 45 * MINUTE;
}
// Attacchi partiti dal coach: si seguono fino all'impatto.
// ---- contrattacco: chi ti attacca lascia il suo pianeta senza flotta finché non rientra ----
// La sua flotta impiega a tornare almeno il tempo per cui l'ho vista arrivare. Con la falange l'ora è quella vera.
function outside(now = Date.now()) {
  const m = new Map(); for (const f of st.foes || []) {
    if (![1, 2, 9].includes(f.m) || f.gone || !f.from || !f.seen || mineAt(f.from)) continue;
    const L = st.look?.at === f.from && st.look.t > f.at ? landing(st.look)[0]?.at : 0, back = L || 2 * f.at - f.seen; if (back <= now) continue;
    if (!(m.get(f.from)?.back <= back)) m.set(f.from, { at: f.from, foe: f.id, hit: f.at, back }); // con più flotte conta la prima che rientra
  }
  return [...m.values()];
}
const EARLY = 60000; // si colpisce almeno un minuto prima del rientro
// Prossimo passo contro chi è fuori casa: aspettare, spiare, attaccare. Se si può si parte dopo il suo impatto, quando non può più richiamare la flotta.
function chase(c, now = Date.now()) {
  const u = st.server || {}, fi = mainFleet(), s = seat(fi), x = ownerAt(c.at), a = coord(s.p.coord), b = coord(c.at); if (!x || !a || !b || /[vba]/i.test(x[2]) || (st.scan.me.al && x[9] === st.scan.me.al) || tooStrong(st.scan, c.at, u)) return null;
  if (!(s.p.l.probe > 0) || (st.events || []).some(e => !e.foe && !e.back && e.to === c.at && e.m === 1 && e.at > now) || (st.hits || []).some(h => h.to === c.at && h.at > c.hit - 6 * H && h.at < now)) return null; // una volta per attacco ricevuto
  const d = distance(a, b, u), spy = flight(s, { probe: 1 }, d, 100, true, u).sec * 1000, ids = [...CARGO, ...FIGHT].filter(id => s.p.l[id] > 0); if (!ids.length) return null;
  const quickest = Math.min(...ids.map(id => flight(s, { [id]: 1 }, d, 100, true, u).sec)) * 1000, lag = turn() * 3000, T = threats().filter(t => assault(t) && t.to === s.p.coord), stays = !does('save') || T.every(t => holds(t));
  const start = stays && c.hit + lag + quickest < c.back - EARLY ? c.hit : 0; if (Math.max(now, start) + lag + quickest > c.back - EARLY) return null;
  const r = (st.reports || []).find(r => r.at === c.at && !r.moon), fresh = r && now - r.time < 10 * MINUTE && !(start && now >= start && r.time < start - 3 * MINUTE);
  if (!fresh) { const at = start ? start - spy - 30000 : 0; return at > now ? { go: 'wait', t: at } : { go: 'spy' }; }
  if (r.hidFleet || r.hidDef || noTech(r)) return now - r.time > 60000 && (st.pn?.[c.at] || 0) < Math.min(20, s.p.l.probe) ? { go: 'spy', more: true } : null;
  if (start > now) return { go: 'wait', t: start + 2000 };
  const v = weigh(s, r, { ...u, within: (c.back - EARLY - now - lag) / 1000 }), last = Math.max(0, ...T.map(t => t.at)); if (v.v !== 'go' || v.fuel > s.p.res[2] || (!stays && now + 2000 * v.sec < last + EARLY)) return null; // non deve rientrare proprio sotto l'attacco
  return { go: 'attack', v, r };
}
// Chi attacca con una flotta vera almeno due volte in una settimana, a mezz'ora o più di distanza, non molla: il suo pianeta si sorveglia anche quando la flotta è rientrata.
const grudge = (now = Date.now()) => Object.entries(st.feud || {}).map(([id, f]) => ({ id: +id, ...f, t: f.t.filter(t => now - t < 7 * 24 * H) })).filter(f => f.t.length > 1 && Math.max(...f.t) - Math.min(...f.t) > 30 * MINUTE);
function enmity(x, now) { // segna un attacco vero
  const o = ownerAt(x.from); if (!o || o[0] === st.scan.me.id) return;
  const all = st.feud = Object.fromEntries(Object.entries(st.feud || {}).filter(z => now - Math.max(...z[1].t) < 7 * 24 * H)), was = grudge(now).some(f => f.id === o[0]), f = all[o[0]] ||= { n: o[1] || x.from, t: [], at: [] };
  f.t = [...f.t, now].slice(-20); f.at = [x.from, ...f.at.filter(c => c !== x.from)].slice(0, 3); if (!was && grudge(now).some(f => f.id === o[0])) pilotNote(`${f.n} insiste: ${f.t.length} attacchi in una settimana. Da ora lo sorveglio, e lo attacco quando la simulazione dice che conviene.`);
}
// Prossimo passo contro chi insiste: una spiata ogni tre ore, e si colpisce solo con un rapporto fresco, completo e mentre non è collegato. La flotta che ha in casa entra nella simulazione.
function strike(at, now = Date.now()) {
  const u = st.server || {}, s = seat(mainFleet()), x = ownerAt(at), P = s.p.l.probe || 0; if (!x || /[vba]/i.test(x[2]) || (st.scan.me.al && x[9] === st.scan.me.al) || tooStrong(st.scan, at, u) || !P || threats().some(assault) || outside(now).some(c => c.at === at)) return null;
  if ((st.events || []).some(e => !e.foe && !e.back && e.to === at && [1, 6].includes(e.m) && e.at > now) || (st.hits || []).some(h => h.to === at && now - h.at < 8 * H)) return null;
  const r = (st.reports || []).find(r => r.at === at && !r.moon), age = r ? now - r.time : Infinity, wait = now - (st.did?.[`Spia ${at}, contrattacco`] || 0);
  if (r && age < 10 * MINUTE) {
    if (r.hidFleet || r.hidDef || noTech(r)) return wait > 2 * MINUTE && (st.pn?.[at] || 0) < Math.min(60, P) ? { go: 'spy', n: Math.min(P, 3 * (st.pn?.[at] || 5)) } : null;
    if (r.activity >= 0 && r.activity <= 15 && !mineAct(at, r.time, 15)) return null;
    const v = weigh(s, r, u); return v.v === 'go' && v.fuel <= s.p.res[2] ? { go: 'attack', v } : null;
  }
  return wait > 3 * H ? { go: 'spy', n: Math.min(P, Math.max(5, st.pn?.[at] || 0)) } : null;
}
function syncOps(ev, now) {
  for (const o of st.ops || []) if (o.wave && !o.back && ev.length && o.first > now + 5000 && !ev.some(e => e.id === o.wave && !e.back)) o.back = 'la prima ondata è tornata indietro';
  for (const o of st.ops || []) if (o.group) { const e = ev.find(e => e.id === o.id && !e.back) || ev.find(e => e.m === 2 && !e.back && !e.foe && e.from === o.from && e.to === o.to); if (e) { o.hit = e.at; o.id = e.id; } } // chi si unisce può ritardare l'impatto
  st.ops = (st.ops || []).filter(o => o.hit > now - MINUTE && (o.group || !ev.length || ev.some(e => e.id === o.id && !e.back)));
  for (const e of ev) if (!e.foe && !e.back && e.m === 1 && e.at > now && (st.did?.[`Attacca ${e.to}`] || st.did?.[`Attacco insieme su ${e.to}`] || st.did?.[`Contrattacca ${e.to}`]) && !st.ops.some(o => o.id === e.id)) {
    const f = Object.entries(e.ships).map(([n, q]) => [NAMES[n.toLowerCase()], q]).filter(x => x[0]), r = (st.reports || []).find(r => r.at === e.to && !r.moon), c = (st.did[`Contrattacca ${e.to}`] || 0) > (st.did[`Attacca ${e.to}`] || 0) && outside(now).find(c => c.at === e.to);
    const L = st.ops.filter(o => o.to === e.to && !o.wave && Math.abs(e.at - o.hit) < 20 * MINUTE)[0]; // un'altra ondata sullo stesso bersaglio: vale il controllo della prima
    st.ops.push({ ...(L ? { wave: L.id, first: L.hit } : {}), id: e.id, to: e.to, from: e.from, hit: e.at, go: now, ...(c ? { foe: c.foe } : {}), ...(now - (st.did[`Attacco insieme su ${e.to}`] || 0) < H ? { group: 1 } : {}), kind: now - (st.did[`Attacco insieme su ${e.to}`] || 0) < H ? 'acs' : c ? 'back' : idleAt(e.to) ? 'raid' : 'pvp', fleet: f.length && f.every(x => x[1] > 0) ? Object.fromEntries(f) : null, was: r ? foeW(r) : 0 });
  }
}
// Secondi per aprire una pagina del gioco su questo telefono: quasi il peggiore degli ultimi otto. Senza misure vale 9, prudente.
const turn = () => { const l = [...(st.lag || [])].sort((a, b) => a - b); return l.length < 4 ? 9 : l[Math.max(0, l.length - 2)]; };
// Ricontrolli, in secondi prima dell'impatto. L'ultimo è il più tardi possibile: resta solo il tempo di aprire il gioco, leggere il rapporto, aprire i Movimenti e richiamare.
const LAST = () => Math.round(Math.min(75, Math.max(25, turn() * 4 + 12)));
const LEGS = () => native?.pilotState ? [150, LAST()] : [240]; // prima del pacchetto 3.11 gli orari non sono precisi
// Se il bersaglio può difendersi, senza l'ultima spiata la flotta torna indietro. Un inattivo visto senza navi né difese non può farle niente.
const must = o => o.kind !== 'raid' || (o.was > 0 && slotsMax !== 1); // con un posto solo la sonda finale non può partire: un inattivo col rapporto fresco si attacca lo stesso
const checks = o => !st.pilotPause && !!st.pilot?.[o.kind]?.m && canRaid();
const legsOf = o => { o.s ||= []; o.r ||= []; return checks(o) && !o.wave ? LEGS().map((lead, j) => ({ lead, j })).filter(x => !(o.s[x.j] < 0) && !o.r[x.j] && (x.j || LEGS().length < 2 || o.kind !== 'raid' || (o.was > 0 && o.hit - o.go > 20 * MINUTE))) : []; };
function probeTime(o, lead) {
  const i = st.planets.findIndex(p => p.coord === o.from), f = i >= 0 && flight(seat(i), { probe: 1 }, distance(coord(o.from), coord(o.to), st.server || {}), 100, true, st.server || {}); if (!f) return null;
  return { i, fly: f.sec * 1000, from: o.hit - (f.sec + lead + Math.max(15, Math.min(30, turn() * 3))) * 1000, last: o.hit - (f.sec + (lead < 100 ? lead - 8 : lead * .6)) * 1000 }; // il tempo per aprire le pagine e inviare
}
// Cosa resta al bersaglio dopo gli attacchi già in volo.
function wave2(r, ops) {
  if (r.hidFleet || r.hidDef || noTech(r) || r.vac) return null; let R = r;
  for (const o of [...ops].sort((a, b) => a.hit - b.hit)) { const i = Math.max(0, st.planets.findIndex(p => p.coord === o.from)); R = aftermath(R, o.fleet ? tryFleet(seat(i), R, o.fleet, st.server || {}, 3).take : R.res.map(x => x * R.pct / 100)); }
  return R;
}
// Ondata successiva: solo se quello che resta vale il viaggio, e regolando la velocità perché arrivi dopo la precedente.
function nextWave(at, fi, now) {
  const l = (st.ops || []).filter(o => o.to === at).sort((a, b) => a.hit - b.hit), a = l[0], z = l.at(-1), u = st.server || {}; if (!a || l.length > 3 || l.some(o => o.back || o.kind === 'back') || a.hit < now + 20000 || !checks(a)) return null;
  const r = (st.reports || []).find(r => r.at === at && !r.moon), s = seat(fi), R = r && now - r.time < 90 * MINUTE && wave2(r, l), v = R && weigh(s, R, u); if (!v || v.v !== 'go') return null;
  if (v.gain < Math.max(2000, msu(production(sim(fi))) * .5)) return null;
  const gap = (must(a) ? 8 + turn() * 2 : 8) * 1000, late = (a.kind === 'pvp' ? 2 : 15) * MINUTE, d = distance(coord(s.p.coord), coord(at), u); // il tempo per richiamarle tutte e due
  const f = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10].map(pct => ({ pct, ...flight(s, v.fleet, d, pct, true, u) })).filter(x => { const t = now + x.sec * 1000 - z.hit; return t >= gap && t <= late && x.fuel <= s.p.res[2]; }).sort((p, q) => p.sec - q.sec)[0];
  return f ? { ...v, ...f, n: l.length + 1, after: Math.round((now + f.sec * 1000 - z.hit) / 1000) } : null;
}
function judge(o, r) { // perché tornare indietro, o niente
  if (r.vac) return 'è in vacanza';
  if (r.hidFleet || r.hidDef || noTech(r)) return o.kind !== 'raid' || o.was > 0 || foeW(r) > 0 || !bare(o.to) ? 'il rapporto non mostra tutto: meglio non rischiare le navi' : '';
  if (!o.fleet) return foeW(r) > o.was * 1.05 ? 'sono arrivate navi o difese' : '';
  const pals = o.group ? palsTo(o.to, 2) : {}; if (o.group && !total(pals)) return 'nessun compagno si è unito';
  const i = Math.max(0, st.planets.findIndex(p => p.coord === o.from)), t = tryFleet(seat(i), r, plus(o.fleet, pals), st.server || {}, 12);
  return t.win < .99 ? 'sono arrivate navi o difese' : !o.group && !worthIt(t.worst, 2 * (msu(t.take) + msu([...t.harvest, 0]))) ? 'ora perderei troppe navi' : msu(t.take) + msu([...t.harvest, 0]) <= msu(t.lost) ? 'il bottino non c\'è più' : '';
}
let moves = null; // flotte lette nella pagina Movimenti
const cpOf = at => { const i = Math.max(0, st.planets.findIndex(p => p.coord === at)), p = st.planets[i]; return +(onMoon(i) ? p.moon.id : p.pid); };
function callBack(x, why) {
  if (tour.page !== 'movement' || !moves) { if (tour.seen['mv' + x.id]) return null; tour.seen['mv' + x.id] = 1; moves = null; return { go: 'movement', cp: cpOf(x.from) }; }
  const f = moves.filter(f => (f.m === x.m || (x.m === 1 && f.m === 2)) && !f.back && f.rec && f.to === x.to && Math.abs(f.at - x.hit) < 90000).sort((a, b) => Math.abs(a.at - x.hit) - Math.abs(b.at - x.hit))[0]; // con più ondate conta l'ora più vicina
  hold('r' + x.id, f ? 2 : 10);
  if (!f) { pilotNote(`Flotta verso ${x.to}: dovevo richiamarla (${why}) ma non la trovo nei Movimenti.`); return null; }
  tour.pend = { call: true, to: x.to, id: x.id, why, hit: x.hit }; return { t: f.id, n: 0, l: 0 };
}
// Il volo di ritorno che finirebbe poco prima di un attacco non lascia il tempo di ripartire: se serve si richiama adesso.
function trapped(now) {
  const ev = (st.events || []).filter(x => !x.foe);
  for (const F of threats().filter(x => x.m !== 6 && x.m !== 10)) for (const e of ev.filter(x => !x.back && x.from === F.to && [1, 3, 7, 8].includes(x.m) && x.at > now + 20000 && !held('r' + x.id))) {
    const b = ev.filter(x => x.back && x.m === e.m && x.from === e.from && x.to === e.to && x.at > e.at).sort((p, q) => p.at - q.at)[0]; if (!b) continue;
    const bad = t => t < F.at + 30000 && F.at - t < 6 * MINUTE && !stands(F), soon = 2 * now - (2 * e.at - b.at); if (bad(b.at) && !bad(soon)) return { id: e.id, m: e.m, to: e.to, from: e.from, hit: e.at };
  }
  return null;
}
// Sotto attacco i trasporti cambiano compito. Quelli diretti al pianeta colpito tornano indietro: atterrati lì, il loro carico sarebbe bottino. Se i posti non bastano per salvare ogni pianeta, rientra chi è partito da meno, trasporto o attacco a un inattivo: libera il posto prima. Chi è partito da un pianeta colpito è già in salvo: non si tocca.
const raided = () => [...new Set(threats().filter(t => assault(t) && !patient(t.to)).map(t => t.to))].map(at => [planetAt(at), Math.min(...threats().filter(t => assault(t) && t.to === at).map(t => t.at))]).filter(x => x[0] >= 0);
function callOff(now) {
  const hit = raided(); if (!hit.length) return null;
  const mine = (st.events || []).filter(x => !x.foe && x.at > now), out = mine.filter(x => !x.back && x.at > now + 30000 && !held('r' + x.id) && !(st.homes || []).some(h => h.to === x.to && h.from === x.from) && !(st.helps || []).some(h => Math.abs(h.land - x.at) < 60000) && (x.m === 3 || (x.m === 1 && idleAt(x.to)) || (x.m === 4 && Object.keys(x.ships || {}).every(n => CARGO.includes(NAMES[n.toLowerCase()]) || RES_NAME.test(n)))));
  const due = at => hit.find(h => st.planets[h[0]].coord === at)?.[1] || 0, order = (x, why) => ({ id: x.id, m: x.m, to: x.to, from: x.from, hit: x.at, why });
  const gone = x => { const b = mine.filter(y => y.back && y.m === x.m && y.from === x.from && y.to === x.to && y.at > x.at).sort((p, q) => p.at - q.at)[0]; return b ? now - (2 * x.at - b.at) : Infinity; };
  const home = x => now + gone(x), a = out.find(x => x.at < due(x.to) && (!due(x.from) || home(x) < due(x.from) - 3 * MINUTE || (home(x) > due(x.from) + 30000 && home(x) < Infinity))); if (a) return order(a, 'il suo carico atterrerebbe su un pianeta sotto attacco'); // se anche chi l'ha mandato è sotto attacco, solo se rientra in tempo per ripartire
  const left = hit.filter(([i]) => total(flyable(seat(i)))).sort((a, b) => a[1] - b[1]); if (!left.length) return null; decide(); // aggiorna i posti liberi
  const free = Math.max(0, slotsFree); for (const [k, [, at]] of left.entries()) { if (k < free + mine.filter(x => x.back && !mine.some(y => !y.back && y.m === x.m && y.from === x.from && y.to === x.to && y.at < x.at) && x.at < at - 3 * MINUTE).length) continue;
    const x = out.filter(x => !due(x.from)).map(x => [x, gone(x)]).filter(y => y[1] > 0 && now + y[1] < at - 3 * MINUTE).sort((p, q) => p[1] - q[1])[0]; if (x) return order(x[0], 'serve il posto per salvare un pianeta sotto attacco'); }
  return null;
}
// Controlli con un orario preciso: seconda sonda, lettura del rapporto, richiamo.
function watch() {
  const now = Date.now();
  if (does('save')) { const x = trapped(now), s = x && callBack(x, 'al ritorno avrebbe trovato un attacco'); if (s) return s;
    const y = !x && callOff(now), z = y && callBack(y, y.why); if (z) return z; }
  const hm = comeHome(now) || support(now); if (hm) return hm;
  if (st.mer?.go && now > st.mer.go - 5000 && does('mer') && !threats().some(assault)) { st.mer.go = 0; hold('mer', 30); const o = merchantOrder(); return special('mer', st.planets[home()].pid, [2 + (o[0] & 8), ...o.slice(1)], { t: 'Asta' }); }
  for (const o of st.ops || []) {
    if (o.foe && !o.back) { const f = (st.foes || []).find(f => f.id === o.foe), c = f && !f.gone && outside(now).find(c => c.at === o.to); if (f?.gone) o.back = 'ha richiamato la sua flotta e la troveremmo a casa'; else if (c && c.back < o.hit + 15000) o.back = 'la sua flotta rientra prima di noi'; }
    for (const { lead, j } of o.back ? [] : legsOf(o)) {
      const t = probeTime(o, lead), end = j > 0, only = end || LEGS().length < 2; if (!t) { o.s[j] = -1; if (only && must(o)) o.back = 'non posso ricontrollare il bersaglio'; continue; }
      const p = st.planets[t.i], n = Math.min(st.pn?.[o.to] || 3, seat(t.i).p.l.probe || 0);
      if (!o.s[j] && now >= t.from) {
        decide(); // aggiorna i posti flotta liberi
        if (!end && LEGS().length > 1 && (slotsFree < 2 || seat(t.i).p.l.probe < 2 * n) && 2 * t.fly > (lead - LAST() - 20) * 1000) { o.s[j] = -1; pilotNote(`Attacco a ${o.to}: tengo ${slotsFree < 2 ? 'il posto' : 'le sonde'} per l'ultimo ricontrollo.`); continue; }
        if (now > t.last || !n || slotsFree < 1) { o.s[j] = -1; const no = !n ? 'nessuna sonda' : slotsFree < 1 ? 'nessun posto flotta libero' : 'è troppo tardi'; if (only && must(o)) o.back = `non posso fare l'ultima spiata: ${no}`; else pilotNote(`Attacco a ${o.to}: salto ${end ? 'l\'ultimo ricontrollo' : 'il ricontrollo'} (${no}).`); continue; }
        const [g, y, z] = coord(o.to); o.s[j] = now + t.fly + 8000; tour.pend = { fly: true, op: o.id, j, t: `${end ? 'Ultimo ricontrollo' : 'Ricontrollo'} ${o.to} prima dell'impatto`, pid: p.pid };
        return { fly: `&cp=${cpOf(o.from)}&galaxy=${g}&system=${y}&position=${z}&type=1&mission=6&am210=${n}` };
      }
      if (o.s[j] > 0 && now >= o.s[j] - 2000) {
        const r = (st.reports || []).find(r => r.at === o.to && !r.moon && r.time >= o.s[j] - 30000), k = `w${o.id}.${j}`;
        if (r) { o.r[j] = 1; o.back = judge(o, r) || (o.kind === 'pvp' && !j && r.activity >= 0 && r.activity <= 15 && !mineAct(o.to, r.time, 15) ? 'si è appena collegato' : ''); if (!o.back) for (const w of st.ops) if (w.wave === o.id && w.fleet && !w.back) { const R = wave2(r, [o]), i = Math.max(0, st.planets.findIndex(p => p.coord === w.from)), t = R && tryFleet(seat(i), R, w.fleet, st.server || {}, 4); if (t && t.win < .99) w.back = 'sono arrivate difese: basta la prima ondata'; } if (!o.back) pilotNote(`Attacco a ${o.to}: ${end ? 'ultimo controllo a posto' : 'ricontrollato'}, prosegue.`); }
        else if (now > o.hit - (end ? (turn() * 2 + 5) * 1000 : 80000)) { o.r[j] = 1; o.back = must(o) && only ? 'il rapporto di controllo non è arrivato' : ''; }
        else if ((tour.seen[k] || 0) < 3) { tour.seen[k] = (tour.seen[k] || 0) + 1; return { go: 'messages', cp: cpOf(o.from) }; }
      }
    }
    if (o.back) for (const w of st.ops) if (w.wave === o.id) w.back ||= o.back;
    if (o.back && o.hit > now + 5000 && !held('r' + o.id)) { const s = callBack({ ...o, m: 1 }, o.back); if (s) return s; }
  }
  return null;
}
function deadline(now) { // prossimo controllo che non può aspettare il giro normale
  const l = (st.ops || []).flatMap(o => o.back ? [] : legsOf(o).map(({ lead, j }) => { const t = probeTime(o, lead); return !t ? 0 : o.s[j] ? Math.max(o.s[j], now + (lead < 100 ? 3000 : 15000)) : t.last > now ? Math.max(t.from, now + 3000) : 0; }));
  for (const h of st.homes || []) l.push(Math.max(now + 3000, recallTime(h) - (st.skew || 0) - Math.max(28, turn() * 2 + 14) * 1000));
  if (st.mer?.go && does('mer')) l.push(Math.max(now + 3000, st.mer.go));
  const late = st.skew || 0; for (const t of threats().filter(t => [1, 2].includes(t.m))) { const b = !held('f.' + HELP(t.to)) && backup(t, now), w = !(st.did?.[SWEEP(t.to)] > now - 20 * MINUTE) && sweep(t, now); for (const x of [b, w]) if (x) l.push(Math.max(now + 3000, x.go - late - early())); }
  if (does('deb') && canRaid() && scoops()) for (const f of (st.foes || []).filter(f => [1, 2].includes(f.m) && !f.gone && f.at > now)) l.push(f.at + 4000);
  for (const h of st.helps || []) l.push(h.land - late - (turn() * 3 + 15) * 1000);
  if (does('back')) { if (st.chaseTo > now) l.push(st.chaseTo - 60000, st.chaseTo); for (const c of outside(now)) { const x = chase(c, now); if (x?.go === 'wait') l.push(x.t); } }
  if (does('save')) for (const F of threats().filter(x => assault(x) && waits(x, now) && !holds(x))) l.push(F.at - MARGIN); // se non si ritira, la flotta parte allora
  if (does('save')) for (const F of threats().filter(x => x.m !== 6 && x.m !== 10)) for (const b of (st.events || []).filter(x => !x.foe && x.back && x.from === F.to && x.at > now && x.at < F.at)) l.push(b.at + 6000); // appena atterra, la flotta riparte
  return Math.min(...l.filter(x => x > now));
}
// A quale attività appartiene una mossa del coach. Quelle senza attività (classe, alleanza, attivi troppo forti) restano al giocatore.
const queryOf = x => (x.b.match(/data-q="([^"]*)"/)?.[1] || '').replace(/&(amp|#38);/g, '&');
function kindOf(x) {
  const q = queryOf(x), m = +q.match(/&mission=(\d+)/)?.[1], tech = q.match(/^&cp=\d+&type=7&type=[1-5]&type=(\d+)/)?.[1];
  if (st.planets.some(p => p.moon && p.moon.id === q.match(/&cp=(\d+)/)?.[1]) && /&type=7&type=2&/.test(q)) return 'moon';
  if (/&type=7&type=[67]&type=[1-9]/.test(q)) return 'lf';
  if (tech > 0) return part(Object.keys(TID).find(k => TID[k] === +tech));
  if (/&type=7&type=8&/.test(q)) return canRaid() ? 'deb' : undefined;
  if (/^(Salva la flotta|Flotta al sicuro)/.test(x.t)) return 'save';
  if (/^(Svuota|Riunisci|Manda risorse|Metti Cargo) /.test(x.t)) return 'trans';
  if (/^Contrattacca |, contrattacco$/.test(x.t)) return 'back';
  if (/^(Attacco insieme su|Unisciti al gruppo su) |, gruppo$/.test(x.t)) return 'acs';
  if (m === 1 || m === 6) { const at = ['galaxy', 'system', 'position'].map(k => q.match(`&${k}=(\\d+)`)?.[1]).join(':'); return idleAt(at) ? m === 1 ? 'raid' : 'spy' : activeAt(at) && (m === 6 || sleepy(at)) ? 'pvp' : undefined; }
  return { 3: 'trans', 7: 'col', 8: 'deb', 15: 'exp' }[m];
}
const PAGES = { Risorse: 'supplies', Strutture: 'facilities', Ricerca: 'research', Cantiere: 'shipyard', Difesa: 'defenses' };
// Mosse di cui si occupa l'automatico: a schermo e nella barra non diventano mai cose da fare a mano.
const taken = x => { if (!autoOn()) return false; if (/^Fammi leggere/.test(x.t)) return Object.keys(JOBS).some(k => does(k)); const k = kindOf(x); return !!JOBS[k] && handled(k); };
const yours = () => acts().filter(x => !taken(x)), resting = () => autoOn() && !Object.keys(JOBS).some(k => !GUARDS.includes(k) && does(k));
let tour = null; // giro in corso
function pilotNote(t) { if (t.startsWith('Fermato: stai usando')) return; // pacchetti fino al 3.10: il giro riprende da solo
  st.pilotLog = [{ at: Date.now(), t }, ...(st.pilotLog || [])].slice(0, 30); note('a', t);
  if (st.tell !== 'off' && !(st.tell === 'key' && t.endsWith(': avviato.'))) st.say = Date.now() + 3000; // avviso tra pochi secondi, passa dal canale delle notifiche del coach
  save(); if (tab === 'auto' && !$('#dlg').open) draw(); }
const held = k => (st.pilotSkip || {})[k] > Date.now(), hold = (k, min) => { st.pilotSkip = { ...Object.fromEntries(Object.entries(st.pilotSkip || {}).filter(y => y[1] > Date.now())), [k]: Date.now() + min * 60000 }; };
// Fuori dalle fasce orarie il piano resta fermo. Eccezione: qualcuno spia o attacca quel pianeta e a terra resta un bottino che i cargo non portano via.
const targeted = (i, now = Date.now()) => (st.foes || []).filter(f => f.to === st.planets[i].coord && !f.gone && (f.m === 6 ? now - f.at < H : f.at > now));
const minutesTo = t => { const d = new Date(); return (minutes(t, '07:30') - d.getHours() * 60 - d.getMinutes() + 1440) % 1440; };
function exposed(i) { // risorse che resterebbero a terra, null se non c'è motivo di spenderle
  const l = targeted(i); if (st.burn === false || st.pilotPause || !l.length) return null;
  const s = seat(i), res = st.planets[i].res, ships = flyable(s), leaves = l.some(f => f.m !== 6) && does('save') && total(ships), hold = leaves ? Object.entries(ships).reduce((a, [id, n]) => a + n * room(s, id), 0) : 0;
  const left = res.reduce((a, b) => a + b, 0) - hold, prey = left > 0 && threats().some(t => assault(t) && t.to === st.planets[i].coord && intent(t).kind === 'return' && !stands(t)); if (prey) return { left, attack: true }; // ogni difesa in più può salvare la flotta che rientra
  return left * .5 > msu(production(sim(i))) ? { left, attack: l.some(f => f.m !== 6) } : null;
}
const banded = k => { const c = st.pilot?.[k]; return !!c && c.m === 2; };
// Quando nel piano non c'è niente di pagabile: prima un lavoro utile più avanti nel piano, poi difese, oppure cargo se mancano e nessuno sta arrivando (le navi nuove a terra andrebbero perse).
function escape(i) { const s = sim(i), f = havens(i).map(o => flight(s, flyable(seat(i)), distance(coord(s.p.coord), coord(o.coord), st.server || {}), 10, false, st.server || {})?.fuel).filter(x => x > 0); return f.length ? Math.min(...f) * 1.2 : 0; }
function spendDown(i, e, may) {
  const s = sim(i), busy = busyOn(i), res = [...s.p.res]; res[2] = Math.max(0, res[2] - escape(i)); // il deuterio per far fuggire la flotta non si tocca
  const pays = c => c.every((x, k) => x <= res[k]), steps = planFor(i, 40).filter(x => I[x.id] && I[x.id].q !== 's' && may(x) && !held(`${st.planets[i].pid}.${x.id}`));
  for (const q of ['b', 'r']) if (!busy[q]) {
    const one = startable({ ...s, p: { ...s.p, res } }, steps.filter(x => I[x.id].q === q && pays(cost(x.id, x.n))).sort((a, b) => msu(cost(b.id, b.n)) - msu(cost(a.id, a.n))), busy)[q]; if (one) return one;
  }
  if (busy.s || busy.site || !(s.p.l.shipyard > 0)) return null;
  const lot = (id, max) => { const c = cost(id, 1), n = Math.floor(Math.min(max, e.left / c.reduce((a, b) => a + b, 0), ...c.map((x, k) => x ? res[k] / x : Infinity))); return n > 0 && !missing(s, I[id].p || {}).length && !held(`${st.planets[i].pid}.${id}`) ? { id, n, cost: cost(id, n), dur: duration(s, id, n), why: 'Meglio usate che rubate' } : null; };
  const cargo = !e.attack && may({ id: 'largeCargo' }) && need && i === home() && lot('largeCargo', need.t.largeCargo - lvl(s, 'largeCargo')); if (cargo) return cargo;
  if (!may({ id: 'rocket' })) return null;
  return defence(s).list.filter(x => !I[x.id].max).map(x => lot(x.id, x.n * 3 - x.have)).filter(Boolean).sort((a, b) => msu(b.cost) - msu(a.cost))[0] || null; // fino a tre volte la misura normale
}
// Ricerca libera e laboratorio di una colonia pronto da pagare: prima quello, perché con una ricerca in corso il gioco non lo lascia ampliare.
const labDue = i => i === home() && st.planets.some((p, k) => links[p.pid] && !unread(k).length && !held(`${p.pid}.lab`) && startable(sim(k), planFor(k, 20).filter(auto), busyOn(k)).b?.id === 'lab');
const raidFuel = () => Math.min(st.fuel || 0, capacity(st.planets[mainFleet()].l.dStore) * .3);
// Lista unica dell'impero: i prossimi passi di tutti i pianeti, difese e navi comprese, dal più redditizio. Un passo che ne aspetta un altro sullo stesso pianeta non lo scavalca.
function agenda(each = 4) {
  return st.planets.flatMap((p, i) => { if (!p.seen?.metal || p.drop || doomed(i)) return []; let low = 0; return planFor(i, 20).filter(x => I[x.id]).slice(0, each).map(x => { low = Math.max(low, x.pay ?? low); return { ...x, i, pay: low }; }); }).sort((a, b) => a.pay - b.pay || a.start - b.start);
}
function pilotPick(i) {
  if (doomed(i)) return null;
  const e = exposed(i), may = x => auto(x) || (!!e && banded(part(x.id))), busy = busyOn(i), free = x => x && !held(`${st.planets[i].pid}.${x.id}`), P = planFor(i, 20).filter(x => may(x) && free(x)), go = startable(sim(i), P, busy, i === home() && may({ id: 'weapon' }) && !unread(i).length, may);
  if (go.r && labDue(i)) delete go.r;
  if (i === mainFleet() && does('raid') && !e) { const f = raidFuel(); for (const q of ['b', 'r', 's']) if (go[q]?.cost?.[2] > 0 && st.planets[i].res[2] - go[q].cost[2] < f) delete go[q]; } // il deuterio per i raid non si spende: senza carburante le spiate sono inutili
  // la fascia sta per finire: per ogni coda il lavoro del piano che copre meglio le ore di fermo
  for (const q of ['b', 'r']) if (go[q] && banded(q) && does(q) && minutesTo(st.pilot[q].z) < 45) { const x = away(sim(i), planFor(i, 40).filter(auto), minutesTo(st.pilot[q].a) / 60, busy)[q]; if (x?.id) go[q] = x; }
  const x = ['b', 'r', 's'].map(q => go[q]).find(free) || (e && spendDown(i, e, may)) || (st.planets[i].push > Date.now() && ['b', 'r'].map(q => !(busy[q] > 0) && (q === 'b' || i === home()) && P.find(x => I[x.id]?.q === q && x.cost.every((c, k) => c <= st.planets[i].res[k]) && !missing(sim(i), I[x.id].p || {}).length)).find(Boolean)) || null; // l'ispettore ha trovato risorse ferme: per un po' non si risparmia
  if (x && e && !auto(x) && !held('e' + st.planets[i].pid)) { hold('e' + st.planets[i].pid, 60); pilotNote(`${st.planets[i].name}: ${e.attack ? 'attacco in arrivo' : 'ti hanno spiato'}, uso le risorse anche fuori orario.`); }
  return x;
}
// Dopo questo volo resta a terra qualcosa da mettere in salvo? Senza navi il posto di emergenza non serve a niente.
// Posti liberi per salvare la flotta: li conta shelter().
// Spedizioni insieme: comanda il numero che mostra il gioco, perché un oggetto della stagione può aggiungerne. La formula vale finché non si è letto.
const trips = s => st.slots?.maxExp > 0 && Date.now() - st.slots.at < 6 * H ? st.slots.maxExp : expeditions(s);
// ---- posti per la fuga: uno per ogni pianeta che ha navi a terra e qualcosa da perdere ----
// In calma vale come libero anche il posto di un volo che rientra prima di quanto impiegherebbe il nemico più vicino, tolto il tempo per accorgersene. In pericolo contano solo i posti liberi davvero.
// Chi dei vicini attacca davvero, e con che cosa. Classifica ufficiale: punti distrutti in battaglia = quanto combatte, punti ricerca = fin dove possono arrivare i suoi motori. Se l'ho spiato, valgono navi e ricerche viste.
function brawler(x, now = Date.now()) {
  if (x[11] == null) return true; const w = st.war?.[x[0]]; // elenco vecchio: nel dubbio sì
  return (x[11] >= 2000 && x[11] >= .04 * x[4]) || (!!w && x[11] - w[1] > Math.max(1000, .01 * x[4])) || (st.foes || []).some(f => f.from && now - f.at < 7 * 24 * H && ownerAt(f.from)?.[0] === x[0]);
}
function reachTime(x, at, c, hunter) { // secondi di volo della flotta che manderebbe: a caccia di navi le più veloci, per le risorse deve portare i Cargo e va al passo del più lento
  const u = st.server || {}, k = st.known?.[x[0]], lv = cost1 => Math.floor(Math.log2(.15 * (x[10] || 0) / cost1 + 1)), tech = k?.tech ? { ...k.tech } : x[10] == null ? { ...st.tech, impulse: (st.tech.impulse || 0) + 4, hyperDrive: (st.tech.hyperDrive || 0) + 4 } : { combustion: lv(1), impulse: lv(6.6), hyperDrive: lv(36) }; // un motore non prende più del 15% della ricerca: con i miei dati dà un livello in più del vero
  const e = { cls: k?.cls && k.cls !== 'none' ? k.cls : 'general', tech: { ...st.tech, ...tech }, p: { l: {} } }, seen = freshShips(k), v = id => speedOf(e, id), pick = L => { const y = seen ? L.filter(id => seen[id] > 0) : L; return [...(y.length ? y : L)].sort((a, b) => v(b) - v(a))[0]; };
  const war = pick(hunter ? ['cruiser', 'battlecruiser', 'battleship', 'lightFighter'] : ['battleship', 'battlecruiser', 'cruiser']), sh = { [war]: 1, ...(hunter ? {} : { [pick(CARGO)]: 1 }) };
  return flight(e, sh, distance(at, c, u), 100, true, u)?.sec || Infinity;
}
let warnMemo = {};
// ms utili tra quando vedo un attacco e l'impatto, e da chi verrebbe. only = giocatori che ci hanno appena spiato: contano loro, con le navi più veloci
function warningOf(i, only = null) {
  const me = st.scan?.me, c = coord(st.planets[i].coord), u = st.server || {}; if (!me || !c) return { t: 0 };
  const p = st.planets[i], hunter = !!only || msu(worth(Object.fromEntries(FIGHT.map(id => [id, p.l[id] || 0])))) > msu(p.res), key = [st.scan.at, st.guard, me.pts, st.planets.map(p => p.coord), (st.foes || []).length, Object.keys(st.known || {}).length, outlook().pts > 1.2 * me.pts].join(); if (warnMemo.key !== key) warnMemo = { key };
  return warnMemo[[i, hunter, only || '']] ??= (() => { let b = { sec: Infinity }; const ids = new Set(only ? st.scan.pl.map((x, k) => only.includes(x[0]) ? k : -1).filter(k => k >= 0) : dangers({ ...sim(i) }, st.scan, u, 999, outlook().pts, me.mil / st.planets.length / 2).map(x => x.i).filter(k => { const x = st.scan.pl[k], y = st.still?.[x[0]]; return brawler(x) && !(y && y[0] === x[4] && st.scan.at - y[1] > 26 * H); })); // punti fermi da più di un giorno: non gioca
    for (const q of st.scan.ps) if (ids.has(q[3]) && q[0] === c[0]) { const x = st.scan.pl[q[3]], sec = reachTime(x, q.slice(0, 3), c, hunter); if (sec < b.sec) b = { sec, n: x[1], d: ring(q[1], c[1], u) }; }
    return { ...b, t: Math.max(0, Math.min(20 * MINUTE, b.sec * 1000 - ((st.guard || 5) + 1.5) * MINUTE)) }; })();
}
const warning = i => warningOf(i).t;
// Chi ha spiato può davvero attaccare? Uno con pochissimi punti militari no; uno sconosciuto nel dubbio sì.
const snoop = f => { const x = ownerAt(f.from); return !x || !st.scan?.me || x[6] > st.scan.me.mil / st.planets.length / 2; };
function shelter(now = Date.now()) {
  const rows = st.planets.map((p, i) => { if (!p.seen?.metal || doomed(i)) return null; const s = seat(i), l = flyable(s), cargo = CARGO.reduce((a, id) => a + (l[id] || 0), 0), worthy = msu(p.res) * .5 + msu(worth(l)) > 100000, back = returning(p.coord).find(x => Object.keys(x.ships || {}).some(n => CARGO.includes(NAMES[n.toLowerCase()]))); return { i, ships: total(l), cargo, worthy, back: back?.at || 0 }; }).filter(Boolean), G = rows.filter(x => x.worthy && x.ships > 0);
  const spies = (st.foes || []).filter(f => f.m === 6 && !f.gone && f.at <= now && now - f.at < 3 * H && snoop(f)).sort((a, b) => b.at - a.at), spied = spies[0], hurt = (st.foes || []).find(f => assault(f) && !f.gone && f.at <= now && now - f.at < 6 * H), angry = (st.hits || []).find(x => x.at <= now && now - x.at < 3 * H && !/:1[67]$/.test(x.to) && activeAt(x.to));
  const danger = threats().some(t => assault(t) && !holds(t)) ? 'attacco in arrivo' : hurt ? `${spot(hurt.to)} è stato attaccato da poco` : spied ? `${spot(spied.to)} è stato spiato ${when(spied.at)}` : angry ? 'abbiamo appena colpito un giocatore attivo, può rispondere' : '';
  const who = [...new Set(spies.map(f => ownerAt(f.from)?.[0]))], strict = !!danger && (danger === 'attacco in arrivo' || !!hurt || who.some(x => !x)), T = i => Math.min(warning(i), who.length && !strict ? warningOf(i, who).t : Infinity); // chi ha spiato si conosce: conta quanto ci mette lui. Altrimenti solo i posti liberi davvero
  const in20 = strict ? [] : (st.events || []).filter(x => !x.foe && (x.back || x.m === 4) && x.at > now && x.at <= now + 20 * MINUTE).map(x => x.at - now).sort((a, b) => a - b); let soon = 0; for (const t of G.map(x => T(x.i)).sort((a, b) => a - b)) if (in20[soon] <= t) soon++; // ogni rientro copre un solo pianeta, e solo se atterra prima del suo preavviso
  return { rows, G, danger, strict, soon, keep: Math.max(1, Math.min(strict ? slotsMax - 1 : Math.max(Math.min(2, Math.floor(slotsMax / 3)), danger ? 1 + new Set(spies.map(f => f.to)).size : 0), G.length - soon)) }; // nessuno attacca cinque pianeti insieme senza averli guardati: in calma due posti, dopo una spiata uno per ogni pianeta spiato più uno, in pericolo vero uno per pianeta
}
const haven = () => !does('save') || slotsMax < 5 ? 0 : threats().some(t => assault(t) && !holds(t)) ? Math.max(new Set(threats().filter(assault).map(t => t.to)).size, st.planets.filter((_, i) => total(flyable(seat(i)))).length) : shelter().keep; // con un attacco in arrivo, uno per ogni pianeta con navi: il prossimo può toccare agli altri
// In pericolo i Cargo non partono se poi il pianeta preso di mira non riesce a portare via le sue risorse. Dopo un attacco mai; dopo una sola spiata partono se il guadagno atteso supera il rischio.
const SPYRISK = .15; // parte della stiva che esce data per persa a ogni spiata: circa un attacco ogni quattro, che prende poco più di metà
function strands(q, got = 0) {
  const i = st.planets.findIndex(p => p.pid === q.match(/&cp=(\d+)/)?.[1]), now = Date.now(); if (i < 0 || !does('save')) return false; const F = (st.foes || []).filter(f => f.to === st.planets[i].coord && !f.gone && (f.at > now || now - f.at < (f.m === 6 ? 3 : 6) * H)); if (!F.length) return false;
  const s = seat(i), go = id => +(q.match(new RegExp(`&am${GID[id]}=(\\d+)`))?.[1] || 0), cap = f => CARGO.reduce((a, id) => a + f(id) * room(s, id), 0), have = cap(id => s.p.l[id] || 0), out = cap(go);
  return out > 0 && have - out < st.planets[i].res.reduce((a, b) => a + b, 0) && !(F.every(f => f.m === 6) && got > SPYRISK * F.length * out);
}
function shelterText() {
  const now = Date.now(), x = shelter(now), all = x.G.length, ok = slotsFree >= x.keep && slotsFree > 0;
  return `<p><b class="${ok ? 'ok' : 'gold'}">${x.danger ? 'Pericolo' : 'Calma'}: ${!ok ? 'mancano posti per la fuga' : slotsFree + x.soon >= all ? 'ogni pianeta con navi può fuggire' : `${x.keep} ${x.keep === 1 ? 'posto tenuto' : 'posti tenuti'} per la fuga`}.</b> ${x.danger ? `${esc(x.danger[0].toUpperCase() + x.danger.slice(1))}: ${x.strict ? 'contano solo i posti liberi davvero' : 'un rientro conta solo se batte sul tempo chi ha spiato'}.` : 'Un volo che rientra vale come posto libero solo se atterra prima che un attacco possa arrivare.'}</p><p>Da far fuggire: <b>${all}</b> ${all === 1 ? 'pianeta' : 'pianeti'} · posti liberi: <b>${slotsFree}</b>${x.strict ? '' : ` · in rientro in tempo: <b>${x.soon}</b>`}</p>${slotsFree < x.keep ? '<p>Niente nuovi attacchi, trasporti o spedizioni finché non rientra un volo.</p>' : ''}<p>${x.rows.map(r => `<b>${esc(st.planets[r.i].name)}</b>, ${(w => w.n ? `il più vicino che combatte è ${esc(w.n)}, ${w.d ? `a ${w.d} ${w.d === 1 ? 'sistema' : 'sistemi'}` : 'nello stesso sistema'}: ci mette almeno ${Math.round(w.sec / 60)} min` : 'nessuno che combatte nei dintorni')(warningOf(r.i))}. ${r.ships ? r.cargo ? `${num(r.cargo)} Cargo pronti a fuggire` : 'navi pronte a fuggire, nessun Cargo per le risorse' : r.back ? `Cargo fuori, rientrano alle ${clock(r.back).slice(0, 5)}` : '<b>nessun Cargo per le risorse</b>'}`).join('<br>')}</p>`;
}
// Che cosa occupa i posti flotta, e quanti ne tiene liberi la protezione.
function slotCard() {
  decide(); if (!slotsMax) return ''; const now = Date.now(), n = {}, own = (st.events || []).filter(x => !x.foe && x.at > now && (x.back || x.m === 4)).sort((a, b) => a.at - b.at), used = Math.max(0, slotsMax - slotsFree), keep = haven();
  for (const x of own) { const k = x.m === 1 && /:17$/.test(x.to || '') ? 'Pianeta con oggetti' : FLIGHT[x.m] || 'Altro volo'; n[k] = (n[k] || 0) + 1; }
  if (used > own.length) n['Altri voli'] = (n['Altri voli'] || 0) + used - own.length;
  return `<section class="card"><b class="t">Posti flotta: ${used} occupati su ${slotsMax}</b>${Object.keys(n).length ? `<p>${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: <b>${v}</b>`).join(' · ')}</p>` : ''}${own[0] ? `<p class="mut">Il prossimo si libera alle ${clock(own[0].at).slice(0, 5)}.</p>` : ''}<p>${!does('save') ? 'Il salvataggio della flotta è spento: nessun posto riservato.' : !keep ? 'Con meno di 5 posti ne tengo uno libero solo quando restano navi a terra.' : ''}</p>${does('save') && keep ? shelterText() : ''}</section>`;
}
const staying = q => st.planets.reduce((a, _, i) => a + msu(worth(flyable(seat(i)))), 0) - msu(worth(Object.fromEntries([...q.matchAll(/&am(\d+)=(\d+)/g)].map(x => [CODE[x[1]], +x[2]]).filter(x => x[0] !== 'probe')))) > 20000;
// Volo da far partire: le stesse mosse che il coach propone. urgent = solo il salvataggio da un attacco.
// Bottino minimo perché un raid valga sonde, posto e tempo. Più basso quando il piano aspetta risorse, più alto quando non mancano.
let floorMemo = [0, 0];
function raidFloor() {
  if (Date.now() - floorMemo[0] < 60000) return floorMemo[1];
  const hour = st.planets.reduce((a, p, i) => a + (p.seen?.metal ? production(sim(i)).reduce((x, y) => x + Math.max(0, y), 0) : 0), 0), n = planFor(home(), 6).find(x => I[x.id] && x.start > .5); // il prossimo passo aspetta risorse: servono
  floorMemo = [Date.now(), Math.max(Math.min(5000, hour * .5), hour * (n ? .12 : .5))]; return floorMemo[1];
}
// Quanto si può prendere adesso da un pianeta già visto: quello che era rimasto più quello che ha prodotto da allora. Un pianeta svuotato si lascia riempire.
function refill(r, now) {
  const x = ownerAt(r.at), sum = v => v.reduce((a, b) => a + b, 0), hits = (st.hits || []).filter(h => h.to === r.at && h.at > r.time && h.at < now).length, took = sum((st.fights || []).filter(f => f.me === 'A' && f.at === r.at && f.t > r.time).map(f => f.loot));
  const all = sum(r.res), left = hits ? Math.max(0, all - (took || all * r.pct / 100)) : all; return (left + sum(guessOutput((x?.[5] || 0) / (x?.[8] || 1), st.server?.speed || st.speed)) * .6 * (now - r.time) / H) * r.pct / 100;
}
const hop = at => 2 * (flight(seat(mainFleet()), { probe: 1 }, distance(coord(seat(mainFleet()).p.coord), coord(at), st.server || {}), 100, true, st.server || {})?.sec || Infinity); // secondi di andata e ritorno di una sonda
const RICH = 765; // una spiata a chi ha molto più bottino dei bersagli già pronti
// Posti da tenere per le sonde finali degli attacchi: servono solo pochi minuti prima dell'impatto, quindi contano gli attacchi vicini tra loro meno i voli che rientrano in tempo.
const probeSeats = pend => {
  const back = (st.events || []).filter(e => !e.foe && e.back && e.at > Date.now()), T = pend.map(o => { const w = legsOf(o).map(y => o.s[y.j] ? 0 : probeTime(o, y.lead)?.from || 0).filter(x => x > 0); return [w.length ? Math.min(...w) : 0, o.hit]; }); // da quando parte la sonda all'impatto
  return Math.min(pend.filter(o => o.kind !== 'raid').length + (pend.some(o => o.kind === 'raid') ? 1 : 0), Math.max(0, ...T.map(([from]) => T.filter(y => y[0] <= from + 3 * MINUTE && y[1] >= from - 3 * MINUTE).length - back.filter(e => e.at < from - 2 * MINUTE).length)));
};
function pilotFly(urgent) {
  for (const x of decide()) {
    const k = kindOf(x); if (!k || !JOBS[k] || !does(k) || held('f.' + x.t) || (urgent === 'raid' ? k !== 'raid' && !(k === 'trans' && (x.v === 765 && x.t.startsWith('Metti Cargo') || x.y > 0 && !decide().some(z => z.y >= x.y && kindOf(z) === 'raid' && !held('f.' + z.t)) && queryOf(x).includes(`&cp=${st.planets[home()].pid}&`))) : urgent && k !== 'back' && !x.t.startsWith('Salva'))) continue;
    if (k === 'save' && slotsFree < 1 && x.at && threats().every(t => !assault(t) || t.to !== x.at || t.at - Date.now() > 3 * MINUTE)) continue; // nessun posto: intanto richiamo un trasporto, provare adesso farebbe solo perdere tempo
    let way = null;
    let q = queryOf(x); if (!/&mission=/.test(q)) continue;
    if (k === 'save' && x.at && does('back') && st.chaseTo > Date.now() && threats().every(t => !assault(t) || t.to !== x.at || t.at - Date.now() > 8 * MINUTE)) continue; // manca il rapporto per il contrattacco: la flotta ha ancora tempo
    const trap = k === 'save' && x.at && threats().find(t => t.to === x.at && ambush(t));
    if (trap && trap.at - Date.now() < 150000) { if (!held('h' + x.at)) { hold('h' + x.at, 10); pilotNote(`Attacco a ${x.at}: flotta e difese insieme lo battono, la flotta resta a combattere.`); } continue; } // non c'è più tempo per uscire e rientrare
    if (k === 'save' && x.at && !trap && patient(x.at)) { if (threats().some(t => t.to === x.at && holds(t)) && !held('h' + x.at)) { hold('h' + x.at, 60); pilotNote(`Attacco a ${x.at}: in simulazione le difese lo respingono, la flotta resta.`); } continue; }
    const hit = /&mission=1(&|$)/.test(q) && (k === 'pvp' || k === 'raid' || k === 'back' || k === 'acs') && ['galaxy', 'system', 'position'].map(z => q.match(`&${z}=(\\d+)`)?.[1]).join(':'), seen = hit && (st.reports || []).find(r => r.at === hit && !r.moon), risky = hit && !/^Ondata/.test(x.t) && (k !== 'raid' || (!seen && !bare(hit)) || (seen && foeW(seen) > 0 && slotsMax !== 1)), pend = (st.ops || []).filter(o => must(o) && legsOf(o).some(x => !o.s[x.j]));
    if (risky && !(seat(mainFleet()).p.l.probe > 0)) continue; // senza sonde non si può fare la spiata finale: non si parte
    const last = probeSeats(pend) + (risky ? 1 : 0), war = ['raid', 'spy', 'pvp', 'acs'].includes(k), spare = !does('save') || slotsMax < 2 ? 0 : war && st.planets.length > 1 ? Math.max(1, haven(), Math.min(k === 'pvp' ? 1 : k === 'raid' || k === 'spy' ? 2 : Math.floor(slotsMax / 2), st.planets.filter((_, i) => total(flyable(seat(i)))).length)) : Math.max(staying(q) ? 1 : 0, haven()); // attacchi e spiate lasciano un posto per ogni pianeta con navi da salvare, trasporti e colonie almeno uno in tutto: // la sonda finale vola pochi minuti: contro un inattivo può usare il posto di emergenza
    // un pianeta nuovo o un carico per una colonia valgono più di un raid: con uno di questi pronto, raid e spiate gli lasciano il posto
    const first = (k === 'raid' || k === 'spy') && decide().some(y => ['col', 'trans', 'exp'].includes(kindOf(y)) && (y.y === undefined || x.y === undefined || y.y > x.y) && does(kindOf(y)) && !held('f.' + y.t));
    const rich = k === 'raid' && does('spy') && decide().some(y => y.v === RICH && /^Spia (meglio|ancora)/.test(y.t) && !held('f.' + y.t)) ? 1 : 0; // una sonda sul bersaglio ricco vale più dell'ultimo posto dato a un raid piccolo
    // la sonda verso il bersaglio ricco occupa un posto per un minuto: può usare anche quello di emergenza, se nessuno attacca e nessun ricontrollo sta per partire
    const trip = k === 'spy' && x.v === RICH && hop(x.t.match(/\d+:\d+:\d+/)[0]), dash = trip && trip < 180 && !threats().some(assault) && !(st.ops || []).some(o => legsOf(o).some(y => !o.s[y.j] && (probeTime(o, y.lead)?.from || Infinity) < Date.now() + (trip + 60) * 1000));
    const small = k === 'raid' && slotsMax >= 5 && x.got < raidFloor() * 3 ? 1 : 0; // i raid piccoli lasciano un posto in più: per difendersi o per un bersaglio migliore
    const keep = dash ? 1 : (k === 'raid' || k === 'spy' ? Math.max(spare + (first ? 1 : 0), last + (first ? 1 : 0), rich + small + 1) : shelter().danger ? spare + last : Math.max(spare, last + Math.min(1, spare))); // in calma la sonda finale, che vola pochi minuti, usa uno dei posti di fuga
    if (k === 'spy' && x.v !== RICH) { const go = decide().some(y => /^Attacca /.test(y.t) && kindOf(y) === 'raid' && does('raid') && !held('f.' + y.t)), no = (st.reports || []).filter(r => r.idle && Date.now() - r.time < 2 * H && verdict(r, mainFleet()).v !== 'go').length; if ((go && slotsFree - keep <= 1) || (no >= 6 && held('spy.slow'))) continue; if (no >= 6) hold('spy.slow', 30); } // prima si attacca chi è già stato spiato
    if (['raid', 'pvp', 'acs', 'exp'].includes(k) && strands(q, x.got)) { if (k === 'exp') st.why15 = 'i Cargo servono a salvare le risorse'; continue; }
    if (k !== 'save' && slotsFree <= keep) { (st.tight ||= {})[k] = [Date.now(), slotsFree, keep]; continue; } // posti che servono per salvare la flotta e per ricontrollare i bersagli
    if (/&mission=6(&|$)/.test(q) && tour?.spied?.[k] >= (k === 'spy' ? 4 : 3)) continue;
    if (k === 'save' && x.at) way = wayHome(q, x.at, trap);
    if (k === 'save' && !x.at && /&mission=3(&|$)/.test(q)) { way = overnight(q); if (way) q = q.replace('&mission=3', '&mission=4'); } // di notte: Schieramento richiamato, che dalla falange sparisce, invece di un Trasporto con il rientro in vista
    if (k === 'save' && urgent && !way) q = q.replace('&mission=4', '&mission=3'); // un trasporto torna da solo, uno schieramento andrebbe richiamato
    if (k === 'acs' && /&mission=2(&|$)/.test(q)) { q = q.replace('&mission=2', '&mission=1').replace('type=N', `type=${Date.now() % 1e9}&type=2`); } // il lettore riapre la pagina con la missione giusta e sceglie il gruppo
    if (k === 'save' && /&mission=1(&|$)/.test(q) && !does('raid')) { // attacchi non autorizzati: senza un altro pianeta la flotta parte in spedizione
      const p = st.planets.find(p => p.pid === q.match(/&cp=(\d+)/)[1] || p.moon?.id === q.match(/&cp=(\d+)/)[1]), c = coord(p?.coord); if (!c || !(st.tech.astro > 0)) continue;
      q = q.replace(/&galaxy=\d+&system=\d+&position=\d+&type=\d+&mission=1/, `&galaxy=${c[0]}&system=${c[1]}&position=16&type=1&mission=15`);
    }
    if (hit && seen && k !== 'acs' && !/^Ondata/.test(x.t) && foeW(seen) > 0 && !noTech(seen)) { // battaglia vera: l'ultima parola al simulatore del gioco
      const g = proof(seen, q, k); if (g.no) { hold('f.' + x.t, 20); pilotNote(`Attacco a ${hit}: fermo, ${g.no}.`); continue; }
      if (g.ask) return { ask: g.ask };
    }
    return { x, k, way, q: q.replace('type=N', `type=${Date.now() % 1e9}`) };
  }
  return null;
}
// ---- specie: scoperta, scelta, cambio ----
const lfOf = p => { const b = (p.lf || []).find(x => x.t % 1000 < 200); return b ? Math.floor(b.t / 1000) - 10 : 0; }, lfOn = () => does('lf') && canRaid() && st.planets.length >= 4;
const raceFor = i => lfRace(st.cls, i === mainFleet() && st.planets.every((p, k) => k === i || lfOf(p) === lfRace(st.cls)), st.planets.length, st.scan?.me), hasEnvoy = () => st.planets.some(p => (p.lf || []).some(x => x.t === 11201 && x.v > 0));
const lfSpent = p => (p.lf || []).reduce((a, x) => { for (let n = 1; n <= x.v; n++) a += LFB[x.t] || LFT[x.t] ? msu(lfCost(x.t, n)) : 0; return a; }, 0), lfLab = p => (p.lf || []).some(x => x.t % 1000 === 103 && x.v > 0);
// Un pianeta solo, il più avanti, apre la scoperta. Gli altri aspettano la specie giusta per non pagare due volte gli edifici: al massimo cinque giorni dalla prima missione.
const lfScout = () => st.planets.reduce((m, p, i) => lfSpent(p) > lfSpent(st.planets[m]) ? i : m, home());
const lfHold = i => lfOf(st.planets[i]) !== raceFor(i) && i !== lfScout() && !(st.races || []).includes(raceFor(i)) && !(st.discAt && Date.now() - st.discAt > 120 * H);
function lifeWork() {
  if (!lfOn() || tour.quick) return null; const now = Date.now(), prod = i => production(sim(i)), rich = p => p.res[0] >= 0 && !unread(st.planets.indexOf(p)).length;
  // 1. un posto di ricerca aperto
  for (const [i, p] of st.planets.entries()) if (p.slot && lfOf(p) && !held(`slot${p.pid}`)) { hold(`slot${p.pid}`, 60); return special('tech', p.pid, [+p.pid, p.slot, lfWant(p.slot, lfOf(p), prod(i), hasEnvoy())], { t: `Ricerca del posto ${p.slot} su ${p.name}`, pid: p.pid }); }
  // 2. specie: prima chi non ne ha, poi chi ha quella sbagliata, da chi ci ha speso meno. Uno alla volta quando c'è già del lavoro da rifare
  const known = i => (st.races || []).includes(raceFor(i)), empire = msu(st.planets.reduce((a, _, i) => prod(i).map((v, k) => v + a[k]), [0, 0, 0]));
  for (const [i, p] of st.planets.entries()) if (!lfOf(p) && held(`lf6${p.pid}`) && !held(`race${p.pid}`) && !lfHold(i) && rich(p)) { hold(`race${p.pid}`, 720); return special('life', p.pid, [+p.pid, raceFor(i), 0, lfOf(st.planets[home()]) || 1], { t: `Specie su ${p.name}`, pid: p.pid }); }
  const W = st.planets.map((p, i) => ({ p, i, c: lfSpent(p) })).filter(x => lfOf(x.p) && lfOf(x.p) !== raceFor(x.i)).sort((a, b) => a.c - b.c), x = W.find(x => !held(`race${x.p.pid}`)), half = st.planets.some((p, i) => lfOf(p) === raceFor(i) && !lfLab(p));
  if (x && (st.discAt || !st.raceAt || known(x.i)) && !held('races') && (!known(x.i) || x.c < 3 * empire || !half)) { hold('races', known(x.i) ? 3 : 360); hold(`race${x.p.pid}`, known(x.i) ? 720 : 360); return special('life', x.p.pid, [+x.p.pid, raceFor(x.i), 1, 0], { t: `Specie su ${x.p.name}`, pid: x.p.pid, ask: 1 }); }
  // 3. la popolazione cresce e apre posti nuovi: ogni tre ore si rilegge la pagina delle ricerche
  for (const p of st.planets) if (lfLab(p) && !held(`lfr${p.pid}`)) { hold(`lfr${p.pid}`, 180); tour.here = ''; return { fly: `&cp=${int(p.pid)}&type=7&type=7&type=0&type=0&type=${now % 1e9}&type=1&mission=3` }; }
  return null;
}
// Scoperte: non usano navi né i posti delle spedizioni, ma un posto flotta sì. Partono per ultime e con pochi posti: due finché manca la specie giusta, poi una.
function discoverWork() {
  if (!lfOn() || !hasEnvoy() || held('disc') || threats().some(assault)) return null; const i = home(), p = st.planets[i], c = coord(p.coord), now = Date.now(), N = st.server?.systems || 499, E = (st.events || []).filter(e => !e.foe && e.m === 18 && e.at > now), out = Math.max(E.filter(e => e.back).length, E.filter(e => !e.back).length);
  const seek = !(st.races || []).includes(raceFor(i)), waits = now - Math.max(st.tight?.raid?.[0] || 0, st.tight?.pvp?.[0] || 0) < 10 * MINUTE, n = Math.min((seek ? 2 : waits ? 0 : 1) - out, slotsFree - Math.max(1, haven()) - probeSeats((st.ops || []).filter(o => must(o) && legsOf(o).some(x => !o.s[x.j]))), Math.floor(p.res[0] / 10000), Math.floor(p.res[1] / 2000), Math.floor(p.res[2] / 1000)); if (!c || !(n > 0)) return null;
  st.discNo = Object.fromEntries(Object.entries(st.discNo || {}).filter(x => x[1] > now)); // sistemi già finiti: il gioco li riapre dopo sette giorni
  for (let d = 0; d <= 40; d++) for (const k of d ? [1, -1] : [1]) { const y = st.server?.donutSystem === 0 ? c[1] + d * k : (c[1] + d * k - 1 + N) % N + 1; if (y < 1 || y > N || st.discNo[`${c[0]}:${y}`]) continue; hold('disc', 10); return special('disc', p.pid, [c[0], y, n], { t: `Scoperta in ${c[0]}:${y}`, key: `${c[0]}:${y}`, pid: p.pid }); }
  return null;
}
// ---- simulatore del gioco: tre battaglie di prova fisse, per sapere se i conti del coach sono giusti ----
const TRIALS = [['molti Incrociatori', { lightFighter: 2000, cruiser: 500, battleship: 250, battlecruiser: 150, bomber: 80, destroyer: 100 }, { cruiser: 900, lightFighter: 800, battleship: 60 }], ['molti Incrociatori, con più Caccia leggeri', { lightFighter: 4293, cruiser: 468, battleship: 195, battlecruiser: 156, bomber: 62, destroyer: 78 }, { cruiser: 900, lightFighter: 800, battleship: 60 }], ['difese medie', { lightFighter: 2000, cruiser: 500, battleship: 250, battlecruiser: 150, bomber: 80, destroyer: 100 }, { rocket: 3000, lightLaser: 3000, heavyLaser: 300, gauss: 60, ionCannon: 50 }]];
const DID = { rocket: 401, lightLaser: 402, heavyLaser: 403, gauss: 404, ionCannon: 405, plasmaCannon: 406, smallDome: 407, largeDome: 408 };
const trialNext = () => { const a = st.arena || {}; return TRIALS.findIndex((_, i) => !(a.r?.[i]?.v === (st.game || ''))); };
const trialArgs = i => { const c = o => Object.entries(o).flatMap(([id, n]) => [GID[id] || DID[id], n]), [, A, D] = TRIALS[i]; return [st.arena?.wait?.[0] === i ? st.arena.wait[1] : 0, 0, 0, 0, 0, 0, 0, 0, 12, 12, 12, 12, 12, 12, Object.keys(A).length, ...c(A), ...c(D)]; };
function arenaWork() { // una volta per versione del gioco, quando non c'è altro da fare; se la pagina non si legge si riprova dopo un giorno
  const i = trialNext(); if (i < 0 || !does('raid') || !canRaid() || held('arena' + VERSION) || threats().some(assault)) return null; hold('arena' + VERSION, 30); return special('arena', st.planets[home()].pid, trialArgs(i), { t: `Simulatore del gioco: ${TRIALS[i][0]}`, i });
}
// Conferma di un attacco: stessa flotta e stesso rapporto nel simulatore del gioco. Vale finché non cambiano.
// shortcut: se il gioco non risponde per due volte decide la copia interna, che dà gli stessi risultati; altrimenti una pagina guasta fermerebbe tutti gli attacchi
function proof(r, q, k) {
  const now = Date.now(), fleet = Object.fromEntries([...q.matchAll(/&am(2\d\d)=(\d+)/g)].map(m => [CODE[m[1]], +m[2]]).filter(z => z[0] && z[1] > 0)), key = `${r.id}|${Object.entries(fleet).join()}`, P = st.proofs = Object.fromEntries(Object.entries(st.proofs || {}).filter(z => now - z[1].at < 2 * H)), g = P[key];
  if (g?.ok) return {}; if (g?.no) return { no: g.no }; if (g?.bad >= 2 || (k === 'back' && g)) return {}; // un contrattacco ha i minuti contati: una sola domanda
  const c = o => Object.entries(o).flatMap(([id, n]) => [GID[id] || DID[id], n]), A = military(st.tech, st.cls), D = military(r.tech || {}, r.cls), foe = known({ ...r.fleet, ...r.def }), i = Math.max(0, st.planets.findIndex(p => p.pid === q.match(/&cp=(\d+)/)?.[1] || p.moon?.id === q.match(/&cp=(\d+)/)?.[1]));
  const hex = String(r.id).match(/^sr-\w+-\d+-([0-9a-f]{40})$/)?.[1], own = hex && st.planets[i]?.pid, H6 = own ? [0, 7, 14, 21, 28, 35].map(k => parseInt(hex.slice(k, k + 7), 16)) : [0, 0, 0, 0, 0, 0]; if (!own && Object.keys(fleet).length + Object.keys(foe).length > 14) return null; delete foe.sat; delete foe.crawler; // il simulatore del gioco non li accetta
  P[key] = { ...(g || { bad: 0 }), at: now }; return { ask: ['arena', st.planets[home()].pid, [g?.id || 0, own ? +own : 0, ...H6, A.w, A.s, A.a, own ? r.pct : D.w, D.s, D.a, Object.keys(fleet).length, ...c(fleet), ...(own ? [] : c(foe))], { t: `Simulatore del gioco: attacco a ${r.at}`, proof: key, rid: r.id, i, fleet }] };
}
function proofDone(x, y, no, now) {
  const P = st.proofs ||= {}, g = P[x.proof] ||= { bad: 0 }; g.at = now; g.id = 0; const r = (st.reports || []).find(r => r.id === x.rid);
  if (no || !r || y.wait || !y.A) { g.bad = (g.bad || 0) + 1; if (y.wait) g.id = y.id; return pilotNote(`${x.t}: ${no || 'il gioco sta ancora calcolando'}. ${g.bad < 2 ? 'Riprovo.' : 'Decide il simulatore interno.'}`); }
  const perks = l => Object.fromEntries((l || []).map(([k, ...v]) => [CODE[k] || Object.keys(DID).find(z => DID[z] === k), v]).filter(z => z[0])); if (y.mine) { st.perks = perks(y.mine); if (st.server) st.server.perks = st.perks; } if (y.foe) for (const q of st.reports) if (q.at === r.at && !!q.moon === !!r.moon) q.perks = perks(y.foe); // i bonus veri servono anche al simulatore interno
  const t = tryFleet(seat(x.i), r, x.fleet, st.server || {}, 10), of = Object.fromEntries(y.A.map(([k, n]) => [CODE[k], n]).filter(z => z[0])), lost = msu(worth(of)), back = (y.loot ? msu(y.loot) * (st.learn?.loot || 1) : msu(t.take)) + msu([...t.harvest, 0]);
  (st.arena ||= {}).live = [{ at: now, to: r.at, game: Math.round(lost), mine: Math.round(msu(worth(t.lostA))), win: y.win, ok: y.win === 'attacker' && lost < back }, ...(st.arena.live || [])].slice(0, 8);
  if (y.win !== 'attacker') g.no = 'nel simulatore del gioco non si vince'; else if (!worthIt(lost, back)) g.no = lost < back ? `nel simulatore del gioco si perdono navi per ${num(lost)}` : `nel simulatore del gioco le perdite (${num(lost)}) superano il guadagno (${num(back)})`; else g.ok = 1;
  pilotNote(`${x.t}: ${g.no || `confermato, perdite ${num(lost)} e guadagno ${num(back)}`}.`);
}
function arenaDone(x, y, no, now) {
  if (x.proof) return proofDone(x, y, no, now);
  const a = st.arena ||= {}, i = x.i, [, A, D] = TRIALS[i]; a.at = now; a.no = no; a.wait = !no && y.wait && y.id ? [i, y.id] : null; if (no) hold('arena' + VERSION, 1440); else if (a.wait) hold('arena' + VERSION, 2); if (no || a.wait || !y.A) return pilotNote(`${x.t}: ${no || 'il calcolo è in corso, leggo l\'esito al prossimo giro'}.`);
  const T = { w: 12, s: 12, a: 12 }, b = simulate({ units: A, ...T }, { units: D, ...T }, 10), of = Object.fromEntries(y.A.map(([k, n]) => [CODE[k], n]).filter(z => z[0])); a.r = { ...(a.r || {}), [i]: { v: st.game || '', game: Math.round(msu(worth(of))), mine: Math.round(msu(worth(b.lostA))), win: y.win } }; pilotNote(`${x.t}: perdite ${num(a.r[i].game)}, il coach ne calcola ${num(a.r[i].mine)}.`);
}
const arenaCard = () => `<h2>Prova sul simulatore del gioco</h2><section class="card" id="arena">${arenaBody()}</section>`;
function arenaBody() { // si aggiorna da sola mentre la prova va avanti
  const a = st.arena || {}, L = TRIALS.map((t, i) => [t[0], a.r?.[i], i]).filter(x => x[1]), i = trialNext(), off = x => Math.round((x.mine / Math.max(1, x.game) - 1) * 100);
  const o = st.order?.k === 'arena' && Date.now() - st.order.at < 10 * MINUTE ? st.order : null, run = tour?.pend?.sp === 'arena', busy = o || run, ok = a.at && !a.no && !a.wait;
  const now = run ? `<p><b>2 di 2. Prova in corso</b><br>Il gioco sta calcolando la battaglia: di solito meno di 20 secondi. Il risultato compare qui.</p>` : o ? `<p><b>1 di 2. Richiesta ricevuta alle ${clock(o.at)}</b><br>Il coach finisce la mossa che sta facendo e poi parte. Non serve premere di nuovo: puoi anche cambiare schermata.</p>` : a.at ? `<p><b>${ok ? '<span class="ok">Prova riuscita</span>' : a.wait ? 'Il gioco sta ancora calcolando' : 'Prova non riuscita'}</b>, ${when(a.at)}.${a.wait ? ' Il coach torna a leggere l\'esito tra un paio di minuti.' : a.no ? `<br>${esc(a.no)}. Non serve riprovare: mandami la situazione con il pulsante qui sotto, la pagina arriva insieme al resto.` : ''}</p>${a.no && native?.share ? '<button class="act" data-do="diag">Manda la situazione a Claude</button>' : ''}` : '';
  return `<p class="mut">Battaglie finte: nessuna nave si muove. Servono a controllare i conti del coach. Prima di ogni attacco contro navi o difese il coach chiede conferma qui.</p>${now}${L.map(([t, x]) => `<div class="row"><div>Contro ${t}<div class="mut">gioco ${num(x.game)}, coach ${num(x.mine)}</div></div><b>${off(x) > 0 ? '+' : ''}${off(x)}%</b></div>`).join('')}${i >= 0 && st.planets.length && !busy ? orderBtn(a.wait ? 'Leggi l\'esito' : a.no ? 'Riprova' : L.length ? 'Prova la prossima' : 'Prova adesso', 'arena', st.planets[home()].pid, trialArgs(i), { t: `Simulatore del gioco: ${TRIALS[i][0]}`, i }, 'Apre il simulatore di combattimento del gioco. Nessuna nave parte.') : i < 0 && !busy ? '<p class="mut">Tutte e tre le prove sono fatte.</p>' : ''}${a.live?.length ? `<p><b>Attacchi veri controllati</b></p>${a.live.map(x => `<div class="row"><div>${esc(x.to)}, ${when(x.at)}<div class="mut">perdite: gioco ${num(x.game)}, coach ${num(x.mine)}</div></div><b>${x.ok ? 'confermato' : 'fermato'}</b></div>`).join('')}` : ''}`;
}
// Forme di vita e luna hanno pagine e code proprie: si apre la pagina una volta per rileggerla, poi si avvia la voce.
function side() {
  const L = lifeWork(); if (L) return L;
  const open = (key, step) => { if (tour.seen[key]) return null; tour.seen[key] = 1; tour.here = key; return step; };
  // la pagina Forme di vita si raggiunge come fa il pulsante del coach: indirizzo della Flotta che il lettore trasforma. La missione scritta non parte mai.
  const life = (pid, page, t = 0) => ({ fly: `&cp=${int(pid)}&type=7&type=${page}&type=${t}&type=0&type=${Date.now() % 1e9}&type=1&mission=3` });
  for (const p of st.planets) {
    if (does('moon') && p.moon) { const x = open('m' + p.moon.id, { go: 'facilities', cp: +p.moon.id }); if (x) return x; }
    if (does('lf') && st.planets.length >= 4) for (const [k, page] of [[true, 6], [false, 7]]) if (!(p.lf || []).some(x => x.t % 1000 < 200 === k) && !held(`lf${page}${p.pid}`)) { hold(`lf${page}${p.pid}`, 1440); return life(p.pid, page); }
  }
  for (const x of decide()) {
    const k = kindOf(x); if ((k !== 'lf' && k !== 'moon') || !does(k) || held('f.' + x.t) || (k === 'lf' && (tour.lives || 0) >= 6)) continue; // al massimo sei livelli a giro
    const q = queryOf(x), cp = q.match(/&cp=(\d+)/)[1], [, page, t] = q.match(/&type=7&type=(\d+)&type=(\d+)/), key = 's' + x.t;
    if (tour.here !== key && tour.here !== 'm' + cp) { const s = open(key, k === 'moon' ? { go: 'facilities', cp: +cp } : life(cp, page, t)); if (s) return s; continue; }
    tour.here = ''; tour.pend = { side: true, t: x.t, lf: k === 'lf' ? +t : 0, pid: st.planets.find(p => p.pid === cp || p.moon?.id === cp).pid };
    return { t: +t, n: 1, l: +(x.t.match(/ (\d+), /)?.[1] || 0) };
  }
  return null;
}
// Porto Spaziale e Deposito: si apre il dettaglio dell'edificio, poi il lettore preme il pulsante giusto. n = -1 dice "usa l'edificio", non "costruiscilo".
function yard() {
  if (!does('fix')) return null; const now = Date.now();
  for (const [i, p] of st.planets.entries()) {
    const T = targeted(i, now).filter(f => [1, 2, 9].includes(f.m)), last = Math.max(0, ...T.map(f => f.at)), left = last - now, jobs = [];
    if (p.l.depot > 0 && left > 3 * MINUTE && left < 90 * MINUTE) jobs.push([34, `Rifornimento alleati su ${p.name}`, Math.ceil(left / MINUTE) + 5]);
    if (p.l.dock > 0 && !T.length && (p.rep ? p.rep < now : p.wreck)) jobs.push([36, `${p.rep ? 'Navi riparate di nuovo in servizio' : 'Riparazione delle navi'} su ${p.name}`, 0]);
    for (const [t, n, l] of jobs) {
      const key = `fix${t}.${p.pid}`; if (held(key)) continue;
      if (tour.here !== key) { if (tour.seen[key]) continue; tour.seen[key] = 1; tour.here = key; return { fly: `&cp=${int(p.pid)}&type=7&type=2&type=${t}&type=0&type=${now % 1e9}&type=1&mission=3` }; }
      tour.here = ''; tour.fixed = p.pid; tour.pend = { fix: true, t: n, key, pid: p.pid }; return { t, n: -1, l };
    }
  }
  return null;
}
// Ordini senza volo: passano dalla pagina Flotta come i messaggi. Il lettore li esegue e lascia l'esito alla lettura dopo.
const SP = { mer: 1, ipm: 2, look: 3, gate: 4, groups: 5, union: 6, life: 7, disc: 8, tech: 9, arena: 10, gift: 11, hunt: 12, news: 13, orion: 14, dir: 15 };
function special(k, cp, args, pend) { tour.here = ''; tour.res = null; tour.pend = { sp: k, ...pend }; return { fly: `&cp=${int(cp)}&type=9&type=${SP[k]}&type=${Date.now() % 1e9}${args.map(x => `&type=${Math.min(999999999, Math.max(0, Math.floor(x || 0)))}`).join('')}&type=1&mission=3` }; }
const lunas = (id, at) => st.planets.filter(p => { const c = coord(p.coord), t = at && coord(at), n = p.moon?.l?.[id] || 0; return n > 0 && (!t || (c[0] === t[0] && ring(c[1], t[1], st.server || {}) <= phalanxRange(n, st.cls))); });
const scanner = at => lunas('phalanx', at).find(p => (p.moon.res?.[2] ?? 5000) >= 5000);
const HOUR = x => x[0] + x[1] * 1.5 + x[2] * 3; // valore al Mercante
// Quanto deve restare a terra perché nessun lavoro delle prossime quattro ore ritardi: la spesa fino a ogni passo del piano, meno quello che nel frattempo si produce. Più il deuterio per mettere in salvo la flotta e per i raid.
function reserved(i) {
  const pr = production(sim(i)), sum = [0, 0, 0], out = [0, 0, 0];
  for (const x of planFor(i, 20).filter(x => x.cost && (x.start || 0) <= 4).sort((a, b) => (a.start || 0) - (b.start || 0))) for (const k of [0, 1, 2]) { sum[k] += x.cost[k] || 0; if (x.cost[k]) out[k] = Math.max(out[k], sum[k] - pr[k] * (x.start || 0)); }
  out[2] += escape(i) + (i === mainFleet() && does('raid') ? raidFuel() : 0); return out;
}
const tiny = v => { let e = 0, m = Math.max(0, v); while (m > 99) { m /= 10; e++; } return String(Math.ceil(m)).padStart(2, '0') + e; }; // due cifre e gli zeri: tre risorse stanno in un numero solo
const paidBids = (now = Date.now()) => (st.bids || []).filter(x => now - x.at < 24 * H).reduce((a, x) => a + x.v, 0), bidDay = () => st.planets.reduce((a, _, i) => a + HOUR(production(sim(i))), 0) * 2.4 + idle(sim(home())) * .3; // un decimo di quello che l'impero produce in un giorno, più un decimo del deuterio oltre metà deposito (vale 3): fermo non rende niente, e si paga con ciò che abbonda
// Il gioco non dice il secondo in cui l'asta chiude, solo "circa 5m": quel minuto lo si impara dalle aste già viste (H = minuti tra "circa 5m" e l'ultima volta che era aperta).
// Prima si guarda e basta: offrire tardi evita i rilanci, e arrivare dopo la chiusura non costa niente.
const lastCall = a => { const H = [...(a?.H || [])].sort((x, y) => x - y); return a?.five ? a.five + (!a.sharp ? 1 : H.length < 3 ? 2 : Math.min(8, Math.max(1, H[Math.floor(H.length / 4)] - .5))) * MINUTE : Infinity; };
function auctionSeen(y, now) {
  const a = st.auc ||= { H: [] }; if (y.next) { if (a.five && a.sharp && a.live && now - a.live <= 3 * MINUTE) a.H = [...a.H, +((a.live - a.five) / MINUTE).toFixed(1)].slice(-12); a.five = a.live = a.far = 0; return; }
  if (!y.left) return; if (y.left > 5) { a.far = now; a.five = 0; } else if (!a.five || now - a.five > 20 * MINUTE) { a.five = now; a.sharp = now - (a.far || 0) <= 3 * MINUTE; } a.live = now;
}
function merchantOrder() {
  const now = Date.now(), P = st.planets.map((p, i) => ({ pid: +p.pid, w: production(sim(i)) })), top = k => P.reduce((a, b) => b.w[k] > a.w[k] ? b : a), job = q => st.jobs.filter(j => j.q === q && j.end > now).sort((a, b) => b.end - a.end)[0], b = job('b'), r = job('r'), y = job('s'), F = st.planets.filter(p => p.fields?.max > 0).sort((a, c) => (a.fields.max - a.fields.used) - (c.fields.max - c.fields.used))[0], L = st.planets.find(p => p.moon), m = [0, 1, 2].map(top);
  const what = (st.merDay === new Date(now).toDateString() ? 0 : 1) + (threats().some(assault) ? 0 : 2) + 4 + (now < lastCall(st.auc) - 5000 && !st.mer?.bid ? 8 : 0);
  return [what, P.reduce((a, x) => a + HOUR(x.w), 0), Math.min(m[0].w[0], m[1].w[1] * 1.5, m[2].w[2] * 3), ...m.map(x => x.pid), b ? st.planets[b.pi].pid : 0, b ? (b.end - now) / MINUTE : 0, r ? st.planets[home()].pid : 0, r ? (r.end - now) / MINUTE : 0, y ? st.planets[y.pi].pid : 0, y ? (y.end - now) / MINUTE : 0, F?.pid || 0, L?.moon.id || 0, slotsMax > 1 && slotsFree <= 1 ? 1 : 0, ...[0, 1].flatMap(k => { const p = st.planets.filter(x => x.lfEnd?.[k] > now).sort((a, c) => c.lfEnd[k] - a.lfEnd[k])[0]; return p ? [+p.pid, (p.lfEnd[k] - now) / MINUTE] : [0, 0]; }), Math.min(999, Math.max(1, bestMine(sim(home())).payback)), m[0].w[0], m[1].w[1] * 1.5, m[2].w[2] * 3, Math.max(0, bidDay() - paidBids(now)), ...st.planets.slice(0, 8).flatMap((p, i) => unread(i).length || threats().some(t => t.to === p.coord) ? [] : [+p.pid, reserved(i).map(tiny).join('')])];
}
const volleys = new Map();
// Il pianeta con la base missilistica a tiro e quanti missili servono per un rapporto fresco.
function volleyAt(r) {
  const c = coord(r.at), k = [r.id, Math.floor(Date.now() / 600000), ...st.planets.map(p => `${p.l.silo || 0}.${p.l.ipm || 0}`), JSON.stringify(st.tech)].join(); if (volleys.has(k)) return volleys.get(k); let out = null;
  for (const [i, p] of st.planets.entries()) { const a = coord(p.coord); if (!((p.l.silo || 0) >= 4 || p.l.ipm > 0) || a[0] !== c[0] || ring(a[1], c[1], st.server || {}) > ipmRange(st.tech.impulse)) continue; const v = volley(seat(mainFleet()), r, st.server || {}, Math.max(p.l.ipm || 0, Math.floor((p.l.silo * 10 - (p.l.abm || 0)) / 2))); if (v && (!out || (p.l.ipm || 0) > out.have)) out = { ...v, i, have: p.l.ipm || 0 }; }
  if (volleys.size > 60) volleys.clear(); volleys.set(k, out); return out;
}
const missileArgs = (r, v) => [...coord(r.at), 1, v.n, TID[v.prio]];
function landing(L) { return L.fleets.filter(f => f.at > Date.now() && ((f.back && f.from === L.at) || (!f.back && f.m === 4 && f.to === L.at))).sort((a, b) => a.at - b.at); }
// Pianeti con oggetti: nessuna difesa, un oggetto al giorno. Cinque tentativi al giorno, due insieme, con la nave più economica; un pianeta non si ripete nello stesso giorno.
const HUNTS = 5, hunting = (now = Date.now()) => does('rew') && (eventOn('item', now) || now - (st.odd?.at || 0) < 24 * H);
function huntStep() {
  const now = Date.now(), i = home(), p = st.planets[i], day = new Date(now).toDateString(); if (!hunting(now) || held('hunt')) return null; const o = st.odd ||= {}; if (o.day !== day) Object.assign(o, { day, tried: [], from: 0, L: [] });
  const air = (st.events || []).filter(x => !x.foe && !x.back && x.m === 1 && /:17$/.test(x.to || '') && x.at > now).length, id = ['lightFighter', 'smallCargo', 'heavyFighter', 'largeCargo', 'cruiser'].find(k => seat(i).p.l[k] > 0); if (o.tried.length >= HUNTS) return null;
  if (!id || air >= 2 || slotsFree < Math.max(3, haven() + 1)) return null; const c = coord(p.coord), N = st.server?.systems || 499, x = o.L.find(x => !o.tried.includes(x));
  if (x) { const [g, y] = x.split(':'), f = flight(seat(i), { [id]: 1 }, distance(c, coord(x), st.server || {}), 100, true, st.server || {}); o.tried.push(x); hold('hunt', 3); if (!f || f.fuel > p.res[2] * .1) return null; const q = `&cp=${int(p.pid)}&galaxy=${g}&system=${y}&position=17&type=1&mission=1&am${GID[id]}=1`; tour.why = 0; tour.here = ''; tour.pend = { fly: true, q, t: `Pianeta con oggetti ${x}`, k: 'hunt', pid: p.pid }; return { fly: q }; }
  if (o.from >= 60) return null; const y0 = (c[1] - 1 + [-6, 6, -18, 18, -30][Math.floor(o.from / 12)] + N) % N + 1; hold('hunt', 2); return special('hunt', p.pid, [c[0], y0, 12, N], { t: 'Pianeti con oggetti' }); // sessanta sistemi attorno a casa, dodici alla volta
}
function orders() {
  const now = Date.now(), o = st.order; if (o) { st.order = null; if (now - o.at < 10 * MINUTE) return special(o.k, o.cp, o.k === 'mer' ? merchantOrder() : o.args, o.pend); }
  if (!autoOn()) return null;
  // flotta sulla luna con l'attacco a pochi minuti: il portale la toglie all'istante, senza carburante
  if (does('save') && !held('gate')) for (const F of threats().filter(x => assault(x) && x.at - now < 5 * MINUTE)) { const p = st.planets.find(p => p.coord === F.to && p.moon?.l?.jumpGate > 0 && fleetWorth(p.moon.l) > 0), q = p && lunas('jumpGate').find(x => x !== p && !threats().some(t => assault(t) && t.to === x.coord)); if (q) { hold('gate', 5); return special('gate', p.moon.id, [q.moon.id], { t: `Salto della flotta verso la luna di ${q.name}`, from: p.pid, to: q.pid }); } }
  if (does('look')) for (const f of (st.foes || []).filter(x => [1, 2, 9].includes(x.m) && !x.gone && x.from && x.at > now - 6 * H)) { const p = scanner(f.from), k = `look${f.from}`; if (p && !held(k)) { hold(k, 30); return special('look', p.moon.id, coord(f.from), { t: `Falange su ${f.from}`, at: f.from }); } }
  if (does('acs')) for (const o of st.ops || []) if (o.group && !o.asked && !o.back && o.hit > now + 10 * MINUTE) { o.asked = 1; const who = allies(st.scan, o.to, st.server || {}, 4); if (who.length) return special('union', cpOf(o.from), [...coord(o.to), ...who.map(x => x.id)], { t: `Gruppo per ${o.to}` }); }
  if (tour.quick || threats().some(assault) || st.planets.some((_, i) => exposed(i))) return null;
  if (does('acs') && st.scan?.me?.al && fleetWorth(st.planets[mainFleet()].l) && !held('groups')) { hold('groups', 15); return special('groups', st.planets[home()].pid, [0], { t: 'Gruppi', auto: 1 }); }
  if (does('ipm')) for (const r of (st.reports || []).filter(r => now - r.time < 30 * MINUTE && (r.idle ? does('raid') : does('pvp') && activeAt(r.at)))) {
    const v = !held('ipm' + r.at) && volleyAt(r); if (!v) continue; const p = st.planets[v.i];
    if (v.have >= v.n) { hold('ipm' + r.at, 60); return special('ipm', p.pid, missileArgs(r, v), { t: `${v.n} missili su ${r.at}`, rid: r.id, pid: p.pid, n: v.n }); }
    const n = v.n - v.have, key = 'ipm' + p.pid; if (busyOn(v.i).s > 0 || held(key) || cost('ipm', 1).some((x, k) => x * n > p.res[k])) continue;
    if (tour.here !== p.pid + 'defenses') { if (tour.seen[key]) continue; tour.seen[key] = 1; tour.here = p.pid + 'defenses'; return { go: 'defenses', cp: +p.pid }; }
    hold(key, 60); tour.pend = { id: 'ipm', n, pid: p.pid, name: p.name, dur: 0 }; tour.here = ''; return { t: 503, n, l: 0 };
  }
  if (st.prize && does('rew') && !held('gift')) { hold('gift', 60); return special('gift', st.planets[home()].pid, [0], { t: 'Ricompense' }); }
  if (does('rew') && !held('dir')) { hold('dir', 60); return special('dir', st.planets[home()].pid, [0], { t: 'Direttive' }); }
  if (does('rew') && st.planets[home()].l.scanner > 0 && (st.orionV !== VERSION || !held('orion'))) { st.orionV = VERSION; hold('orion', 60); // una versione nuova lo riprova subito
    const i = home(); return special('orion', st.planets[i].pid, [st.planets[i].res[2] > capacity(st.planets[i].l.dStore) / 2 ? 1 : 0, (st.orion?.scanLv || 1) < st.planets[i].l.scanner ? 2 : now - (st.orion?.scanAt || 0) > 12 * H ? 1 : 0], { t: 'Scanner di anomalie' }); }
  if (does('rew') && (!held('news') || !st.cardsV)) { if (st.cardsV !== st.game) { st.cards = {}; st.cardsV = st.game; } const L = CARDS.filter(id => !(id in st.cards)).slice(0, 5); hold('news', L.length ? 60 : 720); return special('news', st.planets[home()].pid, [0, ...L], { t: 'Novità del gioco', ids: L }); } // finché mancano schede si passa ogni ora, poi due volte al giorno
  const e = huntStep(); if (e) return e;
  if (does('mer') && !held('mer')) { hold('mer', 30); return special('mer', st.planets[home()].pid, merchantOrder(), { t: 'Mercante' }); }
  return null;
}
function ordered(x, done) { // esito di un ordine
  const now = Date.now(), y = tour.res || {}, no = !done ? 'nessuna risposta dal gioco' : y.no || ''; tour.res = null; volleys.clear();
  if (x.sp === 'mer') {
    if (y.paid > 0) st.bids = [...(st.bids || []).filter(b => now - b.at < 24 * H), { at: now, v: y.paid }];
    if (!no) auctionSeen(y, now); const was = st.mer?.bid || 0, n = (st.mer?.n || 0) + 1, go = n < 25 && ((y.good && y.left && !y.out) || (no && was)) ? now + (y.left > 12 ? y.left - 9 : y.left > 5 ? 2 : 1) * MINUTE : 0; // asta interessante: si torna per il finale, poi ogni minuto, per rilanciare se ci superano
    if (y.done || (y.imp && !eventOn('imp', now))) st.merDay = new Date(now).toDateString(); const L = [y.poor && !st.mer?.poor && `asta in attesa, l'offerta minima è ${num(y.poor)} e le risorse libere non bastano: le altre servono all'impero`, y.imp && `contenitore preso${y.item ? ` (${y.item})` : ''}`, y.bid && `offerta di ${num(y.bid)} all'asta, tetto ${num(y.top || 0)}`, was && y.next && (y.won ? `asta vinta con ${num(was)}` : `asta persa, offerti ${num(was)}`), y.used?.length && `usato ${y.used.join(', ')}`].filter(Boolean);
    st.mer = { at: now, price: y.price || st.mer?.price, dear: !!y.price && !y.imp && !y.done, no, next: y.next || 0, left: y.left || 0, good: y.good || 0, top: y.top || 0, poor: y.poor || 0, bid: y.next ? 0 : y.mine || (no ? was : 0), go, n: go ? n : 0, last: was && y.next ? { at: now, bid: was, won: y.won || 0 } : st.mer?.last }; hold('mer', was && y.won ? 2 : go ? 30 : y.imp && eventOn('imp', now) ? 5 : y.next ? Math.min(360, Math.max(30, Math.ceil(y.next / 60) + 25)) : y.left ? y.left + 45 : 120);
    if (L.length || no) pilotNote(`Mercante: ${L.join(', ') || `non riuscito, ${no}`}.`); if (L.length) { tour.made++; for (const p of st.planets) tour.seen[p.pid + 'overview'] = 0; }
  } else if (x.sp === 'hunt') {
    const o = st.odd ||= {}; o.from = (o.from || 0) + 12; o.L = [...(o.L || []), ...(y.odd || []).filter(x => x[2]).map(x => `${x[0]}:${x[1]}:17`)]; o.names = [...new Set([...(o.names || []), ...(y.odd || []).map(x => x[3])])].filter(Boolean).slice(-5); if (y.odd?.length) { o.at = now; hold('hunt', 0); } else if (no) hold('hunt', 60); if (y.odd?.length) pilotNote(`Pianeti con oggetti trovati: ${y.odd.length}.`);
  } else if (x.sp === 'news') {
    const N = st.news ||= { menu: [], say: '' }, add = (y.menu || []).filter(x => !N.menu.some(z => z[0] === x[0])), said = !!y.say && y.say !== N.say; N.at = now; N.no = no; if (y.menu) N.menu = y.menu; if (y.say !== undefined) N.say = y.say; if (add.length || said) N.new = now; for (const id of x.ids || []) if (done && y.cards) (st.cards ||= {})[id] = y.cards.find(c => c[0] === id)?.[1] || ''; if (y.pals) { st.pals = y.pals; befriend(); } if (y.scan) st.scanCard = y.scan; if (y.goals) st.season = { at: now, ...y.goals, plasma: (st.planets[home()].l.plasmaCannon || 0) + 1 };
    if (add.length) pilotNote(`Novità nel menu del gioco: ${add.map(x => x[1]).join(', ')}. Ne ho raccolto la pagina: mandamela da Auto, "Pagine raccolte".`); if (said) pilotNote(`Avviso del gioco: ${y.say.slice(0, 160)}`);
  } else if (x.sp === 'gift') { // il Tritium arriva una volta al giorno: si ripassa ogni quattro ore
    st.gift = { at: now, no, got: y.got?.length ? y.got : st.gift?.got || [], gotAt: y.got?.length ? now : st.gift?.gotAt || 0, tiers: y.tiers || [], tasks: y.tasks || st.gift?.tasks || [], jobs: y.jobs || st.gift?.jobs || [], own: st.gift?.own || {}, trit: y.trit ?? st.gift?.trit, seen: y.seen || st.gift?.seen || [] }; hold('gift', y.got?.length ? 20 : errands().length ? 45 : 240);
    if (y.got?.length) { tour.made++; hold('mer', 2); } if (y.got?.length || (no && !held('giftNo'))) { if (no) hold('giftNo', 1440); pilotNote(`Ricompense: ${[y.got?.length && `preso ${y.got.join(', ')}`, no && `non riuscito, ${no}`].filter(Boolean).join('; ')}.`); }
  } else if (x.sp === 'dir') { // le quantità chieste contano da adesso: navi già possedute non bastano se il compito è ancora aperto
    hold('dir', no ? 120 : 360); if (y.dir && (y.whole || y.dir.length)) { const was = st.dir || {}, old = Object.fromEntries((was.L || []).map(z => [z.id, z])), l = { ...st.planets[home()].l, ...st.tech };
      st.dir = { at: now, no, L: y.dir.map(z => ({ ...z, g: old[z.id] && old[z.id].a.join() === z.a.join() ? old[z.id].g : z.a.map(aim).filter(Boolean).map(g => I[g.id].q === 's' && (l[g.id] || 0) >= g.n ? { ...g, n: (l[g.id] || 0) + g.n } : g) })), seen: Object.fromEntries(y.dir.map(z => [z.id, was.seen?.[z.id] || now])) }; if (!was.L || was.L.length !== y.dir.length) pilotNote(`Direttive: ${y.dir.length ? `${y.dir.length} compiti ancora da completare` : 'tutte completate'}.`); } else st.dir = { ...(st.dir || {}), no, at: now };
  } else if (x.sp === 'orion') {
    const { pages, ...r } = y, was = st.orion || {}; st.orion = { ...was, ...r, no, at: now, v: VERSION, scanAt: y.scanned ? now : was.scanAt || 0, scanLv: y.scanned ? y.level : was.scanLv || 1, pages: pages?.length && !(was.sent === st.game && !y.scanned && !y.open) ? pages.map(t => t.replace(/\d+:\d+:\d+/g, 'x:x:x')) : was.pages }; hold('orion', no ? 60 : 180);
    const say = [y.won && `${y.won === 1 ? 'premio ritirato' : `${y.won} premi ritirati`}`, y.lit && 'il deuterio che avanza diventa litio', y.scanned && `scansione fatta, ${y.found || 0} missioni trovate`].filter(Boolean); if (say.length || (no && !held('orionNo'))) { if (no) hold('orionNo', 1440); pilotNote(`Scanner di anomalie: ${say.join(', ') || `non riuscito, ${no}`}.`); } if (y.won) tour.made++;
  } else if (x.sp === 'disc') {
    const s = y.sent || []; st.disc = { at: now, n: (st.disc?.n || 0) + s.length, count: y.count || st.disc?.count || '', no: no || y.why || '' };
    if (s.length) { tour.made++; st.discAt ||= now; st.discBad = 0; pilotNote(`${x.t}: ${s.length} ${s.length === 1 ? 'missione partita' : 'missioni partite'}.`); } else { st.discBad = (st.discBad || 0) + 1; if (!no) (st.discNo ||= {})[x.key] = now + 24 * H; if (st.discBad >= 3) { hold('disc', 360); st.discBad = 0; pilotNote(`Scoperte ferme: ${no || y.why || 'nessuna posizione libera'}. Riprovo tra sei ore.`); } }
  } else if (x.sp === 'life') {
    const p = st.planets.find(p => p.pid === x.pid); if (y.can) st.raceAt = now; if (y.can) st.races = [...new Set([...(st.races || []), ...y.can, ...(p && lfOf(p) ? [lfOf(p)] : [])])];
    if (y.race && p && !no) { tour.made++; (p.lfOld ||= {})[lfOf(p)] = p.lf; p.lf = []; p.slot = 0; for (const k of ['lf6', 'lf7', 'lfr', 'slot']) delete st.pilotSkip?.[k + p.pid]; pilotNote(`${x.t}: ${LFR[y.race]}.`); }
    else if (no) pilotNote(`${x.t}: non riuscita, ${no}.`); // altrimenti la specie voluta non è ancora scoperta: si riprova più tardi
  } else if (x.sp === 'tech') {
    const p = st.planets.find(p => p.pid === x.pid); if (!no && p) { tour.made++; p.slot = 0; p.lf = (p.lf || []).filter(z => z.t % 1000 < 200); for (const k of ['lf7', 'slot']) delete st.pilotSkip?.[k + p.pid]; } pilotNote(`${x.t}: ${no ? `non riuscita, ${no}` : `${y.name || 'scelta fatta'}${y.art ? `, ${num(y.art)} manufatti` : ''}`}.`);
  } else if (x.sp === 'arena') { arenaDone(x, y, no, now);
  } else if (x.sp === 'groups') { st.groups = { at: now, l: y.groups || [], no }; if (!x.auto || no || st.groups.l.length) pilotNote(no ? `Gruppi: ${no}.` : `Gruppi a cui puoi unirti: ${st.groups.l.length}.`);
  } else if (x.sp === 'look') {
    if (!no) st.look = { at: x.at, t: now, fleets: y.fleets || [] }; const f = !no && landing(st.look)[0]; pilotNote(no ? `${x.t}: ${no}.` : f ? `${x.t}: una flotta atterra alle ${clock(f.at)}. In Attacco trovi quando partire.` : `${x.t}: nessuna flotta in rientro.`);
  } else {
    if (!no) { tour.made++;
      if (x.sp === 'ipm') { st.reports = (st.reports || []).filter(r => r.id !== x.rid); const p = st.planets.find(p => p.pid === x.pid); if (p) p.l.ipm = Math.max(0, (p.l.ipm || 0) - x.n); } // il rapporto non vale più: si rispia prima di attaccare
      if (x.sp === 'gate') { const a = st.planets.find(p => p.pid === x.from)?.moon?.l, b = st.planets.find(p => p.pid === x.to)?.moon; if (a && b) for (const id of Object.keys(GID)) if (!FIXED.includes(id) && a[id]) { (b.l ||= {})[id] = (b.l[id] || 0) + a[id]; a[id] = 0; } }
    }
    pilotNote(`${x.t}: ${no ? `non riuscito, ${no}` : x.sp === 'ipm' ? 'lanciati. Prima di attaccare rispio' : x.sp === 'union' ? `gruppo creato con ${y.who?.join(', ') || 'gli invitati'}` : 'fatto'}.`);
  }
  best = null;
}
const orderBtn = (text, k, cp, args, pend, warn = '') => !st.auto || !canRaid() || !cp ? '' : `<button data-do="order" data-o="${esc(JSON.stringify({ k, cp: +cp, args, pend }))}" data-w="${esc(warn)}">${text}</button>`;
function lookCard() {
  const L = st.look; if (!L || Date.now() - L.t > 12 * H) return ''; const F = landing(L), m = mainFleet(), s = seat(m), w = Object.fromEntries(Object.entries(flyable(s)).filter(([id]) => !['probe', 'recycler', 'colony'].includes(id))), f = total(w) ? flight(s, w, distance(coord(s.p.coord), coord(L.at), st.server || {}), 100, true, st.server || {}) : null;
  return `<h2>Falange su ${esc(L.at)}</h2><section class="card">${F.length ? F.slice(0, 5).map(x => { const go = f && x.at + 4000 - f.sec * 1000; return `<div class="row"><div><b>Atterra alle ${clock(x.at)}</b><div class="mut">${num(x.n)} navi. ${!go ? 'Non hai una flotta da mandare.' : go > Date.now() ? `Per colpirla 4 secondi dopo, parti alle <b>${clock(go)}</b> da ${esc(s.p.name)} al 100%.` : 'Troppo tardi: la tua flotta arriverebbe dopo.'}</div></div></div>`; }).join('') : '<p>Nessuna flotta in rientro.</p>'}<p class="mut">Letta ${when(L.t)}. Prima spia: difese e altre flotte contano. Se richiama, l'orario cambia.</p></section>`;
}
// ---- quello che insegna ogni battaglia vera ----
// Ogni rapporto si rifà nel simulatore con i numeri veri: così si vede se ha sbagliato la spia (il bersaglio è cambiato), il calcolo delle perdite o il bottino.
const plus = (a, b) => { const o = { ...a }; for (const [k, n] of Object.entries(b || {})) o[k] = (o[k] || 0) + n; return o; };
const palsTo = (at, m) => (st.pals || []).filter(x => x.m === m && x.to === at && x.at > Date.now()).reduce((a, x) => plus(a, shipsOf(x)), {});
const recorded = (to, t) => (st.fights || []).some(f => f.at === to && Math.abs(f.t - t) < 3 * MINUTE);
const unlearnt = now => [...(st.hits || []), ...(st.foes || []).filter(f => [1, 2, 9].includes(f.m) && !f.gone)].some(h => h.at < now - 20000 && now - h.at < 3 * H && !recorded(h.to, h.at));
function learn(L, now) {
  for (const x of st.fights || []) if (wild(x)) x.why = WILD; // letti prima della 146, quando sembravano attacchi a un pianeta
  for (const f of [...L].sort((a, b) => a.time - b.time)) {
    const seen = (st.fights || []).find(x => x.id === f.id); if (seen && !seen.film) seen.film = filmOf(f); // battaglia letta da una versione che non teneva i round
    if (seen || now - f.time > 30 * 24 * H) continue;
    const side = f.A.mine ? f.A : f.D, m = x => ({ units: known(x.had), w: x.w, s: x.s, a: x.a, b: x.mine ? st.perks : (st.reports || []).find(r => r.at === f.at && r.perks)?.perks }), lostOf = x => msu(worth(x.lost)), both = total(known(f.A.had)) && total(known(f.D.had)), b = both ? simulate(m(f.A), m(f.D), 6) : null;
    const e = { id: f.id, at: f.at, t: f.time, me: f.A.mine ? 'A' : 'D', who: (f.A.mine ? f.D : f.A).who[1], win: f.A.mine ? f.win : -f.win, loot: Math.round(msu(f.loot)), got: now, bare: !armed(f.D.had), res: f.loot, lost: Math.round(lostOf(side)), gone: known(side.lost), sim: b ? Math.round(msu(worth(f.A.mine ? b.lostA : b.lostD))) : 0, deb: f.deb[0] + f.deb[1] };
    if (f.luna?.percentage > 0 && f.luna.percentage < 20 && e.deb) st.moonPer = e.deb / f.luna.percentage; // quanti detriti valgono l'1% in questo universo
    if (wild(f)) e.why = WILD;
    else if (f.A.mine) {
      if (f.win < 1) (st.scars ||= {})[f.at] = { n: (st.scars[f.at]?.n || 0) + 1, t: f.time }; else if (!e.bare) delete st.scars?.[f.at]; // chi ci ha battuto si ricorda finché non lo battiamo
      const r = (st.reports || []).find(r => r.at === f.at && !!r.moon === f.moon && r.time <= f.time && f.time - r.time < 3 * H), was = r && foeW(r), had = msu(worth(f.D.had)), hope = r && f.win > 0 ? msu(tryFleet(seat(home()), r, f.A.had, { ...st.server, learn: null }, 3).take) : 0;
      if (hope > 1000) e.hope = Math.round(hope);
      e.why = f.win < 1 ? (r && noTech(r) ? 'il rapporto non mostrava le sue ricerche: da ora senza vederle non si parte' : r && had > was * 1.1 + 2000 ? 'dopo la spiata aveva aggiunto navi o difese' : e.lost > e.sim * 1.3 ? 'le perdite hanno superato il calcolo' : 'scontro troppo equilibrato') : e.hope && e.loot < e.hope * .7 ? 'aveva già speso o spostato le risorse' : e.lost > e.sim * 1.3 + 2000 ? 'vinta, ma con più perdite del previsto' : 'come previsto';
      const poor = f.win < 1 || (e.hope && e.loot < e.hope * .5); if (poor && (f.win < 1 || (st.fights || []).find(x => x.at === f.at && x.me === 'A')?.poor)) { hold(`f.Attacca ${f.at}`, 4320); e.skip = 1; } if (poor) e.poor = 1; // chi ha vinto, o due volte non rende, si lascia stare tre giorni
    } else {
      const k = st.known?.[f.A.who[0]]; if (k) { k.tech = { weapon: f.A.w, shield: f.A.s, armour: f.A.a }; k.cls = 'none'; k.s = known(f.A.had); k.ts = f.time; }
      const ships = Object.keys(f.D.lost).filter(id => flies(id) && id !== 'probe').length, meant = (st.trapped || []).some(t => Math.abs(t - f.time) < 2 * MINUTE);
      e.why = f.win < 0 ? 'respinto' : ships && !meant ? 'ha trovato navi a terra: da ora la flotta parte subito, senza aspettare' : ships ? 'imboscata andata male' : e.loot > 1000 ? 'nessuna nave persa, ma ha preso risorse' : 'non ha trovato niente';
      if (ships && !meant && f.win >= 0 && now - f.time < 14 * 24 * H) st.caught = Math.max(st.caught || 0, f.time);
    }
    e.film = filmOf(f); st.fights = [e, ...(st.fights || [])].sort((a, b) => b.t - a.t).slice(0, 60); for (const x of st.fights) x.bare ??= x.film ? !armed(x.film.d) : undefined; for (const bare of [true, false]) for (const x of st.fights.filter(x => !!x.bare === bare).slice(bare ? 6 : 14)) delete x.film; // le battaglie vere si conservano più a lungo delle raccolte
    note(f.A.mine ? 'f' : 'x', `${e.bare && e.me === 'A' ? 'Raccolta' : 'Battaglia'} su ${f.at}: ${e.win > 0 ? 'vinta' : e.win < 0 ? 'persa' : 'pari'}, ${e.why}. ${f.A.mine ? 'Bottino' : 'Rubato'} ${num(e.loot)}, perdite ${e.lost ? lossWords(e) : 'nessuna'}`, f.time, 0);
  }
  // Correzioni con prudenza: tre battaglie "normali" di partenza e limiti stretti, così un caso strano non cambia tutto.
  const A = st.fights.filter(x => x.me === 'A' && !wild(x) && now - x.t < 30 * 24 * H).slice(0, 20), sum = (l, k) => l.reduce((a, x) => a + x[k], 0), P = A.filter(x => x.sim + x.lost > 2000), Q = A.filter(x => x.hope), mix = (n, r) => (n * r + 3) / (n + 3), cap = (x, a, z) => Math.min(z, Math.max(a, x));
  st.learn = { ...(st.learn?.exp ? { exp: st.learn.exp } : {}), gap: armsGap(now), loss: P.length ? cap(mix(P.length, sum(P, 'lost') / Math.max(1, sum(P, 'sim'))), .85, 2) : 1, loot: Q.length ? cap(mix(Q.length, Math.min(1, sum(Q, 'loot') / sum(Q, 'hope'))), .5, 1) : 1, fear: (st.fights || []).filter(x => x.me === 'A' && !wild(x) && x.win < 1 && now - x.t < 7 * 24 * H).length }; // ogni sconfitta alza il margine per una settimana
  if (st.server) st.server.learn = st.learn; memo.clear(); thought.clear(); best = null;
}
// Nomi al plurale: il gioco li dà solo al singolare.
const unitWord = (id, n) => { const x = unitName(id); return n === 1 ? x : ({ probe: 'Sonde spia', lightFighter: 'Caccia leggeri', heavyFighter: 'Caccia pesanti', smallCargo: 'Cargo leggeri', largeCargo: 'Cargo pesanti', recycler: 'Riciclatrici', colony: 'Colonizzatrici', cruiser: 'Incrociatori', battleship: 'Navi da battaglia', battlecruiser: 'Incrociatori da battaglia', bomber: 'Bombardieri', destroyer: 'Corazzate', deathstar: 'Morti Nere', sat: 'Satelliti solari', lightLaser: 'Laser leggeri', heavyLaser: 'Laser pesanti', gauss: 'Cannoni Gauss', ionCannon: 'Cannoni ionici', plasmaCannon: 'Cannoni al plasma' })[id] || x; };
const shipWords = o => Object.entries(o || {}).filter(x => x[1] >= .5).map(([id, n]) => `${num(Math.round(n))} ${unitWord(id, Math.round(n))}`).join(', ');
// Navi e difese perse in una battaglia, una per una: le nostre, oppure con foe quelle dell'altro. Le battaglie vecchie tengono solo il valore.
const goneOf = (x, foe) => { const l = (x.me === 'A') !== !!foe ? x.film?.la : x.film?.ld; return known((!foe && x.gone) || l || {}); };
const lossWords = x => { const g = goneOf(x); return total(g) ? `${shipWords(g)} (valore ${num(x.lost)})` : `valore ${num(x.lost)}, elenco non più disponibile`; };
const lossLine = x => `Perdite nostre: ${x.lost ? `<b>${lossWords(x)}</b>` : 'nessuna'}.${total(goneOf(x, true)) ? ` Perdite loro: ${shipWords(goneOf(x, true))}.` : ''}`;
// Tutta la flotta, a terra e in volo, e le difese di ogni pianeta con quelle della sua luna.
const isShip = id => I[id]?.q === 's' && !I[id].d && !['sat', 'crawler'].includes(id);
function forces() {
  const s = {}, up = {}; for (const id of Object.keys(I).filter(isShip)) { const w = whereShips(id); if (w.all >= 1) { s[id] = Math.round(w.all); up[id] = Math.max(0, Math.round(w.all - ground0(id))); } }
  return { s, up, d: st.planets.map(p => { const o = {}; for (const l of [p.l, p.moon?.l]) for (const [id, n] of Object.entries(l || {})) if (I[id]?.q === 's' && I[id].d && n > 0) o[id] = (o[id] || 0) + n; return [p.name, o]; }) };
}
const ground0 = id => st.planets.reduce((a, p, i) => a + Math.min(p.l[id] || 0, ground(i, p.l, !onMoon(i))[id] || 0) + (p.moon?.l?.[id] || 0), 0);
const shifted = (now, old) => { const a = {}, b = {}; for (const k of new Set([...Object.keys(now), ...Object.keys(old)])) { const d = (now[k] || 0) - (old[k] || 0); if (d > 0) a[k] = d; if (d < 0) b[k] = -d; } return [total(a) ? `in più ${shipWords(a)}` : '', total(b) ? `in meno ${shipWords(b)}` : ''].filter(Boolean).join('; '); };
const allDef = F => F.d.reduce((a, x) => plus(a, x[1]), {}), rich = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] * msu(cost(b[0], 1)) - a[1] * msu(cost(a[0], 1))));
function forceCard() {
  const F = forces(), D = allDef(F), row = (a, b, c = '') => `<div class="row"><div>${a}${c ? `<div class="mut">${c}</div>` : ''}</div><b>${b}</b></div>`;
  return `<h2>La tua flotta</h2><section class="card">${total(F.s) ? Object.entries(rich(F.s)).map(([id, n]) => row(esc(unitWord(id, n)), num(n), F.up[id] ? `${num(n - F.up[id])} a terra, ${num(F.up[id])} in volo` : 'tutte a terra')).join('') + `<p><b>${num(total(F.s))} navi</b>, valore ${num(msu(worth(F.s)))} risorse.</p>` : '<p>Nessuna nave letta.</p>'}</section>
  <h2>Le difese</h2><section class="card">${F.d.map(([n, o]) => row(`<b>${esc(n)}</b>`, num(total(o)), total(o) ? shipWords(rich(o)) : 'nessuna difesa')).join('')}<p><b>${num(total(D))} difese</b> in tutto, valore ${num(msu(worth(D)))} risorse.</p></section>`;
}
// Satelliti, sonde e crawler non combattono: chi ha solo quelli non ha difeso niente.
const armed = o => Object.entries(known(o)).some(([k, n]) => n > 0 && !['sat', 'probe', 'crawler'].includes(k));
const bareOf = x => x.bare ?? (x.film ? !armed(x.film.d) : false);
// ---- Battaglie in 3D (World.fight): i dati sono quelli del rapporto, qui diventano una scena ----
// L'arma vera del nemico: forza dei colpi diviso numero di colpi del primo round, contro il valore base delle sue navi. Solo dove ogni unità spara una volta: il fuoco rapido falserebbe la media.
const ONCE = ['lightFighter', 'rocket', 'lightLaser', 'heavyLaser', 'gauss', 'plasmaCannon', 'smallDome', 'largeDome'];
function realArms(x) {
  const u = Object.entries((x.me === 'A' ? x.film?.d : x.film?.a) || {}).filter(z => z[1] > 0), s = x.film?.steps?.[0], [hits, force] = s ? (x.me === 'A' ? [s[3], s[5]] : [s[2], s[4]]) : [], n = u.reduce((a, z) => a + z[1], 0);
  if (!(hits > 0 && force > 0) || !u.length || Math.abs(hits - n) > n * .02 || u.some(z => !ONCE.includes(z[0]))) return null;
  return Math.round((force / hits / (u.reduce((a, [id, k]) => a + k * U[id][2], 0) / n) - 1) * 100) / 10;
}
const seenArms = x => { if (x.film?.mil) return x.film.mil[x.me === 'A' ? 1 : 0][0]; const r = (st.reports || []).find(r => r.at === x.at && !noTech(r) && Math.abs(r.time - x.t) < 3 * H); return r ? military(r.tech || {}, r.cls).w : undefined; };
function armsGap(now) { // quanti livelli i nemici avevano in più di quelli letti, nell'ultimo mese
  return Math.min(4, (st.fights || []).filter(x => x.me === 'A' && x.film && !x.bare && !wild(x) && now - x.t < 30 * 24 * H).reduce((a, x) => { const v = realArms(x), s = seenArms(x); return Math.max(a, v !== null && s !== undefined ? Math.ceil(v - s - .2) : 0, x.lost > x.sim * 1.5 + 50000 && v === null ? 2 : 0); }, 0));
}
const filmOf = f => ({ at: f.at, t: f.time, me: f.A.mine ? 'A' : 'D', a: known(f.A.had), d: known(f.D.had), who: [f.A.who[1] || '', f.D.who[1] || ''], steps: f.steps || [], win: f.win, loot: f.loot, deb: f.deb, la: f.A.lost, ld: f.D.lost, luna: f.luna?.percentage || 0, mil: [f.A, f.D].map(x => [x.w, x.s, x.a]) });
// Battaglia non ancora combattuta: la rifà il simulatore del coach, un round alla volta.
function filmSim(at, A, D, { t = Date.now(), who = ['Tu', ''], me = 'A', res = [0, 0, 0], pct = 50 } = {}) {
  const steps = [], b = total(A.units) && total(D.units) ? battle(A, D, steps) : { a: A.units, d: {}, win: 1, lose: 0 }, gone = (u, x) => Object.fromEntries(Object.entries(u).map(([k, n]) => [k, Math.round(n - (x[k] || 0))]).filter(y => y[1] > 0)), la = gone(A.units, b.a), ld = gone(D.units, b.d);
  const whole = o => Object.fromEntries(Object.entries(o).map(([k, n]) => [k, Math.round(n)]).filter(y => y[1] > 0)), k = st.server?.debrisFactor ?? .3, fleet = o => Object.fromEntries(Object.entries(o).filter(([id]) => flies(id) || id === 'sat')), S = seat(home()), want = res.map(x => x * pct / 100), hold = Object.entries(b.a).reduce((a, [id, n]) => a + (flies(id) ? n * room(S, id) : 0), 0), part = Math.min(1, hold / Math.max(1, want.reduce((a, x) => a + x, 0)));
  const w = worth(plus(fleet(la), fleet(ld))); return { sim: true, at, t, me, a: A.units, d: D.units, who, steps: steps.map(s => [whole(s[0]), whole(s[1]), s[2], s[3]]), win: b.win ? 1 : b.lose ? -1 : 0, loot: b.win ? want.map(x => Math.round(x * part)) : [0, 0, 0], deb: [w[0] * k, w[1] * k, 0].map(Math.round), la, ld, luna: 0 };
}
// Il pianeta della battaglia: il tuo con i suoi edifici veri, quello degli altri con edifici indicativi (i rapporti non li dicono).
function filmWorld(at, d) {
  const i = st.planets.findIndex(p => p.coord === at); if (i >= 0) { const { l, fill, race, life, temp, max, used } = worldData(i); return { l, fill, race, life, temp, max, used }; }
  const v = Math.min(8, Math.log10(10 + Object.entries(d).reduce((a, [k, n]) => a + n * msu(cost(k, 1)), 0))), n = (a, b) => Math.round(a + b * v); return { l: { metal: n(8, 2.2), crystal: n(6, 2), deut: n(4, 1.8), solar: n(8, 2), robot: n(2, 1), shipyard: n(2, 1), lab: n(2, 1), mStore: n(1, .7), cStore: n(1, .6), dStore: n(1, .5) } };
}
function showFilm(x) {
  const sum = v => (v || []).reduce((a, b) => a + b, 0), lost = o => Object.entries(o || {}).map(([k, n]) => `${num(n)} ${unitName(k)}`).join(', ') || 'niente', mine = x.me === 'A', won = x.win === 0 ? 0 : (x.win > 0) === mine ? 1 : -1, name = (k, n) => esc(n || (mine === (k === 0) ? 'Tu' : k ? 'Difensore' : 'Attaccante'));
  World.fight({ world: filmWorld(x.at, x.d), at: x.at, t: x.t, me: x.me, title: `${x.sim ? 'Simulazione' : armed(x.d) || x.me === 'D' ? 'Battaglia' : 'Raccolta'} su ${esc(x.at)}`, intro: x.sim ? 'Previsione del simulatore: ogni volta può cambiare un po\'.' : `Combattuta ${when(x.t)}. Navi e round sono quelli del rapporto.`, A: { n: name(0, x.who[0]), had: x.a }, D: { n: name(1, x.who[1]), had: x.d }, steps: x.steps, win: x.win, loot: sum(x.loot),
    rounds: x.steps.map(s => `${s[2] ? `Colpi: ${num(s[2])} dell'attacco, ${num(s[3])} della difesa.` : ''}`),
    end: `<b style="color:var(--${won > 0 ? 'ok' : won < 0 ? 'bad' : 'ac'})">${won > 0 ? (mine ? 'Vittoria' : 'Attacco respinto') : won < 0 ? 'Sconfitta' : 'Pareggio'}</b>${total(x.d) ? '' : 'Nessuna nave o difesa: solo da caricare. '}${x.win > 0 ? `${mine ? 'Bottino' : 'Rubato'} ${num(sum(x.loot))}. ` : ''}${total(x.la || {}) + total(x.ld || {}) ? `Persi in attacco: ${lost(x.la)}. Persi in difesa: ${lost(x.ld)}.` : 'Nessuna perdita.'}${sum(x.deb) ? ` Detriti ${num(sum(x.deb))}.` : ''}${x.luna ? ` Probabilità di luna ${x.luna}%.` : ''}` },
  { name: unitName, num, value: k => msu(cost(k, 1)), power: k => U[k]?.[2] || 1 });
}
const myWar = () => military(st.tech, st.cls), FILMS = { // battaglie di prova, per chi non ne ha ancora
  raid: () => filmSim('1:18:8', { units: { lightFighter: 120, cruiser: 60, battleship: 40, bomber: 12, largeCargo: 30 }, w: 8, s: 8, a: 8 }, { units: { rocket: 320, lightLaser: 180, heavyLaser: 30, gauss: 5, ionCannon: 8, smallDome: 1 }, w: 4, s: 4, a: 4 }, { who: ['Attacco di prova', 'Difese'], res: [4e5, 2e5, 1e5] }),
  hold: () => filmSim(st.planets[home()]?.coord || '1:73:6', { units: { lightFighter: 120, cruiser: 36, battleship: 16, bomber: 4 }, w: 5, s: 5, a: 5 }, { units: { rocket: 500, lightLaser: 320, heavyLaser: 60, gauss: 14, ionCannon: 20, plasmaCannon: 3, smallDome: 1, largeDome: 1 }, w: 5, s: 5, a: 5 }, { who: ['Nemico di prova', 'Il tuo pianeta'], me: 'D' }),
  fleet: () => filmSim('1:120:9', { units: { lightFighter: 300, heavyFighter: 60, cruiser: 60, battleship: 40, battlecruiser: 12, bomber: 4, destroyer: 3 }, w: 8, s: 8, a: 8 }, { units: { lightFighter: 260, cruiser: 50, battleship: 36, battlecruiser: 10, largeCargo: 40, reaper: 2 }, w: 8, s: 8, a: 8 }, { who: ['Prima flotta', 'Seconda flotta'] }),
};
function filmCard() {
  const F = (st.fights || []).filter(x => x.film), hard = F.filter(x => !bareOf(x) || x.me === 'D' || wild(x)).slice(0, 8), easy = F.filter(x => bareOf(x) && x.me === 'A' && !wild(x)).slice(0, 4);
  const row = x => `<div class="row"><div><b>${wild(x) ? 'Spedizione' : x.me === 'A' ? 'Attacco' : 'Difesa'} ${esc(x.at)}</b><div class="mut">${x.win > 0 ? 'Vinta' : x.win < 0 ? 'Persa' : 'Pari'}, ${when(x.t)}. ${x.me === 'A' ? `Contro: ${shipText(x.film.d) || 'niente'}` : `Attaccato da: ${shipText(x.film.a)}`}${x.lost ? `. Perse: ${lossWords(x)}` : '. Nessuna perdita'}</div></div><button data-do="film" data-id="${esc(x.id)}">Guarda in 3D</button></div>`;
  return `<h2>Battaglie vere</h2><section class="card">${hard.length ? hard.map(row).join('') : '<p>Nessuno scontro contro flotte o difese tra gli ultimi rapporti letti.</p>'}</section>
  <h2>Raccolte senza resistenza</h2><section class="card">${easy.length ? easy.map(x => `<div class="row"><div><b>${esc(x.at)}</b><div class="mut">Arrivano i cargo e caricano ${num(x.loot)}, ${when(x.t)}</div></div><button data-do="film" data-id="${esc(x.id)}">Guarda in 3D</button></div>`).join('') : '<p>Nessuna tra gli ultimi rapporti letti.</p>'}</section>
  <h2>Prove in 3D</h2><section class="card"><div class="chips"><button data-do="filmtest" data-k="raid">Assalto a un pianeta</button><button data-do="filmtest" data-k="hold">Difesa del pianeta</button><button data-do="filmtest" data-k="fleet">Flotta contro flotta</button></div><p class="mut">Si combatte su tutto il pianeta: le difese sono sparse una per una e la flotta lo circonda a gruppi. Nel gioco è un calcolo istantaneo, al massimo 6 round: qui ogni round dura 6 secondi. Oltre 240 navi per parte ogni modello ne rappresenta più di una, i numeri a schermo sono quelli esatti. Gli edifici dei pianeti altrui sono indicativi.</p></section>`;
}
// ---- TG dell'Impero (World.news): le notizie dall'ultima volta che l'hai guardato. Qui i fatti, in world.js le scene ----
const tgFrom = (now = Date.now()) => Math.max(now - 7 * 24 * H, st.tgSeen || now - 24 * H);
function bulletin(since, now = Date.now()) {
  // conta quando l'ho saputo, non solo quando è successo: un rapporto letto tardi è comunque una novità. Quelli di giorni prima restano fuori.
  const fresh = (x, t) => (x.got || t) > since && t <= now && t > since - 12 * H, out = [], add = (rank, tag, t, x, look, act) => out.push({ rank, tag, t, x, look, ...(act ? { act } : {}) }), many = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`, pick = (L, s) => L[World.hashOf(String(s)) % L.length];
  const D = (st.diary || []).filter(x => fresh(x, x.at)), F = (st.fights || []).filter(x => fresh(x, x.t)), sum = (L, f) => L.reduce((a, x) => a + f(x), 0), top = (o, n = 3) => Object.entries(o || {}).sort((a, b) => b[1] * msu(cost(b[0], 1)) - a[1] * msu(cost(a[0], 1))).slice(0, n).map(x => x[0]), bio = at => { const c = coord(at); return c ? World.biome(c[2], c[1]) : 'desert'; }, mine = st.planets.map(p => bio(p.coord));
  const see = x => x.film ? { t: 'Guarda la battaglia in 3D', f: () => showFilm(x.film) } : null, go = (t, tab1, page) => ({ t, f: () => { tab = tab1; pageAt[tab1] = page; draw(); scrollTo(0, 0); } });
  // Pericoli in corso, poi chi ci ha attaccato
  const T = threats().filter(assault); if (T.length) add(0, 'Ultim\'ora', `${many(T.length, 'attacco', 'attacchi')} in arrivo`, `Il primo arriva su <b>${esc(spot(T[0].to))}</b> tra ${dur((T[0].at - now) / H)}. Sto già proteggendo flotta e risorse.`, { k: 'alarm', n: esc(spot(T[0].to)), tone: 'bad' }, go('Apri gli allarmi', 'war', 'Allarmi'));
  for (const x of F.filter(x => x.me === 'D' && !wild(x)).slice(0, 3)) { const ok = x.win >= 0; add(1, 'Ci hanno attaccato', ok ? `${esc(spot(x.at))} ha respinto l'attacco!` : `Colpito ${esc(spot(x.at))}`, `${esc(x.who || 'Un giocatore')} è arrivato ${when(x.t)}. ${ok ? 'È tornato a casa a mani vuote.' : `Ci ha portato via ${num(x.loot)} risorse.`} ${lossLine(x)} ${esc(x.why && !/^(respinto|come previsto)$/.test(x.why) ? x.why[0].toUpperCase() + x.why.slice(1) + '.' : '')}`, { k: 'battle', a: top(x.film?.a), d: top(x.film?.d), na: esc(x.who || 'Nemico'), nd: esc(spot(x.at)), win: ok ? -1 : 1, biome: bio(x.at), tone: ok ? 'ok' : 'bad' }, see(x)); }
  // Battaglie vere, una per una; le raccolte insieme
  for (const x of F.filter(wild).slice(0, 2)) { const w = x.win > 0; add(4, 'Incontro in spedizione', w ? 'Pirati respinti!' : x.win < 0 ? 'I pirati hanno avuto la meglio' : 'Pareggio con i pirati', `${when(x.t)}, nello spazio profondo, la spedizione ha incontrato ${WILD.split(' inc')[0]}. ${lossLine(x)} Nessun pianeta è stato attaccato.`, { k: 'battle', a: top(x.me === 'A' ? x.film?.a : x.film?.d), d: top(x.me === 'A' ? x.film?.d : x.film?.a), na: 'La spedizione', nd: 'Pirati', win: w ? 1 : x.win, seed: World.hashOf(x.id), tone: w ? 'ok' : 'bad' }, see(x)); }
  const A = F.filter(x => x.me === 'A' && !wild(x)), hard = A.filter(x => !bareOf(x)).sort((a, b) => b.loot + b.lost * 2 - a.loot - a.lost * 2), easy = A.filter(bareOf), last = hard.slice(4);
  for (const x of hard.slice(0, 4)) { const w = x.win > 0; add(2, 'Battaglia vera', w ? pick(['Vittoria su {}!', 'Sfondate le difese di {}', '{} si è arreso'], x.id).replace('{}', esc(x.at)) : x.win < 0 ? `Sconfitta su ${esc(x.at)}` : `Pareggio su ${esc(x.at)}`, `${x.film ? `Davanti avevamo ${shipWords(Object.fromEntries(top(x.film.d).map(k => [k, x.film.d[k]])))}${Object.keys(x.film.d).length > 3 ? ' e altro' : ''}. ` : ''}${w ? `Bottino <b>${num(x.loot)}</b>` : 'Niente bottino'}. ${lossLine(x)}${x.why && x.why !== 'come previsto' ? ` Com'è andata: ${esc(x.why)}.` : ''}${w ? '' : ' Adesso lo lascio stare tre giorni, poi ci torno solo con un margine più alto.'}`, { k: 'battle', a: top(x.film?.a), d: top(x.film?.d), na: 'Noi', nd: esc(x.who || x.at), win: x.win, biome: bio(x.at), seed: World.hashOf(x.id), tone: w ? 'ok' : 'bad' }, see(x)); }
  if (last.length) add(2, 'Altre battaglie', `Altre ${num(last.length)} ${last.length > 1 ? 'battaglie' : 'battaglia'}`, `${num(last.filter(x => x.win > 0).length)} vinte. Bottino totale ${num(sum(last, x => x.loot))}. Perdite nostre: ${sum(last, x => x.lost) ? `${shipWords(last.reduce((a, x) => plus(a, goneOf(x)), {})) || 'elenco non disponibile'} (valore ${num(sum(last, x => x.lost))})` : 'nessuna'}.`, { k: 'battle', a: top(last[0].film?.a), d: top(last[0].film?.d), win: 1, na: 'Noi', nd: 'Difese' }, go('Vedi le battaglie', 'war', 'Battaglie'));
  if (easy.length) { const best1 = [...easy].sort((a, b) => b.loot - a.loot)[0], poor = easy.filter(x => x.loot < 1000).length, R = [0, 1, 2].map(k => sum(easy, x => x.res?.[k] || 0)); add(3, 'Raccolte senza resistenza', easy.length > 1 ? `${num(easy.length)} pianeti svuotati senza sparare un colpo` : 'Un pianeta svuotato senza sparare', `Nessuna difesa e nessuna flotta: sono arrivati i cargo e hanno caricato <b>${costText(R) || 'poco o niente'}</b>.${easy.length > 1 ? ` Il più ricco era ${esc(best1.at)}, con ${num(best1.loot)}.` : ''}${poor ? ` ${many(poor, 'era quasi vuoto', 'erano quasi vuoti')}.` : ''}`, { k: 'raid', ship: top(best1.film?.a, 9).find(k => /Cargo/.test(k)) || 'largeCargo', biome: bio(best1.at), n: `+${brief(sum(easy, x => x.loot))}`, tone: 'ok' }, see(best1) && { ...see(best1), t: 'Guarda la più ricca in 3D' }); }
  // Spedizioni: prima le navi trovate, che sono facili da non vedere
  const E = (st.finds || []).filter(x => fresh(x, x.t)), S = {}, res = [0, 1, 2].map(k => sum(E, x => x.res?.[k] || 0)), dm = sum(E, x => x.dm || 0), none = E.filter(x => !(msu(x.res || [0, 0, 0]) > 0) && !x.dm && !total(x.ships)); for (const x of E) for (const [k, n] of Object.entries(x.ships || {})) if (n > 0) S[k] = (S[k] || 0) + n;
  if (total(S)) add(4, 'Dalle spedizioni', pick(['Sono arrivate navi nuove, gratis!', 'Lo spazio ci ha regalato delle navi!', 'Trovate navi abbandonate: adesso sono nostre'], E[0].id), `In ${many(E.filter(x => total(x.ships)).length, 'spedizione', 'spedizioni')} abbiamo trovato <b>${shipWords(S)}</b>. Costruirle sarebbe costato ${num(msu(worth(S)))} risorse.`, { k: 'show', items: top(S, 5).map(k => ({ id: k, n: `+${num(S[k])} ${esc(unitWord(k, S[k]))}` })), spark: 1, tone: 'ok' });
  if (msu(res) || dm) add(4, 'Dalle spedizioni', 'Stive piene dallo spazio profondo', `Le spedizioni hanno riportato <b>${[costText(res), dm ? `${num(dm)} Materia Oscura` : ''].filter(Boolean).join(', ')}</b>.`, { k: 'res', items: [['metal', res[0]], ['crystal', res[1]], ['deuterium', res[2]], ['dark', dm]].filter(x => x[1] > 0).map(([id, n]) => ({ id, n: `+${brief(n)}` })), tone: 'ok' });
  if (none.length) add(8, 'Cosa non è andato', none.length > 1 ? `${num(none.length)} spedizioni a mani vuote` : 'Una spedizione a mani vuote', `${E.length > none.length ? `Le altre ${num(E.length - none.length)} hanno reso. ` : ''}Capita: là fuori decide la fortuna, e a volte non c'è proprio niente.`, { k: 'lost', n: 'Qui non c\'è niente…' });
  // Costruzioni e ricerche finite: di ogni edificio solo l'ultimo livello
  const id1 = n => Object.keys(I).find(k => I[k].n === n), B = {}, Q = {}, N = {}; for (const x of D.filter(x => x.k === 'b')) { let m = x.t.match(/^Finito (.+?) livello (\d+)(?:, (.+))?$/); if (m) { const k = id1(m[1]), w = m[3] || ''; if (k && I[k].q === 'r') Q[k] = Math.max(Q[k] || 0, +m[2]); else { const o = (B[w] ||= {}), z = k || m[1]; o[z] = [Math.max(o[z]?.[0] || 0, +m[2]), (o[z]?.[1] || 0) + 1]; } continue; } m = x.t.match(/^Finito ([\d.]+) × (.+?)(?:, ([^,]+))?$/); if (m) { const k = id1(m[2]); if (k) N[k] = (N[k] || 0) + Number(m[1].replace(/\./g, '')); } else if (/^Fondata una colonia/.test(x.t)) add(5, 'L\'Impero si allarga', 'Abbiamo una nuova colonia!', esc(x.t), { k: 'show', items: [{ id: 'hq', n: 'Nuova colonia' }], spark: 1, tone: 'ok' }); }
  for (const [w, o] of Object.entries(B)) { const L = Object.entries(o).sort((a, b) => b[1][0] - a[1][0]), n = sum(L, x => x[1][1]), nm = k => I[k]?.n || k; add(5, 'Cantieri', `${esc(w || st.planets[home()].name)}: ${n > 1 ? `${num(n)} livelli finiti` : `finito ${esc(nm(L[0][0]))}`}`, n === 1 ? `Adesso è al livello <b>${L[0][1][0]}</b>.` : `${L.slice(0, 5).map(([k, v]) => `${esc(nm(k))} <b>${v[0]}</b>`).join(', ')}${L.length > 5 ? ` e altri ${L.length - 5}` : ''}.`, { k: 'build', items: L.slice(0, 4).map(([k, v]) => ({ id: I[k] ? k : 'lab', n: `${esc(nm(k))} ${v[0]}` })), tone: 'ok' }); }
  const q = Object.entries(Q); if (q.length) add(5, 'Dal laboratorio', q.length > 1 ? `${num(q.length)} ricerche completate` : `Ricerca completata: ${esc(I[q[0][0]].n)}`, `${q.length === 1 ? `Siamo al livello <b>${q[0][1]}</b>` : q.map(([k, v]) => `${esc(I[k].n)} <b>${v}</b>`).join(', ')}. Gli scienziati hanno già chiesto altri fondi.`, { k: 'show', items: [{ id: 'flask', n: esc(`${I[q[0][0]].n} ${q[0][1]}`) }], spark: 1, tone: 'ok' });
  if (total(N)) add(5, 'Dai cantieri navali', 'Pronte nuove navi e difese', `Costruite: <b>${shipWords(N)}</b>.`, { k: 'show', items: top(N, 5).map(k => ({ id: k, n: `+${num(N[k])} ${esc(unitWord(k, N[k]))}` })), tone: 'ok' });
  const tr = D.filter(x => x.k === 'f' && /^(Trasporto|Schieramento): la tua flotta è arrivata/.test(x.t)).length; if (tr) add(6, 'Viaggi tra pianeti', `${many(tr, 'consegna', 'consegne')} tra i nostri pianeti`, 'I cargo hanno spostato risorse da chi ne aveva in più a chi ne aveva bisogno per costruire.', { k: 'trans', biomes: mine, n: many(tr, 'consegna', 'consegne') });
  const spy = D.filter(x => x.k === 'x' && / ti ha spiato/.test(x.t)).length; if (spy) add(7, 'Occhi indiscreti', `Ci hanno spiato ${spy > 1 ? `${num(spy)} volte` : 'una volta'}`, 'Una sonda a volte è solo curiosità, a volte prepara un attacco. Se arriva, sposto flotta e risorse prima dell\'impatto.', { k: 'alarm', id: 'probe', n: 'Sonda nemica', tone: 'bad' });
  const G = st.log || [], P = G.slice(Math.max(0, G.findLastIndex(x => x.at <= since))).filter(x => x.at > since - 12 * H), a = P[0], z = P.at(-1)?.at > since ? P.at(-1) : a; if (a && z !== a && z.pts !== a.pts) { const up = z.pts > a.pts, r = a.rank - z.rank, V = P.length > 7 ? Array.from({ length: 7 }, (_, k) => P[Math.round(k * (P.length - 1) / 6)]) : P; add(7, 'Classifica', `${up ? '+' : '−'}${num(Math.abs(z.pts - a.pts))} punti${r > 0 ? ` e ${many(r, 'posto guadagnato', 'posti guadagnati')}` : ''}`, `Ora siamo <b>${num(z.rank)}°</b> con ${num(z.pts)} punti.${r < 0 ? ` Abbiamo perso ${many(-r, 'posto', 'posti')}: li riprendiamo.` : ''}`, { k: 'chart', v: V.map(x => x.pts), up: r > 0, n: `${num(z.pts)}`, tone: up ? 'ok' : 'bad' }, go('Apri la classifica', 'empire', 'Classifica')); }
  // Dal forum: prima l'universo in cui giochiamo. Le parole sono di chi scrive, non nostre
  if (!st.forum?.off) for (const x of USEFUL.filter(x => x.z > now && st.useful?.[x.n] > since).slice(0, 4)) add(7.5, 'Utile dal forum', esc(x.n), esc(x.x), { k: 'host' });
  for (const x of (st.forum?.L || []).filter(x => x.got > since && x.got <= now && matters(x)).sort((p, q) => q.t - p.t).slice(0, 3)) add(7.5, `Dal forum: ${esc(x.b)}`, esc(x.n), `Ultimo messaggio ${ago(x.t)}. ${x.x ? `Dice: «${esc(x.x)}»` : ''}`, { k: 'host' });
  // Quello che non funziona adesso, quello che si è aggiustato da solo, quello che arriva
  const J = (st.audit?.l || []).slice(0, 4), known1 = J.every(x => x.at < since); if (J.length) add(known1 ? 8.5 : 8, 'Cosa non funziona', J.length > 1 ? `${num(J.length)} cose da tenere d'occhio` : 'Una cosa da tenere d\'occhio', `${J.map(x => `• ${esc(x.t)}${x.fix ? ' <b>(ci ho già messo mano)</b>' : ''}`).join('<br>')}`, { k: 'alarm', tone: 'bad', n: 'In officina' }, go('Apri l\'ispettore', 'auto', 'Stato'));
  const C = [...new Set((st.cures || []).filter(x => x.at > since).map(x => x.t))]; if (C.length) add(8, 'Riparato da solo', `${many(C.length, 'problema sistemato', 'problemi sistemati')} senza disturbarti`, C.slice(0, 4).map(x => `• ${esc(x)}`).join('<br>'), { k: 'show', items: [{ id: 'robot', n: 'Officina' }], tone: 'ok' });
  // A ogni edizione: quante navi abbiamo e quante difese ha ogni pianeta, con la differenza dall'ultimo TG
  const Z = forces(), old = [st.tgArmy, st.tgArmy?.old].find(x => x?.at <= since), was = (a, b) => { const x = old && shifted(a, b); return old ? `<br>Dall'ultimo TG: ${x || 'nessun cambiamento'}.` : ''; }, fly = total(Z.up), W = allDef(Z);
  if (total(Z.s)) add(8.6, 'La nostra flotta', `${num(total(Z.s))} navi`, `${shipWords(rich(Z.s))}.<br>${fly ? `Adesso ${num(fly)} sono in volo` : 'Adesso sono tutte a terra'}. Valore: <b>${num(msu(worth(Z.s)))}</b> risorse.${was(Z.s, old?.s || {})}`, { k: 'show', items: top(Z.s, 5).map(k => ({ id: k, n: `${num(Z.s[k])} ${esc(unitWord(k, Z.s[k]))}` })) }, go('Apri l\'inventario', 'fleet', 'Inventario'));
  add(8.6, 'Le nostre difese', `${num(total(W))} difese su ${many(Z.d.length, 'pianeta', 'pianeti')}`, `${Z.d.map(([n, o]) => `<b>${esc(n)}</b>: ${total(o) ? shipWords(rich(o)) : 'nessuna difesa'}`).join('<br>')}${was(W, old?.d || {})}`, { k: 'show', items: Z.d.slice(0, 5).map(([n, o]) => ({ id: top(o, 9).find(k => !/Dome/.test(k)) || 'hq', n: `${esc(n)}: ${num(total(o))}` })) }, go('Apri l\'inventario', 'fleet', 'Inventario')); out.at(-1).say = `${Z.d.map(([n, o]) => `${esc(n)}: ${num(total(o))}`).join('. ')}.${was(W, old?.d || {})}`; // a voce solo i totali: l'elenco intero si legge
  const K = st.jobs.filter(j => j.end > now).sort((x, y) => x.end - y.end).slice(0, 3); if (K.length) add(9, 'In arrivo', `Tra ${dur((K[0].end - now) / H)}: ${esc(label(K[0]))}`, K.map(j => `• ${esc(label(j))}${j.q !== 'r' ? `, ${esc(st.planets[j.pi]?.name || '')}` : ''}: ${when(j.end)}`).join('<br>'), { k: 'build', items: K.map(j => ({ id: I[j.id]?.q === 'r' ? 'flask' : j.id, n: esc(label(j)) })) });
  out.sort((x, y) => x.rank - y.rank); const news = out.filter(x => x.rank < 8.6), h = new Date(now).getHours(), hi = h < 5 ? 'Buonanotte' : h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera';
  return { n: news.filter(x => x.rank && x.rank !== 8.5).length, L: [{ tag: `Dalle ${when(since)}`, t: `${hi}, comandante!`, x: news.length ? `${many(news.length, 'notizia', 'notizie')} dall'Impero. In primo piano: <b>${news[0].t}</b>` : 'Da allora non è successo niente di nuovo. Anche gli imperi riposano.', look: { k: 'host', biomes: mine } }, ...out, { tag: 'Fine del TG', t: pick(['È tutto, comandante!', 'Linea ai pianeti!', 'Alla prossima edizione!'], now), x: 'Io intanto torno al lavoro. Il dettaglio di ogni cosa è in Oggi, Cronologia.', look: { k: 'host', biomes: mine, tone: 'ok' } }] };
}
// Come si legge ad alta voce: niente codice, coordinate e abbreviazioni per esteso.
const DAYS = { lun: 'lunedì', mar: 'martedì', mer: 'mercoledì', gio: 'giovedì', ven: 'venerdì', sab: 'sabato', dom: 'domenica' };
const aloud = x => `${x.t}. ${x.say || x.x}`.replace(/<br>/g, '. ').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\b(\d+):(\d+):(\d+)\b/g, '$1, $2, $3').replace(/(\d)°/g, '$1esimi').replace(/\b(lun|mar|mer|gio|ven|sab|dom)(?= \d)/g, (_, d) => `${DAYS[d]} alle`).replace(/(\d+) h\b/g, (_, n) => n === '1' ? "un'ora" : `${n} ore`).replace(/ 0 min\b/g, '').replace(/(\d+) min\b/g, (_, n) => n === '1' ? 'un minuto' : `${n} minuti`).replace(/(\d+) g\b/g, '$1 giorni').replace(/\b1 (?=(consegna|spedizione|notizia)\b)/g, 'una ').replace(/\b1 (?=(attacco|posto|problema)\b)/g, 'un ').replace(/^\+|(?<=\s)\+(?=\d)/g, 'più ').replace(/^−/, 'meno ').replace(/[•×"<>]/g, ' ').replace(/([.!?…])\s*[.]/g, '$1').replace(/\s+/g, ' ').trim();
// Parole che una voce italiana sbaglia, scritte come si leggono. Quelle corrette da te in Altro, Voce del TG vengono prima.
const READS = { Pathfinder: 'Pàtfainder', Reaper: 'Rìper', Crawler: 'Cròler', Meliodas: 'Meliòdas' };
const pronounce = t => Object.entries({ ...READS, ...st.reads }).reduce((a, [k, v]) => a.replace(new RegExp(`(?<![\\p{L}\\d])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'giu'), () => v), t.replace(/(\d) (metallo|cristallo|deuterio|Materia Oscura)\b/g, '$1 di $2'));
let voiceList = null, voiceAsked = 0, voiceDue = false;
const sayIt = (t, id) => { const v = st.voice || {}; if (native.sayAs) native.sayAs(pronounce(t), id, v.e || '', v.v || '', v.r || 1); else native.say(pronounce(t), id); };
function tgVoices(x) { voiceList = x; if (voiceDue && x.ok) voiceTry(); voiceDue = false; if (tab === 'setup') draw(); } // la chiama la parte Android
function voiceCard() {
  if (!native?.say) return ''; const v = st.voice || {}, L = voiceList; if (native.sayAs && !voiceAsked) { voiceAsked = 1; setTimeout(() => native.askVoices(v.e || ''), 0); }
  const opt = (a, b, on) => `<option value="${esc(a)}" ${on ? 'selected' : ''}>${esc(b)}</option>`, R = Object.entries(st.reads || {});
  return `<h2>Voce del TG</h2><section class="card">${!native.sayAs ? '<p>Per scegliere la voce installa il pacchetto 3.17.</p>' : !L ? '<p class="mut">Cerco le voci del telefono…</p>' : `<label>Motore vocale<select data-ch="voice" data-k="e">${opt('', 'Quello del telefono', !v.e)}${L.motors.map(([k, n]) => opt(k, n, v.e === k)).join('')}</select></label>
    ${L.ok ? `<label>Voce<select data-ch="voice" data-k="v">${opt('', 'Automatica', !v.v)}${L.voices.map(([k, q, net], i) => opt(k, `Voce ${i + 1}${net ? ', da internet' : ''}${q >= 500 ? ', qualità massima' : q >= 400 ? ', qualità alta' : ''}`, v.v === k)).join('')}</select></label>` : '<p style="color:var(--ac)">Questo motore non ha ancora una voce italiana: aprilo e scaricala, poi torna qui.</p>'}
    <label>Velocità<select data-ch="voice" data-k="r">${[[.85, 'Lenta'], [1, 'Normale'], [1.15, 'Veloce'], [1.3, 'Molto veloce']].map(([k, n]) => opt(k, n, (v.r || 1) === k)).join('')}</select></label><p class="mut">A ogni scelta senti una prova. Con le voci da internet il testo del TG passa dal servizio del motore che hai scelto.</p>`}
    <p><b>Parole lette male</b></p>${R.map(([k, x]) => `<div class="row"><div>${esc(k)} <span class="mut">si legge</span> ${esc(x)}</div><button data-do="unread" data-k="${esc(k)}">Togli</button></div>`).join('')}<label>Parola<input id="rdA" maxlength="40" placeholder="Escanor"></label><label>Come si legge, con l'accento<input id="rdB" maxlength="60" placeholder="Èscanor"></label><div class="btns"><button data-do="reads">Salva e ascolta</button><button data-do="voicetry">Prova la voce</button></div></section>`;
}
const voiceTry = (t = 'Buonasera, comandante! Ecco le notizie di Meliodas, Diane, Ban ed Escanor. Le spedizioni hanno trovato 12 Pathfinder e 600.000 metallo.') => sayIt(t, 0);
function tgVoice(id, how) { World.now?.spoken?.(id, how); } // la chiama la parte Android
function showTg(since, at = 0) {
  const now = Date.now(), B = bulletin(since, now); for (const x of B.L) if (x.act?.t.includes('3D')) { const f = x.act.f, i = B.L.indexOf(x); x.act.f = () => { f(); const w = World.now, bye = w?.bye; if (w) w.bye = () => { bye?.(); setTimeout(() => World.now || World.news(B.L, { ...opt, start: i + 1 }), 0); }; }; } // finita la battaglia, il TG riprende dalla notizia dopo
  const opt = { start: at, sound: !st.tgMute, onSound: v => { st.tgMute = !v; save(); }, ...(native?.say ? { voice: { say: (x, id) => sayIt(aloud(x), id), stop: () => native.quiet(), lost: () => { st.noVoice = Date.now(); save(); } } } : {}), seen: (i, n) => { if (i < n - 1 || (st.tgSeen || 0) >= now) return; const Z = forces(); st.tgPrev = since; st.tgArmy = { at: now, s: Z.s, d: allDef(Z), ...(st.tgArmy ? { old: { ...st.tgArmy, old: undefined } } : {}) }; st.tgSeen = now; save(); if (tab === 'diary') draw(); } }; World.news(B.L, opt);
}
function tgCard() {
  const from = tgFrom(), B = bulletin(from), t = B.L[1]; if (!st.auto) return '';
  return `<section class="card next tg"><b class="t"><span>TG</span> ${B.n ? `${num(B.n)} ${B.n > 1 ? 'notizie' : 'notizia'} dall'Impero` : 'Nessuna novità'}</b><p>${B.n ? `${t.t}${B.n > 1 && B.L[2].rank < 9 ? `. ${B.L[2].t}` : ''}…` : `Hai visto tutto fino a ${when(from)}.`}</p><div class="btns">${B.n ? '<button class="p" data-do="tg">Guarda il TG</button>' : ''}<button data-do="tg" data-old="1">${st.tgPrev ? 'Rivedi l\'ultimo' : 'Ultime 24 ore'}</button></div>${native && !native.say ? '<p class="mut">Per sentire la voce installa il pacchetto 3.16. Sigla ed effetti ci sono già.</p>' : Date.now() - (st.noVoice || 0) < 24 * H ? '<p class="mut">Manca la voce italiana: nelle Impostazioni del telefono cerca "Sintesi vocale" e scarica Italiano.</p>' : ''}</section>`;
}
// Il giudice vero della strategia: quanto cresci al giorno rispetto a chi in classifica ti sta vicino
function raceCard() {
  const R = st.scan && race(st.race, st.scan); if (!st.scan?.me.rank) return '';
  if (!R) return '<h2>Come vai rispetto ai vicini</h2><section class="card"><p class="mut">Il confronto compare dopo circa un giorno di letture della classifica.</p></section>';
  const row = x => `<div class="row"><div>${esc(x.name)}<div class="mut">Posizione ${num(x.rank)}, ${num(x.pts)} punti</div></div><div class="mut">${x.day >= 0 ? '+' : '−'}${num(Math.abs(Math.round(x.day)))} al giorno${x.meet ? `<br>${x.pts > st.scan.me.pts ? 'lo superi' : 'ti supera'} tra ${dur(x.meet * 24)}` : ''}</div></div>`;
  return `<h2>Come vai rispetto ai vicini</h2><section class="card"><p>Tu: <b>${R.mine >= 0 ? '+' : '−'}${num(Math.abs(Math.round(R.mine)))} punti al giorno</b>${R.up ? `, ${num(Math.abs(R.up))} posizioni ${R.up > 0 ? 'guadagnate' : 'perse'}` : ''}. I giocatori attivi vicini a te: <b>${num(Math.round(R.mid))}</b> di solito.</p><p class="mut">Crescono più di te ${num(R.faster)} su ${num(R.of)}. Misurato su ${dur(R.days * 24)}.</p>${R.near.map(row).join('')}</section>`;
}
// Cosa manca all'impero, chi lo produce e che scopo avranno i prossimi pianeti
function needs() {
  const s = sim(home()), W = wealth(), w = prices(s), N = ['metallo', 'cristallo', 'deuterio'], P = st.planets.map((_, i) => production(sim(i)));
  const next = [], own = st.planets.filter((_, i) => i !== home()).map(p => coord(p.coord)?.[2]); for (let k = 0, a = st.tech.astro || 0; k < 3; k++) { const r = nextRole(own, Math.max(a, 2 * (st.planets.length + 1 + k) - 3), st.noPos || {}); next.push(r); own.push(ROLES[r].pos[0]); }
  return { m: N.map((n, k) => ({ n, w: w[k] / [1, 1.5, 3][k], h: W.prod[k], by: P.map(x => x[k] / Math.max(1, W.prod[k])) })), next };
}
// Quando cala la protezione: chi si aggiunge a ogni soglia e quanto è pronto ogni pianeta.
function shieldCard() {
  const sc = st.scan, me = sc?.me, u = st.server || {}; if (!me || !u.newbieProtectionLimit || outlaw(sc)) return ''; const v = climb(3), set = pts => { const m = new Map(); st.planets.forEach((p, i) => dangers(sim(i), sc, u, 999, pts).forEach(x => m.set(x.name, x))); return m; }, now = set(me.pts);
  const L = [u.newbieProtectionHigh, u.newbieProtectionLimit].filter(x => x > me.pts).map(x => ({ x, n: [...set(x).keys()].filter(k => !now.has(k)).length, d: v > 0 ? (x - me.pts) / v : 0 })), tags = {}; for (const x of set(Math.max(me.pts, L[0]?.x || 0)).values()) if (x.al) tags[x.al] = (tags[x.al] || 0) + 1;
  const top = Object.entries(tags).sort((a, b) => b[1] - a[1])[0], tag = top?.[1] > 1 && sc.al?.find(a => a[0] === Number(top[0])), h = home();
  return `<h2>Quando la protezione cala</h2><section class="card"><p>Adesso ${num(now.size)} vicini attivi più armati di te possono attaccarti.</p>${L.map(y => `<div class="row"><div><b>A ${num(y.x)} punti</b><div class="mut">${y.d ? `circa ${dur(y.d * 24)} a questo ritmo, probabilmente meno perché acceleri` : 'ritmo ancora da misurare'}</div></div><div>+${num(y.n)}<div class="mut">vicini</div></div></div>`).join('')}${tag ? `<p>Alleanza più presente fra loro: <b>${esc(tag[1])}</b>, ${top[1]} giocatori. Un attacco di gruppo si evita con la flotta in volo e i magazzini vuoti, non con le difese.</p>` : ''}
    ${st.planets.map((p, i) => { const m = i === h ? guarded(sim(i)) : wall(sim(i)), k = m.need ? Math.min(1, m.have / m.need) : 1; return `<div class="row"><div>${esc(p.name)}<div class="mut">Difese per il suo livello e i suoi vicini</div></div><b style="color:${k >= .7 ? 'var(--ok)' : k >= .4 ? '#ffd27a' : '#ff9b9b'}">${Math.round(k * 100)}%</b></div>`; }).join('')}
    <p class="mut">Il coach guarda ${SCOUT} giorni avanti: conta già chi si aggiunge, alza le difese prima e prepara il Porto Spaziale. ${st.planets.length < 5 || bunkerAt() < 0 ? 'Il sesto pianeta sarà il bunker, in un\'altra galassia.' : 'Il bunker c\'è già.'}</p></section>`;
}
function dirCard() {
  const d = st.dir; if (!d?.L) return ''; const P = dutyList(); return `<h2>Direttive da completare</h2><section class="card">${d.L.length ? '<p>Non hanno scadenza: si completano senza rallentare il piano.</p>' : '<p><span class="ok">Tutte completate.</span></p>'}${d.L.map(x => { const y = P.find(z => z.k === `d${x.id}`); return `<div class="row"><div><b>${esc(x.t)}</b><div class="mut">${esc(x.a.join('. '))}</div></div><div class="mut" style="text-align:right">${y ? `lo fa il coach, prima ${label(y.m[0])}` : 'arriva col gioco, o tocca a te'}</div></div>`; }).join('')}</section>`;
}
// Obiettivi di stagione: soglie dell'annuncio ufficiale (Stagione dell'armonia). w = come ci si arriva
const SEASON = [
  ['Punti in classifica', [1e5, 5e5, 1e6, 1e7, 2.5e7], () => st.scan?.me.pts, 'Crescono con tutto quello che fa il coach.'], ['Livelli di miniera, tutti i pianeti', [100, 200, 300, 400, 600], () => st.planets.reduce((a, p) => a + (p.l.metal || 0) + (p.l.crystal || 0) + (p.l.deut || 0), 0), 'Le alza il coach.'],
  ['Pianeti posseduti', [2, 3, 4, 6, 8], () => st.planets.length, 'Li fonda il coach.'], ['Lune', [1, 2, 4, 6, 8], () => st.planets.filter(p => p.moon).length, 'Nascono dai detriti di una battaglia.'], ['Navi da combattimento costruite', [500, 5e3, 1e4, 2e4, 3e4], null, 'Le costruisce il coach. Quando manca poco completa lui la soglia.', /combatt|guerra|battaglia/i],
  ['Spedizioni', [50, 100, 250, 500, 1500], null, 'Le manda il coach.', /spedizion/i], ['Scoperte di forme di vita', [100, 250, 500, 1000, 1400], () => st.disc?.n || 0, 'Le manda il coach, con i posti flotta che avanzano.', /scopert|forme? di vita/i], ['Oggetti da Import/Export', [1, 5, 10, 15, 20], null, 'Uno al giorno, lo prende il coach se costa poco.', /import/i],
  ['Giorni di accesso', [1, 7, 14, 21, 28], null, 'Il giro del coach apre il gioco ogni giorno.', /giorn|access/i], ['Cannoni al plasma', [100, 250, 500, 1000, 1500], null, 'Arrivano con le difese dei pianeti grandi.', /plasma/i], ['Pianeti colonizzati', [2, 4, 8, 16, 32], null, 'Li fonda il coach. Non ne abbandona apposta.', /colonizz/i], ['Morti Nere', [1, 2, 4, 8, 12], null, 'Più avanti, quando l\'economia le regge.', /mort[ei] ner/i],
  ['Amici in lista', [1, 10, 20, 30, 50], null, 'Tocca a te: accetta o manda richieste nel gioco. Un amico vede quando sei online, e il coach non lo attacca.', /amic/i], ['Difesa di gruppo', [50, 100, 150, 200, 300], null, 'Tocca all\'alleanza: ore di navi ferme in difesa da un alleato, almeno 1.000 navi.', /difesa/i], ['Deposito dell\'alleanza', [10, 15, 50, 75, 100], null, 'Costa troppo per un premio estetico: il coach lo salta.', /deposito/i]];
// Schede ufficiali da raccogliere, le più utili per prime: a ogni versione nuova del gioco si rileggono.
const CARDS = [45, 217, 36, 44, 212, 1, 2, 3, 4, 12, 14, 15, 21, 31, 33, 34, 42, 43, 202, 203, 204, 205, 206, 207, 209, 210, 211, 213, 214, 215, 218, 219, 401, 402, 403, 404, 405, 406, 407, 408, 502, 503, 113, 120, 121, 122, 114, 115, 117, 118, 106, 108, 109, 110, 111, 123, 124];
const seasonOn = () => st.season?.on && !(st.season.end < Date.now());
function seasonSeen(row) { if (row[4]) for (const { t } of st.season?.L || []) if (row[4].test(t)) for (const n of t.matchAll(/(\d[\d.]*)\s*\/\s*(\d[\d.]*)/g)) if (row[1].includes(Number(n[2].replace(/\./g, '')))) return Number(n[1].replace(/\./g, '')); return null; } // vale solo se la soglia letta è una di quelle note
const seasonAt = row => { const a = seasonSeen(row), b = row[2]?.(); return a ?? b ?? null; };
function seasonCard() {
  if (!seasonOn()) return ''; return `<h2>Obiettivi di stagione</h2><section class="card"><p>${st.season.end ? `Fino al ${new Date(st.season.end).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}. ` : ''}I premi sono estetici e restano sul tuo account, anche sugli altri server.</p>${SEASON.map(r => { const v = seasonAt(r), k = r[1].filter(x => v >= x).length, n = r[1][k]; return `<div class="row"><div><b>${r[0]}</b><div class="mut">${r[3]}</div></div><div style="text-align:right">${v === null ? '<span class="mut">da leggere</span>' : n ? `${num(v)} / ${num(n)}` : '<span class="ok">completo</span>'}<div class="mut">${v === null ? '' : `gradi ${k} di 5`}</div></div></div>`; }).join('')}</section>`;
}
function needsCard() {
  const x = needs(), pc = v => `${Math.round(v * 100)}%`, net = missing(sim(home()), { network: 1 }), labs = st.planets.filter((p, i) => i !== home() && links[p.pid]);
  return `<h2>Cosa manca e chi lo copre</h2><section class="card">${x.m.map(r => `<div class="row"><div><b>${r.n[0].toUpperCase()}${r.n.slice(1)}</b> ${r.w > 1.25 ? '<b style="color:#ffd27a">manca</b>' : r.w < .8 ? '<span class="ok">avanza</span>' : 'in equilibrio'}<div class="mut">${r.by.map((v, i) => `${esc(st.planets[i].name)} ${pc(v)}`).join(', ')}</div></div><div>${num(Math.round(r.h))}<div class="mut">all'ora</div></div></div>`).join('')}
    <p class="mut">Quello che manca vale di più nella scelta delle miniere, su tutti i pianeti insieme.</p><p><b>Prossimi pianeti:</b> ${[...new Set(x.next)].map(k => `${x.next.filter(y => y === k).length} di ${ROLES[k].n.toLowerCase()}, posizioni ${ROLES[k].pos.join(', ')}`).join('; ')}.</p>
    <p><b>Rete di ricerca:</b> ${st.tech.network ? `livello ${st.tech.network}` : net.length > 1 ? `ancora ${num(net.length)} passi, ${costText(net.reduce((a, y) => a.map((v, k) => v + (y.cost || cost(y.id, y.n))[k]), [0, 0, 0]))} in tutto` : 'è il prossimo passo'}. ${labs.length ? `Laboratorio da alzare per la Rete: ${labs.map(p => `${esc(p.name)} fino a ${links[p.pid]}`).join(', ')}.` : 'Nessuna colonia deve ancora alzare il Laboratorio: oggi le miniere rendono di più.'}</p></section>`;
}
function learnCard() {
  const F = (st.fights || []).map(x => wild(x) ? { ...x, why: WILD[0].toUpperCase() + WILD.slice(1) } : x), l = st.learn; if (!F.length) return '<h2>Cosa ho imparato</h2><section class="card"><p class="mut">Dopo ogni battaglia leggo il rapporto, lo confronto con la previsione e correggo i calcoli. Ancora nessuna battaglia letta.</p></section>';
  const pct = x => `${x >= 1 ? '+' : '−'}${Math.abs(Math.round((x - 1) * 100))}%`, A = F.filter(x => x.me === 'A' && !wild(x)), D = F.filter(x => x.me === 'D' && !wild(x)), bad = Object.entries(st.scars || {});
  return `<h2>Cosa ho imparato</h2><section class="card"><p><b>${num(A.filter(x => x.win > 0).length)} attacchi vinti su ${num(A.length)}</b>${D.length ? `, ${num(D.filter(x => x.win > 0).length)} difese vinte su ${num(D.length)}` : ''}.</p>${bad.length ? `<p>Ci hanno battuto: ${bad.map(([at, x]) => `<b>${esc(at)}</b>${x.n > 1 ? ` (${x.n} volte)` : ''}`).join(', ')}. Ci torno solo con un margine più alto, finché non li batto.</p>` : ''}${l && (Math.abs(l.loss - 1) > .02 || l.loot < .98) ? `<p>Correzioni in uso: perdite ${pct(l.loss)}, bottino ${pct(l.loot)} rispetto al calcolo.</p>` : '<p>Finora i calcoli tornano: nessuna correzione.</p>'}${burnt() ? '<p>Una flotta è stata trovata a terra: per due settimane parte appena vedo un attacco.</p>' : ''}
    ${F.slice(0, 8).map(x => `<div class="row"><div><b>${wild(x) ? 'Spedizione' : x.me === 'A' ? 'Attacco' : 'Difesa'} ${esc(x.at)}</b>, ${x.win > 0 ? '<span class="ok">vinta</span>' : x.win < 0 ? 'persa' : 'pari'}<div class="mut">${esc(x.why)}. Bottino ${num(x.loot)}${x.hope ? ` su ${num(x.hope)} previsti` : ''}, perdite ${x.lost ? lossWords(x) : 'nessuna'}, calcolate ${num(x.sim)}.${x.skip ? ' Lo salto per tre giorni.' : ''}</div></div><div class="mut">${when(x.t)}</div></div>`).join('')}</section>`;
}
// Perché attacca o non attacca adesso, un motivo per bersaglio.
function raidCard() {
  if (!st.auto || !st.pilot?.spy?.m) return ''; const now = Date.now(), fi = mainFleet(), s = seat(fi), L = (st.reports || []).filter(r => !r.moon && r.idle && now - r.time < 6 * H).slice(0, 25), c = {}, add = k => { c[k] = (c[k] || 0) + 1; }; let war = need?.why.find(x => WARSHIP.test(x[0]));
  for (const r of L) { const v = verdict(r, fi); add((st.hits || []).some(h => h.to === r.at && h.at > r.time) ? 'già attaccati' : v.v === 'go' ? v.fuel > s.p.res[2] ? 'convengono, ma manca il deuterio per il volo' : now - r.time > (bare(r.at) ? 180 : 30) * MINUTE ? 'convenivano, ma il rapporto è vecchio: li rispio' : slotsFree < 1 ? 'convengono, ma i posti flotta sono occupati' : 'convengono: partono al prossimo giro' : v.v === 'build' ? 'senza difese, ma i cargo sono fuori o mancano' : v.v === 'spy' ? 'il rapporto non mostra tutto' : v.need?.length ? 'hanno difese: servono navi da guerra' : 'il bottino non ripaga perdite e carburante'); }
  return `<section class="card"><b class="t">Attacchi agli inattivi</b>${!does('raid') ? `<p><b>${st.pilot?.raid?.m ? 'Adesso sono fuori orario.' : 'Sono spenti: spia soltanto. Senza questo il coach non attacca mai.'}</b></p>${st.pilot?.raid?.m ? '' : '<button class="act" data-do="raidon">Accendi gli attacchi agli inattivi</button>'}` : ''}${L.length ? `<p>${L.length} rapporti nelle ultime 6 ore:</p>${Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="row"><div>${k}</div><b>${n}</b></div>`).join('')}` : '<p>Nessun rapporto nelle ultime 6 ore.</p>'}<p class="mut">Posti flotta: ${Math.max(0, slotsFree)} liberi su ${slotsMax}. Cargo a terra: ${num((s.p.l.smallCargo || 0) + (s.p.l.largeCargo || 0))}.${war ? ` Navi in programma: ${num(war[1])} ${unitName(war[0])} ${war[2]}.` : ''}</p></section>`;
}
// ---- imboscata e rientri nascosti ----
// Lune di giocatori attivi da cui una falange di livello 6 vedrebbe questa posizione. Il livello vero non è pubblico.
const eyes = at => { const c = coord(at), S = st.scan; return !c || !S ? 0 : S.ps.filter(q => q[4] && q[0] === c[0] && ring(q[1], c[1], st.server || {}) <= 35 && S.pl[q[3]][0] !== S.me.id && !(S.me.al && S.pl[q[3]][9] === S.me.al) && !/[iv]/i.test(S.pl[q[3]][2])).length; };
const traps = new Map();
// La flotta che attacca è vista per intero e, trovando navi e difese insieme, perde lasciando più detriti di quanto costi vincere.
function ambush(t, now = Date.now()) {
  const i = st.planets.findIndex(p => p.coord === t.to), f = t.m === 1 && shipsOf(t); if (!does('amb') || burnt() || !f || i < 0 || st.planets[i].moon || threats().some(x => x !== t && x.id !== t.id && assault(x) && x.to === t.to && Math.abs(x.at - t.at) < 20 * MINUTE)) return null;
  const units = plus(known({ ...ground(i, st.planets[i].l, false), probe: 0 }), palsTo(t.to, 5)), ships = Object.fromEntries(Object.entries(units).filter(([id]) => flies(id))), k = JSON.stringify([t.id, f, units]); if (!total(Object.fromEntries(FIGHT.map(id => [id, ships[id] || 0])))) return null;
  if (!traps.has(k)) {
    if (traps.size > 30) traps.clear(); const { field, mine, lose } = clash(f, units, t.from);
    traps.set(k, lose > .99 && field * .6 > mine * 1.2 && mine < .35 * msu(worth(units)) ? { field, mine, moon: Math.min(20, Math.floor(field / (st.moonPer || 1e5))) } : null);
  }
  return traps.get(k);
}
// Come finisce se chi attacca con f trova units: detriti (msu) e perdite mie, con le difese contate al 30% perché il resto si ripara.
const bouts = new Map();
function clash(f, units, from) {
  const k = JSON.stringify([f, units, from]); if (bouts.has(k)) return bouts.get(k); if (bouts.size > 40) bouts.clear();
  const u = st.server || {}, b = total(units) ? simulate({ units: f, ...techOf(from) }, { units, ...military(st.tech, st.cls), b: st.perks }, 12) : { win: 1, lose: 0, lostA: {}, lostD: {} }, part = d => Object.fromEntries(Object.entries(b.lostD).filter(([id]) => !!I[id]?.d === d));
  const deb = o => { const c = worth(o); return msu([c[0], c[1], 0]); };
  const x = { win: b.win, lose: b.lose, field: (deb(b.lostA) + deb(part(false))) * (u.debrisFactor ?? .3) + deb(part(true)) * (u.debrisFactorDef || 0), mine: msu(worth(part(false))) + msu(worth(part(true))) * .3 }; bouts.set(k, x); return x;
}
// ---- spiato o attaccato con la flotta fuori ----
const planetAt = at => st.planets.findIndex(p => p.coord === at), crowded = t => threats().some(x => x.id !== t.id && assault(x) && x.to === t.to && Math.abs(x.at - t.at) < 20 * MINUTE);
const returning = at => (st.events || []).filter(x => !x.foe && x.back && x.from === at && x.m !== 6 && x.at > Date.now()).sort((a, b) => a.at - b.at);
// Cosa cerca chi attacca: se l'impatto cade subito dopo un mio rientro aspetta la flotta, altrimenti approfitta di ciò che è a terra.
function intent(t) {
  const i = planetAt(t.to), L = returning(t.to), near = L.filter(x => x.at < t.at && t.at - x.at <= 3 * MINUTE); if (i < 0) return { kind: 'planet' };
  if ((st.trapped || []).some(v => Math.abs(v - t.at) < 5000)) return { kind: 'trap' };
  if (near.length) { const S = near.map(shipsOf); return { kind: 'return', gap: t.at - near.at(-1).at, ships: S.every(Boolean) ? S.reduce(plus, {}) : null }; }
  const g = msu(worth(flyable(seat(i)))), r = msu(seat(i).p.res) / 2; return { kind: g > r && g > 0 ? 'fleet' : 'planet', loot: r, later: L.find(x => x.at >= t.at)?.at };
}
// Quello che chi attacca trova comunque: difese, rientri che atterrano prima, compagni e rinforzi già partiti. Le navi a terra di solito partono.
const inPlace = (t, it) => [it.ships, palsTo(t.to, 5), ...(st.helps || []).filter(h => h.to === t.to).map(h => h.ships)].reduce((a, x) => plus(a, x), known(Object.fromEntries(Object.entries(ground(planetAt(t.to), st.planets[planetAt(t.to)].l, false)).filter(([id]) => !flies(id)))));
// Il rientro e le difese insieme vincono senza perdere quasi niente: nessun richiamo, il raid continua.
function stands(t) {
  const f = t.m === 1 && shipsOf(t), it = f && intent(t); if (!f || it.kind !== 'return' || !it.ships || crowded(t) || st.planets[planetAt(t.to)].moon) return false;
  const c = clash(f, inPlace(t, it), t.from); return c.lose > .99 && c.mine * 1.2 < Math.max(c.field * .6, .03 * msu(worth(it.ships)));
}
// Partenza per arrivare a un secondo preciso. Tiene, se può, una velocità più alta di riserva.
function timed(j, ships, to, land, war) {
  const s = seat(j), d = distance(coord(s.p.coord), coord(to), st.server || {}), clk = Date.now() + (st.skew || 0);
  const L = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(pct => ({ j, ships, to, land, pct, ...flight(s, ships, d, pct * 10, war, st.server || {}) })).map(x => ({ ...x, go: land - x.sec * 1000 })).filter(x => x.fuel <= s.p.res[2] && x.go - clk >= (turn() + 2) * 1000);
  return L[1] || L[0] || null;
}
// Una flotta da guerra di un altro pianeta che atterra 3 secondi prima dell'impatto. Parte solo se vince sicuro e vale più di quanto costa: detriti e flotta salvata contro perdite e carburante.
function backup(t, now = Date.now()) {
  const i = planetAt(t.to), f = t.m === 1 && shipsOf(t); if (!does('amb') || !f || i < 0 || st.planets[i].moon || t.at < now || crowded(t) || holds(t) || stands(t) || ambush(t, now) || (st.helps || []).some(h => h.id === t.id)) return null;
  const it = intent(t), base = inPlace(t, it), alone = clash(f, base, t.from); let best = null; if (it.kind === 'return' && !it.ships) return null;
  st.planets.forEach((p, j) => {
    if (j === i || !p.seen?.metal || threats().some(x => assault(x) && x.to === p.coord)) return;
    const fl = flyable(seat(j)), ships = Object.fromEntries(FIGHT.filter(id => fl[id] > 0).map(id => [id, fl[id]])); if (!total(ships)) return;
    const all = plus(base, ships), c = clash(f, all, t.from); if (!(c.lose > .99) || c.mine >= .35 * msu(worth(all))) return;
    const w = timed(j, ships, t.to, t.at - 3000, false), net = w && c.field * .6 + (it.kind === 'return' ? alone.win * msu(worth(it.ships)) : 0) - c.mine * 1.2 - w.fuel * 3; if (net > 0 && !(best?.net >= net)) best = { ...w, net, field: c.field, mine: c.mine };
  });
  return best;
}
// Un campo detriti si può raggiungere solo se esiste già. Svuotato resta invisibile fino al lunedì all'una.
const monday = (now = Date.now()) => { const d = new Date(now); d.setHours(1, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); if (d > now) d.setDate(d.getDate() - 7); return +d; };
const fieldAt = at => (st.ghost || {})[at] > monday() || (st.debris || []).some(x => x.at === at);
// Riciclatrici fuori prima dell'impatto e sui detriti 2 secondi dopo: non le perdo, e raccolgono quello che la battaglia lascia.
function sweep(t, now = Date.now()) {
  const i = planetAt(t.to), f = [1, 2].includes(t.m) && shipsOf(t); if (!does('deb') || !f || i < 0 || t.at < now || crowded(t) || !fieldAt(t.to) || held('f.' + SWEEP(t.to))) return null;
  const { field } = clash(f, inPlace(t, intent(t)), t.from), out = [];
  st.planets.forEach((p, j) => {
    const s = seat(j), n = Math.min(s.p.l.recycler || 0, Math.ceil(field / room(s, 'recycler'))); if (!(n > 0) || onMoon(j)) return;
    const w = timed(j, { recycler: n }, t.to, t.at + 2000, true), gain = w && Math.min(field, n * room(s, 'recycler')) - w.fuel * 3; if (gain > 3000) out.push({ ...w, gain });
  });
  return out.sort((a, b) => b.gain - a.gain)[0] || null;
}
const SWEEP = at => `Riciclatrici sui detriti di ${at}`, HELP = at => `Rinforza ${at}`;
const early = () => Math.max(34, turn() * 3 + 16) * 1000; // quanto prima svegliarsi per una partenza al secondo
const scoops = () => st.planets.some(p => (p.l.recycler || 0) + (p.moon?.l?.recycler || 0) > 0);
// Attacco appena arrivato su un mio pianeta: i detriti si guardano subito, prima che li raccolga lui.
const wrecks = now => does('deb') && canRaid() && scoops() ? (st.foes || []).filter(f => [1, 2].includes(f.m) && !f.gone && f.at < now - 2000 && now - f.at < 5 * MINUTE && planetAt(f.to) >= 0) : [];
// Le mosse a tempo di un attacco: rinforzo, riciclatrici, richiamo del rinforzo se l'attacco cambia.
function support(now) {
  const clk = now + (st.skew || 0); st.helps = (st.helps || []).filter(h => h.land > clk);
  for (const f of (st.foes || []).filter(f => f.m === 6 && !f.told && now - f.at < 20 * MINUTE && planetAt(f.to) >= 0)) {
    f.told = 1; const b = returning(f.to).at(-1), i = planetAt(f.to); if (b) pilotNote(`Ti spiano ${st.planets[i].name} mentre la flotta è fuori, rientra alle ${clock(b.at).slice(0, 5)}. Non la richiamo per una spiata: ${exposed(i) ? 'spendo le risorse a terra e ' : 'a terra c\'è poco da rubare, '}controllo ogni 2 minuti fino al rientro.`);
  }
  for (const h of st.helps) {
    const t = threats().find(t => t.id === h.id), why = (st.foes || []).some(f => f.id === h.id && f.gone) ? 'l\'attacco è stato ritirato' : t && (JSON.stringify(t.ships) !== h.sig || crowded(t)) ? 'l\'attacco è cambiato' : '';
    if (why && h.land > clk + 5000 && !held('r' + h.id)) { const s = callBack({ id: h.id, m: 4, to: h.to, from: h.from, hit: h.land }, why); if (s) return s; }
  }
  const go = (w, name, k, m, more) => { // parte al secondo giusto: prima si aspetta riaprendo la Panoramica
    const left = w.go - clk, p = st.planets[w.j]; if (left > early()) return null;
    if (left > (turn() + 14) * 1000) { tour.waits = (tour.waits || 0) + 1; return tour.waits < 15 ? { go: 'overview', cp: +p.pid } : null; }
    decide(); if (slotsFree < 1) { hold('f.' + name, 3); pilotNote(`${name}: nessun posto flotta libero.`); return null; }
    const q = `&cp=${cpOf(p.coord)}&type=5&type=${w.pct}&type=0&type=0&type=0&type=0&type=${now % 1e9}&type=${Math.round(w.land / 1000)}${coord(w.to).map((x, n) => `&${['galaxy', 'system', 'position'][n]}=${x}`).join('')}&type=${m === 8 ? 2 : 1}&mission=${m}${Object.entries(w.ships).map(([id, n]) => `&am${GID[id]}=${Math.floor(n)}`).join('')}`;
    tour.pend = { fly: true, q, t: name, k, pid: String(cpOf(p.coord)), ...more }; tour.here = ''; return { fly: q };
  };
  for (const t of threats().filter(t => [1, 2].includes(t.m))) {
    const b = !held('f.' + HELP(t.to)) && backup(t, now), s = b && go(b, HELP(t.to), 'amb', 4, { help: { id: t.id, sig: JSON.stringify(t.ships), from: st.planets[b.j].coord, to: t.to, land: b.land, ships: b.ships } }); if (s) return s;
    const w = !(st.did?.[SWEEP(t.to)] > now - 20 * MINUTE) && sweep(t, now), z = w && go(w, SWEEP(t.to), 'deb', 8); if (z) return z;
  }
  for (const f of wrecks(now)) {
    const [g, y] = coord(f.to), x = decide().find(x => x.t === `Raccogli i detriti a ${f.to}`), k = 'w' + f.id;
    if (!((st.looked || {})[`${g}:${y}:`] > f.at + 1000)) { if (tour.seen[k]) continue; tour.seen[k] = 1; tour.here = ''; return { go: 'galaxy', cp: +st.planets[planetAt(f.to)].pid, g, s: y }; }
    if (x && slotsFree > new Set(threats().filter(assault).map(t => t.to)).size && !held('f.' + x.t)) { const q = queryOf(x).replace('type=N', `type=${now % 1e9}`); tour.pend = { fly: true, q, t: x.t, k: 'deb', pid: q.match(/&cp=(\d+)/)[1] }; tour.here = ''; return { fly: q }; }
  }
  return null;
}
// Le stesse decisioni a parole, per la scheda dell'attacco.
function aimText(t) {
  const it = intent(t), b = backup(t), w = sweep(t), i = planetAt(t.to); if (i < 0 || it.kind === 'trap') return '';
  const what = it.kind === 'return' ? `<b>Cerca il tuo rientro:</b> colpisce ${Math.max(1, Math.round(it.gap / 1000))} secondi dopo che la flotta atterra.` : it.kind === 'fleet' ? '<b>Cerca le navi a terra:</b> valgono più delle risorse.' : `<b>Cerca le risorse:</b> ${it.later ? `la tua flotta rientra dopo, alle ${clock(it.later)}, e non la può colpire.` : 'non c\'è una flotta che rientra in quel momento.'} Può portare via circa ${brief(it.loot)}.`;
  const helped = (st.helps || []).some(h => h.id === t.id), todo = helped ? 'Il rinforzo è in volo e atterra 3 secondi prima.' : holds(t) ? 'Bastano le difese: non muovo niente.' : stands(t) ? 'Rientro e difese insieme vincono: la flotta non si richiama.' : b ? `Rinforzo da ${esc(st.planets[b.j].name)}: parte alle ${clock(b.go)}, vince e rende circa ${brief(b.net)}.` : it.kind === 'return' ? 'Se la flotta è ancora all\'andata la richiamo prima. Se sta già tornando, l\'orario non si cambia: metto le risorse in difese.' : it.kind === 'fleet' ? '' : shipsOf(t) ? 'Un rinforzo costerebbe più di quanto salva: spendo le risorse prima dell\'impatto.' : 'Non vedo quante navi sono: spendo le risorse e non rischio altre flotte.';
  return `<p>${what} ${todo}${w ? ` Riciclatrici fuori alle ${clock(w.go)}, sui detriti 2 secondi dopo l'impatto.` : ''}</p>`;
}
// Dove va e quando arriva un volo già scritto.
function wayHome(q, at, trap) {
  const now = Date.now(), n = k => +(q.match(new RegExp(`&${k}=(\\d+)`))?.[1] || 0), i = st.planets.findIndex(p => p.coord === at), m = n('mission'); if (i < 0 || (!trap && (m !== 4 || !eyes(at)))) return null;
  const to = [n('galaxy'), n('system'), n('position')], sh = Object.fromEntries([...q.matchAll(/&am(\d+)=(\d+)/g)].map(x => [CODE[x[1]], +x[2]])), pct = +(q.match(/&type=5&type=(\d+)/)?.[1] || 10) * 10, f = flight(seat(i), sh, distance(coord(at), to, st.server || {}), pct, m === 1, st.server || {}), last = Math.max(...threats().filter(t => assault(t) && t.to === at).map(t => t.at));
  const land = trap ? trap.at - 3000 : last + 60000 + Math.floor(Math.random() * 120) * 1000; if (!f || !(land > now) || f.sec * 1000 < (land - now) / 2 + 20000) return null; // il richiamo deve cadere prima dell'arrivo
  return { id: `h${now}`, trap: trap?.id, from: at, to: to.join(':'), m, sec: f.sec, land, sig: trap ? JSON.stringify(trap.ships) : '' };
}
const recallTime = h => (h.land + h.s) / 2;
// Richiama al secondo giusto: chi torna impiega quanto ha già volato. Il gioco scrive l'ora di rientro accanto al pulsante, e da lì si ricava la partenza esatta.
function overnight(q) {
  const now = Date.now(), n = k => +(q.match(new RegExp(`&${k}=(\\d+)`))?.[1] || 0), cp = String(n('cp')), i = st.planets.findIndex(p => p.pid === cp || p.moon?.id === cp), to = [n('galaxy'), n('system'), n('position')]; if (i < 0 || !st.planets.some(p => p.coord === to.join(':'))) return null;
  const sh = Object.fromEntries([...q.matchAll(/&am(\d+)=(\d+)/g)].map(x => [CODE[x[1]], +x[2]])), pct = +(q.match(/&type=5&type=(\d+)/)?.[1] || 10) * 10, f = flight(seat(i), sh, distance(coord(st.planets[i].coord), to, st.server || {}), pct, false, st.server || {}); if (!f || f.sec < 1200) return null;
  return { id: `h${now}`, night: 1, from: st.planets[i].coord, to: to.join(':'), m: 4, sec: f.sec, land: Math.min(now + 2 * f.sec * 1000 - (900 + Math.floor(Math.random() * 600)) * 1000, Math.max(airTill, now + 40 * MINUTE) + Math.floor(Math.random() * 600) * 1000) }; // ogni notte un minuto diverso
}
function comeHome(now) {
  const clk = now + (st.skew || 0);
  for (const h of [...(st.homes || [])]) {
    if (h.trap) { const t = threats().find(t => t.id === h.trap); if (h.land > clk && (!t || JSON.stringify(t.ships) !== h.sig || threats().some(x => x.id !== h.trap && assault(x) && x.to === h.from && Math.abs(x.at - h.land) < 20 * MINUTE))) { h.trap = 0; if (t) { h.land = Math.max(...threats().filter(x => assault(x) && x.to === h.from).map(x => x.at)) + 90000; pilotNote(`Imboscata su ${h.from} annullata: l'attacco è cambiato. La flotta rientra dopo.`); } else h.land = Math.max(clk + 60000, 2 * clk - h.s + 40000); } else if (t && Math.abs(t.at - 3000 - h.land) > 900) h.land = t.at - 3000; }
    let R = recallTime(h); if ((h.night ? h.s + h.sec * 1000 - 5000 : R + 4000) < clk) { // di notte basta richiamarla prima che arrivi, un'imboscata vuole il secondo esatto
      st.homes = st.homes.filter(x => x !== h); if (h.m === 4) pilotNote(`Flotta da ${h.from}: richiamo saltato, arriva a ${h.to} e poi la riunisco.`); continue; }
    if (R - clk > Math.max(30, turn() * 2 + 16) * 1000 || (h.n || 0) > 14 || tour.seen?.['way' + h.id] > 2) continue;
    const open = () => { h.n = (h.n || 0) + 1; tour.seen['way' + h.id] = (tour.seen['way' + h.id] || 0) + 1; moves = null; return { go: 'movement', cp: cpOf(h.from) }; }; if (tour.page !== 'movement' || !moves) return open();
    const f = moves.filter(f => f.m === h.m && !f.back && f.rec && f.to === h.to && Math.abs(f.at - h.s - h.sec * 1000) < 90000).sort((a, b) => Math.abs(a.at - h.s - h.sec * 1000) - Math.abs(b.at - h.s - h.sec * 1000))[0]; if (!f) return open();
    if (f.ret !== null && f.t0) { let ret = 2 * f.t0 - h.s; const off = ((ret / 1000 - f.ret) % 3600 + 5400) % 3600 - 1800; ret -= off * 1000; const s = 2 * f.t0 - ret; if (Math.abs(s - h.s) < 120000) { h.s = s; R = recallTime(h); } }
    if (h.night) { tour.pend = { call: true, to: h.to, id: '', way: h.id, night: 1, why: 'torna a casa prima di atterrare' }; return { t: f.id, n: 0, l: 0 }; }
    if (R - clk > 14000) return open();
    if (h.trap) st.trapped = [...(st.trapped || []).slice(-10), h.land + 3000];
    tour.pend = { call: true, to: h.to, id: '', way: h.id, why: h.trap ? `rientra alle ${clock(h.land)}, 3 secondi prima dell'impatto` : `rientra alle ${clock(h.land)}, dopo l'attacco` }; return { t: f.id, n: 0, l: Math.max(Math.ceil(clk / 1000), Math.floor(R / 1000)) };
  }
  return null;
}
// ---- con i compagni di alleanza ----
// Un attacco che da solo non reggo: si chiede una difesa al compagno attivo più vicino, una volta sola.
function askHelp(now) {
  if (!does('acs') || !st.scan?.me?.al) return null;
  for (const t of threats().filter(x => [1, 2].includes(x.m) && x.at - now > 15 * MINUTE && !(st.asked ||= {})[x.id] && !holds(x) && !ambush(x, now))) {
    const c = coord(t.to), a = allies(st.scan, t.to, st.server || {}, 3).find(a => !Object.values(st.asked).some(y => y.who === a.id && now - y.at < 6 * H)); st.asked = { ...Object.fromEntries(Object.entries(st.asked).slice(-30)), [t.id]: { at: now, who: a?.id || 0 } }; if (!a || !c) continue;
    tour.pend = { msg: `${t.id}:a`, who: a.id, n: a.name }; tour.here = '';
    return { fly: `&cp=${int(st.planets[home()].pid)}&type=8&type=4&type=${int(a.id)}&type=${now % 1e9}${c.map(x => `&type=${x}`).join('')}&type=${Math.floor(t.at / 1000)}&type=1&mission=3` };
  }
  return null;
}
// Messaggi dei compagni: si riconoscono coordinate e poche parole. Un messaggio non fa mai partire niente da solo, fa solo guardare prima: decidono spiata e simulazione.
// Amici e le loro alleanze, da non spiare né attaccare.
function befriend() { const m = st.scan?.me; if (!m) return; m.pals = st.pals || []; m.palAl = [...new Set((st.scan.pl || []).filter(x => x[9] && m.pals.includes(x[1])).map(x => x[9]))]; }
// Chi ti scrive, in una riga: quanto è forte, quanto è vicino e se oggi può attaccarti.
function whois(f) {
  const me = st.scan?.me, u = st.server || {}, k = me ? shielded(st.scan, u) : 0, d = Math.min(Infinity, ...st.planets.flatMap(p => { const a = coord(p.coord); return a ? f.at.map(coord).filter(b => b && b[0] === a[0]).map(b => ring(a[1], b[1], u)) : []; }));
  return `${num(f.pts)} punti${f.rank ? ` (posizione ${num(f.rank)})` : ''}, ${num(f.mil)} militari${f.al ? `, alleanza ${esc(f.al)}` : ', senza alleanza'}. ${d < Infinity ? `Il suo pianeta più vicino è a ${d} sistemi.` : 'Non ha pianeti nella tua galassia.'}${!me ? '' : k && f.pts > me.pts * k ? ' Oggi non può attaccarti: ha troppi punti più di te.' : f.mil > me.mil ? ' Può attaccarti ed è più armato di te.' : ' Può attaccarti, ma è meno armato di te.'}`;
}
function heard(x) {
  const pal = x.al || (st.scan?.mates || []).some(m => m[1] && m[1] === x.who), t = String(x.t || ''), at = t.match(/\b\d{1,2}:\d{1,3}:\d{1,2}\b/)?.[0] || ''; if (!pal) return '';
  if (/difes|difend|aiut|help|sos\b|mi attacc|def\b/i.test(t)) { note('m', `${x.who || 'Un compagno'} chiede aiuto${at ? ` su ${at}` : ''}: decidi tu se mandare una difesa`, Date.now(), 0); return 'help'; }
  if (/grupp|\bacs\b|\baks\b|unisc|unit[ei]|insieme|attacc/i.test(t)) { if (st.pilotSkip) delete st.pilotSkip.groups; note('m', `${x.who || 'Un compagno'} parla di un attacco${at ? ` su ${at}` : ''}: cerco il gruppo al prossimo giro`, Date.now(), 0); return 'group'; }
  return '';
}
// Che cosa fare insieme: unirsi a un gruppo aperto, oppure aprirne uno contro chi si batte solo in due.
function together(fi, now) {
  const u = st.server || {}, s = seat(fi), a = coord(s.p.coord), out = [], mine = Object.fromEntries([...CARGO, ...FIGHT].filter(id => s.p.l[id] > 0).map(id => [id, s.p.l[id]])); if (!a || !total(Object.fromEntries(FIGHT.map(id => [id, mine[id] || 0])))) return out;
  const no = at => { const x = ownerAt(at); return !x || mineAt(at) || /[vba]/i.test(x[2]) || (st.scan.me.al && x[9] === st.scan.me.al) || tooStrong(st.scan, at, u); };
  const fresh = at => (st.reports || []).find(r => r.at === at && !r.moon && now - r.time < 20 * MINUTE);
  const share = (r, others, n) => { // il mio conto: perdite in proporzione alle navi, bottino diviso tra i giocatori
    const all = plus(mine, others), t = tryFleet(s, r, all, u, 5), lost = msu(worth(Object.fromEntries(Object.entries(t.lostA || {}).map(([id, k]) => [id, k * (mine[id] || 0) / all[id]])))) * (u.learn?.loss || 1);
    return { win: t.win, gain: msu(t.take) / n + msu([...t.harvest, 0]) / n - lost }; };
  for (const g of (st.groups?.l || []).filter(g => g.type === 1 && g.at > now + 4 * MINUTE && now - st.groups.at < 60 * MINUTE)) {
    if (no(g.to)) continue; const d = distance(a, coord(g.to), u), left = (g.at - now) / 1000 - 90, sp = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(p => ({ p, f: flight(s, mine, d, p, true, u) })).find(x => x.f && x.f.sec <= left && x.f.fuel <= s.p.res[2]); if (!sp) continue; // si arriva in tempo senza rallentare i compagni
    const r = fresh(g.to); if (!r || r.hidFleet || r.hidDef) { if (s.p.l.probe > 0) out.push({ v: 757, at: g.to, spy: 1, t: `Spia ${g.to}, gruppo`, w: 'Un compagno lo attacca: guardo se conviene unirsi.', b: prep('Prepara la spiata', fi, g.to, 1, 6, { probe: Math.min(5, s.p.l.probe) }, 'Controlla Spionaggio|Poi premi Invia tu') }); continue; }
    const P = palsTo(g.to, 2), n = 1 + Math.max(1, (st.pals || []).filter(x => x.m === 2 && x.to === g.to).length), v = share(r, P, n); if (v.win < .99 || v.gain - sp.f.fuel * 3 <= 0) continue;
    out.push({ v: 759, at: g.to, t: `Unisciti al gruppo su ${g.to}`, w: `Vittoria ${Math.round(v.win * 100)}%, la tua parte circa ${num(v.gain)}. Impatto alle ${clock(g.at)}.`, b: prep('Prepara la mia flotta', fi, g.to, 1, 2, mine, 'Controlla il gruppo e Attacco di gruppo|Poi premi Invia tu', { speed: sp.p / 10 }) });
  }
  for (const r of (st.reports || []).filter(r => !r.moon && now - r.time < 20 * MINUTE && !r.hidFleet && !r.hidDef && !noTech(r) && total(known({ ...r.fleet, ...r.def })) && (r.idle || sleepy(r.at)) && !(now - (st.did?.[`Attacco insieme su ${r.at}`] || 0) < 12 * H)).slice(0, 6)) {
    if (no(r.at) || verdict(r, fi).v === 'go' || !allies(st.scan, r.at, u, 1).length) continue; const v = share(r, mine, 2); if (v.win < .99) continue;
    const d = distance(a, coord(r.at), u), L = [100, 80, 60, 50, 40, 30, 20, 10].map(p => ({ p, f: flight(s, mine, d, p, true, u) })).filter(x => x.f && x.f.fuel <= s.p.res[2]), sp = L.find(x => x.f.sec >= 2700) || L.at(-1); if (!sp || sp.f.sec < 1200 || v.gain - sp.f.fuel * 3 <= 0) continue; // i compagni devono avere il tempo di unirsi
    out.push({ v: 742, at: r.at, t: `Attacco insieme su ${r.at}`, w: `Da solo non basta, con un compagno come te sì. Parto piano (${dur(sp.f.sec / 3600)}), invito i vicini e torno indietro se nessuno si unisce.`, b: prep('Prepara questo attacco', fi, r.at, 1, 1, mine, 'Controlla Attacco|Poi invita un compagno da Difesa', { speed: sp.p / 10 }) }); break;
  }
  return out;
}
// ---- luna e flotte: dove tenerle ----
// Il pianeta migliore per la luna: dove sta la flotta, dove una falange coprirebbe chi ti attacca e i tuoi altri pianeti.
function moonSpots() {
  const u = st.server || {}, R = 35, near = (a, b) => a && b && a[0] === b[0] && ring(a[1], b[1], u) <= R, foes = new Set((st.foes || []).filter(f => f.from && [1, 2, 9].includes(f.m)).map(f => f.from)), fi = mainFleet();
  return st.planets.map((p, i) => { const c = coord(p.coord), own = st.planets.filter((q, k) => k !== i && near(c, coord(q.coord))).length, bad = [...foes].filter(x => near(c, coord(x))).length, act = st.scan ? new Set(st.scan.ps.filter(q => near(c, q) && st.scan.pl[q[3]][7] > 0 && !/[iv]/i.test(st.scan.pl[q[3]][2]) && st.scan.pl[q[3]][0] !== st.scan.me.id).map(q => q[3])).size : 0; return { p, i, own, bad, act, seen: eyes(p.coord), v: (i === fi ? 6 : 0) + own * 3 + bad * 4 + Math.min(5, act / 10) - (doomed(i) ? 99 : 0) }; }).filter(x => !x.p.moon).sort((a, b) => b.v - a.v);
}
function moonPlan() {
  const L = moonSpots(), x = L[0]; if (!x) return ''; const u = st.server || {}, per = st.moonPer || 1e5, df = u.debrisFactor || .3, T = threats().map(t => [t, ambush(t)]).find(y => y[1]?.moon);
  return `<section class="card"><b class="t">Prossima luna: ${esc(x.p.name)} <span class="mut">${esc(x.p.coord)}</span></b><p>${[x.i === mainFleet() ? 'è dove sta la flotta' : '', x.own ? `da lì una falange copre ${x.own === 1 ? 'un altro tuo pianeta' : `altri ${x.own} tuoi pianeti`}` : '', x.bad ? `e ${x.bad === 1 ? 'un pianeta' : `${x.bad} pianeti`} da cui ti hanno attaccato` : '', `${x.act} giocatori attivi con navi nel raggio di una falange 6`].filter(Boolean).join(', ')}.</p>
    <p>${x.seen ? `<b>${x.seen === 1 ? 'Una luna nemica può' : `${x.seen} lune nemiche possono`} vedere questo pianeta</b> con una falange di livello 6. Nei salvataggi uso lo Schieramento e lo richiamo: secondo le guide un rientro così non si vede.` : st.scan?.ps?.some(q => q.length > 4) ? '<span class="ok">Nessuna luna di giocatori attivi entro 35 sistemi.</span>' : 'Le lune nemiche compaiono con la prossima lettura dell\'universo.'}</p>
    ${T ? `<p class="ok"><b>L'attacco in arrivo può darti la luna:</b> l'imboscata lascerebbe detriti per il ${T[1].moon}%.</p>` : ''}
    <ol><li><b>Con un attacco nemico, gratis:</b> la battaglia sul tuo pianeta può creare la luna a te, chiunque perda le navi. È quello che cerca l'Imboscata: ${num(per * 5)} detriti danno il 5%.</li><li><b>Con un compagno più forte, più sicura:</b> servono circa ${num(Math.ceil(per * 20 / (4000 * df)))} Caccia leggeri fermi lì, che lui distrugge. Accordatevi prima su chi ricicla: concordare attacchi ha regole diverse in ogni universo, leggile.</li><li><b>Mai a colpi piccoli:</b> dieci tentativi al 2% costano come uno al 20% e riescono quasi uguale, ma una luna nata con pochi detriti è più piccola.</li></ol><p class="mut">${st.moonPer ? `Misurato qui: 1% ogni ${num(per)} detriti.` : 'Uso 1% ogni 100.000 detriti. Le fonti non concordano: appena leggo una battaglia con la percentuale correggo.'} ${L[1] ? `Seconda scelta: ${esc(L[1].p.name)}.` : ''}</p></section>`;
}
function balanceCard() {
  if (!st.auto || st.planets.length < 2) return ''; const h = home(), B = ledger(), pc = (a, b) => b > 0 ? `${Math.min(100, Math.round(a / b * 100))}%` : '-', cell = (ok, t) => `<td class="${ok ? 'ok' : ''}">${t}</td>`;
  return `<h2>Bilancio dell'impero</h2><section class="card"><p>Quanto ha ogni pianeta di quello che gli serve <b>al suo livello</b>. I Cargo devono portare via tutto quello che si accumula, contando la crescita di domani. Le difese seguono miniere e vicini pericolosi. La flotta da guerra sta sul pianeta madre e serve a tutti: apre i bersagli difesi, protegge e distrugge altre flotte.</p>
    <div style="overflow-x:auto"><table class="fl"><tr><th></th><th>Miniere</th><th>Cargo</th><th>Difese</th></tr>${B.map(x => { const p = st.planets[x.i]; return x.skip ? `<tr><td>${esc(p.name)}</td><td colspan="3">da leggere</td></tr>` : `<tr><td>${esc(p.name)}</td>${cell(x.up, `${p.l.metal || 0}-${p.l.crystal || 0}-${p.l.deut || 0}`)}${x.i === h ? cell(army().part >= .4, `flotta ${pc(army().have, army().want)}`) : cell(x.lack <= .3 * x.want, x.extra ? `100%, ${x.extra} in più` : pc(x.want - x.lack, x.want))}${cell(x.wall.part >= .6, pc(x.wall.have, x.wall.need))}</tr>`; }).join('')}</table></div>
    <p>${waiting.length ? `<b>Prossimo pianeta: aspetta.</b> Prima si sistemano ${waiting.map(x => `${esc(x.n)} (${x.l.join(', ')})`).join('; ')}. Vale solo per i pianeti appena fondati, al massimo ${dur(240 / (st.speed || 1))}.` : '<span class="ok">Si può puntare a un altro pianeta: le difese che mancano crescono intanto.</span>'}</p>
    <p><b>Lista unica dell'impero.</b> Ogni spesa di ogni pianeta, difese e navi comprese, è misurata in quante ore si ripaga: vince la più corta. Le risorse vanno prima lì.</p><ol>${agenda().slice(0, 12).map(x => `<li><b>${label(x)}</b>, ${esc(st.planets[x.i].name)}: ${x.pay < 1 ? 'subito' : x.pay > 1e5 ? 'quando avanza' : dur(x.pay)}</li>`).join('')}</ol>
    ${(L => L.length ? `<p><b>Voli, sullo stesso metro.</b> Quanto renderebbe ogni ora se tutta la flotta facesse solo quello: serve a confrontarli, parte prima il più alto.</p><ol>${L.slice(0, 8).map(x => `<li>${esc(x.t)}: ${num(Math.round(x.y / 1000) * 1000)} l'ora</li>`).join('')}</ol>` : '')(decide().filter(x => x.y > 0))}</section>`;
}
function fleetCard() {
  if (!st.auto || !st.planets.length) return ''; const fi = mainFleet(), n = st.planets.length, w = k => { const l = st.planets[k].l, m = st.planets[k].moon?.l || {}; return FIGHT.reduce((a, id) => a + ((l[id] || 0) + (m[id] || 0)) * msu(cost(id, 1)), 0); }, d = k => msu(worth(Object.fromEntries(Object.keys(I).filter(id => I[id].d).map(id => [id, st.planets[k].l[id] || 0])))), all = st.planets.reduce((a, _, k) => a + w(k), 0), prod = st.planets.reduce((a, _, k) => a + msu(production(sim(k))), 0) * 24, goal = Object.entries(need?.t || {}).filter(([id]) => WARSHIP.test(id));
  return `<h2>Flotte e difese</h2><section class="card"><b class="t">Una flotta madre, difese ovunque</b><p>Base: <b>${esc(st.planets[fi].name)}</b>. Unita vince più scontri e perde meno. Le colonie tengono difese contro i ladri e i cargo per mettere in salvo le risorse.</p>
    ${st.planets.map((p, k) => `<div class="row"><div><b>${esc(p.name)}</b> <span class="mut">${k === fi ? 'flotta madre' : 'difese e cargo'}</span><div class="mut">Guerra ${brief(w(k))}, difese ${brief(d(k))}${eyes(p.coord) ? `, visto da ${eyes(p.coord) === 1 ? 'una luna' : `${eyes(p.coord)} lune`}` : ''}${targeted(k).length ? ', <b>sotto tiro</b>' : ''}</div></div></div>`).join('')}
    <p>Flotta da guerra: ${all ? `vale ${(all / Math.max(1, prod)).toLocaleString('it-IT', { maximumFractionDigits: 1 })} giorni di produzione` : 'ancora nessuna'}. ${n < 2 ? 'Cresce dal secondo pianeta, quando c\'è dove metterla in salvo.' : `Obiettivo ora: ${goal.length ? goal.map(([id, x]) => `${num(x)} ${unitName(id)}`).join(', ') : 'nessuno'}.`}</p>
    <details><summary>Perché così</summary><ul><li>Un pianeta attaccato senza flotta: le difese scoraggiano chi ruba, le risorse partono con i cargo. Contro chi è troppo forte non si spende di più.</li><li>La flotta madre combatte in casa solo se vince: rientra pochi secondi prima dell'impatto.</li><li>Un rientro già in volo non si può accelerare né rallentare: conta scegliere prima missione e orario. All'andata invece si può richiamare.</li><li>Con due lune o più, la flotta si sposta da luna a luna: lì la falange non vede.</li><li>Con un impero grande si potrà dividere in due, una metà sempre in salvo.</li></ul></details></section>`;
}
// Attacco di gruppo: chi crea il gruppo invita i compagni, chi si unisce può rallentarlo al massimo del 30% del tempo che manca.
function groupCard() {
  const mates = st.scan?.mates || [], own = (st.events || []).filter(x => !x.foe && !x.back && x.m === 1 && x.at > Date.now() + 5 * MINUTE), G = (st.groups?.l || []).filter(x => x.at > Date.now()), m = mainFleet(), s = seat(m), w = Object.fromEntries(Object.entries(flyable(s)).filter(([id]) => !['probe', 'recycler', 'colony'].includes(id)));
  if (!st.scan?.me?.al && !G.length) return '';
  return `<h2>Attacchi di gruppo</h2><section class="card">${own.length && mates.length ? `<p>Apri un tuo attacco ai compagni:</p><label>Chi inviti<select id="mate">${mates.map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('')}</select></label>${own.map(x => orderBtn(`Invita all'attacco su ${esc(x.to)}`, 'union', cpOf(x.from), coord(x.to), { t: `Gruppo per ${x.to}`, mate: 1 }, 'Il compagno scelto vedrà bersaglio e orario del tuo attacco e potrà unirsi.')).join('')}` : `<p class="mut">${mates.length ? 'Quando hai un attacco in volo, da qui lo apri ai compagni.' : 'Non leggo ancora i compagni di alleanza: arrivano con il prossimo aggiornamento della classifica.'}</p>`}
    ${G.map(g => { const left = (g.at - Date.now()) / 1000, d = distance(coord(s.p.coord), coord(g.to), st.server || {}), t = p => total(w) ? flight(s, w, d, p, true, st.server || {})?.sec : Infinity, sp = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].find(p => t(p) <= left - 60) || (t(100) <= (left - 60) * 1.3 ? 100 : 0); return `<div class="row"><div><b>${esc(g.n || 'Gruppo')}</b> su ${esc(g.to)}<div class="mut">Impatto alle ${clock(g.at)}. ${sp ? `Ci arrivi al ${sp}%.` : 'Non arrivi in tempo.'}</div></div></div>${sp ? prep('Prepara la mia flotta', m, g.to, g.type, 2, w, 'Controlla il gruppo e Attacco di gruppo|Poi premi Invia tu', { speed: sp / 10 }) : ''}`; }).join('')}
    ${orderBtn('Cerca gruppi a cui unirmi', 'groups', st.planets[home()]?.pid, [0], { t: 'Gruppi' })}<p class="mut">${st.groups ? `Ultima ricerca ${when(st.groups.at)}${st.groups.no ? `: ${esc(st.groups.no)}` : ''}. ` : ''}Accordati prima in chat: con chi vai e contro chi lo decidi tu.</p></section>`;
}
// Premi delle Direttive, dalla Panoramica del pianeta principale perché le risorse arrivano lì. Con un attacco in arrivo si aspetta. Ogni 12 ore si guarda comunque: il premio di fine capitolo non ha un numero nel menu.
function situation(light) { // solo voci elencate qui: quello che si aggiunge in futuro non esce per sbaglio
  const keep = ['v', 'game', 'auto', 'speed', 'rspeed', 'server', 'cls', 'goal', 'sleep', 'wake', 'daily', 'rest', 'burn', 'ring', 'guard', 'pace', 'pilot', 'pilotPause', 'allyOn', 'tech', 'jobs', 'directives', 'prize', 'prizeAt', 'round', 'rounds', 'began', 'due', 'full', 'late', 'last', 'slots', 'noPos'];
  const names = [...st.planets.map(p => p.name), ...(st.oldNames || []), ...Object.values(st.known || {}).map(x => x.n), ...(st.reports || []).map(x => x.name)].filter(x => x && x.length > 1).sort((a, b) => b.length - a.length), mine = n => st.planets.findIndex(p => p.name === n), clean = t => names.reduce((x, n) => x.split(n).join(mine(n) < 0 ? '•' : `\u0001${mine(n) + 1}`), String(t || '')).replace(/\d+:\d+:\d+/g, c => { const i = st.planets.findIndex(p => p.coord === c); return i < 0 ? `bersaglio ${tag(c)}` : `\u0001${i + 1}`; }).replace(/\u0001/g, 'P'); // P1, P2… = i miei pianeti in ordine, così chi legge sa di quale si parla
  // perché ogni coda è libera o ferma, e i voli: numeri e tipi di missione, senza nomi né coordinate
  const now = Date.now(), min = t => Math.round((t - now) / 60000), piani = st.planets.map((_, i) => { if (unread(i).length) return { mancano: unread(i) }; const s = sim(i), P = planFor(i, 20), go = startable(s, P.filter(auto), busyOn(i), i === home(), auto), g = currentGoal(s); return { meta: [g.n, g.t], piano: P.map(x => [x.id, x.n, +x.start.toFixed(2), ...x.cost.map(Math.round)]), parte: Object.values(go).map(x => [x.id, x.n]), energia: energy(s), ripaga: bestMine(s) }; });
  const seen = [], tag = at => { const k = seen.indexOf(at); return k < 0 ? seen.push(at) - 1 : k; }; // stesso numero = stesso bersaglio
  const show = ['simulatore', 'esitosimulatore', 'mercante', 'specie', 'ricercaspecie'].filter(k => st.pageAt?.[k] > now - 12 * H).map(k => st.pages?.[k]).filter(Boolean); // le pagine che il coach non ha capito, già senza nomi né codici
  const extra = { ora: now, prova: (x => x && { ...x, at: min(x.at) })(crossCheck(now)), fermi: Object.entries(st.pilotSkip || {}).filter(x => x[0].startsWith('f.') && x[1] > now).slice(0, 20).map(x => [clean(x[0].slice(2)), min(x[1])]), fuga: (() => { const x = shelter(now); return [slotsFree, x.keep, x.G.length, x.soon, clean(x.danger), st.planets.map((_, i) => { const w = warningOf(i); return [Math.round(w.t / MINUTE), w.d ?? -1, Math.round((w.sec || 0) / 60)]; }), x.strict ? 1 : 0]; })(), forum: st.forum ? { in: st.forum.in, at: min(st.forum.at || 0), no: st.forum.no || '', n: st.forum.n || 0, sub: (st.forum.sub || []).map(x => [x[0], clean(x[1])]), L: st.forum.L.slice(0, 24).map(x => [x.b, clean(x.n), min(x.t), matters(x) ? 1 : 0, clean(x.x).slice(0, 160)]) } : 0, messaggi: st.msgs ? [min(st.msgs[0]), ...st.msgs.slice(1, 5), min(st.msgs[5]), ...st.msgs.slice(6)] : 0, partiti: Object.fromEntries(Object.entries(st.gone || {}).map(([k, t]) => [k, min(t)])), ...(show.length ? { pagine: show.map(x => x.slice(0, Math.floor(36000 / show.length))) } : {}), simulatore: st.arena ? { ...st.arena, at: min(st.arena.at), no: clean(st.arena.no) } : 0, cervello: st.planets.map((p, i) => p.seen?.metal ? offers(sim(i)).sort((a, b) => a.pay - b.pay).slice(0, 6).map(x => [x.n, +x.pay.toFixed(1), x.t]).concat([['miniera', +bestMine(sim(i)).payback.toFixed(1), bestMine(sim(i)).id]]) : 0), agenda: agenda(3).slice(0, 12).map(x => [x.i, x.id, x.n, +(+x.pay).toFixed(1), +x.start.toFixed(2)]), voliResa: decide().filter(x => x.y !== undefined).slice(0, 8).map(x => [clean(x.t).replace(/\d+:\d+:\d+/g, 'x'), Math.round(x.y)]), bottino: lootRate().map(Math.round), mercante: st.mer && { ora: min(st.mer.at), prezzo: st.mer.price || 0, massimo: Math.round(merchantOrder()[1]), oggi: st.merDay === new Date().toDateString() ? 1 : 0, no: clean(st.mer.no || ''), speso: Math.round(paidBids()), amici: { n: st.palsN || 0, letti: (st.pals || []).length }, eventi: { ricerca: (st.lab || []).slice(-6).map(x => [x.k, +x.f.toFixed(2), +(x.fast || 0).toFixed(2)]), pianeti: st.odd ? { ...st.odd, at: min(st.odd.at) } : 0, schede: st.cards || {}, scanner: st.scanCard || '', stagione: st.season ? { ...st.season, at: min(st.season.at) } : 0, soglia: { ...outlook(), ritmo: Math.round(climb(3)), calma: st.calm ? min(st.calm) : 0 }, novita: st.news ? { ...st.news, at: min(st.news.at), new: min(st.news.new) } : 0 }, premi: st.gift ? { ...st.gift, at: min(st.gift.at), gotAt: min(st.gift.gotAt) } : 0, chiusura: st.auc ? [st.auc.H, st.auc.five ? min(st.auc.five) : 0, st.auc.sharp ? 1 : 0] : 0, asta: [st.mer.next || 0, st.mer.left || 0, st.mer.good || 0, st.mer.bid || 0, st.mer.top || 0, st.mer.last ? [min(st.mer.last.at), st.mer.last.bid, st.mer.last.won] : 0] }, memoria: [st.gave, st.took].map(m => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [k, min(v)]))), stretti: Object.entries(st.tight || {}).map(([k, x]) => [k, min(x[0]), x[1], x[2]]), spedizioni: { perche: st.why15 || '', fatte: (st.exps || []).map(x => [min(x.at), x.got]).slice(-12), trovate: (st.finds || []).slice(0, 12).map(x => [min(x.t), ...x.res, Math.round(msu(worth(x.ships))), x.dm || 0]), imparato: st.learn?.exp || 0 }, materiali: (x => ({ peso: x.m.map(r => +r.w.toFixed(2)), ora: x.m.map(r => Math.round(r.h)), prossimi: x.next }))(needs()), rete: links, vita: { pianeti: st.planets.map((p, i) => [lfOf(p), raceFor(i), (p.lf || []).filter(x => x.v > 0).map(x => [x.t, x.v]), p.slot || 0, lfHold(i) ? 1 : 0]), specie: st.races || [], scoperte: st.disc ? { ...st.disc, at: min(st.disc.at), no: clean(st.disc.no) } : 0 }, classifica: (R => ({ adesso: st.scan ? [st.scan.me.rank, st.scan.me.pts, st.scan.me.eco, st.scan.me.mil, st.scan.n] : 0, giorni: (st.race || []).map(x => [min(x.at), x.rank, x.pts, x.eco, x.mil]), alGiorno: R && [Math.round(R.mine), Math.round(R.mid), R.faster, R.of, +R.days.toFixed(1)] }))(st.scan && race(st.race, st.scan)), minacce: { nemici: grudge(now).map(g => [clean(g.at[0]), g.t.map(min)]), rischio: +dread().toFixed(2), giorni: st.born ? +((now - st.born) / 864e5).toFixed(1) : 0, visti: (st.foes || []).map(f => [f.m, min(f.at), st.planets.findIndex(p => p.coord === f.to)]).slice(-12), difese: (st.fights || []).filter(f => f.me === 'D' && !wild(f)).length, pirati: (st.fights || []).filter(wild).length, battuti: Object.values(st.scars || {}).map(x => [x.n, min(x.t)]) }, esercito: Object.values(army()).map(x => Math.round(x * 100) / 100), aspetta: waiting.length, bilancio: ledger().map(x => x.skip ? 0 : [x.up ? 1 : 0, Math.round(x.want), Math.round(x.lack), x.extra, Math.round(x.wall.have), Math.round(x.wall.need), x.L]), piani, code: $('#live') ? clean($('#live').innerText) : clean(lanes().replace(/<[^>]+>/g, ' ')), navi: need && { t: need.t, now: need.now, hunt: need.hunt, loads: need.loads, slots: need.slots }, posti: [slotsFree, slotsMax], nomi: [st.heroes === false ? 0 : 1, ...st.planets.map(p => p.named ? 'fatto' : held('nn' + p.pid) ? 'rifiutato' : 'da fare'), st.nameNo || ''], sessione: expired() ? 'scaduta' : 'ok', ispettore: (st.audit?.l || []).map(x => [clean(x.t), min(x.at)]), corretti: (st.cures || []).map(x => [clean(x.t), min(x.at)]), rifiuti: Object.entries(st.pilotSkip || {}).filter(x => x[1] > now).map(x => [x[0].replace(/^\d+\./, '').replace(/\d+:\d+:\d+/g, 'x:x:x'), min(x[1])]).filter(x => /^(f\.[A-Z][a-z]+ x:x:x|f\.Spedizione .*|\w+)$/.test(x[0])),
    voli: (st.events || []).map(x => [x.m, x.foe ? 1 : 0, x.back ? 1 : 0, min(x.at), x.ships, ...(x.foe ? [] : [x.from, x.to].map(c => st.planets.findIndex(p => p.coord === c)))]), spiate: (st.reports || []).slice(0, 40).map(r => [min(r.time), r.idle ? 1 : 0, r.pct, ...(r.res || []), total(known(r.fleet || {})), total(known(r.def || {})), r.hidFleet ? 1 : 0, r.hidDef ? 1 : 0, r.activity, r.time > 0 && r.res ? verdict(r, mainFleet()).v : '', tag(r.at)]), scontri: (st.fights || []).filter(x => x.film && !x.bare && !wild(x)).slice(0, 4).map(x => ({ min: min(x.t), chi: x.me, a: tag(x.at), miePerdite: x.lost, simulate: x.sim, perche: x.why, A: x.film.a, D: x.film.d, persiA: x.film.la, persiD: x.film.ld, tec: x.film.mil || 0, arma: realArms(x), letta: seenArms(x) ?? null, colpi: (x.film.steps[0] || []).slice(2), spia: (r => r ? [r.tech, r.cls, r.perks || 0] : 0)((st.reports || []).find(r => r.at === x.at)), round: x.film.steps.length, detriti: x.film.deb, bottino: x.film.loot })), battaglie: (st.fights || []).slice(0, 40).map(x => [x.me, min(x.t), x.win, x.loot, x.hope || 0, x.lost, tag(x.at)]) };
  extra.ricompense = st.gift || 0; extra.stagione = st.season || 0; extra.direttive = st.dir ? { ...st.dir, piano: dutyList().slice(0, 12).map(x => [x.k, x.m.map(y => [y.id, y.n]).slice(0, 6), +x.h.toFixed(2), +x.max.toFixed(1)]) } : 0; extra.orion = st.orion ? { ...st.orion, pages: light ? st.orion.pages : undefined, at: min(st.orion.at) } : 0;
  if (light) { delete extra.pagine; if (extra.mercante?.eventi) delete extra.mercante.eventi.schede; if (extra.simulatore?.live) extra.simulatore = { ...extra.simulatore, live: extra.simulatore.live.map(({ to, ...x }) => x) }; } // per il giro automatico: niente pagine e niente coordinate
  return JSON.stringify({ versione: VERSION, ...extra, ...Object.fromEntries(keep.map(k => [k, st[k]])), pilotLog: (st.pilotLog || []).filter(x => /^(Spedizione \d|Motivo del rifiuto|Flotta |Porta a )/.test(x.t) || !/^Messaggio a | di /.test(x.t.replace(/Miniera di|Deposito di|Sintetizzatore di|Serbatoio di|Laboratorio di|Rete di/g, ''))).map(x => ({ ...x, t: clean(x.t) })), planets: st.planets.map(({ l, res, prod, temp, fields, seen }) => ({ l, res, prod, temp, fields, seen })) });
}
// ---- forum ufficiale: lo legge il telefono con l'accesso salvato lì, e le novità finiscono nel TG. Solo lettura, ogni sei ore ----
const BOARDS = [[1677, 'Universo Dawn']];
// Dalle sezioni pubbliche solo ciò che cambia il nostro gioco: le sceglie e le scrive Claude a ogni giro, con la scadenza. [quando, fino a, titolo, che cosa vuol dire per noi]
const USEFUL = [
  ['2027-01-02', '2027-01-04', 'Pianeti con oggetti in posizione 17', 'Fino al 3 gennaio un pianeta senza difese regala un oggetto al giorno, ma serve un attacco vero: la sonda non basta. Lo cerco e lo attacco io.'],
  ['2027-01-02', '2027-01-09', 'Premi giornalieri fino all\'8 gennaio', 'Il giorno dei premi cambia alle 2:10, non a mezzanotte. Conta ogni giorno in cui entri nel gioco.'],
  ['2027-01-02', '2027-02-01', 'Gli oggetti vinti adesso scadono', 'Quelli di asta, Import/Export e spedizioni durano 1, 3 o 7 giorni: non si possono più mettere da parte. Li uso quando servono, e comunque prima che scadano.'],
  ['2027-01-02', '2027-02-01', 'Salvare la flotta con lo spionaggio non si può più', 'Le missioni di spionaggio accettano solo sonde. Noi usiamo lo schieramento richiamato, che funziona ancora.'],
].map(([a, z, n, x]) => ({ t: Date.parse(a), z: Date.parse(z), n, x }));
const USEFULWORDS = /attacc|guerr|battagli|scontr|flott|detriti|distrutt|crash|\btop ?\d|\bcr\b|tregua|alleanz|\bpatt[oi]\b|regol|\bban|bug|errore|manutenz|evento|server|fusione|classific|\blun[ae]\b|bunker|farm|stagion|obiettiv/i, CHATTER = /reclut|cerc(?:o|asi)|vendo|auguri|buon (?:anno|natale)|present|benvenut|taverna|salut|off.?topic/i;
const matters = x => x.b === BOARDS[0][1] && ((n => n?.length > 2 && `${x.n} ${x.x}`.includes(n))(st.scan && st.planets.map(p => ownerAt(p.coord)?.[1]).find(Boolean)) || (!CHATTER.test(x.n) && USEFULWORDS.test(`${x.n} ${x.x}`)));
const ago = t => Date.now() - t < 6 * 24 * H ? when(t) : `il ${new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`; // oltre sei giorni il solo giorno della settimana ingannerebbe
let boardRun = null; // {id, L: richieste rimaste, w: quella in corso, at}
function forum(now = Date.now(), hand = 0) {
  st.useful = Object.fromEntries(USEFUL.filter(x => x.z > now).map(x => [x.n, st.useful?.[x.n] || now])); // ognuna va in onda una volta sola, da quando l'app l'ha ricevuta
  const f = st.forum ||= { L: [], seen: {}, in: {} }; if (!native?.forum || f.off || (boardRun && now - boardRun.at < 3 * MINUTE) || (!hand && f.v === VERSION && now - Math.max(f.at || 0, (f.try || 0) - 5 * H) < 6 * H)) return;
  f.try = now; f.v = VERSION; boardRun = { id: now % 1e9, L: BOARDS.map(b => ['board', b[0], b[1]]), at: now, n: 0 }; forumNext();
}
function forumNext() { const a = boardRun, w = a?.L.shift(); if (!w) { if (a) { boardRun = null; if (a.n) st.forum.at = Date.now(); save(); if (tab === 'setup' && !$('#dlg').open) draw(); } return; } a.w = w; a.at = Date.now(); native.forum(`index.php?${w[0]}/${w[1]}/`, a.id); }
function forumGot(id, code, html) {
  const a = boardRun, f = st.forum; if (!a || a.id !== id || !a.w || !f) return; const [k, n, name, title, t0, from] = a.w, now = Date.now();
  try {
    if (k === 'board') f.in[n] = code; if (code !== 200) return; a.n++;
    const d = new DOMParser().parseFromString(html, 'text/html'), when1 = e => Math.max(0, ...[...e.querySelectorAll('time[data-timestamp]')].map(x => +x.dataset.timestamp * 1000 || 0)), flat = s => String(s || '').replace(/\s+/g, ' ').trim();
    if (k === 'board') {
      // la sezione dell'universo può essere solo un contenitore: le discussioni stanno nelle sue sottosezioni
      if (n === BOARDS[0][0]) { const S = [...d.querySelectorAll('.wbbBoardList li[data-board-id]')].map(e => [+e.dataset.boardId, flat(e.querySelector('a[href*="board/"]')?.textContent).slice(0, 40)]).filter(x => x[0] > 0 && x[0] !== n).slice(0, 8); f.sub = S; a.L.push(...S.map(x => ['board', x[0], name])); }
      const T = [...d.querySelectorAll('.tabularListRow')].map(e => { const x = e.querySelector('.columnSubject a.wbbTopicLink'); return x && [+x.dataset.threadId, flat(x.textContent).slice(0, 110), when1(e)]; }).filter(x => x && x[0] > 0 && x[2] <= now + H), dawn = name === BOARDS[0][1], old = dawn && !f.L.some(x => x.b === name && (x.s || BOARDS[0][0]) === n) ? 0 : f.seen[n] || 0; (f.n ||= {})[n] = [d.querySelectorAll('.tabularListRow').length, T.length, Math.max(0, ...T.map(x => x[2]))]; // la sezione del nostro universo si muove poco: la prima volta si torna indietro di due mesi
      for (const x of T.filter(x => x[2] > Math.max(old, now - (dawn ? 60 : 7) * 24 * H) && !f.L.some(y => y.id === x[0] && y.t >= x[2])).sort((p, q) => q[2] - p[2]).slice(0, dawn ? 5 : 2)) a.L.push(['thread', x[0], name, x[1], x[2], n]);
      f.seen[n] = Math.max(old, 0, ...T.map(x => x[2]));
    } else {
      const P = [...d.querySelectorAll('.messageText')], e = P[0]?.cloneNode(true); e?.querySelectorAll('blockquote, .quoteBox, script, style').forEach(x => x.remove()); const s = flat(e?.textContent);
      f.L = [{ id: n, s: from, b: name, n: title, t: t0, got: now, x: s.length > 260 ? s.slice(0, 260).replace(/\s\S*$/, '') + '…' : s }, ...f.L.filter(x => x.id !== n)].slice(0, 40);
    }
  } catch (e) { f.no = String(e.message).slice(0, 80); } finally { forumNext(); }
}
const forumCard = () => { const f = st.forum || { in: {}, L: [] }, now = Date.now(), ok = f.in[BOARDS[0][0]] === 200, D = (f.L || []).filter(matters), all = (f.L || []).filter(x => x.b === BOARDS[0][1]).length, last = Math.max(0, ...[BOARDS[0][0], ...(f.sub || []).map(x => x[0])].map(k => f.n?.[k]?.[2] || 0)); return !native?.forum ? '' : `<h2>Utile dal forum</h2><section class="card whole"><b class="t ${f.off ? '' : 'ok'}">${f.off ? 'Spento' : ok ? 'Accesso a posto' : 'Manca l\'accesso a Dawn'}</b><p>${!ok ? 'La sezione di Dawn si apre solo a chi è iscritto: entra una volta col tuo account del forum e resta salvato sul telefono. La password non passa dal coach.' : `Dawn letto ${f.at ? when(f.at) : 'tra poco'}: ${D.length ? `${num(D.length)} ${D.length > 1 ? 'discussioni utili' : 'discussione utile'}.` : all ? 'niente di utile.' : last ? `nessuna novità, ultimo messaggio ${ago(last)}.` : 'nessuna discussione trovata.'}`}</p><div class="btns">${ok ? '' : '<button data-do="forumin">Accedi al forum</button>'}${f.off ? '' : '<button data-do="forumnow">Leggi adesso</button>'}<button data-do="forumoff">${f.off ? 'Riaccendi' : 'Ferma'}</button></div>${f.off ? '' : D.slice(0, 5).map(x => `<p><b>${esc(x.n)}</b><br><span class="mut">${esc(x.b)}, ${ago(x.t)}</span><br>${esc(x.x)}</p>`).join('') + USEFUL.filter(x => x.z > now).map(x => `<p><b>${esc(x.n)}</b><br>${esc(x.x)}</p>`).join('')}</section>`; };
// ---- giro automatico di Claude: ogni 2 ore la situazione parte cifrata, e la apre solo la chiave privata che non sta nel progetto. Spento finché non lo accendi tu, con un codice casuale per ogni telefono ----
const MAILKEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAkb/mM1slxSXvQ71GjX46vZ3L4qBZVAsntObayCkbGIUet3PTNzNkaAgM0V42vSJiNLb+YErKhmIUwjjnOb/fh+i8gJ300sPC6nGbH0Ly9OIEECfGjVdqoBFalKH1CxCuSAqCFfTXnyLHp6TDsEi6yGIcoMtY9dFJl705PdRz/6KFZtNt3T3ZjF8YO6BQdSGuyM+MvL2cc1FON2x36D+zBFb+hVgA6ImtLOFlogc6qoVHNyTaLl4tRnC/QPqYtPX622DexbaN9G5ymlXW+Au4bzpbmLpSwAyNtmaTeqDAsCw3/8D4T0AqGPFLOvjhwrPbf2mVFzx9LaCTePbOJrJ/tQIDAQAB', MAILTEXT = () => `Codice del giro automatico: ${st.mail.code}`, b64 = u => { let o = ''; for (let i = 0; i < u.length; i += 8192) o += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(o); };
// Ad app chiusa Android può congelare ciò che nella pagina avviene "più tardi": compressione e cifratura del browser restavano sospese fino alla riapertura. Qui è tutto immediato: gzip, RSA-OAEP e AES-256-GCM standard, provati contro quelli di Node.
function gzip(b) { // LZ77 con codici fissi
  const out = [31, 139, 8, 0, 0, 0, 0, 0, 0, 3], last = new Map(), prev = new Int32Array(b.length); let hold = 0, n = 0, crc = -1;
  const put = (v, k) => { hold |= v << n; n += k; while (n > 7) { out.push(hold & 255); hold >>>= 8; n -= 8; } }, rev = (v, k) => { let r = 0; while (k--) { r = r << 1 | v & 1; v >>= 1; } return r; };
  const code = v => v < 144 ? put(rev(48 + v, 8), 8) : v < 256 ? put(rev(256 + v, 9), 9) : v < 280 ? put(rev(v - 256, 7), 7) : put(rev(v - 88, 8), 8);
  const LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], DIST = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], at = (T, v) => { let i = T.length - 1; while (T[i] > v) i--; return i; };
  const note = i => { if (i + 2 < b.length) { const k = b[i] | b[i + 1] << 8 | b[i + 2] << 16; prev[i] = last.has(k) ? last.get(k) + 1 : 0; last.set(k, i); } };
  put(3, 3);
  for (let i = 0; i < b.length;) {
    let best = 0, far = 0; note(i);
    for (let j = prev[i] - 1, tries = 0; j >= 0 && i - j <= 32768 && tries++ < 64 && best < 258; j = prev[j] - 1) { let l = 0; while (l < 258 && i + l < b.length && b[j + l] === b[i + l]) l++; if (l > best) { best = l; far = i - j; } }
    if (best < 3 || best === 3 && far > 4096) { code(b[i++]); continue; }
    const l = at(LEN, best), d = at(DIST, far); code(257 + l); put(best - LEN[l], l < 8 || l === 28 ? 0 : (l >> 2) - 1); put(rev(d, 5), 5); put(far - DIST[d], d < 4 ? 0 : (d >> 1) - 1);
    for (let k = 1; k < best; k++) note(i + k); i += best;
  }
  code(256); if (n) put(0, 8 - n);
  for (const x of b) { crc ^= x; for (let k = 0; k < 8; k++) crc = crc >>> 1 ^ (crc & 1 ? 0xEDB88320 : 0); } crc = ~crc;
  for (const v of [crc, b.length]) for (let k = 0; k < 32; k += 8) out.push(v >>> k & 255); return Uint8Array.from(out);
}
const PRIMES = []; for (let i = 2; PRIMES.length < 64; i++) if (PRIMES.every(p => i % p)) PRIMES.push(i);
const root = (x, e) => { const r = x ** e; return (r - Math.floor(r)) * 2 ** 32 | 0; };
function sha256(b) {
  const H = PRIMES.slice(0, 8).map(p => root(p, 1 / 2)), K = PRIMES.map(p => root(p, 1 / 3)), m = new Uint8Array(Math.ceil((b.length + 9) / 64) * 64), v = new DataView(m.buffer), R = (x, k) => x >>> k | x << 32 - k, w = new Int32Array(64); m.set(b); m[b.length] = 128; v.setUint32(m.length - 4, b.length * 8);
  for (let o = 0; o < m.length; o += 64) {
    let s = H.slice(); for (let i = 0; i < 64; i++) {
      w[i] = i < 16 ? v.getInt32(o + i * 4) : w[i - 16] + w[i - 7] + (R(w[i - 15], 7) ^ R(w[i - 15], 18) ^ w[i - 15] >>> 3) + (R(w[i - 2], 17) ^ R(w[i - 2], 19) ^ w[i - 2] >>> 10);
      const [a, b, c, d, e, f, g, h] = s, x = h + (R(e, 6) ^ R(e, 11) ^ R(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i] | 0, y = (R(a, 2) ^ R(a, 13) ^ R(a, 22)) + (a & b ^ a & c ^ b & c) | 0; s = [x + y | 0, a, b, c, d + x | 0, e, f, g];
    }
    s.forEach((x, i) => H[i] = H[i] + x | 0);
  }
  const out = new Uint8Array(32); H.forEach((x, i) => new DataView(out.buffer).setInt32(i * 4, x)); return out;
}
function rsa(spki, msg) { // OAEP con SHA-256, chiave da 2048 bit ed esponente 65537
  const mask = (b, seed) => b.map((x, i) => { const k = i >> 5; if (!(i & 31)) mask.h = sha256(Uint8Array.from([...seed, 0, 0, k >> 8, k & 255])); return x ^ mask.h[i & 31]; }), big = b => BigInt('0x' + Array.from(b, x => x.toString(16).padStart(2, '0')).join(''));
  const db = new Uint8Array(223), seed = crypto.getRandomValues(new Uint8Array(32)); db.set(sha256(new Uint8Array(0))); db[222 - msg.length] = 1; db.set(msg, 223 - msg.length);
  const d = mask(db, seed), N = big(spki.subarray(33, 289)), m = big([...mask(seed, d), ...d]); let c = m; for (let i = 0; i < 16; i++) c = c * c % N; c = c * m % N;
  return Uint8Array.from(c.toString(16).padStart(512, '0').match(/../g), x => parseInt(x, 16));
}
function gcm(key, iv, b) { // AES-256-GCM, risultato con la firma in coda
  const X = x => x << 1 ^ (x >> 7) * 283, S = new Uint8Array(256); for (let p = 1, q = 1, i = 0; i < 255; i++) { p ^= X(p); q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const r = k => q << k | q >> 8 - k; S[p] = (q ^ r(1) ^ r(2) ^ r(3) ^ r(4)) & 255 ^ 99; } S[0] = 99;
  const W = [...key]; for (let i = 32, c = 1; i < 240; i += 4) { let t = W.slice(i - 4, i); if (i % 32 === 0) { t = [S[t[1]] ^ c, S[t[2]], S[t[3]], S[t[0]]]; c = X(c); } else if (i % 32 === 16) t = t.map(x => S[x]); for (let k = 0; k < 4; k++) W.push(W[i - 32 + k] ^ t[k]); }
  const aes = x => { let s = x.map((v, i) => v ^ W[i]); for (let r = 1; r < 15; r++) { const t = s.map((_, i) => S[s[(i + i % 4 * 4) % 16]]); s = r > 13 ? t : t.map((v, i) => { const c = i & 12, k = i & 3, y = t[c + (k + 1) % 4]; return X(v) ^ X(y) ^ y ^ t[c + (k + 2) % 4] ^ t[c + (k + 3) % 4]; }); s = s.map((v, i) => v ^ W[r * 16 + i]); } return s; };
  const words = (x, o = 0) => [0, 4, 8, 12].map(k => (x[o + k] || 0) << 24 | (x[o + k + 1] || 0) << 16 | (x[o + k + 2] || 0) << 8 | (x[o + k + 3] || 0)), ctr = n => aes(Uint8Array.from([...iv, n >>> 24, n >>> 16, n >>> 8, n])), H = words(aes(new Uint8Array(16))), out = new Uint8Array(b.length + 16); let y = [0, 0, 0, 0];
  const mix = z => { const a = y.map((v, i) => v ^ z[i]); let v = H; y = [0, 0, 0, 0]; for (let i = 0; i < 128; i++) { if (a[i >> 5] << (i & 31) < 0) y = y.map((q, k) => q ^ v[k]); const low = v[3] & 1; v = v.map((q, k) => q >>> 1 | (k ? v[k - 1] << 31 : 0)); if (low) v[0] ^= 0xE1000000; } };
  for (let o = 0, n = 2; o < b.length; o += 16) { const k = ctr(n++); for (let i = o; i < o + 16 && i < b.length; i++) out[i] = b[i] ^ k[i - o]; mix(words(out, o)); }
  mix([0, 0, 0, b.length * 8]); const k = ctr(1); for (let i = 0; i < 16; i++) out[b.length + i] = y[i >> 2] >>> 24 - (i & 3) * 8 ^ k[i]; return out;
}
function seal(text) {
  const key = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(Uint8Array.from([...rsa(Uint8Array.from(atob(MAILKEY), c => c.charCodeAt(0)), key), ...iv, ...gcm(key, iv, gzip(new TextEncoder().encode(text)))]));
}
// Deposito privato su GitHub, dell'utente: il permesso vale solo per quello, resta sul telefono e non entra mai nella situazione.
const DEPOT = 'coach-giri';
function github(key, method, path, body, done, now = false) { // now: ad app chiusa le risposte "più tardi" restano sospese, quindi si aspetta subito
  const x = new XMLHttpRequest(), end = () => done(x.status >= 200 && x.status < 300 ? '' : x.status === 401 ? 'GitHub non riconosce il permesso: è scaduto o sbagliato' : x.status === 404 ? `Il deposito ${DEPOT} non c'è, o il permesso non lo comprende` : x.status === 403 ? 'Il permesso non può scrivere nel deposito' : x.status ? `GitHub risponde ${x.status}` : 'internet non disponibile', x);
  x.open(method, `https://api.github.com${path}`, !now); x.setRequestHeader('Authorization', `Bearer ${key}`); x.setRequestHeader('Accept', 'application/vnd.github+json'); if (body) x.setRequestHeader('Content-Type', 'application/json');
  if (!now) { x.timeout = 30000; x.onloadend = end; }
  try { x.send(body ? JSON.stringify(body) : null); } catch (e) { if (now) return done('internet non disponibile', x); throw e; } if (now) end();
}
let mailing = 0; // ora dell'invio in corso
function mail(now = Date.now()) { // spedisce la parte Android: il servizio non accetta invii dalle pagine web
  const m = st.mail; if (!native?.post || !m?.code || now - mailing < 5 * MINUTE || now - (m.at || 0) < (m.v !== VERSION && st.rounds?.[0]?.v === VERSION ? 0 : st.orion?.pages?.length && m.sure !== 0 ? .5 : 2) * H || (m.no && now - (m.try || 0) < 30 * MINUTE)) return; mailing = m.try = m.at = now; m.v = VERSION; m.sure = 0; // ad app chiusa la conferma arriva solo alla riapertura: intanto l'invio vale come fatto, altrimenti si ripeterebbe a ogni giro
  try {
    const t = seal(situation(true)); if (m.gh) return github(m.gh.t, 'PUT', `/repos/${m.gh.u}/${DEPOT}/contents/giri/${now}.txt`, { message: 'giro', content: btoa(t) }, mailed, document.hidden);
    const n = Math.ceil(t.length / 3800); if (n > 12) throw Error('situazione troppo lunga');
    native.post(m.code, JSON.stringify(Array.from({ length: n }, (_, i) => `v1|${now}|${i + 1}|${n}|${t.slice(i * 3800, (i + 1) * 3800)}`)));
  } catch (e) { mailed(String(e?.message || e)); }
}
function mailed(no) { // risposta della parte Android: vuota se tutto è partito
  const m = st.mail, at = mailing; mailing = 0; if (!m) return; m.no = String(no).slice(0, 80); if (no) m.at = 0; else { m.at = at || m.at || Date.now(); m.v = VERSION; m.sure = 1; if (st.orion?.at <= m.at) { delete st.orion.pages; st.orion.sent = st.game; } } save(); if (tab === 'setup' && !$('#dlg').open) draw();
}
const mailCard = () => { const m = st.mail, gh = m?.gh; return !native?.post ? '' : `<h2>Giro automatico di Claude</h2><section class="card" id="mailcard">${gh ? `<b class="t ${m.no ? '' : 'ok'}">${m.no ? 'Ultimo invio non riuscito' : m.at ? 'Acceso' : 'Collegato, primo invio tra poco'}</b><p>${m.no ? `${esc(m.no)}. Riprovo da solo.` : m.at ? `Ultimo invio ${when(m.at)}. Il prossimo dopo 2 ore.` : ''}</p><div class="btns"><button data-do="mailnow">Invia adesso</button><button data-do="mail">Ferma</button></div>` : `<b class="t">Da collegare</b><p>Ogni 2 ore la situazione va nel tuo deposito privato su GitHub, cifrata: livelli, risorse, piano, voli, bottini e la struttura delle pagine nuove del gioco, senza nomi né coordinate, più i titoli e le prime righe letti nel forum. Password e accesso al gioco non partono mai.</p><label>Permesso di GitHub<input id="ghkey" type="password" autocomplete="off" placeholder="github_pat_…"></label><button class="p" data-do="mailgh">Collega</button>${m?.code ? `<p class="mut">Vecchio invio con ntfy.sh: ${m.no ? esc(m.no) : 'Acceso'}, ma Claude non riesce più a leggerlo.</p><div class="btns"><button data-do="mailnow">Invia adesso</button><button data-do="mailcode">Manda il codice</button><button data-do="mail">Ferma</button></div>` : ''}`}</section>`; };
// Prova indipendente delle letture: dai livelli e dalle navi che ho letto calcolo i punti e li confronto con la classifica ufficiale del gioco.
// La classifica è più vecchia della mia lettura, quindi di regola sono un po' di più i miei. Le costruzioni delle forme di vita restano fuori: per questo economia e flotta hanno più margine della ricerca.
function crossCheck(now = Date.now()) {
  const me = st.scan?.me, row = me && st.scan.pl?.find(x => x[0] === me.id); if (!row || now - st.scan.at > 7 * H || !st.seenTech || st.planets.some((_, i) => unread(i).length)) return null;
  const sum = v => v.reduce((a, b) => a + b, 0), to = (id, n) => { let v = 0; for (let k = 1; k <= n; k++) v += sum(cost(id, k)); return v; }, v = { ricerca: 0, edifici: 0, difese: 0, civili: 0, guerra: 0 };
  for (const id of Object.keys(I)) if (I[id].q === 'r') v.ricerca += to(id, st.tech[id] || 0); else for (const l of st.planets.flatMap(p => [p.l, p.moon?.l || {}])) { const n = l[id] || 0; if (I[id].q === 'b') v.edifici += to(id, n); else v[I[id].d ? 'difese' : WAR9.includes(id) || id === 'pathfinder' ? 'guerra' : 'civili'] += n * sum(cost(id, 1)); }
  const out = { at: st.scan.at, ricerca: [v.ricerca, row[10], .01, .5], economia: [v.edifici + v.difese + v.civili / 2, row[5], .1, .5], flotta: [v.guerra + v.difese + v.civili / 2, row[6], .15, .5] };
  for (const k of ['ricerca', 'economia', 'flotta']) { const [a, b, low, high] = out[k], mine = Math.round(a / 1000); out[k] = b == null ? null : [mine, Math.round(b), (mine < b * (1 - low) - 2 && !(k !== 'ricerca' && (st.fights || []).some(f => f.lost > 0 && f.t > st.scan.at - 3 * H))) || mine > b * (1 + high) + 500 ? 0 : 1]; }
  return out;
}
// ---- ispettore: a fine giro guarda l'impero come farebbe un giocatore esperto. Ciò che non va da troppo tempo lo corregge e lo scrive ----
function inspect(now) {
  const seen = {}, out = [], bad = (k, wait, t, fix) => { // un difetto conta solo se dura: la prima volta si annota l'ora
    const s = seen[k] = (st.sick ||= {})[k] || { at: now }; if (now - s.at < wait * MINUTE) return;
    if (fix && !(now - (s.fix || 0) < H)) { fix(); s.fix = now; st.cures = [{ at: now, t }, ...(st.cures || [])].slice(0, 12); } out.push({ k, t, at: s.at, ...(s.fix ? { fix: s.fix } : {}) });
  };
  const clear = id => { st.pilotSkip = Object.fromEntries(Object.entries(st.pilotSkip || {}).filter(x => !x[0].startsWith(id + '.'))); }, war = threats().some(assault);
  st.planets.forEach((p, i) => {
    for (const k of [0, 1, 2, 'cargo']) { const a = st.gave?.[i + '.' + k], b = st.took?.[i + '.' + k]; if (i !== home() && a && b && Math.abs(a - b) < H && now - Math.max(a, b) < 2 * H) bad(`giro${p.pid}.${k}`, 0, `${p.name}: ${['metallo', 'cristallo', 'deuterio'][k] || 'Cargo'} mandato via e riportato entro un'ora`); }
    if (doomed(i) || p.drop) return; if (unread(i).length) return bad('read' + p.pid, 40, `${p.name}: non riesco a leggere ${unread(i).join(', ')}`, () => clear(p.pid));
    const s = sim(i), P = planFor(i, 20).filter(auto), busy = busyOn(i), go = startable(s, P, busy, i === home(), auto), hour = msu(production(s).map(x => Math.max(0, x))), goal = P.find(x => ['b', 'r'].includes(I[x.id]?.q) && x.start > 0 && x.start < 3), // si sta mettendo da parte per questo: non è roba dimenticata
      pile = Math.max(0, msu([p.res[0], p.res[1], Math.min(p.res[2], capacity(p.l.dStore) / 2)].map((v, k) => Math.max(0, v - (goal?.cost[k] || 0))))); // il deuterio in eccesso non si può spendere in fretta: contarlo faceva sprecare i risparmi in cose piccole
    for (const [q, n] of [['b', 'costruzioni'], ['r', 'ricerca']]) if (does(q) && (q === 'b' || i === home()) && !(busy[q] > 0)) {
      if (go[q]) bad(q + p.pid, 25, `${p.name}: ${n} ferma con ${label(go[q])} pagabile`, () => { clear(p.pid); p.seen = {}; }); // blocchi tolti e pagine rilette da capo
      else if (pile > 6 * hour && P.some(x => I[x.id]?.q === q && x.cost.every((c, k) => c <= p.res[k]))) bad(q + 'x' + p.pid, 45, `${p.name}: ${n} ferma con le risorse per lavorare`, () => { p.push = now + 30 * MINUTE; });
    }
    // un freno che si apre e si chiude a ogni giro non dura mai abbastanza da essere visto: qui le attese si sommano
    const b = war || threatened(i) ? null : neglected(i), M = st.miss ||= {}; if (b) { const k = `${p.pid}.${b.id}.${b.n}`, m = M[k] ||= { w: 0, at: now }; m.w += Math.min(30 * MINUTE, now - m.at); m.at = now;
      if (m.w >= (b.gate ? 20 : 40) * H / (st.speed || 1) && !(st.force?.until > now)) { st.force = { pid: p.pid, id: b.id, n: b.n, pay: b.payback, until: now + 120 * H / (st.speed || 1) }; delete M[k]; st.cures = [{ at: now, t: `${p.name}: ${label(b)} rende più di tutto e veniva rimandato. Adesso passa davanti` }, ...(st.cures || [])].slice(0, 12); } }
    if (pile > 12 * hour && pile > 50000) bad('pile' + p.pid, 60, `${p.name}: ${num(Math.round(pile / 1000) * 1000)} di valore fermi a terra`, () => { p.push = now + 60 * MINUTE; });
    if (crewLack(i) > 2 * production(s).reduce((a, b) => a + Math.max(0, b), 0)) bad('crew' + p.pid, 180, `${p.name}: ancora senza abbastanza Cargo per mettersi in salvo`);
  });
  for (const [k, l] of Object.entries(st.nope || {})) { const x = l.filter(t => now - t < 6 * H); if (x.length) st.nope[k] = x; else delete st.nope[k]; if (x.length >= 3) { const [pid, id] = k.split('.'), p = st.planets.find(p => p.pid === pid); bad('no' + k, 0, `${p?.name || 'Un volo'}: ${I[id]?.n || k.slice(2)} rifiutato ${x.length} volte`, () => { hold(k, 180); if (p) p.seen = {}; }); } }
  for (const [k, m] of Object.entries(st.miss || {})) if (now - m.at > 24 * H) delete st.miss[k];
  const n = {}; for (const x of st.peeks || []) if (now - x.at < 6 * H) (n[x.to] ||= []).push(x.at);
  for (const [to, l] of Object.entries(n)) if (l.length >= 4 && !(st.hits || []).some(h => h.to === to && h.at > l[0])) bad('spy' + to, 0, `${to}: spiato ${l.length} volte senza attaccare`, () => { (st.rested ||= {})[to] = now + 12 * H; });
  if (does('save') && !war && st.planets.length > 1 && slotsMax >= 4 && slotsFree < 1) bad('slot', 20, 'Nessun posto flotta libero per difendersi');
  // attività accese che non partono mai: posti presi da altro, posti che il gioco offre e nessuno usa, sonde mandate senza rapporto
  if (!war) for (const [k, n] of [['raid', 'gli attacchi'], ['spy', 'le spiate'], ['pvp', 'gli attacchi agli attivi'], ['exp', 'le spedizioni']]) if (does(k) && now - (st.tight?.[k]?.[0] || 0) < 20 * MINUTE && now - (st.gone?.[k] || 0) > 2 * H) bad('fame' + k, 60, `Posti flotta occupati da altro: ${n} aspettano da ore`, () => hold('disc', 120)); // le Scoperte lasciano il posto
  if (!war && does('exp') && st.slots && now - st.slots.at < H && st.slots.exp < st.slots.maxExp) bad('spedizioni', 180, `Spedizioni: usati ${st.slots.exp} posti su ${st.slots.maxExp}`);
  { const l = (st.peeks || []).filter(x => now - x.at < 4 * H && now - x.at > 20 * MINUTE); if (l.length > 1 && !(st.reports || []).some(r => r.time > Math.min(...l.map(x => x.at)))) bad('rapporti', 0, `${l.length} spiate partite e nessun rapporto letto`); }
  { const x = crossCheck(now); if (x) for (const k of ['ricerca', 'economia', 'flotta']) if (x[k] && !x[k][2]) bad('prova' + k, 20, `Letture da rifare: ${k} risulta ${num(x[k][0])} punti, la classifica ufficiale dice ${num(x[k][1])}`, () => { if (k === 'ricerca') st.seenTech = false; st.full = 0; }); }
  if ((st.rounds || []).filter(r => r.late > 0).length >= 3) bad('late', 0, 'Il telefono ritarda i giri: togli i limiti di batteria al coach');
  st.sick = seen; st.audit = { at: now, l: out }; return out;
}
const auditCard = () => { const a = st.audit; if (!autoOn() || !a) return ''; return `<h2>Ispettore</h2><section class="card"><b class="t ${a.l.length ? '' : 'ok'}">${a.l.length ? `${a.l.length} ${a.l.length > 1 ? 'cose' : 'cosa'} da sistemare` : 'Tutto in ordine'}</b><p class="mut">Ultimo controllo alle ${clock(a.at).slice(0, 5)}. Cerca code ferme, investimenti rimandati, rifiuti ripetuti, spiate inutili, colonie scoperte e risorse accumulate.</p>${(x => x ? `<p>Letture confrontate con la classifica ufficiale delle ${clock(x.at).slice(0, 5)}:<br>${['ricerca', 'economia', 'flotta'].filter(k => x[k]).map(k => `${k} <b class="${x[k][2] ? 'ok' : 'gold'}">${num(x[k][0])}</b> letti, ${num(x[k][1])} ufficiali`).join('<br>')}</p>` : '')(crossCheck())}${a.l.map(x => `<div class="row"><div>${esc(x.t)}<div class="mut">dalle ${clock(x.at).slice(0, 5)}${x.fix ? `, corretto alle ${clock(x.fix).slice(0, 5)}` : ''}</div></div></div>`).join('')}${st.cures?.length ? `<details><summary>Corretti da solo</summary>${st.cures.map(x => `<div class="row"><div>${esc(x.t)}<div class="mut">${when(x.at)}</div></div></div>`).join('')}</details>` : ''}</section>`; };
// Dove sono le navi: il totale conta sempre anche quelle in volo e quelle in costruzione
const WAR9 = ['lightFighter', 'heavyFighter', 'cruiser', 'battleship', 'battlecruiser', 'bomber', 'destroyer', 'reaper', 'deathstar'];
function whereShips(id) {
  let all = 0, here = 0, made = 0; st.planets.forEach((p, i) => { all += p.l[id] || 0; here += Math.min(p.l[id] || 0, ground(i, p.l, !onMoon(i))[id] || 0) + (p.moon?.l?.[id] || 0); all += p.moon?.l?.[id] || 0; });
  for (const j of st.jobs) if (j.id === id && j.end > Date.now()) made += j.n;
  return { all, made, t: [`${num(here)} a terra`, all > here ? `${num(all - here)} in volo` : '', made ? `${num(made)} in costruzione` : ''].filter(Boolean).join(', ') };
}
// La flotta da combattimento, tappa per tappa: quanto serve adesso e il traguardo pieno, scorta della Morte Nera compresa
function fleetRoad(h) {
  const L = PHASES.map((f, k) => [f, k]).filter(([f]) => Object.keys(f.t).some(id => WARSHIP.test(id)) && f.t.lightFighter), ids = WAR9.filter(id => L.some(([f]) => f.t[id]) || (need?.t[id] || 0) || st.planets.some(p => p.l[id]));
  const row = (n, f) => `<tr><td>${n}</td>${f.map(x => `<td>${x ? num(x) : '-'}</td>`).join('')}</tr>`;
  return `<h2>La flotta da costruire</h2><section class="card"><p>Leggeri come scudo, Incrociatori come massa, Navi da battaglia e Incrociatori da battaglia contro le flotte, Bombardieri contro le difese.</p><div style="overflow-x:auto"><table class="fl"><tr><th></th><th>Hai</th><th>Ora</th>${L.map(([, k]) => `<th>T${k + 1}</th>`).join('')}</tr>${ids.map(id => row(unitName(id), [whereShips(id).all, need?.t[id] || 0, ...L.map(([f]) => f.t[id] || 0)])).join('')}</table></div><p class="mut">T sta per tappa. "Hai" conta anche le navi in volo. "Ora" è quanto conviene averne con la produzione di oggi: sale da solo con i pianeti e quando le miniere si ripagano più lentamente.</p><p class="mut">La Morte Nera arriva per ultima: da sola cade contro una flotta che vale tre volte tanto. La scorta della tappa ${PHASES.length} vale circa ${Math.round(msu(worth(Object.fromEntries(Object.entries(PHASES.at(-1).t).filter(([id]) => WARSHIP.test(id))))) / msu(cost('deathstar', 1)))} volte la nave.</p></section>`;
}
// La strada: ogni tappa ha il suo stato, letto dai livelli di adesso. Le quantità di navi seguono bersagli e produzione, quindi cambiano da sole.
function roadCard(h, g) {
  const s = sim(h), L = phasesFor(s), now = L.findIndex(f => missing(s, f.t).length), P = planFor(h, 40), due = id => { const j = st.jobs.find(j => j.id === id && (j.q === 'r' || j.pi === h)), x = P.find(x => x.id === id); return j ? `, in corso fino a ${when(j.end)}` : x ? `, prossimo passo ${x.start < .05 ? 'adesso' : when(Date.now() + x.start * H)}` : ', più avanti'; }, has = id => id === 'planets' ? st.planets.length : lvl(s, id), part = f => { const e = Object.entries(f.t); return e.length ? e.reduce((a, [id, x]) => a + Math.min(1, has(id) / x), 0) / e.length : 1; };
  const own = now >= 0 && g.n === L[now].n, off = !own && g.n ? `<section class="card"><b class="t">Adesso: ${esc(g.n)}</b><p>${esc(g.why || '')}</p><p class="mut">Non è una tappa: è un'occasione o un bisogno di adesso, che rende di più o protegge. Poi si riprende dalla tappa ${now + 1}.</p></section>` : '';
  return `<p class="mut">Livelli, orari e percentuali si aggiornano a ogni lettura del gioco. L'ordine delle tappe è fisso, ma si riempiono anche in parallelo: miniere, ricerche e pianeti avanzano insieme. Accanto a ogni voce che manca c'è l'orario previsto; "più avanti" vuol dire che non è tra le prossime 40 mosse. Il numero di navi dipende dai bersagli che hai intorno.</p>${off}${L.map((f, k) => {
    const done = !missing(s, f.t).length, cur = k === now, pc = Math.floor(part(f) * 100), less = Object.entries(PHASES[k].t).filter(([id, x]) => (WARSHIP.test(id) || id === 'largeCargo' || id === 'recycler') && (f.t[id] || 0) < x);
    return `<details class="card" ${cur ? 'open' : ''}><summary>${done ? '<span class="ok">Fatta</span>&nbsp;' : cur ? '<span style="color:var(--ac)">Ora</span>&nbsp;' : ''}${k + 1}. ${esc(f.n)}${done ? '' : ` <span class="mut">${pc}%</span>`}</summary><p>${esc(f.why)}</p><ul>${Object.entries(f.t).map(([id, x]) => { const q = has(id); return `<li>${id === 'planets' ? `${x} pianeti` : I[id].q === 's' ? `${num(x)} ${unitName(id)}` : `${I[id].n} ${x}`} <span class="${q >= x ? 'ok' : 'mut'}">(${q >= x ? 'fatto' : `ora ${num(q)}${id === 'planets' || !I[id] ? '' : due(id)}`})</span></li>`; }).join('')}</ul>${less.length ? `<p class="mut">Ridotto per la tua partita: ${less.map(([id, x]) => `${unitName(id)} ${num(f.t[id] || 0)} invece di ${num(x)}`).join(', ')}. Salgono quando ci sono bersagli che le ripagano.</p>` : ''}</details>`; }).join('')}`;
}
// Un nome solo per pianeta, scelto una volta: se poi lo cambi tu resta il tuo.
function heroes() {
  const used = st.planets.map(p => p.hero).filter(x => x >= 0);
  st.planets.forEach((p, i) => { if (p.hero >= 0 || p.drop) return; const at = coord(p.coord), k = HEROES.findIndex(x => x[0] === p.name); p.hero = k >= 0 && !used.includes(k) ? k : i === home() && !used.includes(0) ? 0 : heroFor(at && at[0] !== coord(st.planets[home()].coord)?.[0] ? 'bunker' : at && roleAt(at[2]), used); used.push(p.hero); });
}
function nameWork() {
  if (st.heroes === false || tour.quick || threats().some(assault)) return null; heroes();
  for (const p of st.planets) if (p.named && p.hero >= 0 && (st.oldNames || []).includes(p.name)) p.named = 0; // il gioco mostra ancora il nome di prima: si riprova
  for (const p of st.planets) {
    const h = HEROES[p.hero], at = p.pid + 'overview', k = 'nn' + p.pid; if (!h || p.named || p.drop || p.name === h[0] || !(+p.pid < 2 ** 31) || held(k)) continue;
    if (tour.here !== at || (tour.at !== undefined && tour.at !== at)) { if (tour.seen[k]) continue; tour.seen[k] = 1; tour.here = at; return { go: 'overview', cp: +p.pid }; }
    tour.here = ''; tour.pend = { hero: true, pid: p.pid, old: p.name, t: `${p.name} ora si chiama ${h[0]}` }; return { t: p.hero, n: -3, l: +p.pid };
  }
  return null;
}
// Compiti del giorno che danno Tritium e chiedono un volo: li completa un viaggio piccolo tra i propri pianeti. Spiate, attacchi, detriti e spedizioni li fa già il lavoro normale.
const errands = () => (st.gift?.jobs || []).filter(x => x.a < x.b).flatMap(x => /trasport/i.test(x.t) && !/schier/i.test(x.t) ? [{ ...x, m: 3 }] : /schier/i.test(x.t) ? [{ ...x, m: 4 }] : []);
function prizeWork() {
  const now = Date.now(), p = st.planets[home()], at = p.pid + 'overview'; if (!does('rew') || tour.quick || threats().some(assault) || st.planets.some((_, i) => exposed(i))) return null;
  if (st.prize && !st.pages?.rewarding && st.sent?.rewarding !== st.game && !tour.seen.event && !held('event')) { tour.seen.event = 1; tour.here = ''; hold('event', 720); return { fly: `&cp=${int(p.pid)}&type=7&type=13&type=0&type=1&type=${now % 1e9}&type=1&mission=3` }; }
  if (st.directives > 0 && !planFor(home(), 8).some(x => I[x.id] && x.start > .1)) return null; // nessun lavoro aspetta risorse: non scadono, e da ritirare nessuno può rubarle
  if (held('rew') || !(st.directives > 0 || now - (st.prizeAt || 0) > 12 * H)) return null;
  if (tour.here !== at) { if (tour.seen.rew) return null; tour.seen.rew = 1; tour.here = at; return { go: 'overview', cp: +p.pid }; }
  tour.here = ''; tour.seen.rew = 1; tour.won = 0; tour.pend = { prize: true, t: 'Premi delle Direttive', pid: p.pid }; return { t: 0, n: -2, l: 0 };
}
// Un passo alla volta: { go, cp } apre una pagina (in Galassia anche g e s), { t, n, l } avvia una voce, { fly } invia un volo, { end } chiude il giro e dice tra quanti minuti tornare.
// Pausa dopo ogni azione, solo se stai guardando il coach. Mai quando i secondi contano, e basta dopo due minuti: il telefono chiude i giri più lunghi di quattro.
let queued = null; // azione già decisa, in attesa che la pagina conosca la nuova pausa
const slow = () => st.slow ?? 15;
function pace() {
  const now = Date.now(), x = tour?.pend; if (!native?.pilotState || document.hidden || !tour || tour.quick || x?.call || x?.msg || x?.op !== undefined || x?.k === 'save') return 0;
  return now - (st.began || now) > 2 * MINUTE || threats().some(assault) || st.planets.some((_, i) => exposed(i)) || (st.ops || []).some(o => o.hit - now < 8 * MINUTE) || deadline(now) < now + 2 * MINUTE ? 0 : slow();
}
function pilotStep(first, done) {
  if (first) { const now = Date.now(), late = st.due ? now - st.due : 0; st.live = []; st.late = late > 10 * MINUTE && st.round?.at < st.due ? { at: now, min: Math.round(late / MINUTE) } : null; }
  const t0 = Date.now(); if (!first && tour?.opened) st.lag = [...(st.lag || []), Math.min(20, (t0 - tour.opened) / 1000)].slice(-8);
  let s = first ? null : queued; queued = null;
  if (!s) { s = pilotTurn(first, done); const p = s.t > 0 || s.fly ? pace() : st.paced || 0; if (p !== (st.paced || 0)) { queued = s; st.paced = p; return { t: 0, n: -9, l: p }; } }
  if (tour && (s.go || s.fly)) tour.at = s.go ? `${s.cp}${s.go}` : ''; // la pagina davvero aperta: un volo o un controllo a orario può averla cambiata
  if (tour) { tour.page = s.go || ''; tour.opened = s.go ? Date.now() : 0; }
  try { diary(s); } catch (e) { /* il diario non deve mai fermare un giro */ }
  return s;
}
function diary(s) {
  const on = st.planets.find(p => +p.pid === s.cp || p.pid === s.fly?.match(/&cp=(\d+)/)?.[1])?.name || '', x = tour?.pend, t = s.end !== undefined ? 'giro finito' : s.go ? `guardo ${VIEW[s.go] || s.go}${on ? ` di ${on}` : ''}` : x ? I[x.id] ? `avvio ${label(x)} su ${x.name}` : x.t || (x.call ? 'richiamo una flotta' : x.msg ? `messaggio a ${x.n}` : 'mando un ordine') : `apro una pagina${on ? ` di ${on}` : ''}`;
  st.live = [...(st.live || []), { at: Date.now(), t, ...(s.t > 0 || s.fly ? { p: st.paced || 0 } : {}) }].slice(-10);
  if (s.end !== undefined) st.rounds = [{ at: st.began, end: Date.now(), made: st.round?.made || 0, pages: st.round?.pages || 0, late: st.late?.min || 0, v: VERSION }, ...(st.rounds || [])].slice(0, 6);
  showPilot();
}
// La strategia del momento, decisa da ciò che succede intorno: gli stessi segnali che spostano difese, flotta e priorità del piano.
const MODES = {
  siege: ['Sotto assedio', 'Chi torna più volte lo fa perché ci guadagna: qui si smette di essere un buon affare.', ['Non lasciare risorse a terra: spendile o mandale via prima di ogni attacco.', 'La flotta non deve mai farsi trovare: partenza prima dell\'impatto e rientro a orari sempre diversi.', 'Le difese salgono fin dove chi ti attacca perde più di quanto ruba. Oltre sarebbero sprecate.', 'Continua a costruire miniere: un edificio in costruzione non si ruba, e la crescita è ciò che ti fa uscire dall\'assedio.', 'Un\'alleanza attiva è il deterrente migliore: guarda quelle consigliate in Impero.']],
  defence: ['Difesa', 'Qualcuno ti ha spiato o attaccato negli ultimi tre giorni: prima si toglie il motivo per tornare, poi si riprende a crescere.', ['Poche ore di produzione in difese, non di più.', 'Salva flotta e risorse prima di staccare.']],
  attack: ['Attacco', 'C\'è un giocatore attivo che ripaga una flotta da guerra: si costruisce quella che serve a batterlo, non di più.', ['Due spiate prima di partire, e solo con vittoria sicura.', 'Dopo l\'attacco aspettati una risposta: flotta in salvo.']],
  raid: ['Raccolta', 'Nessuno ti disturba e intorno ci sono inattivi pieni: i raid rendono più di una miniera nuova.', ['Cargo sempre in volo, rapporti freschi.', 'Le miniere continuano a salire insieme.']],
  grow: ['Crescita', 'Nessuna minaccia e nessun bersaglio che renda di più: ogni risorsa va in ciò che si ripaga prima.', ['Code mai ferme.', 'Nuovi pianeti appena Astrofisica lo permette.']],
};
function mode() {
  const f = (st.foes || []).filter(x => !x.gone), hits = f.filter(x => [1, 2, 9].includes(x.m)).length, w = need?.why || [];
  return hits >= 3 ? 'siege' : hits || threats().some(x => x.m !== 6) || f.filter(x => x.m === 6).length >= 2 ? 'defence' : w.some(x => WARSHIP.test(x[0])) ? 'attack' : w.some(x => /raid/.test(x[2])) ? 'raid' : 'grow';
}
const modeCard = () => { const k = mode(), [n, why, tips] = MODES[k]; return `<details class="card" ${k === 'siege' ? 'open' : ''}><summary>Strategia adesso: ${n}</summary><p>${why}</p><ul>${tips.map(x => `<li>${x}</li>`).join('')}</ul><p class="mut">Cambia da sola: assedio, difesa, attacco, raccolta o crescita, secondo cosa succede nel tuo universo.</p></details>`; };
// Diario della partita: il giorno in cui ogni tappa è stata superata. Serve per la guida da condividere. 0 = già superata prima del diario.
function milestones() {
  const now = Date.now(); if (st.mileAt > now - H || !st.auto) return; const first = !st.miles; st.mileAt = now; st.born ??= now; st.miles ||= {};
  const m = mode(), L = (st.modes ||= []); if (L.at(-1)?.m !== m) st.modes = [...L, { at: now, m }].slice(-40);
  const k = currentGoal(sim(home())).k ?? PHASES.length; for (let i = 0; i < k; i++) st.miles[i] ??= first ? 0 : now;
}
// La strategia in parole, da regalare: niente nomi, coordinate o livelli tuoi, solo tappe, giorni e regole.
function strategyText() {
  const u = st.server || {}, s = sim(home()), day = t => Math.max(1, Math.ceil((t - st.born) / 864e5)), me = st.scan?.me, list = t => Object.entries(t).map(([id, n]) => id === 'planets' ? `${n} pianeti` : `${I[id].n} ${n}`).join(', ');
  const strip = t => t.replace(/<[^>]+>/g, '');
  return ['STRATEGIA OGAME SENZA PAGARE', `Universo: economia x${st.speed}, ricerca x${st.rspeed}. Classe: ${{ collector: 'Collezionista', general: 'Generale', explorer: 'Esploratore' }[st.cls] || 'da scegliere'}.${me?.rank && st.born ? ` Diario di ${day(Date.now())} giorni, posizione attuale ${num(me.rank)} su ${num(st.scan.n)}.` : ''}`, '',
    'REGOLA DI FONDO', 'Costruisci sempre ciò che si ripaga prima, su tutti i pianeti. Una tappa si compra quando costa poche ore di produzione, non prima. Laboratorio, cantiere e costruzioni non devono mai restare fermi.', '',
    'TAPPE DEL PIANETA PRINCIPALE', ...PHASES.map((f, i) => `${i + 1}. ${f.n}: ${list(f.t)}. ${f.why}${st.miles?.[i] ? ` [superata il giorno ${day(st.miles[i])} del diario]` : ''}`), `Poi: crescita continua, senza un livello finale. Armi, scudi, corazze e motori salgono insieme alla produzione.`, '',
    'OGNI COLONIA', ...COLONY.map((f, i) => `${i + 1}. ${f.n}: ${list(f.t)}.`), `Ordine delle colonie: ${ORDER.slice(0, 9).map(k => ROLES[k].n.toLowerCase()).join(', ')}. ${Object.values(ROLES).map(r => `${r.n}: posizioni ${r.pos.join(', ')}`).join('. ')}.`, '',
    'COME CAMBIA LA STRATEGIA', ...Object.values(MODES).map(([n, why, tips]) => `${n}. ${why} ${tips.join(' ')}`), ...(st.modes?.length > 1 ? [`Nella mia partita: ${st.modes.map(x => `giorno ${day(x.at)} ${MODES[x.m][0].toLowerCase()}`).join(', ')}.`] : []), '',
    'QUANDO FERMARSI', `Nessun edificio ha un livello massimo utile fisso: ci si ferma quando il livello dopo si ripaga più lentamente di un'altra spesa. Robot, naniti e laboratorio si alzano solo se accorciano i lavori più di quanto costano.`, '',
    ...GUIDE.flatMap(([t, l]) => [strip(t).toUpperCase(), ...l.map(x => `- ${strip(x)}`), '']), `Scritta con Coach OGame ${VERSION}. I tempi dipendono dalla velocità dell'universo.`].join('\n');
}
const VIEW = { overview: 'la Panoramica', supplies: 'le Risorse', facilities: 'le Strutture', research: 'le Ricerche', shipyard: 'il Cantiere', defenses: 'le Difese', messages: 'i Messaggi', galaxy: 'la Galassia', movement: 'i Movimenti' };
// Stato sempre in vista: chi sta giocando, e il prossimo attacco se c'è.
function head() {
  const f = threats().find(assault), n = yours().length, on = autoOn(), t = pilotInfo()?.running;
  $('#top').hidden = false; $('#top').innerHTML = `<button data-do="tab" data-t="${f ? 'war' : 'auto'}" data-p="${f ? 'Allarmi' : 'Stato'}"><i class="dot ${f ? 'bad' : !on ? '' : resting() ? 'wait' : 'on'}"></i><b>${f ? `${{ 10: 'Missili su di te', 9: 'Attaccano la luna' }[f.m] || 'Ti attaccano'} alle ${clock(f.at).slice(0, 5)}` : st.pilotPause ? 'Automatico in pausa' : !on ? 'Giochi tu' : resting() ? 'Automatico a riposo' : 'Automatico acceso'}</b><span>${f ? (does('save') ? 'ci pensa lui' : 'tocca a te') : on ? (t ? 'al lavoro' : resting() ? `fino alle ${wakeAt()}` : (st.due || 0) > Date.now() ? `giro alle ${clock(st.due).slice(0, 5)}` : 'a momenti') : n ? `${n} cose da fare` : ''}</span></button>`;
}
const showPilot = () => { if (!document.hidden && st.auto) head(); const e = $('#pstate'); if (e && !document.hidden) e.innerHTML = pilotNow(); const a = $('#arena'); if (a && !document.hidden) { const h = arenaBody(); if (a.dataset.h !== h) { a.dataset.h = h; a.innerHTML = h; } } };
// Dopo una spiata nemica di solito arriva l'attacco: per 20 minuti si guarda spesso.
const wary = now => does('save') && (st.fast || raided().length > 0 || (st.foes || []).some(x => x.m === 6 && x.at < now + 60 * MINUTE && (x.at > now - 20 * MINUTE || (x.at > now - 90 * MINUTE && returning(x.to).length)))); // con la flotta fuori si guarda spesso finché rientra: all'andata si può ancora richiamare
// Controllo generale: apre le pagine che servono, senza avviare né inviare nulla, e dice cosa riesce a leggere.
let seenPage = null; // ultima lettura fatta da un giro
const shipless = () => !st.planets.some(p => Object.keys(GID).some(id => (p.l[id] || 0) > 0));
const TESTS = [ // la verifica risponde vero, falso o il motivo per cui è presto
  ['Pianeti, risorse e voli', () => ({ go: 'overview' }), d => d.planets.length && d.res.every(x => x !== null) && !!d.events],
  ['Edifici', () => ({ go: 'supplies' }), d => d.levels.metal >= 0 && d.page.build], ['Ricerche', () => ({ go: 'research' }), d => d.levels.energy >= 0 && d.page.build],
  ['Cantiere', () => ({ go: 'shipyard' }), d => d.page.tech > 5], ['Difese', () => ({ go: 'defenses' }), d => d.levels.rocket >= 0],
  ['Rapporti di spionaggio', () => ({ go: 'messages' }), d => d.page.spy],
  ['Movimenti', () => ({ go: 'movement' }), d => d.fleets?.length > 0 || (!(st.events || []).some(x => !x.foe && x.at > Date.now()) && 'non hai flotte in volo')],
  ['Galassia', p => { const [g, s] = coord(p.coord); return { go: 'galaxy', g, s }; }, d => !!d.gal], ['Invio delle flotte', p => ({ fly: `&cp=${int(p.pid)}&type=1&mission=3` })],
];
const PEEK = [9, 7]; // pagine che chi sviluppa non ha: classe e ricerche delle forme di vita
function checkup(first) {
  const p = st.planets[home()], c = st.check; if (first) c.i = 0;
  const d = seenPage; seenPage = null;
  if (c.i > 0 && c.i <= TESTS.length) { const [n, , ok] = TESTS[c.i - 1]; if (ok) { let v = false; try { v = !!d && ok(d); } catch (e) { /* dato assente: non riuscito */ } c.r.push(typeof v === 'string' ? [n, 2, v] : [n, v ? 1 : 0, v ? '' : d ? `si è aperta la pagina ${d.page?.comp}` : 'la pagina non si è aperta']); } }
  if (c.i < TESTS.length) { const s = TESTS[c.i++][1](p); return s.fly ? s : { ...s, cp: +p.pid }; }
  const k = c.i++ - TESTS.length;
  if (k < PEEK.length) return { fly: `&cp=${int(p.pid)}&type=7&type=${PEEK[k]}&type=0&type=1&type=${Date.now() % 1e9}&type=1&mission=3` };
  const n = TESTS.at(-1)[0]; c.r.push(c.fleet === 'PROVA ok' ? [n, 1, ''] : shipless() ? [n, 2, 'non hai ancora navi'] : [n, 0, c.fleet?.slice(6) || 'la pagina non ha risposto']);
  c.on = false; c.at = Date.now(); save(); if (tab === 'auto') draw();
  return { end: 1 };
}
function pilotTurn(first, done) {
  if (st.check?.on) { if (Date.now() - st.check.from < 5 * MINUTE) return checkup(first); st.check.on = false; }
  if (first) { st.began = Date.now(); if (st.auto) { mail(); forum(); } }
  if (first && autoOn() && st.burn === false && !st.order && !st.msgNow && !st.ops?.length && !Object.keys(JOBS).some(k => does(k))) { const m = Math.min(120, ...Object.keys(JOBS).filter(banded).map(k => minutesTo(st.pilot[k].a) + 1)); tour = null; st.due = st.full = Date.now() + m * MINUTE; st.round = { at: Date.now(), made: 0, pages: 0 }; save(); return { end: Math.max(1, m) }; } // fermo del tutto: non apre il gioco
  if (tour && Date.now() - st.began > 200000) tour.pages = 99; // il telefono ferma il giro dopo 4 minuti: meglio chiuderlo in ordine e ripartire presto
  if (first || !tour) tour = { seen: {}, pages: 0, made: 0, here: '', page: '', quick: wary(Date.now()) && Date.now() < (st.full || 0) - MINUTE };
  const again = pid => { tour.seen[pid + 'overview'] = 0; tour.here = ''; };
  if (tour.pend) {
    const x = tour.pend; tour.pend = null;
    if (x.msg) {
      if (done) { (st.warned ||= {})[x.msg] = Date.now(); if (st.known?.[x.who]) st.known[x.who].msg = Date.now(); } st.msgNow = 0; pilotNote(done ? `Messaggio a ${x.n}: mandato.` : `Messaggio a ${x.n}: non riuscito. Proteggo subito la flotta.`); again(st.planets[home()].pid);
    } else if (x.call) {
      pilotNote(`Flotta verso ${x.to}: ${done ? 'richiamata' : 'richiamo non riuscito'}, ${x.why}.`); again(st.planets[home()].pid);
      if (done) { hold('r' + x.id, 120); st.cargo = (st.cargo || []).filter(c => c.to !== x.to || Math.abs(c.eta - 20000 - (x.hit || 0)) > 90000); hold(`f.Attacca ${x.to}`, 360); st.ops = (st.ops || []).filter(o => o.id !== x.id); } if (x.way && (done || !x.night)) st.homes = (st.homes || []).filter(h => h.id !== x.way); if (done) st.helps = (st.helps || []).filter(h => h.id !== x.id);
    } else if (x.op) {
      const o = (st.ops || []).find(o => o.id === x.op); if (o && !done) o.s[x.j] = -1; pilotNote(`${x.t}: ${done ? 'sonde partite' : 'sonde non partite'}.`);
    } else if (x.fly) {
      if (x.k === 'acs' && tour.why) done = false; // la pagina riaperta per il gruppo non prova che sia partito
      if (done && x.way) { st.homes = [...(st.homes || []).filter(h => h.land > Date.now()), { ...x.way, s: Date.now() + (st.skew || 0) - 2000 }]; }
      if (done && x.help) st.helps = [...(st.helps || []), x.help];
      if (done) { tour.made++; shipped(x.q, x.k); (st.gone ||= {})[x.k] = Date.now(); if (/, contrattacco$/.test(x.t)) { const i = mainFleet(), f = flight(seat(i), { probe: 1 }, distance(coord(st.planets[i].coord), coord(x.spy[0]), st.server || {}), 100, true, st.server || {}); st.chaseTo = Date.now() + (f?.sec || 60) * 1000 + 75000; } pilotNote(`${x.t}: partito.`); st.did = { ...Object.fromEntries(Object.entries(st.did || {}).filter(y => Date.now() - y[1] < 24 * H)), [x.t]: Date.now() }; if (/^Spia /.test(x.t)) st.peeks = [...(st.peeks || []), { to: x.t.match(/\d+:\d+:\d+/)?.[0], at: Date.now() }].slice(-60); again(x.pid); if (x.spy) (tour.spied ||= {})[x.k] = (tour.spied[x.k] || 0) + 1; if (x.spy) st.pn = Object.fromEntries([...Object.entries(st.pn || {}).filter(y => y[0] !== x.spy[0]).slice(-40), x.spy]); if (/^Spia (meglio|ancora)/.test(x.t)) hold('f.' + x.t, x.t[5] === 'm' ? 20 : 60); }
      else { pilotNote(`${x.t}: il gioco non l'ha accettato.`); hold('f.' + x.t, x.k === 'save' ? 5 : x.help || x.t === SWEEP(x.t.split(' ').at(-1)) ? .3 : 30); if (x.k === 'col') { const at = x.t.match(/\d+:\d+:\d+/)[0], z = coord(at)[2]; (st.busy ||= []).push(at); if (z < 4 || z > 12) { const n = (st.noPosN ||= {})[z] = (st.noPosN[z] || 0) + 1; if (n % 2 === 0) { (st.noPos ||= {})[z] = st.tech.astro || 0; pilotNote(`La posizione ${z} chiede più Astrofisica: riprovo dal livello ${(st.tech.astro || 0) + 1}.`); } } } }
    } else if (x.sp) {
      ordered(x, done); again(st.planets[home()].pid);
    } else if (x.fix) {
      if (done) tour.made++; pilotNote(`${x.t}: ${done ? 'fatto' : 'non riuscito'}.`); hold(x.key, done ? 30 : 120); again(x.pid);
    } else if (x.hero) {
      const p = st.planets.find(p => p.pid === x.pid); if (done && p) { tour.made++; p.named = 1; p.name = HEROES[p.hero][0]; st.oldNames = [...new Set([...(st.oldNames || []), x.old])]; pilotNote(`${x.t}: ${HEROES[p.hero][2]}.`); } else { tour.nameAsk = 1; st.nameNo = 'il gioco non ha risposto'; pilotNote(`${x.old}: nome non cambiato, riprovo più tardi.`); } if (done) st.nameNo = ''; // il motivo arriva con la pagina dopo
      hold('nn' + x.pid, done ? 30 : 180); again(x.pid);
    } else if (x.prize) {
      st.prizeAt = Date.now(); hold('rew', done ? 20 : 180); if (tour.won) { tour.made++; again(x.pid); }
      if (tour.won || !done) pilotNote(`Premi delle Direttive: ${tour.won ? tour.won === 1 ? '1 ritirato' : `${tour.won} ritirati` : 'non riuscito'}.`);
    } else if (x.side) {
      if (done) tour.made++; if (done && x.lf) { const v = st.planets.find(p => p.pid === x.pid)?.lf?.find(y => y.t === x.lf); if (v) v.v++; tour.lives = (tour.lives || 0) + 1; } pilotNote(`${x.t}: ${done ? 'avviato' : 'la coda è occupata o mancano requisiti'}.`); hold('f.' + x.t, done ? 4 : 20); again(x.pid); // la pagina riaperta conferma il livello; i primi livelli durano pochi minuti e sono tanti
    } else if (done) {
      const i = st.planets.findIndex(p => p.pid === x.pid), q = I[x.id].q; tour.made++;
      if (i >= 0) st.jobs = st.jobs.filter(y => y.q !== q || (q !== 'r' && y.pi !== i)); // la pagina può averlo già confermato: contarlo due volte falsa il piano
      if (i >= 0) st.jobs.push({ k: q + i, id: x.id, n: x.n, q, pi: i, cost: [0, 0, 0], end: Date.now() + Math.max(x.dur || 0, 1 / 60) * H }); // finché la pagina non lo conferma, evita un secondo ordine
      pilotNote(`${label(x)}${x.spare ? ' con ciò che avanza al piano' : ''}, ${x.name}: avviato.`); hold(`${x.pid}.${x.id}`, 3); again(x.pid);
    } else { pilotNote(`${label(x)}, ${x.name}: il gioco non l'ha accettato. Riprovo tra 15 minuti, intanto vado avanti con il resto.`); hold(`${x.pid}.${x.id}`, 15); ((st.nope ||= {})[`${x.pid}.${x.id}`] ||= []).push(Date.now()); }
    best = null;
  }
  const fly = urgent => { const f = pilotFly(urgent); if (!f) return null; if (f.ask) return special(...f.ask); tour.why = 0; tour.pend = { fly: true, way: f.way, q: f.q, t: f.x.t, k: f.k, pid: f.q.match(/&cp=(\d+)/)[1], spy: /&mission=6(&|$)/.test(f.q) && [f.x.t.match(/\d+:\d+:\d+/)?.[0], +f.q.match(/&am210=(\d+)/)?.[1]] }; tour.here = ''; return { fly: f.q }; };
  if ((autoOn() || st.msgNow) && tour.pages < 80) { const w = warnNext(Date.now()) || askHelp(Date.now()); if (w) { tour.pages++; return w; } } // prima il messaggio: se si ritira non serve altro
  if ((st.order || (autoOn() && Object.keys(tour.seen).length)) && tour.pages < 80 && tour.made < 20) { const o = orders(); if (o) { tour.pages++; return o; } }
  if (autoOn() && ++tour.pages <= 80) { const w = watch(); if (w) { tour.here = ''; if (tour.pages === 1) tour.quick = true; return w; } } // prima di tutto i controlli a orario
  if (autoOn() && tour.pages <= 80 && tour.made < 20 && (!tour.quick || threats().some(assault) || st.planets.some((_, i) => exposed(i)))) { // dopo un controllo a orario il resto aspetta il giro normale
    if (Object.keys(tour.seen).length) { const f = fly(true); if (f) return f; } // prima di tutto la flotta sotto attacco
    if (Object.keys(tour.seen).length) { const y = yard() || prizeWork(); if (y) return y; }
    if (!tour.quick && does('raid') && tour.seen[st.planets[home()].pid + 'overview'] && !threats().some(assault)) { // i raid prima delle costruzioni: il carburante c'è ancora
      if (!tour.seen.messages) { tour.seen.messages = 1; tour.here = ''; return { go: 'messages', cp: +st.planets[home()].pid }; }
      if (tour.made < 12 && decide().some(x => /^(Attacca|Ondata|Metti Cargo)/.test(x.t))) { const f = fly('raid'); if (f) return f; }
    }
    const brief = tour.quick && !threats().some(assault); // giro veloce per una spiata: solo i pianeti con risorse esposte
    if (!brief && tour.seen[st.planets[home()].pid + 'overview']) { const N = nameWork(); if (N) return N; } // una volta sola per pianeta: prima delle costruzioni, altrimenti in un giro pieno non tocca mai a lui
    for (const [i, p] of st.planets.entries()) {
      if (brief && !exposed(i)) continue;
      const go = c => { tour.seen[p.pid + c] = 1; tour.here = p.pid + c; return { go: c, cp: +p.pid }; };
      if (!tour.seen[p.pid + 'overview']) return go('overview'); // risorse, code ed eventi di adesso
      const miss = unread(i).map(x => PAGES[x]).find(c => !tour.seen[p.pid + c]); if (miss) return go(miss);
      if (unread(i).length) continue;
      const x = pilotPick(i); if (!x) continue;
      const c = PAGES[PAGE(x.id)], ship = I[x.id].q === 's';
      if (tour.here !== p.pid + c || (tour.at !== undefined && tour.at !== p.pid + c)) return go(c);
      tour.pend = { ...x, pid: p.pid, name: p.name };
      return { t: TID[x.id], n: ship ? x.n : 1, l: ship ? 0 : x.n };
    }
    const S = !brief && side(); if (S) return S;
    if ((!brief || st.chaseTo > Date.now()) && ['spy', 'raid', 'pvp', 'back'].some(k => does(k))) { const h = +st.planets[home()].pid; if (!tour.seen.messages) { tour.seen.messages = 1; tour.here = ''; return { go: 'messages', cp: h }; } } // i rapporti arrivati dall'ultimo giro
    if (!brief && unlearnt(Date.now()) && !held('fights') && !tour.seen.fights) { tour.seen.fights = 1; tour.here = ''; hold('fights', 45); return { fly: `&cp=${int(st.planets[home()].pid)}&type=7&type=12&type=0&type=21&type=${Date.now() % 1e9}&type=1&mission=3` }; } // com'è andata davvero: rapporti di battaglia
    if (!brief && !held('finds') && !tour.seen.finds && (st.exps || []).some(x => Date.now() - x.at > 2 * H && x.at > (st.finds?.[0]?.t || 0) - H)) { tour.seen.finds = 1; tour.here = ''; hold('finds', 240); return { fly: `&cp=${int(st.planets[home()].pid)}&type=7&type=12&type=0&type=22&type=${Date.now() % 1e9}&type=1&mission=3` }; } // com'è andata: rapporti di spedizione
    if (!brief && does('deb') && canRaid() && (tour.looks || 0) < 4) {
      const x = decide().find(x => /&type=7&type=8&/.test(queryOf(x)) && !tour.seen[x.t]);
      if (x) { const q = queryOf(x), n = k => +q.match(`&${k}=(\\d+)`)[1]; tour.seen[x.t] = 1; tour.looks = (tour.looks || 0) + 1; tour.here = ''; return { go: 'galaxy', cp: n('cp'), g: n('galaxy'), s: n('system') }; }
    }
    if (!brief && does('pvp') && canRaid() && (tour.eyes?.length ?? 1)) { // in Galassia si vede chi è collegato senza mandare sonde: due sistemi a giro, ognuno al massimo ogni 50 minuti
      const h = home(); tour.eyes ??= rivals(sim(h), st.scan, st.server || {}, new Set(), 8, { ...st.prey, str: (st.prey?.str || .5) === .5 ? 1 : st.prey.str }).map(x => x.at.split(':').slice(0, 2).join(':')).filter((x, i, a) => a.indexOf(x) === i && !(Date.now() - (st.looked?.[x + ':'] || 0) < 50 * MINUTE)).slice(0, 2);
      const x = tour.eyes.shift(); if (x) { const [g, y] = x.split(':'); tour.here = ''; return { go: 'galaxy', cp: +st.planets[h].pid, g: +g, s: +y }; }
    }
    const f = !brief && fly(false); if (f) return f; // i voli per ultimi: portano via quello che resta
    const D = !brief && (discoverWork() || arenaWork()); if (D) return D;
    // su un pianeta giovane le prime costruzioni durano pochi secondi: si resta finché finiscono e si avvia la prossima, invece di farne una a giro
    if (!brief && Date.now() - (st.began || 0) < 1.5 * MINUTE && (tour.stay || 0) < 14 && deadline(Date.now()) > Date.now() + 2 * MINUTE) for (const [i, p] of st.planets.entries()) {
      const j = st.jobs.find(j => j.q === 'b' && j.pi === i && j.end > Date.now()); if (!j || j.end - Date.now() > 40000 || unread(i).length || doomed(i) || !does('b')) continue;
      const x = startable(sim(i), planFor(i, 20).filter(x => auto(x) && !held(`${p.pid}.${x.id}`)), { ...busyOn(i), b: 0 }).b; if (!x) continue;
      tour.stay = (tour.stay || 0) + 1; tour.here = p.pid + 'overview'; return { go: 'overview', cp: +p.pid };
    }
  }
  // si torna quando si può avviare qualcosa, rientra una flotta o si avvicina l'ora di dormire: al massimo tra un'ora
  const now = Date.now(), sleep = ((minutes(st.sleep, '23:00') - new Date().getHours() * 60 - new Date().getMinutes() + 1440) % 1440) / 60;
  const next = Math.min(Object.keys(JOBS).some(k => !GUARDS.includes(k) && does(k)) ? 1 : 2, ...st.planets.map((_, i) => unread(i).length ? 1 : soonest(i, 60, 2)), ...(['exp', 'save', 'raid', 'spy', 'pvp', 'back', 'deb'].some(k => does(k)) ? (st.events || []).filter(x => !x.foe && x.at > now && (x.back || (x.m === 1 && (st.ops || []).some(o => o.id === x.id && o.was > 0)))).map(x => (x.at - now) / H) : []), ...(st.events || []).filter(x => !x.foe && !x.back && x.m === 7 && x.at > now).map(x => (x.at - now) / H + .005), ...(does('save') && sleep > .7 ? [sleep - .6] : []), ...Object.keys(JOBS).filter(k => banded(k) && !does(k)).map(k => (minutesTo(st.pilot[k].a) + 1) / 60)); // all'inizio della fascia si riparte subito
  const probes = does('raid') || does('pvp') || does('back') ? (st.events || []).filter(x => !x.foe && !x.back && x.m === 6 && x.at > now).map(x => (x.at - now) / 60000) : []; // un rapporto vale mezz'ora: si torna a leggerlo anche se il ritmo è più lento
  if (does('pvp')) for (const r of st.reports || []) { const t = verdict(r, mainFleet()).v === 'go' ? recheck(r) : 0; if (t) probes.push(Math.max(1, (t - now) / 60000)); }
  const quick = tour.quick, plain = tour.pages >= 99 ? 2 : probes.length ? Math.max(2, Math.ceil(Math.min(...probes)) + 1) : Math.max(st.pace || 5, Math.ceil(next * 60) + 1), at = deadline(now);
  if (!quick || !(st.full > now)) st.full = now + plain * 60000; // un controllo veloce non sposta il giro normale
  const end = Math.max(1, Math.min(wary(now) ? 2 : 120, Math.round((st.full - now) / 60000)));
  st.due = Math.min(at, now + end * 60000); st.round = { at: now, made: tour.made, pages: Math.min(tour.pages, 81) };
  if (!quick && plain > 2) try { inspect(now); } catch (e) { st.audit = { at: now, l: [{ k: 'err', at: now, t: 'Controllo non riuscito: ' + String(e.message).slice(0, 80) }] }; } // un controllo non deve mai fermare un giro
  tour = null; save(); if (tab === 'auto' && !$('#dlg').open && document.activeElement?.tagName !== 'SELECT') draw();
  return at < now + end * 60000 ? { end: Math.max(1, Math.round((at - now) / 60000)), at } : { end };
}
const pilotInfo = () => { try { return JSON.parse(native?.pilotState?.() || 'null'); } catch (e) { return null; } };
// Se stai guardando il coach (non il gioco) il giro parte lo stesso: quello automatico del telefono si ferma a ogni tocco, questo no.
let kick = 0, kickDue = -1, look = 0;
// Tra quante ore una qualsiasi coda del pianeta avrà qualcosa da avviare: le risorse crescono, le code si liberano. Guarda tutte le code, non solo il primo lavoro del piano.
function soonest(i, max = 60, none = 1) {
  if (doomed(i)) return none;
  const s = sim(i), pr = production(s), cap = caps(s), P = planFor(i, 20).filter(x => auto(x) && !held(`${st.planets[i].pid}.${x.id}`)), busy = busyOn(i), pid = st.planets[i].pid, lab = labDue(i);
  for (let m = 0; m <= max; m += m < 10 ? 2 : 5) {
    const h = m / 60, b = Object.fromEntries(Object.entries(busy).map(([k, v]) => [k, typeof v === 'number' && !['lab', 'site'].includes(k) ? v - h : v]).filter(x => x[1] > 0)), x = { ...s, p: { ...s.p, res: s.p.res.map((v, k) => v >= cap[k] ? v : Math.min(cap[k], v + pr[k] * h)) } };
    const go = startable(x, P, b, i === home() && does('r') && !unread(i).length, auto); if (go.r && lab) delete go.r;
    if (['b', 'r', 's'].some(q => go[q] && !((st.pilotSkip || {})[`${pid}.${go[q].id}`] > Date.now() + m * 60000))) return h;
  }
  return P.length ? 1 : none;
}
const ready = () => st.planets.some((p, i) => !unread(i).length && soonest(i, 0) === 0);
function openRound() {
  const x = pilotInfo(), now = Date.now(); if (!x || !native.pilotNow || x.running || !autoOn() || st.check?.on || document.hidden || !st.planets.length) return;
  if (now < (st.due || 0) + 5000) { // prima dell'orario solo se una cosa è già avviabile, senza superare il ritmo scelto
    if (now - look < 30000 || now - Math.max(kick, st.round?.at || 0) < Math.max(st.pace || 5, 5) * MINUTE) return; look = now; if (!ready()) return;
    kick = now; native.pilotNow(); return;
  }
  if (now - kick < (kickDue === (st.due || 0) ? 10 : 1.5) * MINUTE) return; // se il giro prima non è arrivato in fondo non insiste
  kick = now; kickDue = st.due || 0; native.pilotNow();
}
function pilotNow() {
  const x = pilotInfo(), now = Date.now(), hm = t => clock(t).slice(0, 5); if (!autoOn()) return st.pilotPause ? '<b>In pausa.</b> Le scelte restano salvate.' : 'Spento.';
  if (!x) return '<span class="ok">Acceso.</span> Lavora ad app chiusa, da un minuto dopo che esci. Se la riapri si ferma e poi riprende: non si spegne.';
  const r = st.round, left = (st.due || 0) - now, cut = !x.running && (st.began || 0) > (r?.at || 0) + 1000 && now - st.began > 20000, L = st.rounds || [];
  return `${x.running ? `<span class="ok">Sta lavorando adesso.</span> Puoi guardare qui o uscire: continua.<br>${(st.live || []).slice(-4).map(y => `${clock(y.at)} ${esc(y.t)}`).join('<br>')}` : `<span class="ok">Acceso.</span> ${left > 0 ? `Prossimo giro tra <b>${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}</b>, alle ${hm(st.due)}. Prima se si libera qualcosa.` : 'Il prossimo giro parte a momenti.'}`}
  ${cut ? `<br><b>Il giro delle ${hm(st.began)} si è interrotto</b>${st.live?.length ? ` dopo: ${esc(st.live.at(-1).t)}` : ''}. Riparte da solo.` : ''}${L[0]?.late ? `<br><b>L'ultimo giro è partito con ${L[0].late} minuti di ritardo:</b> il telefono l'ha rimandato. Di solito basta togliere i limiti di batteria al coach.` : ''}
  <br>${L.length ? `Ultimi giri:<br>${L.map(y => `${hm(y.at)}, ${y.pages} pagine guardate: ${y.made ? `<b>${y.made} ${y.made > 1 ? 'cose avviate' : 'cosa avviata'}</b>` : 'niente da avviare'}`).join('<br>')}` : r ? `Ultimo giro finito alle ${hm(r.at)}: ${r.made ? `${r.made} ${r.made > 1 ? 'cose avviate' : 'cosa avviata'}` : 'niente da avviare in quel momento'}.` : 'Nessun giro finito finora.'}
  <br><span class="mut">Lavora in una pagina nascosta: il gioco che vedi si aggiorna a fine giro. Aspetta solo mentre tocchi le pagine del gioco e riprende circa un minuto dopo.</span>`;
}
// Le code che il gioco fa andare insieme: una costruzione e un cantiere per pianeta, una ricerca per tutto l'impero, un volo per posto flotta.
const expired = () => { const x = st.pilotLog?.[0]; return !!x && /sessione del gioco è scaduta/.test(x.t) && x.at > Math.max(st.last || 0, st.round?.at || 0); }; // finché non rileggo il gioco nessuna azione può partire
function lanes() {
  const now = Date.now(), J = st.jobs.filter(j => j.end > now), n = st.planets.length, of = q => J.filter(j => I[j.id].q === q), lab = J.some(j => j.id === 'lab');
  // perché una coda è ferma: la prossima voce del piano, cosa le manca e quando parte
  const waits = (q, i) => {
    const u = unread(i), p = st.planets[i]; if (u.length) return `prima leggo ${u.join(', ')}, al prossimo giro`;
    const P = planFor(i, 20), all = P.filter(y => I[y.id]?.q === q), now1 = startable(sim(i), P.filter(y => auto(y) && !held(`${p.pid}.${y.id}`)), busyOn(i))[q], x = (now1 && all.find(y => y.id === now1.id)) || all.find(y => !held(`${p.pid}.${y.id}`)) || all[0], f = P.slice(0, x ? P.indexOf(x) : 4).filter(y => I[y.id] && I[y.id].q !== q).sort((a, b) => msu(b.cost) - msu(a.cost))[0]; // il motivo vero è la spesa più grande che viene prima
    if (!x) return f ? `libera: prima il piano mette ${label(f)}` : 'libera';
    const miss = x.cost.map((c, k) => [c - p.res[k], ['metallo', 'cristallo', 'deuterio'][k]]).filter(y => y[0] > 0), who = part(x.id), off = autoOn() && !does(who), no = `${p.pid}.${x.id}`;
    return `libera. Prossima: <b>${label(x)}</b>, ${off ? `ma ${JOBS[who][0]} adesso è su Manuale o fuori fascia` : held(no) ? `il gioco non l'ha accettata, riprovo alle ${clock(st.pilotSkip[no]).slice(0, 5)}` : miss.length ? `mancano ${miss.map(y => `${num(y[0])} ${y[1]}`).join(' e ')}, verso le ${clock(now + x.start * H).slice(0, 5)}` : startable(sim(i), P.filter(y => auto(y) && !held(`${p.pid}.${y.id}`)), busyOn(i))[q]?.id === x.id ? 'parte al prossimo giro' : x.start > .1 && f ? `verso le ${clock(now + x.start * H).slice(0, 5)}: prima ${label(f)}, che fa crescere di più` : 'parte al prossimo giro'}`;
  };
  const row = (t, l, stop) => `<div class="row"><div>${t}<div class="mut">${l.length ? l.map(j => `<b class="ok">${label(j)}</b>, finisce alle ${clock(j.end).slice(0, 5)}`).join(', ') : stop}</div></div><b>${l.length ? 'attiva' : 'libera'}</b></div>`;
  const here = (q, i) => of(q).filter(j => j.pi === i), site = i => J.some(j => j.pi === i && ['shipyard', 'nanite'].includes(j.id));
  if (!n) return '';
  return `${expired() ? '<section class="card"><b class="t">Fermo: il gioco ti ha disconnesso</b><p>Succede di solito di notte, quando OGame azzera le sessioni. Entra di nuovo nell\'universo: il lavoro riparte da solo. Finché non lo fai non può costruire né salvare la flotta.</p></section>' : ''}<h2>Al lavoro insieme</h2><section class="card">${row('Ricerca, per tutto l\'impero', of('r'), lab ? 'ferma finché il laboratorio si amplia: è una regola del gioco' : waits('r', home()))}${slotsMax ? `<div class="row"><div>Flotte in volo<div class="mut">${slotsFree > 0 ? 'partono quando c\'è un bersaglio o un carico che conviene' : 'tutti i posti sono occupati'}</div></div><b>${slotsMax - slotsFree} su ${slotsMax}</b></div>` : ''}</section><div class="deck">${st.planets.map((p, i) => `<section class="card"><b class="t">${esc(p.name)}</b>${n > 1 ? `<p class="mut">${esc(p.coord || '')}${i === home() ? ', pianeta principale' : ', colonia'}${now - p.born < 24 * H ? `, fondata alle ${clock(p.born).slice(0, 5)}` : ''}${p.seen?.metal ? `. Metallo ${num(p.res[0])}, cristallo ${num(p.res[1])}, deuterio ${num(p.res[2])}` : ''}</p>` : ''}${row('Costruzioni', here('b', i), waits('b', i))}${row('Navi e difese', here('s', i), site(i) ? 'ferme finché cantiere o naniti si ampliano: è una regola del gioco' : waits('s', i))}</section>`).join('')}</div>`;
}
let laneMemo = ['', 0, '']; // la Diretta si riscrive ogni secondo, il piano no
function laneCard() { const k = JSON.stringify([st.jobs.map(j => j.end), st.planets.map(p => p.l), slotsFree, st.pilot]); if (k !== laneMemo[0] || Date.now() - laneMemo[1] > 20000) laneMemo = [k, Date.now(), lanes()]; return laneMemo[2]; }
// Diretta: cosa fa in questo momento e cosa sta per finire, riscritta ogni secondo.
const down = t => { const s = Math.max(0, Math.round((t - Date.now()) / 1000)), h = Math.floor(s / 3600), two = n => String(n).padStart(2, '0'); return s ? h > 23 ? `${Math.floor(h / 24)} g ${h % 24} h` : `${h ? `${h}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : 'adesso'; };
function liveHtml() {
  const now = Date.now(), on = autoOn(), run = on && !!pilotInfo()?.running, L = st.live || [], foe = threats().filter(assault)[0], r = st.round, a = !run && yours()[0];
  const dot = foe ? 'bad' : !on ? '' : resting() ? 'wait' : 'on', head = run ? 'Sta lavorando adesso' : !on ? st.pilotPause ? 'Automatico in pausa' : 'Giochi tu' : resting() ? 'A riposo' : 'In attesa del prossimo giro';
  const jobs = [...st.jobs].sort((x, y) => x.end - y.end).map(j => [`${label(j)}`, I[j.id].q === 'r' ? 'Ricerca in corso' : `In costruzione su ${esc(st.planets[j.pi].name)}`, j.end]);
  const ev = (st.events || []).filter(x => x.at > now).sort((x, y) => x.at - y.at).slice(0, 8).map(x => { const s = Object.entries(x.ships || {}).map(([n, q]) => [NAMES[n.toLowerCase()], q]).filter(y => y[0] && y[1]); return [x.foe ? `<b style="color:#ff9b9b">${{ 6: 'Ti spiano', 10: 'Missili contro di te', 9: 'Attaccano la tua luna' }[x.m] || 'Ti attaccano'}: ${esc(spot(x.to))}</b>` : `${{ 1: 'Il tuo attacco', 2: 'Il tuo attacco di gruppo', 6: 'La tua spiata' }[x.m] || FLIGHT[x.m] || 'Volo'} ${x.back ? `, rientro da ${esc(spot(x.to))}` : `verso ${esc(spot(x.to))}`}`.replace(' ,', ','), s.length ? esc(shipText(Object.fromEntries(s))) : x.back ? 'Flotta in rientro' : x.foe ? `Da ${esc(whose(x.from))}` : 'Flotta in volo', x.at]; });
  return `<section class="card" aria-live="off"><b class="t"><i class="dot ${dot}" style="display:inline-block;margin-right:6px"></i>${head}</b>
    ${foe ? `<p><b style="color:#ff9b9b">${{ 10: 'Missili contro', 9: 'Attaccano la luna di' }[foe.m] || 'Ti attaccano su'} ${esc(spot(foe.to))} tra ${down(foe.at)}.</b> ${does('save') ? rescue(foe) : 'La protezione è spenta: tocca a te.'}</p>` : ''}
    ${run && L.at(-1)?.p && L.at(-1).at + L.at(-1).p * 1000 > now ? `<p>Pausa per farti seguire: continua tra <b>${down(L.at(-1).at + L.at(-1).p * 1000)}</b>.</p>` : ''}${run ? L.map((x, i) => `<div class="row"><div>${i === L.length - 1 ? `<b class="ok">${esc(x.t)}</b>` : esc(x.t)}</div><div class="mut">${clock(x.at)}</div></div>`).join('') || '<p>Sto aprendo il gioco.</p>' : on ? `<p>${resting() ? `Riparte alle ${wakeAt()}.` : (st.due || 0) > now ? `Prossimo giro tra <b>${down(st.due)}</b>. Prima, se si libera qualcosa.` : 'Il prossimo giro parte a momenti.'}</p>${r ? `<p class="mut">Ultimo giro alle ${clock(r.at).slice(0, 5)}: ${r.pages} pagine guardate, ${r.made ? `${r.made} ${r.made > 1 ? 'cose avviate' : 'cosa avviata'}` : 'niente da avviare'}.${L.length ? ` Ultimo passo: ${esc(L.filter(x => x.t !== 'giro finito').at(-1)?.t || 'nessuno')}.` : ''}</p>` : ''}` : `<p>${a ? `Tocca a te: <b>${esc(a.t)}</b>.` : 'L\'automatico è spento: accendilo in Auto.'}</p>`}</section>
    ${slotCard()}${laneCard()}${native?.share && st.planets.length ? '<section class="card"><button data-do="diag">Manda la situazione a Claude</button><p class="mut">Livelli, risorse, piano, voli e bottini. Nomi e coordinate sono tolti.</p></section>' : ''}<h2>In corso</h2><section class="card">${[...ev, ...jobs].sort((x, y) => x[2] - y[2]).map(([t, d, at]) => `<div class="row"><div>${t}<div class="mut">${d}</div></div><b style="font-variant-numeric:tabular-nums">${down(at)}</b></div>`).join('') || '<p>Nessuna costruzione e nessun volo all\'ultima lettura del gioco.</p>'}</section>`;
}
// Che cosa sta aspettando, pianeta per pianeta: senza questo un giro a vuoto sembra un guasto.
function waitCard() {
  if (!autoOn() || !st.planets.length) return '';
  const now = Date.now(), off = k => !st.pilot?.[k]?.m ? 'è su Manuale' : `è fuori fascia, riprende alle ${st.pilot[k].a || '23:00'}`;
  const l = st.planets.map((p, i) => {
    const u = unread(i); if (u.length) return [p.name, `devo ancora leggere ${u.join(', ')}: lo faccio al prossimo giro.`];
    const P = planFor(i, 20).filter(x => I[x.id]), n = P.find(auto), f = P[0], busy = busyOn(i), out = [];
    if (f && !auto(f)) out.push(`il piano vorrebbe <b>${label(f)}</b>, ma ${JOBS[part(f.id)][0]} ${off(part(f.id))}.`);
    if (n) {
      const short = n.cost.map((c, k) => [c - p.res[k], ['metallo', 'cristallo', 'deuterio'][k]]).filter(x => x[0] > 0), q = I[n.id].q, no = held(`${p.pid}.${n.id}`);
      out.push(`${out.length ? 'intanto ' : ''}prossima <b>${label(n)}</b>, ${no ? 'il gioco l\'ha appena rifiutata o avviata: ci riprovo più tardi' : n.start < 1 / 60 ? 'al prossimo giro' : `verso le ${clock(now + n.start * H).slice(0, 5)}`}${no || n.start < 1 / 60 ? '' : busy[q] ? ': la coda è occupata' : short.length ? `: mancano ${short.map(x => `${num(x[0])} ${x[1]}`).join(', ')}` : ''}.`);
    }
    return [p.name, out.join(' ') || 'niente da costruire con le attività accese.'];
  });
  const ships = st.planets.some((_, i) => total(flyable(seat(i)))) || st.planets.some(p => p.l.probe > 0), fly = ['exp', 'trans', 'deb', 'col', 'spy', 'raid', 'pvp', 'back'].filter(does);
  if (fly.length) l.push(['Voli', !ships ? 'non hai ancora navi: spedizioni, spiate e attacchi partono quando ci sono.' : slotsMax && slotsFree <= 0 ? 'tutti i posti flotta sono occupati.' : `partono quando c'è un bersaglio o un carico che conviene. Raid da almeno ${num(Math.round(raidFloor() / 1000) * 1000)} risorse: i pianeti svuotati si lasciano riempire.`]);
  if (does('pvp')) { const w = (st.reports || []).filter(r => !r.idle && !r.moon && now - r.time < 24 * H && !quiet(r.at) && activeAt(r.at)).slice(0, 3); if (w.length) l.push(['Chi è sveglio', `${w.map(r => `${esc(r.name || r.at)} (${esc(r.at)}), riprovo ${when(quietAt(r.at))}`).join('; ')}. Attaccarlo adesso darebbe poco: salverebbe le risorse.`]); }
  return `<section class="card"><b>Cosa sta aspettando</b><ul>${l.map(([n, t]) => `<li><b>${esc(n)}</b>: ${t}</li>`).join('')}</ul></section>`;
}
function pilotCard() { // riassunto nel Piano
  if (!native) return '';
  const on = Object.keys(JOBS).filter(k => st.pilot?.[k]?.m), last = st.pilotLog?.[0];
  if (autoOn()) return last ? `<h2>Ultima cosa fatta</h2><section class="card"><p>${esc(last.t)}</p><p class="mut">${when(last.at)}</p><button data-do="tab" data-t="diary">Guarda in diretta</button></section>` : '';
  return `<h2>Autopilota</h2><section class="card"><p>${!native.pilot ? 'Serve il pacchetto <b>3.9</b>.' : st.pilotPause && on.length ? '<b>In pausa.</b> Giochi tu.' : on.length ? `<span class="ok">Acceso:</span> ${on.map(k => JOBS[k][0].toLowerCase()).join(', ')}.` : 'Spento. Fai tutto tu, il coach ti dice cosa.'}</p>
  ${last ? `<p class="mut">${when(last.at)}: ${esc(last.t)}</p>` : ''}<button data-do="tab" data-t="auto">Scegli cosa fa da solo</button></section>`;
}
function ringCard() {
  if (!native) return '';
  const vol = native.ringVolume ? native.ringVolume() : -1, left = st.timer - Date.now();
  if (vol < 0) return '<h2>Sveglia, timer e guardia attacchi</h2><section class="card"><p>La sveglia che suona anche in silenzioso richiede il pacchetto <b>3.6</b>: installalo una volta sopra questo.</p></section>';
  return `<details class="card" ${vol && left <= 0 ? '' : 'open'}><summary>Sveglia, timer e guardia attacchi</summary>${vol ? '' : '<p style="color:#ff9b9b"><b>Il volume Sveglia del telefono è a zero:</b> alzalo, altrimenti non senti nulla.</p>'}
  <label>Quando suonare<select data-ch="set" data-k="ring">${[['all', 'Quando puoi fare una nuova mossa, flotte e attacchi'], ['fleet', 'Solo flotte, attacchi e promemoria notte'], ['off', 'Mai, tranne il timer']].map(([v, t]) => `<option value="${v}" ${(st.ring || 'all') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <p class="mut">Usa il volume Sveglia, non quello delle notifiche. Tra ${esc(st.sleep || '23:00')} e ${esc(st.wake || '07:30')} suona solo per gli attacchi letti dal gioco e per il timer.</p>
  ${left > 0 ? `<p>Timer: suona ${when(st.timer)}.</p><button data-do="timer" data-m="0">Annulla il timer</button>` : `<label>Timer, in minuti<input id="tmin" inputmode="numeric" value="30"></label><button data-do="timer">Avvia il timer</button>`}
  ${attackAlarm()}
  <button data-do="ringtest">Prova la sveglia tra 5 secondi</button></details>`;
}
const commit = () => { save(); draw(); bar(); };

// ---- dati letti dal gioco ----
const NEED = [['metal', 'Risorse'], ['robot', 'Strutture'], ['energy', 'Ricerca'], ['smallCargo', 'Cantiere'], ['rocket', 'Difesa']];
const HOSTILE = { 1: 'Attacco', 2: 'Attacco di gruppo', 9: 'Distruzione luna', 10: 'Missili', 6: 'Spionaggio' };
const unread = i => NEED.filter(([id]) => !(I[id].q === 'r' ? st.seenTech : st.planets[i].seen?.[id])).map(x => x[1]);
// Testi letti dallo schermo dell'app ufficiale o del browser, in ordine. Sperimentale: accetto un numero solo se è accanto al nome.
function fromScreen(json) {
  const d = JSON.parse(json), T = d.texts.map(x => x.trim()).filter(Boolean), low = T.map(x => x.toLowerCase());
  const n = x => /^\+?[\d.,\s]+$/.test(x) ? parseInt(x.replace(/\D/g, ''), 10) : NaN;
  const after = name => {
    name = name.toLowerCase();
    for (let i = 0; i < T.length; i++) {
      if (!low[i].startsWith(name)) continue;
      const rest = low[i].slice(name.length).match(/^[\s:(]*(?:livello\s*|liv\.?\s*)?([\d.]+)\)?$/);
      if (rest) return parseInt(rest[1].replace(/\D/g, ''), 10);
      if (low[i] !== name) continue;
      const nx = (T[i + 1] || '').replace(/^(livello|liv\.?)\s*/i, '');
      if (!Number.isNaN(n(nx))) return n(nx);
    }
    return NaN;
  };
  const coord = T.map(x => x.match(/\[?(\d:\d{1,3}:\d{1,2})\]?/)?.[1]).find(Boolean);
  let i = coord ? st.planets.findIndex(p => p.coord === coord) : -1;
  if (i < 0) { if (st.planets.length > 1) return bar(); i = 0; if (coord && !st.auto) st.planets[0].coord = coord; }
  const p = st.planets[i]; let got = 0;
  tick();
  for (const id of Object.keys(I)) {
    const v = after(I[id].n), q = I[id].q;
    if (!(v >= 0) || v > (q === 's' ? 1e7 : 60)) continue;
    got++;
    if (q === 'r') { st.tech[id] = v; st.seenTech = true; }
    else { (p.seen ||= {})[id] = 1; p.l[id] = q === 's' && !I[id].d && !FIXED.includes(id) ? Math.max(p.l[id] || 0, v) : v; }
  }
  const res = ['Metallo', 'Cristallo', 'Deuterio'].map(after);
  if (res.every(x => x >= 0)) { p.res = res; p.at = Date.now(); got++; }
  if (got) { st.screen = true; pi = i; save(); }
  st.lastScreen = { from: d.from, got, texts: T.slice(0, 150) };
  bar();
}
let lastSig = '', lastSave = 0;
function fromGame(json) {
  const d = JSON.parse(json), now = Date.now();
  if (!d || !d.planets.length) return;
  if (tour && !d.page && pilotInfo()?.running) return; // durante un giro conta solo la pagina dell'autopilota: quella aperta sotto può essere vecchia
  if (!st.auto || st.uni !== d.uni) st = { ...st, auto: true, uni: d.uni, uniName: d.uniName, tech: {}, seenTech: false, jobs: [], planets: [], server: null, scan: null, inbox: [], groups: null, look: null, arena: null, races: [], raceAt: 0, disc: null, discAt: 0, discNo: {}, discBad: 0, mer: null, merDay: '', order: null, foes: [], hits: [], log: [], reports: [], events: [], known: {}, warned: {}, met: [], diary: [], diarySeen: 0, hab: {}, fights: [], learn: null, caught: 0, homes: [], pals: [], asked: {} };
  if (d.server) st.server = { ...d.server, learn: st.learn, perks: st.perks }; if (st.server && d.v) st.server.ver = d.v; expRule();
  if (d.skew !== undefined) st.skew = Math.abs(d.skew) < 6e5 ? d.skew : 0;
  if (d.events) { const L = new Set(d.planets.map(x => x.at)), pal = x => !x.foe && (x.m === 2 || x.m === 5) && !x.back && !L.has(x.from); st.pals = d.events.filter(pal); d.events = d.events.filter(x => !pal(x)); } // flotte dei compagni: non sono mie
  st.speed = d.server?.speed || d.speed || st.speed;
  st.rspeed = st.speed * (d.server?.researchDurationDivisor || 1);
  if (d.cls) st.cls = d.cls;
  const newer = st.game && d.v && d.v !== st.game;
  st.directives = d.directives || 0; st.prize = !!d.prize; st.game = d.v;
  const old = st.planets, owner = st.jobs.map(j => old[j.pi]?.pid);
  st.planets = d.planets.map(x => { const p = old.find(o => o.pid === x.pid) || { ...newPlanet(x.name, 40), pid: x.pid, res: [0, 0, 0] }; return Object.assign(p, { name: x.name, coord: x.at, temp: x.temp ?? p.temp, fields: x.fields || p.fields, wreck: x.wreck, rep: p.rep > now - 80 * H ? p.rep : undefined, moon: x.moon ? { ...(p.moon?.id === x.moon.id ? p.moon : {}), ...x.moon } : null }); });
  if (d.scan) { if (d.scan.at !== st.scan?.at) st.still = Object.fromEntries(d.scan.pl.filter(x => !/[iv]/i.test(x[2])).map(x => [x[0], st.still?.[x[0]]?.[0] === x[4] ? st.still[x[0]] : [x[4], d.scan.at]])); for (const x of d.scan.pl) if (x[11] != null) { const w = (st.war ||= {})[x[0]]; st.war[x[0]] = !w ? [d.scan.at, x[11], d.scan.at, x[11]] : d.scan.at - w[2] > 36 * H ? [w[2], w[3], d.scan.at, x[11]] : w; } // punti distrutti di uno o due giorni fa: chi sale sta combattendo adesso
    st.scan = d.scan; befriend(); st.sign = Object.fromEntries(Object.entries(st.sign || {}).filter(x => now - x[1][1] < 24 * H)); for (const x of st.scan.pl) { const [v, t] = st.sign[x[0]] || []; if (t > d.scan.at) x[2] = v; else if (v && !/[ivba]/i.test(x[2])) x[2] += v.replace(/[^hns]/g, ''); } // questi dati tornano a ogni pagina: ciò che si è visto dopo in Galassia vale di più
    const m = d.scan.me, l = (st.log ||= []); if (m.rank && l.at(-1)?.at !== d.scan.at) { l.push({ at: d.scan.at, pts: m.pts, rank: m.rank }); st.log = l.slice(-250); }
    const hs = (st.hist || []).filter(x => x.k === d.scan.key); if (!hs.length || d.scan.at - hs.at(-1).at > 20 * H) hs.push({ k: d.scan.key, at: d.scan.at, d: d.scan.dist }); st.hist = hs.slice(-20);
    st.race = raceLog(st.race, d.scan); }
  for (const x of d.events || []) if (!x.foe && !x.back && x.m === 1 && !(st.hits ||= []).some(h => h.id === x.id)) st.hits.push({ id: x.id, to: x.to, at: x.at });
  for (const x of d.events || []) if (x.foe && HOSTILE[x.m] && !(st.foes ||= []).some(f => f.id === x.id)) { const sh = x.m === 1 && shipsOf(x), only = sh && Object.keys(sh).every(id => id === 'probe') ? sh.probe : 0; /* attacco di sole sonde: non porta via niente, serve a guardare o a far scappare la flotta. Vale come una spiata */ st.foes.push({ id: x.id, m: only ? 6 : x.m, to: x.to, from: x.from, at: x.at, seen: now }); note('x', only ? `Attacco di sole sonde (${num(only)}): ${whose(x.from)} verso ${spot(x.to)}, lo tratto come una spiata` : `${{ 6: 'Ti stanno spiando', 10: 'Ti lanciano missili', 9: 'Attaccano la tua luna' }[x.m] || 'Ti stanno attaccando'}: ${whose(x.from)} verso ${spot(x.to)}, impatto alle ${clock(x.at).slice(0, 5)}`); tuned = 0; const k = meet(x.from); if (k) x.m === 6 || only ? k.y++ : k.a++; if ([1, 2, 9].includes(x.m) && !only) enmity(x, now); }
  for (const x of d.events || []) if (x.foe && assault(x) && shipsOf(x)) meet(x.from, shipsOf(x));
  // ritirato: manca in due letture diverse e il gioco non segnala più attacchi
  if (d.events) for (const f of (st.foes || []).filter(f => f.m !== 6 && !f.gone && f.at > now + 60000)) {
    if (d.events.some(x => x.id === f.id)) { f.miss = 0; continue; } if (d.alert || (f.miss && now - f.miss < 15000)) continue; if (!f.miss) { f.miss = now; continue; }
    f.gone = 1; const k = f.from && profile(f.from); if (k) k.r++; pilotNote(`Attacco a ${f.to}${k ? ` di ${k.n}` : ''} ritirato.`);
  }
  if (!st.diaryOld) { st.diaryOld = 1; for (const x of st.foes || []) if (x.at < now && !x.gone) flown({ ...x, foe: true }); for (const x of st.hits || []) if (x.at < now) flown({ m: 1, to: x.to, at: x.at }); } // attacchi e spiate dei giorni prima che il Diario esistesse
  st.foes = (st.foes || []).filter(x => now - x.at < 72 * H);
  if (!(st.fixed >= 86)) for (const k of Object.keys(st.pilotSkip || {})) if (k.startsWith('nn')) delete st.pilotSkip[k]; // modo nuovo di cambiare nome: si riprova subito
  if (st.fixed >= 80 && st.fixed < 86) st.fixed = 86;
  if (!(st.fixed >= 80)) { st.fixed = 86; for (const p of st.planets) p.seen = {}; } // gli schieramenti già arrivati non erano contati: si rileggono tutte le pagine una volta
  if (st.pilot?.pvp?.m && !st.pilot.back) st.pilot.back = st.rest ? { ...dayBand(), m: 2 } : { m: 1 }; // chi affronta già gli attivi ha anche il contrattacco
  if (st.pilot?.pvp?.m) for (const k of ['amb', 'acs']) st.pilot[k] ||= { ...st.pilot.pvp };
  const post = (d.chat || []).filter(x => !(st.inbox ||= []).some(y => y.id === x.id)); if (post.length) { for (const x of post) note('m', x.who ? `${x.who}: ${x.t}` : 'Nuovi messaggi nella chat del gioco'); for (const x of post) heard(x); st.inbox = [...post.map(x => ({ ...x, at: now + 3000 })), ...st.inbox].slice(0, 30); lastSig = ''; } // lastSig: salva subito, così parte la notifica
  if (newer) { hold('news', 0); pilotNote(`Il gioco è passato alla versione ${d.v}: controllo le novità.`); }
  if (d.pals >= 0 && d.pals !== (st.palsN || 0)) { // richiesta nuova, o lista cambiata: si avvisa una volta e si rilegge chi è amico
    if (d.pals > (st.palsN || 0)) { const t = 'Hai una richiesta di amicizia: decidi tu dalla voce Amici, in alto nel gioco. Vale per gli obiettivi di stagione, ma un amico vede quando sei online: accetta chi non può attaccarti.'; note('m', t); st.inbox = [{ id: `amici${now}`, who: 'Amicizia', al: 0, t, at: now + 3000 }, ...(st.inbox || [])].slice(0, 30); lastSig = ''; }
    st.palsN = d.pals; hold('news', 0);
  }
  if (d.fleets) moves = d.fleets;
  if (d.special && tour) tour.res = d.special;
  if (d.groups?.length) st.groups = { at: now, l: d.groups, no: '' };
  for (const o of d.outline || []) { const k = o.match(/^\[(\w+)\]/)?.[1]; if (k && st.sent?.[k] !== d.v) { (st.pages ||= {})[k] = o; (st.pageAt ||= {})[k] = Date.now(); } } // una per tipo, finché non è stata mandata per questa versione del gioco
  if (d.page) { seenPage = d; if (d.why?.startsWith('PROVA')) { if (st.check) st.check.fleet = d.why; } else if (/^PREMI \d+$/.test(d.why || '')) { if (tour) tour.won = +d.why.slice(6); } else if (/^RIPARA \d+$/.test(d.why || '')) { const y = st.planets.find(x => x.pid === tour?.fixed), sec = +d.why.slice(7); if (y) { if (sec) y.rep = now + sec * 1000 + 60000; else delete y.rep; } } else if (d.why && tour && (tour.why = 1)) ((tour.pend?.hero || tour.nameAsk) && (st.nameNo = d.why, tour.nameAsk = 0)), pilotNote(`Motivo del rifiuto: ${d.why}.`); }
  if (!tour && now - (st.last || 0) > 1800000) st.visits = [...(st.visits || []).filter(t => now - t < 7 * 24 * H), now]; // quante volte al giorno apri il gioco
  if (!tour) st.last = now;
  st.hits = (st.hits || []).filter(h => now - h.at < 86400000);
  if (old.length && st.planets.length > old.length) for (const p of st.planets) if (p.l.colony) { p.l.colony--; break; }
  if (old.length) for (const p of st.planets) if (!old.some(o => o.pid === p.pid)) { p.born = now; note('b', `Fondata una colonia: ${p.name} a ${p.coord}. Adesso ci costruisco sopra`, now); }
  st.jobs = st.jobs.map((j, i) => ({ ...j, pi: st.planets.findIndex(p => p.pid === owner[i]) })).filter(j => j.pi >= 0);
  tick();
  const i = st.planets.findIndex(p => p.pid === d.pid), p = st.planets[i];
  for (const x of d.events || []) if (!x.foe && x.m === 4 && !(st.moves ||= []).some(y => y.id === x.id)) st.moves.push({ id: x.id, from: x.from, at: x.at });
  st.moves = (st.moves || []).filter(x => now - x.at < 48 * H);
  const luna = d.moon && st.planets.findIndex(x => x.moon?.id === d.pid), body = p || st.planets[luna], onM = body && onMoon(st.planets.indexOf(body)), fly = d.events && body ? flying(body.coord, d.events) : null, exact = !!fly, air = fly && onM === !!d.moon ? fly : {}, gone = {}; // conto certo: eventi letti e navi in volo note
  const knew = st.seenTech; if (p && !d.moon && d.levels.smallCargo >= 0) { p.shipAt = d.made > 0 && d.made <= now ? d.made : now; if (exact) p.shipOk = p.shipAt; } // l'ora della pagina, non della lettura: una pagina rimasta aperta mostra le navi di prima
  for (const [id, v] of Object.entries(d.levels)) {
    if (!I[id] || !(v >= 0) || (d.moon && I[id].q !== 'r')) continue;
    const r = I[id].q === 'r', had = r ? st.tech[id] || 0 : p.l[id] || 0; // salito senza che ne conoscessi la coda
    if (I[id].q !== 's' && v > had && (r ? knew : p.seen?.[id])) note('b', `Finito ${I[id].n} livello ${v}${st.planets.length > 1 && !r ? `, ${p.name}` : ''}`);
    if (I[id].q === 'r') { st.tech[id] = v; st.seenTech = true; continue; }
    (p.seen ||= {})[id] = 1;
    // le navi in volo non compaiono in Cantiere: se non so quante sono, il numero letto può solo aumentare quello noto
    const ship = I[id].q === 's' && !I[id].d && !FIXED.includes(id), was = p.l[id] || 0;
    p.l[id] = !ship ? v : exact ? v + (air[id] || 0) : Math.max(was, v);
    if (I[id].q === 's' && p.l[id] < was && id !== 'colony' && !(ship && st.moves.some(x => x.from === p.coord))) gone[id] = was - p.l[id];
  }
  tune();
  // i satelliti cadono solo negli attacchi: un calo piccolo senza attacchi visti è un conteggio in ritardo del Cantiere
  if (gone.sat && p && (gone.sat >= p.l.sat || (st.foes || []).some(f => f.to === p.coord && [1, 2, 9].includes(f.m) && !f.gone && f.at < now))) p.sl = [...(p.sl || []).slice(-30), { at: now, f: gone.sat / (gone.sat + p.l.sat) }];
  if (total(gone)) { st.loss = { at: now, on: p.name, items: gone }; note('x', `Mancano da ${p.name}: ${shipText(gone)}`, now, 0); }
  if (d.slots) st.slots = { ...d.slots, at: now }; if (d.page?.msgs) { st.msgs = [now, ...d.page.msgs]; if (d.page.msgs[5]) pilotNote('Rapporti di spionaggio rimessi in ordine di data: erano ordinati in un altro modo e quelli nuovi non si vedevano.'); }
  if (d.gal) {
    if (d.gal.odd) { (st.odd ||= {}).at = now; }
    const pre = `${d.gal.g}:${d.gal.s}:`; st.debris = [...(st.debris || []).filter(x => !x.at.startsWith(pre) && now - x.seen < 12 * H), ...Object.entries(d.gal.deb).map(([at, v]) => ({ at, v, seen: now }))];
    for (const at of Object.keys(d.gal.deb)) if (planetAt(at) >= 0) (st.ghost ||= {})[at] = now;
    for (const [k, v] of Object.entries(d.gal.sign || {})) { const x = ownerAt(pre + k); if (x) { x[2] = v; (st.sign ||= {})[x[0]] = [v, now]; } } // la Galassia è più fresca dei dati pubblici
    if (d.gal.act) for (const k of d.gal.busy) { const x = ownerAt(pre + k); if (x && prey(st.scan, x, st.server || {}, { ...st.prey, str: 1 })) habit(pre + k, now, d.gal.act[k] ?? -1); }
    st.looked = { ...Object.fromEntries(Object.entries(st.looked || {}).filter(x => now - x[1] < 12 * H)), [pre]: now };
    st.busy = [...(st.busy || []).filter(x => !x.startsWith(pre)), ...d.gal.busy.map(x => pre + x)].slice(-600);
  }
  let news = false, raidNow = false;
  if (d.events) { const old = new Set((st.events || []).map(x => x.id)); if (d.events.some(x => x.foe && x.m !== 6 && !old.has(x.id))) news = raidNow = true; if (d.events.length || !d.alert) { for (const x of st.events || []) if (x.at <= now && !d.events.some(y => y.id === x.id)) { flown(x); settle(x); } st.events = d.events; } }
  st.alert = !!d.alert; st.reading = (d.reports || []).map(r => r.id);
  st.reports = (st.reports || []).filter(r => r.time > 0); // fino alla versione 68 la data non veniva letta: quei rapporti si rileggono
  for (const r of d.reports || []) { r.pts = ownerAt(r.at)?.[4]; if (!(r.time > 0)) r.time = st.reports.find(x => x.id === r.id)?.time || now; } // pts serve per la ritirata tattica; senza data vale il momento in cui lo vedo la prima volta
  for (const r of d.reports || []) if (!(st.reports ||= []).some(x => x.id === r.id || (x.at === r.at && x.moon === r.moon && x.time >= r.time))) { const o = st.reports.find(x => x.at === r.at && x.moon === r.moon); if (o?.perks) r.perks = o.perks; /* i bonus del nemico letti dal gioco valgono anche per la spiata dopo */ st.reports = [r, ...st.reports.filter(x => x.at !== r.at || x.moon !== r.moon)].sort((a, b) => b.time - a.time).slice(0, 25); news = true; note('f', `Rapporto su ${r.at}: ${costText(r.res) || 'niente risorse'}`, Math.min(now, r.time || now), 0); }
  for (const r of d.reports || []) if (!r.moon && !r.idle && !r.hidFleet && !(st.met ||= []).includes(r.id)) { meet(r.at, known(r.fleet), r.tech, r.cls); st.met = [...st.met, r.id].slice(-40); }
  for (const r of d.reports || []) if (!r.moon && !r.idle && now - r.time < 24 * H && !(st.scout?.[r.at] || []).some(x => x.t === r.time)) habit(r.at, r.time, r.activity);
  for (const r of d.reports || []) if (!r.moon && now - r.time < 3 * H && !(st.scout ||= {})[r.at]?.some(x => x.t === r.time)) st.scout[r.at] = [...(st.scout[r.at] || []), { t: r.time, w: foeW(r), res: r.res.reduce((a, b) => a + b, 0), a: r.activity }].sort((a, b) => a.t - b.t).slice(-4);
  if (st.scout) for (const k of Object.keys(st.scout)) if (now - st.scout[k].at(-1).t > 3 * H) delete st.scout[k];
  if (d.events) syncOps(d.events, now);
  if (d.fights?.length) learn(d.fights, now);
  if (d.finds?.length) learnExp(d.finds, now);
  if (news) focus = d.reports?.[0]?.id || focus;
  if (raidNow && !tour && document.hidden) { tab = 'war'; pageAt.war = 'Allarmi'; } // la scheda non cambia mai mentre la stai guardando: l'attacco è nella barra in alto
  if (d.lfEnd && i >= 0) d.lfEnd.forEach((x, k) => { if (x !== null) (p.lfEnd ||= [0, 0])[k] = x > 0 ? Date.now() + x * 1000 : 0; });
  if (d.lf && i >= 0) { // la pagina Edifici e la pagina Ricerca mostrano ognuna solo la sua parte
    const kind = x => x.t % 1000 < 200, k = kind(d.lf[0]); for (const x of d.lf) if (x.up) x.up = now + x.up * 1000; p.lf = [...(p.lf || []).filter(x => kind(x) !== k), ...d.lf];
  }
  if (d.slot !== undefined && i >= 0) p.slot = d.slot;
  const lune = d.moon && st.planets.find(x => x.moon?.id === d.pid)?.moon;
  if (lune) { lune.l ||= {}; for (const [id, v] of Object.entries(d.levels)) if (MOON[id] || (I[id] && I[id].q !== 'r')) lune.l[id] = GID[id] ? exact ? v + (air[id] || 0) : Math.max(lune.l[id] || 0, v) : v; if (d.res.every(x => x !== null)) lune.res = d.res; }
  if (i >= 0 && !d.moon) {
    if (d.res.every(x => x !== null)) { p.res = d.res; p.at = now; }
    if (d.prod && p.seen?.metal) {
      const f = production({ ...sim(i), p: { ...p, k: null } });
      p.k = f.map((x, n) => x > 0 && d.prod[n] > 0 ? Math.min(5, Math.max(0.2, d.prod[n] / x)) : 1);
    }
  }
  for (const [q, j] of Object.entries(d.queues)) {
    if (i < 0 || (d.moon && q !== 'r')) continue;
    st.jobs = st.jobs.filter(x => x.q !== q || (q !== 'r' && x.pi !== i));
    if (q === 'r' && j?.left > 0 && st.planets[home()]?.seen?.metal) timeResearch(j);
    if (j && j.left > 0) st.jobs.push({ k: q + i, id: j.id, n: j.n, q, pi: i, cost: [0, 0, 0], end: Math.round((now + j.left * 1000) / 5000) * 5000 });
  }
  if (i >= 0 && i !== pi) pi = i;
  if (pi >= st.planets.length) pi = 0;
  const sig = JSON.stringify([d.levels, d.queues.b?.id, d.queues.b?.n, d.queues.r?.id, d.queues.r?.n, d.queues.s?.id, d.queues.s?.n, d.pid, d.planets, d.server, d.cls, d.lf, d.directives, d.alert, d.events?.map(x => x.id), d.gal, d.slots, d.slot, st.reading, d.scan?.at]);
  const changed = sig !== lastSig; if (changed) best = null;
  milestones();
  if (changed || now - lastSave > 60000) { lastSig = sig; lastSave = now; save(); }
  if (changed && (news || !['levels', 'fleet', 'guide'].includes(tab)) && !$('#dlg').open && !document.activeElement?.matches('input,select')) draw();
  bar();
}
// Una mossa per cui hai già premuto il pulsante non si ripropone: si passa alla successiva.
function fresh(P, i) {
  const k = P.findIndex(x => !(Date.now() - (st.did?.[`${label(x)}${st.planets.length > 1 ? `, ${st.planets[i].name}` : ''}`] || 0) < 480000));
  return k > 0 ? P.slice(k) : P;
}
const wakeAt = () => clock(Date.now() + Math.min(...Object.keys(JOBS).filter(k => banded(k) && !does(k)).map(k => minutesTo(st.pilot[k].a)), 1440) * MINUTE).slice(0, 5);
const nextRound = () => (st.due || 0) > Date.now() ? `Prossimo giro alle ${clock(st.due).slice(0, 5)}. Tu non devi fare niente.` : 'Il prossimo giro parte a momenti. Tu non devi fare niente.';
// Che cosa farà l'automatico con questo attacco.
const rescue = t => holds(t) ? 'Le difese lo respingono: la flotta resta.' : waits(t) ? `Se non si ritira, la flotta parte alle ${clock(t.at - MARGIN).slice(0, 5)}.` : 'La flotta parte al prossimo giro, tra pochi minuti.';
function bar() { // striscia sempre visibile sotto il gioco
  if (!native) return;
  if (!st.auto && !st.screen) { native.bar('Entra nel tuo universo', 'Appena apri OGame leggo i tuoi dati da solo', ''); return; }
  if (hint && hint.until > Date.now()) { native.bar(hint.t, hint.s, ''); return; }
  const foe = threats()[0];
  if (foe && foe.m !== 6) { native.bar(`${HOSTILE[foe.m]} tra ${dur((foe.at - Date.now()) / H)} su ${foe.to}`, does('save') && assault(foe) ? `Ci pensa l'automatico. ${rescue(foe)}` : 'Tocca: cosa salvare e quando richiamare', ''); return; }
  if (st.alert && !foe) { native.bar('Attacco in arrivo', 'Tocca il triangolo in alto per aprire gli Eventi: leggo da dove arriva', ''); return; }
  const seen = (st.reading || []).map(id => st.reports?.find(r => r.id === id)).filter(Boolean);
  if (seen.length) {
    const best = seen.map(r => [r, verdict(r)]).sort((a, b) => (b[1].v === 'go') - (a[1].v === 'go') || (b[1].perHour || 0) - (a[1].perHour || 0))[0];
    native.bar(`${best[1].v === 'go' ? 'Attacca' : best[1].v === 'spy' ? 'Spia meglio' : 'Non attaccare'} ${best[0].at}`, best[1].v === 'go' ? shipText(best[1].fleet) : best[1].t, ''); return;
  }
  if (foe) { native.bar(`Ti stanno spiando${foe.from ? ` da ${foe.from}` : ''}`, does('save') ? 'L\'automatico controlla ogni 2 minuti se parte un attacco' : 'Spendi le risorse e fai partire la flotta: può seguire un attacco', ''); return; }
  const a0 = yours()[0]; if (!a0 && autoOn()) { const x = acts()[0]; native.bar(resting() ? 'Automatico a riposo' : x ? `Automatico: ${x.t}` : 'Automatico acceso', resting() ? `Riparte alle ${wakeAt()}. ${does('save') ? 'La protezione resta attiva.' : ''}` : nextRound(), ''); return; }
  if (a0) { native.bar(a0.t, `Tocca, poi "${a0.go || 'Prepara'}". ${a0.w}`, `${a0.t}, puoi farlo adesso`); return; }
  const miss = unread(pi), p = st.planets[pi];
  if (miss.includes('Risorse') || miss.includes('Strutture') || miss.includes('Ricerca')) { native.bar(`Apri una volta: ${miss.join(', ')}`, `Così leggo i livelli di ${p.name}`, ''); return; }
  const n = fresh(planFor(pi, 8), pi)[0], ready = n.start < 1 / 60;
  if (!ready && st.directives && !does('rew')) { native.bar(`Ritira ${st.directives} ${st.directives > 1 ? 'premi' : 'premio'} nelle Direttive`, `Poi: ${label(n)}, tra ${dur(n.start)}`, label(n)); return; }
  native.bar(label(n), n.id === 'colonize' ? 'Tocca per sapere dove' : `${n.start < 1 / 720 ? 'Fallo ora' : ready ? 'Tra meno di un minuto' : `Tra ${dur(n.start)}`}, pagina ${PAGE(n.id)}. ${n.why}`, `${label(n)}${ready ? ', puoi farlo adesso' : `, dalle ${when(Date.now() + n.start * H)}`}`);
}

const planetPick = () => st.planets.length < 2 ? '' : `<div class="chips" role="group" aria-label="Pianeta">${st.planets.map((p, i) => `<button data-do="pick" data-i="${i}" aria-pressed="${i === pi}">${esc(p.name)}</button>`).join('')}</div>`;
const today = () => st.free?.day === new Date().toDateString() ? st.free.ids : [];
let steps = [], focus = null, custom = {};
let foreHtml = '';
// Quando ogni lavoro si può avviare: l'autopilota nelle sue fasce, il resto a mano mentre sei sveglio.
function openHours() {
  const d = new Date(), t0 = d.getHours() + d.getMinutes() / 60, hour = (x, y) => minutes(x, y) / 60;
  return (id, h) => {
    const c = autoOn() && st.pilot[id === 'colonize' ? 'col' : part(id)], m = c ? c.m : 0; if (m === 1) return h;
    const a = m === 2 ? hour(c.a, '23:00') : hour(st.wake, '07:30'), z = m === 2 ? hour(c.z, '07:30') : hour(st.sleep, '23:00'), t = (t0 + h) % 24;
    return (a < z ? t >= a && t < z : t >= a || t < z) ? h : h + (a - t + 24) % 24;
  };
}
function foreText() {
  const s = sim(home(), { pool: null }), S = { ...s, goal: s.goal === 'eco' ? 'eco' : 'guided' }, days = [7, 30, 90], pts = st.scan?.me.pts || 0, f = forecast(S, pts, days, openHours()), full = forecast(S, pts, days);
  const near = x => { const k = 10 ** Math.max(0, Math.floor(Math.log10(x || 1)) - 1); return num(Math.round(x / k) * k); }, first = r => `primi ${num(r)}`; let known = false;
  const rows = f.map((x, i) => {
    const o = st.scan && rivalsIn(st.scan, st.hist, x.days), lost = Math.round((1 - (x.pts - pts) / Math.max(1, full[i].pts - pts)) * 100); if (o) known = true;
    const [a, b] = o ? o.map(y => rankAt(y, x.pts)) : [], pos = o ? `Posizione stimata: <b>${a === b ? first(a) : `tra i ${first(a)} e i ${first(b)}`}</b>` : st.scan ? `Oggi varrebbero i ${first(rankAt(st.scan, x.pts))}` : '';
    return `<div class="row"><div>Tra ${x.days} giorni</div><div><b>${near(x.pts)} punti</b><br><span class="mut">${x.planets} ${x.planets > 1 ? 'pianeti' : 'pianeta'}, miniera di metallo ${x.l.metal || 0}${pos ? `<br>${pos}` : ''}${lost >= 3 ? `<br>Gli orari ti costano circa il ${lost}% della crescita` : ''}</span></div></div>`;
  }).join('');
  return `${rows}<p class="mut">${autoOn() ? 'Conta le tue fasce orarie. Quello che è su Manuale lo conto fatto subito mentre sei sveglio.' : 'Autopilota spento: conto ogni lavoro fatto subito mentre sei sveglio, fermo mentre dormi.'} ${known ? 'La posizione conta quanto crescono gli altri: la prima se tengono il ritmo di adesso, la seconda se accelerano.' : st.scan ? '<b>La crescita degli altri manca ancora:</b> mi servono due letture della classifica a un giorno di distanza. Arrivano da sole usando l\'app.' : ''} Attacchi subiti, raid e spedizioni non sono contati.</p>`;
}
const hitsOn = at => (st.hits || []).filter(h => h.to === at).length;
const threats = () => (st.events || []).filter(x => x.foe && HOSTILE[x.m] && x.at > Date.now()).sort((a, b) => (a.m === 6) - (b.m === 6) || a.at - b.at);
const clock = t => new Date(t).toLocaleTimeString('it-IT');
const shipText = o => Object.entries(o).filter(x => x[1] >= .5).map(([id, n]) => `${num(Math.round(n))} × ${unitName(id)}`).join(', ');
const GID = { smallCargo: 202, largeCargo: 203, lightFighter: 204, heavyFighter: 205, cruiser: 206, battleship: 207, colony: 208, recycler: 209, probe: 210, bomber: 211, destroyer: 213, deathstar: 214, battlecruiser: 215, reaper: 218, pathfinder: 219 };
let hint = null; // cosa manca da fare nella pagina Flotta appena aperta
// Pulsante che apre la pagina Flotta gia' compilata: l'invio resta sempre al giocatore.
function prep(text, i, at, type, mission, ships, tip, load) {
  const pl = st.planets[i], from = l => Object.entries(ships).filter(([id, n]) => GID[id] && Math.min(n, l?.[id] || 0) >= 1), luna = onMoon(i) && from(pl.moon.l).length; // si parte da dove sta la flotta
  const p = luna ? { pid: pl.moon.id, l: ground(i, pl.moon.l, true) } : { pid: pl.pid, l: ground(i, pl.l, false) }, c = String(at).split(':').map(Number), list = from(p.l);
  if (!st.auto || !p.pid || c.length !== 3 || !c.every(x => x > 0) || !list.length) return '';
  if (native && !native.go) return `<p class="mut">"${text}" richiede l'app 3.5: installa una volta il nuovo pacchetto.</p>`;
  const more = load ? `&type=5&type=${load.speed || 10}&type=${load.all ? 1 : load.res ? 2 : 0}${(load.res || [0, 0, 0]).map(x => `&type=${Math.min(999999999, Math.floor(x))}`).join('')}&type=N` : '';
  const q = `&cp=${int(p.pid)}${more}&galaxy=${c[0]}&system=${c[1]}&position=${c[2]}&type=${type}&mission=${mission}${list.map(([id, n]) => `&am${GID[id]}=${Math.floor(Math.min(n, p.l[id]))}`).join('')}`;
  return `<button data-do="go" data-q="${esc(q)}" data-tip="${esc(tip)}">${text}</button>`;
}
// Pulsante che apre un'altra pagina del gioco, con la voce giusta evidenziata e la quantità già scritta.
const COMP = { Risorse: 1, Strutture: 2, Ricerca: 3, Cantiere: 4, Difesa: 5 };
const TID = { ...GID, metal: 1, crystal: 2, deut: 3, solar: 4, fusion: 12, robot: 14, nanite: 15, shipyard: 21, mStore: 22, cStore: 23, dStore: 24, lab: 31, terraformer: 33, silo: 44, depot: 34, dock: 36, scanner: 45, abm: 502, ipm: 503, lunarBase: 41, phalanx: 42, jumpGate: 43, spy: 106, computer: 108, weapon: 109, shield: 110, armour: 111, energy: 113, hyper: 114, combustion: 115, impulse: 117, hyperDrive: 118, laser: 120, ion: 121, plasma: 122, network: 123, graviton: 199, astro: 124, sat: 212, crawler: 217, rocket: 401, lightLaser: 402, heavyLaser: 403, gauss: 404, ionCannon: 405, plasmaCannon: 406, smallDome: 407, largeDome: 408 };
function visit(text, pid, page, tech = 0, n = 0, tip = '', at = '') {
  if (!st.auto || !pid || (native && !native.go)) return '';
  const [g, sy] = String(at).split(':').map(Number);
  const q = `&cp=${int(pid)}&type=7&type=${page}&type=${tech}&type=${Math.min(999999999, Math.floor(n))}&type=N${g ? `&galaxy=${g}&system=${sy}` : ''}&type=1`;
  return `<button data-do="go" data-q="${esc(q)}" data-tip="${esc(tip)}">${text}</button>`;
}
const memo = new Map();
const thought = new Map();
function weigh(s, r, u) { // come raid, senza rifare gli stessi conti a ogni lettura
  const k = JSON.stringify([r.id, r.res, s.p.coord, s.p.l, s.tech, u.within === undefined ? '' : Math.floor(u.within / 60)]); if (!thought.has(k)) { if (thought.size > 40) thought.clear(); thought.set(k, raid(s, { ...r, scar: st.scars?.[r.at]?.n }, u)); }
  const v = thought.get(k); return u.within !== undefined && v.sec > u.within ? { ...v, v: 'no' } : v;
}
// La classifica militare pubblica conta navi e difese: sotto i 2 punti non c'è nemmeno un lanciamissili, e un inattivo non ne aggiunge.
const bare = at => { const x = ownerAt(at); return !!x && /i/i.test(x[2]) && !/[vba]/.test(x[2]) && x[6] < 2; };
function verdict(r, at = pi) { // la simulazione si rifà solo se cambiano rapporto, flotta o ricerche
  if ((r.hidFleet || r.hidDef) && r.idle && !r.moon && bare(r.at)) r = { ...r, hidFleet: false, hidDef: false }; if (noTech(r) && (st.pn?.[r.at] || 0) + 4 > MANY) r = { ...r, deep: true }; // il rapporto non lo mostra, la classifica sì: non c'è niente
  const s = seat(at), k = JSON.stringify([r.id, r.hidDef, s.p.coord, s.p.l, s.tech, s.cls, Math.floor((Date.now() - r.time) / 600000)]);
  if (!memo.has(k)) { if (memo.size > 400) memo.clear(); memo.set(k, raid(s, { ...r, scar: st.scars?.[r.at]?.n }, st.server || {})); }
  const v = memo.get(k); if (!tooStrong(st.scan, r.at, st.server || {})) return v;
  return { ...v, v: 'no', t: `<b>Ti toglierebbe la protezione.</b> È attivo e ha più di ${protection(st.scan.me.pts, st.server)} volte i tuoi punti: se lo attacchi o lo spii ancora, per 7 giorni chiunque può attaccare te.` };
}
const sleepHours = () => { const [a, b] = (st.sleep || '23:00').split(':'), [c, d] = (st.wake || '07:30').split(':'); return ((+c * 60 + +d - +a * 60 - +b + 1440) % 1440) / 60 || 8; };
const others = i => st.planets.filter((_, k) => k !== i), havens = i => st.planets.filter((p, k) => k !== i && !p.drop); // mai mettere al sicuro una flotta su un pianeta da lasciare
// Lasciare una colonia: prima si portano via risorse e navi, poi si aspetta che nessun volo parta da lì o ci torni.
function leaving(i) {
  const now = Date.now(), u = st.server || {}, p = st.planets[i], h = home(), H0 = st.planets[h], s = seat(i), ev = (st.events || []).filter(x => !x.foe && x.at > now && (x.from === p.coord || x.to === p.coord)), ships = flyable(s), n = Object.fromEntries(Object.entries({ ...ships, probe: s.p.l.probe || 0 }).filter(x => x[1] > 0)), a = coord(p.coord), b = coord(H0.coord), res = s.p.res, land = onMoon(h) ? 3 : 1;
  if (total(n)) { const f = [100, 70, 40, 20, 10].map(pct => ({ pct, f: flight(s, n, distance(a, b, u), pct, false, u) })).find(x => x.f && x.f.fuel <= res[2]); return f ? { v: 'go', i, to: H0.coord, land, ships: n, load: { speed: f.pct / 10, all: true }, t: 'navi e risorse tornano a casa' } : { v: 'wait', t: 'ha navi ma non abbastanza deuterio per farle tornare: aspetto che lo produca o portacelo' }; }
  if (ev.length) return { v: 'wait', t: `aspetto ${ev.length === 1 ? 'un volo' : `${ev.length} voli`} da o verso questo pianeta, l'ultimo ${when(Math.max(...ev.map(x => x.at)))}` };
  // niente navi: vanno a prendere le risorse, se valgono il viaggio
  const S0 = seat(h), full = p.res.map(Math.floor), c = haul(h, full), f = c && flight(S0, c, distance(a, b, u), 100, false, u), sum = msu(full); // le navi restano lì il tempo di ripartire cariche
  if (sum > 3000 && c && total(c) && f && f.fuel <= S0.p.res[2] && sum > 9 * f.fuel) return { v: 'go', i: h, to: p.coord, land: 1, ships: c, load: { speed: 10, res: [0, 0, Math.ceil(f.fuel * 1.2)] }, t: 'cargo a prendere le risorse rimaste' };
  return { v: 'ready', t: `vuota${sum > 3000 ? `, restano ${costText(full)} che non ripagano il viaggio o non hai i cargo` : ''}: puoi abbandonarla` };
}
// Se la flotta è sulla luna si parte da lì: è il volo più sicuro.
const fleetWorth = l => Object.keys(GID).reduce((a, id) => a + (id === 'probe' ? 0 : (l?.[id] || 0) * U[id][0]), 0);
const onMoon = i => fleetWorth(st.planets[i].moon?.l) > fleetWorth(st.planets[i].l); // conta la parte più grossa della flotta
function seat(i) { // la situazione vista da dove sta la flotta
  const s = sim(i), m = st.planets[i].moon; if (onMoon(i)) s.p = { ...s.p, l: { ...s.p.l, ...Object.fromEntries(Object.keys(GID).map(id => [id, Math.max(m.l[id] || 0, id === 'probe' ? s.p.l.probe || 0 : 0)])) }, res: m.res || [0, 0, 0] };
  s.p.l = ground(i, s.p.l, true);
  return s;
}
// Navi in volo partite da un pianeta. null: ce ne sono, ma il gioco non dice quali.
const NAMES = Object.fromEntries(Object.keys(GID).map(id => [unitName(id).toLowerCase(), id]).concat([['riciclatrici', 'recycler']])), RES_NAME = /^(metallo|cristallo|deuterio|cibo)$/i; // un nome che non conosco rende il conto incerto
function flying(at, ev = st.events || []) {
  const out = {}; ev = ev.filter(x => x.m !== 18); // la nave delle Scoperte non è tra le mie: non deve rendere incerto il conto delle altre
  for (const x of ev) if (!x.foe && x.from === at && (x.back || x.m === 4) && x.at > Date.now()) for (const [n, q] of Object.entries(x.ships)) { const id = NAMES[n.toLowerCase()]; if (id && q !== null) out[id] = (out[id] || 0) + q; else if (!RES_NAME.test(n)) return null; }
  return ev.some(x => !x.foe && x.from === at && (x.back || x.m === 4) && x.at > Date.now() && !Object.keys(x.ships).length) ? null : out;
}
function ground(i, l, main) { // quello che è davvero fermo e si può mandare adesso
  const f = main === onMoon(i) || (main && !onMoon(i)) ? flying(st.planets[i].coord) : null;
  return f && total(f) ? { ...l, ...Object.fromEntries(Object.entries(f).map(([id, n]) => [id, Math.max(0, (l[id] || 0) - n)])) } : l;
}
const night = (i, h = sleepHours()) => ({ ...fleetsave(seat(i), havens(i), h, st.server || {}), luna: onMoon(i) });
const land = x => x.to.moon ? 3 : 1; // si atterra sulla luna, se c'è
const safeText = (n, x) => n.luna && x.to.moon ? '<span class="ok">Da luna a luna: la falange non lo vede. È il metodo migliore.</span>' : n.luna ? 'Parti da una luna: la partenza non si vede, l\'arrivo sul pianeta sì.' : x.to.moon ? 'Atterri su una luna: la flotta ferma lì non si vede dalla falange.' : '';
function nightText() {
  const i = home(), n = night(i), x = n.list[0];
  if (!total(n.ships)) return 'Spendi le risorse in costruzioni prima di dormire: quello che è speso non te lo rubano.';
  return x ? `Da ${st.planets[i].name}${n.luna ? ' (luna)' : ''}: ${x.kind === 'deploy' ? 'Schieramento' : 'Trasporto'} verso ${x.to.coord}${x.to.moon ? ' (luna)' : ''} al ${x.pct}%, con le risorse a bordo. Carburante ${num(x.fuel)}.` : 'Spendi le risorse, poi apri Difesa: trovi come mettere via la flotta.';
}
function threatCard(t) {
  const i = st.planets.findIndex(p => p.coord === t.to), p = st.planets[i], now = Date.now();
  if (t.m === 6) return `<section class="card"><b>Ti stanno spiando${t.from ? ` da ${esc(t.from)}` : ''}</b><p>Arrivo alle ${clock(t.at)} su ${esc(t.to)}. ${(b => b.length ? `<b>La tua flotta è fuori</b> e rientra alle ${clock(b.at(-1).at)}. ` : '')(returning(t.to))}Chi spia valuta se attaccarti${does('save') ? ': <span class="ok">l\'automatico controlla ogni 2 minuti</span> e sposta la flotta se serve. Per una spiata non richiama nessun attacco.' : ': spendi le risorse e fai partire la flotta.'}</p></section>`;
  if (t.m === 10) return `<section class="card" style="border:2px solid #ff7b7b"><b>Missili alle ${clock(t.at)} su ${esc(t.to)}</b><p>Colpiscono solo le difese. Servono missili anti-balistici, uno per ogni missile in arrivo. Di solito dopo segue un attacco: svuota il pianeta.</p></section>`;
  if (!p) return `<section class="card" style="border:2px solid #ff7b7b"><b>${HOSTILE[t.m]} alle ${clock(t.at)} su ${esc(t.to)}</b></section>`;
  const last = Math.max(...threats().filter(x => x.to === t.to && x.m !== 6 && x.m !== 10).map(x => x.at)), more = last > t.at;
  const luna = onMoon(i), s = seat(i), ships = flyable(s), hold = Object.entries(ships).reduce((a, [id, n]) => a + n * room(s, id), 0), res = s.p.res.reduce((a, b) => a + b, 0), back = recallAt(now + 60000, last);
  const near = havens(i).map(o => [o, flight(s, ships, distance(coord(p.coord), coord(o.coord), st.server || {}), 10, false, st.server || {})]).filter(x => x[1]).sort((a, b) => a[1].fuel - b[1].fuel).find(x => x[1].sec * 1000 > back - now);
  const id = n => Object.keys(U).find(k => unitName(k).toLowerCase() === n.toLowerCase()), foe = {}; let clear = Object.keys(t.ships).length > 0;
  for (const [n, q] of Object.entries(t.ships)) { if (!q || !id(n)) clear = false; else foe[id(n)] = q; }
  const def = known(Object.fromEntries(Object.keys(U).filter(k => I[k]?.d || FIXED.includes(k)).map(k => [k, p.l[k] || 0]))), m = military(s.tech, s.cls);
  const b = clear && total(def) ? simulate({ units: foe, ...techOf(t.from) }, { units: def, ...m }, 5) : null, k = t.from && profile(t.from);
  return `<section class="card" style="border:2px solid #ff7b7b"><b class="t">${HOSTILE[t.m]} alle ${clock(t.at)}</b><p>Su ${esc(p.name)} ${esc(t.to)}, da ${esc(t.from || 'origine ignota')}. ${t.n ? `${num(t.n)} navi${Object.keys(t.ships).length ? ': ' + Object.entries(t.ships).map(([n, q]) => `${q ? num(q) + ' ' : ''}${esc(n)}`).join(', ') : ''}.` : ''}</p>
  ${b ? `<p>${b.win >= .5 ? 'Le tue difese da sole <b>non reggono</b>.' : 'Le tue difese da sole <b>dovrebbero reggere</b>.'} <span class="mut">${k?.tech ? 'Con le ricerche viste nel suo rapporto.' : 'Ricerche supposte 3 livelli sopra le tue.'}</span></p>` : '<p class="mut">Non conosco le quantità esatte: considera l\'attacco più forte di te.</p>'}
  ${aimText(t)}
  ${does('save') ? `<p><span class="ok"><b>Ci pensa l'automatico.</b></span>${total(ships) ? ` ${rescue(t)} Dopo l'impatto torna da sola.` : ''}</p><details><summary>Se vuoi farlo tu</summary><p class="mut">Prima metti in pausa l'automatico, altrimenti rischiate di muovere la stessa flotta in due.</p>` : '<h2>Cosa fare</h2>'}${luna ? '<p><b>La tua flotta è sulla luna.</b> Guarda nel gioco se l\'attacco punta il pianeta o la luna. Se punta solo il pianeta la flotta può restare dov\'è, ma svuota le risorse del pianeta.</p>' : p.moon && total(ships) ? '<p>Hai una luna qui: se l\'attacco punta solo il pianeta, uno Schieramento sulla luna mette in salvo flotta e risorse in pochi minuti. Se punta anche la luna, segui i passi qui sotto.</p>' : ''}<ol>
  ${total(ships) ? `<li><b>Fai partire tutta la flotta adesso</b>, comunque entro le ${clock(t.at - 120000)}. ${near ? `Schieramento verso ${esc(near[0].name)} ${esc(near[0].coord)}${near[0].moon ? ' (luna)' : ''} al 10%, carburante ${num(near[1].fuel)}.` : others(i).length ? 'Schieramento verso il tuo pianeta più lontano, al 10%.' : 'Hai un solo pianeta: usa Attacco verso un inattivo senza difese, lontano, al 10%.'}</li><li>Carica fino a ${num(hold)} risorse, prima il deuterio e poi il cristallo. Ne hai ${num(res)}.${near ? prep('Prepara il salvataggio', i, near[0].coord, near[0].moon ? 3 : 1, 4, ships, 'Controlla: Schieramento, 10%, tutto a bordo|Poi premi Invia tu', { speed: 1, all: true }) : ''}</li>` : '<li>Non hai navi da salvare qui.</li>'}
  <li>Spendi tutto quello che resta: miniere, ricerca, difese. Un edificio in coda non si ruba.</li>
  ${total(ships) ? `<li><b>Richiama la flotta alle ${clock(back)}</b> se la fai partire entro un minuto: torna circa un minuto dopo ${more ? 'l\'<b>ultimo</b> attacco che vedo' : 'l\'attacco'}. Se parti più tardi, usa il calcolo qui sotto.</li>` : ''}
  ${total(ships) ? `<li><b>Se temi un secondo attacco, non farla tornare qui.</b> ${near ? `Lasciala arrivare a ${esc(near[0].name)} e collegati prima dell'arrivo.` : ''} Se rientra, falla ripartire subito, anche se non vedi attacchi.</li>` : ''}
  <li>Resta collegato: se l'attaccante richiama e rilancia, ripeti. ${(a => a.length ? `Chiedi una difesa ACS, che arrivi pochi secondi prima, a: ${a.map(x => `<b>${esc(x.name)}</b> (${x.at}, a ${x.d} sistemi)`).join(', ')}.` : 'Se hai alleati vicini, chiedi una difesa ACS che arrivi pochi secondi prima.')(allies(st.scan, t.to, st.server || {}))}</li></ol>${does('save') ? '</details>' : ''}${msgLine(t)}</section>`;
}
function msgLine(t) {
  if (!ownerAt(t.from)) return ''; const w = st.warned?.[t.id], k = profile(t.from);
  return `<p>${k ? `${esc(k.n)}: ${k.a} attacc${k.a === 1 ? 'o' : 'hi'} contro di te, ${k.r} ritirat${k.r === 1 ? 'o' : 'i'}. ` : ''}${w > 0 ? 'Messaggio mandato.' : ''}</p>${w > 0 || !native?.pilotNow ? '' : '<button data-do="msgnow">Scrivigli che l\'hai visto</button>'}`;
}
function knownCard() {
  const l = Object.values(st.known || {}).sort((a, b) => (b.a - a.a) || b.last - a.last).slice(0, 8); if (!l.length) return '';
  return `<h2>Chi hai incontrato</h2><section class="card">${l.map(k => { const s = freshShips(k); return `<div class="row"><div><b>${esc(k.n)}</b> <span class="mut">${esc(k.at)}</span><br><span class="mut">${[k.a ? `${k.a} attacchi, ${k.r} ritirati` : '', k.y ? `${k.y} spiate` : '', s ? shipText(s) : 'flotta non vista'].filter(Boolean).join('. ')}</span></div></div>`; }).join('')}<p class="mut">Con questi dati il coach misura le difese e simula gli attacchi. Restano sul telefono.</p></section>`;
}
function awayCard() {
  const h = st.away === 'night' || !st.away ? sleepHours() : +st.away, s = sim(pi), busy = {};
  for (const j of st.jobs) if (j.q === 'r' || j.pi === pi || j.id === 'lab') { const t = Math.max(0, j.end - Date.now()) / H; if (j.q === 'r' || j.pi === pi) busy[j.q] = Math.max(busy[j.q] || 0, t); if (j.id === 'lab') busy.lab = Math.max(busy.lab || 0, t); }
  const a = away(s, planFor(pi, 40), h, busy), n = night(pi), left = a.left.reduce((x, y) => x + y, 0), risk = a.grow.reduce((x, y) => x + y, 0), many = total(n.ships);
  const row = (q, t) => { const x = a[q]; return `<div class="row"><div><span class="mut">${t}</span><br>${handled(q) ? '<span class="ok">Ci pensa l\'automatico</span>' : x.busy ? `Occupata ancora per ${dur(x.busy)}${x.busy >= h ? ': a posto' : '. Quando finisce ti avviso'}` : x.id ? `<b>${label(x)}</b><div class="mut">Dura ${dur(x.dur)}${x.dur >= h ? ': copre tutta l\'assenza' : ''}. ${costText(x.cost)}</div>` : x.wait ? `Niente di avviabile ora. Prossima: ${label(x.wait)}` : 'Niente in programma'}</div></div>`; };
  const pr = production(s), full = STORES.map((x, i) => [x, pr[i] > 0 ? Math.max(0, capacity(s.p.l[x]) - a.left[i]) / pr[i] : Infinity]).filter(x => x[1] < h);
  return `<h2>Prima di staccare</h2><section class="card"><label>Starò via<select data-ch="away">${[['night', `Tutta la notte (${dur(sleepHours())})`], [1, '1 ora'], [2, '2 ore'], [4, '4 ore'], [6, '6 ore'], [8, '8 ore'], [12, '12 ore'], [24, '24 ore']].map(([v, t]) => `<option value="${v}" ${String(st.away || 'night') === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  ${autoOn() && ['b', 'r', 's'].every(k => handled(k)) && watched() ? '<p><b class="ok">Puoi staccare.</b> Lavora l\'automatico: tieni il telefono acceso, in carica e connesso.</p>' : '<p class="mut">Avvia adesso, in quest\'ordine:</p>'}${row('b', 'Edifici')}${row('r', 'Ricerca')}${row('s', 'Cantiere')}
  ${a.b.id && !handled('b') && a.b.dur < h / 2 ? '<p>È una costruzione breve. Se hai qualche minuto, fai prima le mosse del Piano una dopo l\'altra e torna qui: più avanti trovi lavori più lunghi.</p>' : ''}
  ${(handled('b') ? [] : full).map(([x, t]) => `<p style="color:var(--ac)">${I[x].n}: ${t < .02 ? 'già pieno, la miniera è ferma' : `si riempie dopo ${dur(t)}, poi la miniera si ferma`}.</p>`).join('')}
  ${watched() ? '<p>Le navi da combattimento volano tutta la notte. I cargo restano, salvo spiate ripetute, e partono con le risorse se arriva un attacco.</p>' : `<p>Dopo restano <b>${num(left)}</b> risorse. Al ritorno sul pianeta ne trovi circa ${num(risk)}, se nessuno ti attacca.</p>
  <p>${many ? 'Carica quello che resta sulla flotta e mandala via prima di uscire.' : 'Non hai navi da salvare: spendere è la tua protezione. Se avanza metallo, mettilo in difese.'}</p>${many ? '<button data-do="tab" data-t="fleet">Come salvare la flotta</button>' : ''}`}</section>`;
}
function guardText(i) {
  const g = guards[st.planets[i].pid], df = st.server?.debrisFactorDef, deb = df ? ` In questo universo le difese distrutte lasciano il ${Math.round(df * 100)}% in detriti: è già contato.` : st.server ? ' In questo universo le difese non lasciano detriti: li lasciano solo navi e satelliti.' : '';
  if (!g?.all) return `${st.scan ? 'Nessun vicino abbastanza forte da preoccupare: basta la metà della misura normale.' : 'Misura normale: basta a rendere poco conveniente rubarti una notte di produzione. Quando avrò letto i dati dell\'universo la adatto ai tuoi vicini.'}${deb}`;
  return `Misura ${num(Math.round(g.k * 100))}% rispetto al normale, calcolata su ${g.all} giocator${g.all > 1 ? 'i' : 'e'} che possono attaccarti. ${g.foes.length ? `Contro ${g.foes.slice(0, 3).map(esc).join(', ')} le difese non bastano: spendi le risorse e fai partire la flotta.` : 'Così a nessuno di loro conviene.'}${deb}`;
}
function whyCard() { // che cosa sta guidando il piano in questo momento
  const s = sim(pi), l = [], v = perDay(), ex = trips(s), u = st.server || {}, easy = st.scan ? targets(s, st.scan, u).filter(x => x.risk === 0).length : 0;
  if (s.threat) l.push('<b>Sei stato preso di mira</b> nelle ultime 72 ore: le difese passano davanti a tutto finché basta.');
  if (easy && (s.p.l.smallCargo || s.p.l.largeCargo)) l.push(`<b>${easy} inattivi probabilmente senza difese</b>: ogni raid riuscito anticipa le mosse qui sotto. Vai in Flotta, Attacco.`);
  else if (easy) l.push(`Ci sono ${easy} inattivi probabilmente senza difese: appena hai cargo e sonde conviene partire.`);
  if (ex) l.push(`Puoi tenere in volo <b>${ex} spedizion${ex > 1 ? 'i' : 'e'}</b>: composizione in Flotta, Difesa.`);
  if (v) l.push(v >= 4 ? `Apri il gioco circa ${Math.round(v)} volte al giorno: raid e spedizioni frequenti ti convengono${st.cls === 'none' ? ', scegli <b>Esploratore</b>' : ''}.` : `Apri il gioco circa ${Math.max(1, Math.round(v))} volt${v < 1.5 ? 'a' : 'e'} al giorno: ${handled('b') ? 'il resto lo fa l\'automatico' : 'punta su miniere e costruzioni lunghe prima di staccare'}${st.cls === 'none' ? ', scegli <b>Collezionista</b>' : ''}.`);
  if (u.donutSystem || u.donutGalaxy) l.push(`<b>Universo circolare:</b> ${[u.donutSystem ? `il sistema ${u.systems || 499} confina con l'1` : '', u.donutGalaxy ? `la galassia ${u.galaxies} con la 1` : ''].filter(Boolean).join(' e ')}. Distanze, voli e vicini sono già calcolati così.`);
  l.push(`Economia x${st.speed}${u.speedFleetWar ? `, flotte da guerra x${u.speedFleetWar}` : ''}: costi, tempi e voli sono calcolati su questo universo.`);
  return `<details class="card"><summary>Perché queste mosse</summary><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul><p class="mut">Il piano si ricalcola a ogni lettura del gioco: livelli, risorse, code, attacchi, classe e universo.</p></details>`;
}
const freeSpots = () => { const busy = new Set(st.busy || []); return colonySpots(st.scan, st.planets.map(p => p.coord), st.planets[home()].coord, st.planets.length + 1, st.server || {}, 12, st.tech.astro || 0, st.noPos || {}).filter(x => !busy.has(x.at)); };
const spotWhy = x => `${x.bunker ? 'Bunker: pianeta grande in una galassia confinante, nella zona più calma' : `Posizione ${x.pos}, ruolo ${ROLES[x.role].n.toLowerCase()}: ${ROLES[x.role].t}`}. ${x.bunker ? '' : `A ${x.d} sistemi da casa, i trasporti sono brevi. `}${x.crowd ? `${x.crowd} pianeti di giocatori attivi entro 25 sistemi` : 'Nessun giocatore attivo entro 25 sistemi'}, ${x.foe ? `${x.foe} molto più forti di te vicino` : 'nessuno molto più forte vicino'}.`;
const bunkerAt = () => { const g = coord(st.planets[home()]?.coord)?.[0]; return st.planets.findIndex(p => { const c = coord(p.coord); return g && c && c[0] !== g && (p.l.metal || 0) >= 14; }); };
const colonyBtn = (h, at) => prep('Prepara la colonizzazione', h, at, 1, 7, { colony: 1 }, 'Controlla Colonizzazione|Poi premi Invia tu. Le risorse a bordo restano alla colonia', { res: [4000, 2500, 500] });

// ---- cosa fare adesso: una sola lista, dalla mossa più importante. Si rifà a ogni lettura del gioco ----
let airTill = 0, best = null, bestAt = 0, slotsFree = 0, slotsMax = 0;
function acts() {
  if (!best || Date.now() - bestAt > 20000) { best = decide(); bestAt = Date.now(); }
  return best;
}
const mainFleet = () => st.planets.reduce((m, _, i) => { const w = k => Math.max(fleetWorth(st.planets[k].l), fleetWorth(st.planets[k].moon?.l)); return w(i) > w(m) ? i : m; }, home());
// Senza un altro pianeta dove andare: attacco lento a un inattivo che non ha speso nulla in navi e difese.
// Salvataggio che rende: tutta la flotta con le Riciclatrici verso detriti già visti, se il viaggio dura abbastanza da rientrare dopo l'impatto.
function salvage(i, sh, hold, sec, T) {
  if (!sh.recycler) return null; const s = seat(i), a = coord(s.p.coord), u = st.server || {}, out = [];
  for (const x of (st.debris || []).filter(x => Date.now() - x.seen < H && !T.some(t => t.to === x.at) && coord(x.at)?.[2] < 16 && !(st.events || []).some(e => !e.foe && !e.back && e.m === 8 && e.to === x.at))) {
    const sum = x.v[0] + x.v[1] + (x.v[2] || 0), f = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(pct => ({ pct, ...flight(s, sh, distance(a, coord(x.at), u), pct * 10, true, u) })).find(f => 2 * f.sec >= sec && 2 * f.sec < sec + 2 * 3600 && f.fuel <= s.p.res[2]); if (!f) continue;
    const got = Math.min(sum, sh.recycler * room(s, 'recycler'), hold); let free = Math.max(0, hold - got - f.fuel); const load = [0, 0, 0]; for (const k of [2, 1, 0]) { load[k] = Math.floor(Math.min(free, Math.max(0, s.p.res[k] - (k === 2 ? f.fuel * 1.1 : 0)))); free -= load[k]; }
    if (got > Math.max(3000, 3 * f.fuel)) out.push({ at: x.at, got, load, ...f, net: got - 3 * f.fuel });
  }
  return out.sort((p, q) => q.net - p.net)[0] || null;
}
function decoy(i, sec) {
  const s = seat(i), sh = flyable(s), a = coord(s.p.coord); if (!st.scan || !a || !total(sh)) return null;
  return targets(s, st.scan, st.server || {}, new Set(), 80).filter(x => x.risk === 0).map(x => ({ at: x.at, ...flight(s, sh, distance(a, coord(x.at), st.server || {}), 10, true, st.server || {}) })).filter(x => 2 * x.sec >= sec && x.fuel <= s.p.res[2]).sort((x, y) => x.fuel - y.fuel)[0];
}
// Cargo per portare un carico, i pesanti per primi. null se non bastano.
// Colonia nata troppo piccola: per tre giorni non ci si spende niente e si aspetta la tua scelta, poi si costruisce comunque.
const doomed = i => { const p = st.planets[i]; if (p?.drop) return i !== home(); if (!p || p.keep || planetView(p, i === home(), i === bunkerAt()).v !== 'drop') return false; p.dropAt ||= Date.now(); return Date.now() - p.dropAt < 72 * H; };
// Cargo di stanza: una colonia senza navi non può portare via niente quando la attaccano. Quanta stiva le manca per circa tre ore di produzione, contando i Cargo già in arrivo con uno schieramento.
// La stiva segue la crescita: conta la produzione con le miniere che il piano finisce entro un giorno, non solo quella di adesso.
const aheadOf = {};
function ahead(i) {
  const p = st.planets[i], now = Date.now(), key = MINES.map(id => p.l[id] || 0).join(), old = aheadOf[p.pid]; if (old?.key === key && now - old.at < 30 * MINUTE) return old.v; // il piano è lungo da calcolare: si rifà quando una miniera sale o ogni mezz'ora
  const now0 = sim(i), all = y => production(y, true).reduce((a, b) => a + Math.max(0, b), 0); let s = now0;
  for (const x of planFor(i, 20)) if (MINES.includes(x.id) && x.start < 24 && x.n > lvl(s, x.id)) s = withLevel(s, x.id, x.n);
  return (aheadOf[p.pid] = { key, at: now, v: Math.max(all(now0), all(s)) }).v;
}
const crewWant = i => { const hour = ahead(i); return Math.max(3 * hour, Math.min(st.planets[i].res.reduce((a, b) => a + b, 0), 6 * hour)); };
// I pesanti fermi su una colonia oltre una volta e mezza quello che le serve: alla madre fanno attacchi, qui niente.
function crewExtra(i) {
  const p = st.planets[i]; if (i === home() || i === mainFleet() || !p?.seen?.largeCargo || p.drop || lately('took', i, 'cargo')) return 0;
  const s = seat(i), n = s.p.l.largeCargo || 0, over = Math.floor((CARGO.reduce((a, id) => a + room(s, id) * (s.p.l[id] || 0), 0) - 1.5 * crewWant(i)) / room(s, 'largeCargo'));
  return Math.min(n, over) >= 3 ? Math.min(n, over) : 0;
}
function crewLack(i) {
  const p = st.planets[i]; if (i === home() || i === mainFleet() || !does('save') || !p?.seen?.metal || p.drop || doomed(i) || lately('gave', i, 'cargo')) return 0;
  const s = seat(i), want = crewWant(i), way = (st.events || []).filter(e => !e.foe && ((!e.back && e.m === 4 && e.to === p.coord) || (e.back && e.from === p.coord))); // anche i suoi, che stanno rientrando
  const have = CARGO.reduce((a, id) => a + room(s, id) * ((s.p.l[id] || 0) + way.reduce((n, e) => n + (Object.entries(e.ships || {}).find(x => NAMES[x[0].toLowerCase()] === id)?.[1] || 0), 0)), 0); const made = st.jobs.filter(j => j.pi === i && CARGO.includes(j.id) && j.end > Date.now()).reduce((a, j) => a + j.n * room(s, j.id), 0); return have + made >= want * .7 ? 0 : want - have - made;
}
function crewOf(lack) { // quali e quanti dal pianeta madre: al massimo un quarto dei suoi, contando quelli che stanno rientrando. Il tipo che copre di più con quelli a terra adesso
  const S = seat(home()), all = x => (S.p.l[x] || 0) + (st.events || []).filter(e => !e.foe && e.back && e.from === S.p.coord).reduce((n, e) => n + (Object.entries(e.ships || {}).find(y => NAMES[y[0].toLowerCase()] === x)?.[1] || 0), 0);
  return CARGO.map(id => [id, Math.max(0, Math.min(Math.ceil(lack / room(S, id)), Math.ceil(all(id) / 4), S.p.l[id] || 0))]).sort((a, b) => b[1] * room(S, b[0]) - a[1] * room(S, a[0]))[0];
}
function haul(i, load) {
  const s = seat(i), need = load.reduce((a, b) => a + b, 0) * 1.02, big = Math.min(s.p.l.largeCargo || 0, Math.ceil(need / room(s, 'largeCargo'))), rest = need - big * room(s, 'largeCargo'), small = rest > 0 ? Math.ceil(rest / room(s, 'smallCargo')) : 0;
  return small > (s.p.l.smallCargo || 0) ? null : { largeCargo: big, smallCargo: small };
}
// ---- trasporti: si manda solo quello che all'arrivo ha già un lavoro che lo aspetta ----
const CODE = Object.fromEntries(Object.entries(GID).map(([k, v]) => [v, k]));
function shipped(q, kind) { // ricorda cosa c'è a bordo, così non si manda due volte la stessa cosa
  const n = k => +(q?.match(new RegExp(`&${k}=(\\d+)`))?.[1] || 0);
  if (n('mission') === 15) { const i = st.planets.findIndex(p => p.pid === String(n('cp')) || p.moon?.id === String(n('cp'))), sh = Object.fromEntries([...q.matchAll(/&am(\d+)=(\d+)/g)].map(x => [CODE[x[1]], +x[2]])), k = st.server?.learn?.exp || 1; if (i >= 0) st.exps = [...(st.exps || []).filter(x => Date.now() - x.at < 7 * 24 * H), { at: Date.now(), g: n('galaxy'), y: n('system'), got: Math.round(expGain(seat(i), sh, st.server || {}) / k) }].slice(-120); return; } // attesa senza la correzione imparata, altrimenti si corregge due volte
  const l = q?.match(/&type=5&type=(\d+)&type=2&type=(\d+)&type=(\d+)&type=(\d+)/); if (!l || ![3, 4].includes(n('mission'))) return;
  const i = st.planets.findIndex(p => p.pid === String(n('cp')) || p.moon?.id === String(n('cp'))), at = [n('galaxy'), n('system'), n('position')], sh = Object.fromEntries([...q.matchAll(/&am(\d+)=(\d+)/g)].map(x => [CODE[x[1]], +x[2]])), f = i >= 0 && flight(seat(i), sh, distance(coord(st.planets[i].coord), at, st.server || {}), l[1] * 10, false, st.server || {}); if (!f) return;
  // memoria di ciò che si sposta, risorse (0-2) e Cargo lasciati di stanza. I salvataggi no: devono poter tornare subito
  if (kind !== 'save') { const k3 = st.planets.findIndex(p => p.coord === at.join(':')), log = k => { (st.gave ||= {})[i + '.' + k] = Date.now(); if (k3 >= 0) (st.took ||= {})[k3 + '.' + k] = Date.now(); }; l.slice(2, 5).forEach((v, k) => { if (+v >= 5000) log(k); }); if (n('mission') === 4 && CARGO.some(id => sh[id] > 0)) log('cargo'); }
  st.cargo = [...(st.cargo || []).filter(x => x.eta > Date.now()), { to: at.join(':'), res: l.slice(2, 5).map(Number), eta: Date.now() + f.sec * 1000 + 20000 }].slice(-40);
}
// Chi ha dato una risorsa nell'ultima ora non la riceve, e chi l'ha ricevuta non la rimanda via: senza questa memoria lo stesso metallo andava e tornava da un giro all'altro.
const lately = (m, i, k) => Date.now() - (st[m]?.[i + '.' + k] || 0) < (k === 'cargo' ? 3 : 1) * H;
const inbound = at => (st.cargo || []).filter(x => x.to === at && x.eta > Date.now()).reduce((a, x) => a.map((v, k) => v + x.res[k]), [0, 0, 0]);
// Carichi utili per una colonia raggiunta tra t ore: coda libera, automatico al lavoro, meno quello che nel frattempo produce da sola. Uno per ogni costruzione in più.
function onArrival(i, t, span) {
  const p = st.planets[i], s = sim(i), pr = production(s), cap = caps(s), inb = inbound(p.coord), out = [], l = []; let T = Math.max(t, ...st.jobs.filter(j => j.q === 'b' && j.pi === i).map(j => (j.end - Date.now()) / H)), sum = [0, 0, 0], need = [0, 0, 0]; if (T > t + 2) return []; // arriverebbero troppo presto: ferme a terra attirano attacchi
  for (const x of planFor(i, 16).filter(x => I[x.id]?.q === 'b')) {
    if (T > t + span || l.length > 7 || (autoOn() && st.pilot?.b?.m && !does('b', Date.now() + T * H))) break;
    sum = sum.map((v, k) => v + x.cost[k]); need = need.map((v, k) => Math.max(v, Math.ceil(sum[k] - inb[k] - Math.min(Math.max(cap[k], p.res[k]), p.res[k] + pr[k] * T)))); l.push(x); T += x.dur || .02;
    out.push({ need: [...need], sum: need.reduce((a, b) => a + b, 0), l: [...l] });
  }
  return out;
}
// Le richieste tra pianeti: ognuno governa il suo piano e chiede solo ciò che gli ritarda il prossimo lavoro, anche una risorsa sola e anche da più pianeti insieme.
// Chi dà tiene da parte i propri lavori, tranne quelli che si ripagano nel doppio del tempo: lì le stesse risorse rendono di più altrove.
function requests(ev, T) {
  const now = Date.now(), h = home(), u = st.server || {}, out = [], ok = i => st.planets[i].seen?.metal && !st.planets[i].drop && !doomed(i) && !T.some(t => t.to === st.planets[i].coord), N = st.planets.map((_, i) => i).filter(ok), given = {}, got = {}, plus = (o, k, v) => { o[k] = (o[k] || [0, 0, 0]).map((a, z) => a + v[z]); };
  const steps = i => planFor(i, 8).filter(x => ['b', 'r'].includes(I[x.id]?.q) && (I[x.id].q === 'b' || i === h)), rate = i => production(sim(i)).map(x => Math.max(1, x));
  const spare = (j, pay) => { const pr = rate(j), p = st.planets[j]; let sum = [0, 0, 0], own = [0, 0, 0]; for (const x of steps(j).slice(0, 4)) if ((x.pay ?? 48) <= 2 * pay || x.start < .5) { sum = sum.map((v, k) => v + x.cost[k]); own = own.map((v, k) => Math.max(v, sum[k] - .8 * pr[k] * (x.start || 0))); }
    own[2] += Math.max(escape(j), j === mainFleet() && does('raid') ? raidFuel() : 0); return p.res.map((v, k) => Math.max(0, v - own[k] - (given[j]?.[k] || 0))); };
  const asks = N.flatMap(i => { const P = steps(i); return ['b', 'r'].flatMap(q => { const at = P.findIndex(x => I[x.id].q === q), x = P[at]; if (!x || !does(q) || missing(sim(i), I[x.id].p || {}).length) return []; return [{ i, x, big: P.slice(0, at + 1).reduce((a, y) => msu(y.cost) > msu(a.cost) ? y : a), cost: P.slice(0, at + 1).reduce((a, y) => a.map((v, k) => v + y.cost[k]), [0, 0, 0]), free: Math.max(0, ...st.jobs.filter(j => j.q === q && (q === 'r' || j.pi === i)).map(j => (j.end - now) / H)) }]; }); }).sort((a, b) => (a.x.pay ?? 48) - (b.x.pay ?? 48));
  for (const { i, x, big, cost, free } of asks) {
    const p = st.planets[i], pr = rate(i), inb = inbound(p.coord), pay = x.pay ?? 48, lack = cost.map((v, k) => Math.max(0, v - p.res[k] - inb[k] - (got[i]?.[k] || 0))), wait = v => Math.max(0, ...v.map((y, k) => y / pr[k])), t0 = Math.max(free, wait(lack)); if (t0 < free + .3 || lack.some((v, k) => v > 0 && lately('gave', i, k))) continue;
    const D = N.filter(j => j !== i && !ev.some(e => !e.foe && !e.back && e.m === 3 && e.from === st.planets[j].coord && e.to === p.coord) && !out.some(y => y.i === i && y.j === j)).map(j => { const S = seat(j), crew = Object.fromEntries(CARGO.map(id => [id, S.p.l[id] || 0])), f = total(crew) && flight(S, crew, distance(coord(st.planets[j].coord), coord(p.coord), u), 100, false, u); return f && { j, t: f.sec / 3600, bag: spare(j, pay).map((v, k) => out.some(y => (y.j === i || y.i === j) && y.load[k] > 0) || (j !== h && lately('took', j, k)) ? 0 : v), hold: CARGO.reduce((a, id) => a + crew[id] * room(S, id), 0) * .97 }; }).filter(d => d && d.t < t0 - .25 && d.t > free - 2).sort((a, b) => a.t - b.t); // troppo presto no: ferme a terra attirano attacchi
    if (!D.length) continue; // chi ha appena dato una risorsa non la richiede, e chi la riceve non la gira ad altri
    const all = [0, 1, 2].map(k => D.reduce((a, d) => a + d.bag[k], 0)), t1 = Math.max(free, D[0].t, wait(lack.map((v, k) => v - all[k]))); if (t0 - t1 < .25) continue;
    let left = lack.map((v, k) => Math.max(0, Math.ceil(v - pr[k] * t1))); // di più non farebbe partire il lavoro prima
    const gives = d => left.reduce((a, v, k) => a + Math.min(v, d.bag[k]), 0); // prima chi ne copre di più: meno voli
    while (D.length) { D.sort((a, b) => gives(b) - gives(a) || a.t - b.t); const d = D.shift(); let load = left.map((v, k) => Math.floor(Math.min(v, d.bag[k]))); const sum = total(load); if (sum > d.hold) load = load.map(v => Math.floor(v * d.hold / sum));
      const ships = total(load) && haul(d.j, load), f = ships && flight(seat(d.j), ships, distance(coord(st.planets[d.j].coord), coord(p.coord), u), 100, false, u); if (!f || total(load) < 5000 || msu(load) <= 10 * f.fuel || f.fuel + load[2] > st.planets[d.j].res[2] - (given[d.j]?.[2] || 0)) continue;
      left = left.map((v, k) => v - load[k]); plus(given, d.j, load); plus(got, i, load); out.push({ i, j: d.j, x, big, load, ships, gain: t0 - t1 }); }
  }
  return out;
}
// Quello che manca al centro per il suo piano quando il carico arriva, più una riserva di deuterio per i voli.
function hubNeeds(i, t) {
  const p = st.planets[i], pr = production(sim(i)), inb = inbound(p.coord), c = planFor(i, 15).reduce((a, x) => a.map((v, k) => v + (x.cost?.[k] || 0)), [0, 0, 0]); c[2] += capacity(p.l.dStore) * .25;
  return c.map((v, k) => Math.max(0, v - p.res[k] - inb[k] - pr[k] * t));
}
// Voli sullo stesso metro: quanto rende ogni ora della parte di flotta che occupano, posti o Cargo, quella che scarseggia di più.
// Le risorse valgono per dove finiscono: per intero dove si ripagano entro un giorno, meno dove servono poco. Emergenze, nuovi pianeti e bersagli ricchi da spiare restano fuori: passano comunque prima.
const SPYV = .5; // una spiata su due diventa un attacco
const hauls = (ships, s) => CARGO.reduce((a, id) => a + (ships[id] || 0) * room(s, id), 0), prodAll = () => wealth().prod;
function yieldOf(x) {
  const q = queryOf(x), n = k => +(q.match(new RegExp(`&${k}=(\\d+)`))?.[1] || 0), m = n('mission'); if (!(x.got > 0) || !m || x.v >= RICH) return null;
  const i = st.planets.findIndex(p => p.pid === String(n('cp')) || p.moon?.id === String(n('cp'))); if (i < 0) return null; const s = seat(i), sh = Object.fromEntries([...q.matchAll(/&am(\d+)=(\d+)/g)].map(y => [CODE[y[1]], +y[2]])), u = st.server || {};
  const f = flight(s, sh, distance(coord(st.planets[i].coord), [n('galaxy'), n('system'), n('position')], u), 100, [1, 6].includes(m), u); if (!f) return null;
  const all = st.planets.reduce((a, p, k) => a + hauls(p.l, sim(k)), 0), raid = m === 6 ? Math.min(1, x.got / SPYV / Math.max(1, all)) : 0, share = Math.max(1 / Math.max(1, slotsMax), m === 6 ? raid : hauls(sh, s) / Math.max(1, all)); // la spiata paga anche il volo dell'attacco che prepara
  const slow = m === 6 ? 2 * (flight(s, { [s.p.l.largeCargo ? 'largeCargo' : 'smallCargo']: 1 }, distance(coord(st.planets[i].coord), [n('galaxy'), n('system'), n('position')], u), 100, true, u)?.sec || 0) : 0;
  const hours = ((m === 4 ? 1 : 2) * f.sec + slow) / 3600 + (m === 15 ? 1 : 0) + .05, pay = Math.max(1, x.back ?? urges[st.planets[x.use]?.pid] ?? 24), cargo = /^(Manda risorse|Porta a) /.test(x.t);
  // un attacco porta risorse nuove; un trasporto le fa solo arrivare prima: vale le ore che fa guadagnare, divise per quelle in cui la spesa si ripaga
  const worth1 = cargo ? Math.min(1, Math.min(24, x.got / Math.max(1, msu(income(sim(x.use)).map(v => Math.max(0, v))))) / pay) : Math.min(1, 24 / pay);
  return (x.got * worth1 - 3 * f.fuel) / hours / share;
}
function oneScale(L) { // si scambiano di posto solo i voli misurati: tutto il resto non si muove
  const at = []; L.forEach((x, k) => { const y = yieldOf(x); if (y !== null) { x.y = y; at.push(k); } }); const best = at.map(k => L[k]).sort((a, b) => b.y - a.y), v = at.map(k => L[k].v); at.forEach((k, j) => { L[k] = { ...best[j], v: v[j], was: best[j].v }; }); return L;
}
// Una zona esplorata troppo spesso si esaurisce: dopo otto spedizioni in un giorno nello stesso sistema si passa a quello accanto.
function expSpot(c, now, u) {
  if (!c) return null; const N = u.systems || 499, used = y => (st.exps || []).filter(x => now - x.at < 24 * H && x.g === c[0] && x.y === y).length;
  for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4]) { const y = u.donutSystem === 0 ? c[1] + d : (c[1] + d - 1 + N) % N + 1; if (y >= 1 && y <= N && used(y) < 8) return [c[0], y, 16]; } return [c[0], c[1], 16];
}
// Quanto è sotto osservazione un pianeta. need = spiate in tre ore che di giorno fanno partire le navi: due, meno se qui alle spiate è seguito un attacco, di più se non succede mai.
function mood(at, now) {
  const F = (st.foes || []).filter(x => x.to === at && x.at <= now), S = F.filter(x => x.m === 6), hits = F.filter(assault), old = S.filter(x => now - x.at > 3 * H), led = old.some(x => hits.some(h => h.at > x.at && h.at - x.at < 3 * H));
  return { looks: S.filter(x => now - x.at < 3 * H).length, need: led ? 1 : Math.min(4, 2 + Math.floor(old.length / 4)) };
}
// Una volta sola: le attese già scritte non contavano la velocità dell'economia, e la correzione imparata su quelle non vale più.
function expRule() {
  if (st.expRule || !['collector', 'general'].includes(st.cls) || !since(st.server?.ver, 13, 1)) return;
  st.expRule = 1; for (const x of st.exps || []) x.got = Math.round((x.got || 0) * (st.server.speed || 1)); if (st.learn) delete st.learn.exp; if (st.server.learn) delete st.server.learn.exp;
}
// Rapporti di spedizione letti dai Messaggi: da otto in poi correggono la resa prevista.
function learnExp(L, now) {
  const old = st.finds || [], add = L.filter(f => f.id && !old.some(x => x.id === f.id) && now - f.t < 7 * 24 * H); if (!add.length) return;
  for (const f of add) f.got = now; st.finds = [...old, ...add].filter(x => now - x.t < 7 * 24 * H).sort((a, b) => b.t - a.t).slice(0, 80);
  const from = Math.min(...st.finds.map(x => x.t)), done = (st.exps || []).filter(x => x.got > 0 && x.at > from - 3 * H && now - x.at > 3 * H), hope = done.reduce((a, x) => a + x.got, 0);
  if (done.length >= 8 && st.finds.length >= 8 && hope > 0) { const real = Math.max(0, st.finds.reduce((a, x) => a + msu(x.res) + msu(worth(x.ships)), 0) - (st.fights || []).reduce((a, x) => a + (wild(x) && x.t >= from ? x.lost : 0), 0)) / st.finds.length; (st.learn ||= { loss: 1, loot: 1, fear: 0 }).exp = Math.min(3, Math.max(.05, real / (hope / done.length))); if (st.server) st.server.learn = st.learn; }
}
function decide() {
  if (!st.auto || !st.planets.length) return [];
  const now = Date.now(), u = st.server || {}, out = [], h = home(), fi = mainFleet(), ev = (st.events || []).filter(x => !x.foe && x.at > now), T = threats().filter(x => x.m !== 6 && x.m !== 10);
  const add = (v, t, w, b, go, at, got, use, back) => { if (b) out.push({ v, t, w, b, go, at, got, use, back }); }; // got = risorse che porta, use = pianeta dove finiscono, back = ore in cui si ripaga ciò che pagano
  const own = ev.filter(x => x.back || x.m === 4), max = Math.max(1 + (st.tech.computer || 0) + (st.cls === 'general' ? 2 : 0), st.slots?.max || 0); let free = max - Math.max(own.length, st.slots && now - st.slots.at < 120000 ? st.slots.used : 0);
  slotsFree = st.slotsFree = free; slotsMax = max;
  const to = (at, m) => ev.some(x => !x.back && x.to === at && x.m === m), toSleep = (() => { const d = new Date(), [a, b] = (st.sleep || '23:00').split(':').map(Number); return ((a * 60 + b - d.getHours() * 60 - d.getMinutes() + 1440) % 1440) / 60; })();

  // 1. salvare la flotta
  for (const i of new Set(T.map(t => st.planets.findIndex(p => p.coord === t.to)))) {
    if (i < 0) continue;
    const s = seat(i), sh = flyable(s), mineT = T.filter(t => t.to === s.p.coord), last = Math.max(...mineT.map(t => t.at)); if (sh.recycler && free > 1) { const w = mineT.map(t => sweep(t, now)).find(w => w?.j === i); if (w && !(st.did?.[SWEEP(s.p.coord)] > now - 20 * MINUTE)) sh.recycler -= w.ships.recycler; } if (!total(sh)) continue; // le Riciclatrici partono da sole al momento giusto
    const sec = 2 * (last - now) / 1000 + 120, o = havens(i).filter(x => !T.some(t => t.to === x.coord)).map(x => [x, flight(s, sh, distance(coord(s.p.coord), coord(x.coord), u), 10, false, u)]).filter(x => x[1] && x[1].fuel <= s.p.res[2] && x[1].sec > sec / 2).sort((a, b) => a[1].fuel - b[1].fuel)[0], d = !o && decoy(i, sec);
    const bay = Object.entries(sh).reduce((a, [id, n]) => a + n * room(s, id), 0), stake = msu(worth(sh)) + .5 * Math.min(bay, msu(s.p.res)), toll = 3 * ((o?.[1] || d)?.fuel || 0), rival = free <= 1 ? Math.max(0, ...(st.reports || []).filter(r => !r.moon && r.idle && now - r.time < 30 * MINUTE).map(r => verdict(r, fi)).filter(v => v.v === 'go').map(v => v.gain || 0)) : 0;
    if (stake < Math.max(toll, rival)) { if (autoOn() && !held('cheap' + i)) { hold('cheap' + i, 60); pilotNote(`Attacco a ${s.p.name}: le navi a terra valgono ${num(stake)}, meno di ${toll >= rival ? 'quanto costa salvarle' : 'un raid pronto con l\'ultimo posto flotta'}. Restano.`); } continue; }
    const u2 = !burnt() && !eyes(s.p.coord) && salvage(i, sh, bay, (last - now) / 1000 + 60, T);
    const first = 1000 + .9 * stake / (stake + 1e6); // prima chi ha di più da perdere
    if (u2) add(first, `Salva la flotta di ${s.p.name}`, `Attacco tra ${dur((last - now) / H)}. Tutte sui detriti di ${u2.at}: si salvano e raccolgono ${num(u2.got)}. Rientrano dopo ${dur(2 * u2.sec / 3600)}.`, prep('Prepara il salvataggio', i, u2.at, 2, 8, sh, `Controlla: Riciclaggio, ${u2.pct * 10}%|Poi premi Invia tu`, { speed: u2.pct, res: u2.load }), undefined, s.p.coord);
    else if (o) add(first, `Salva la flotta di ${s.p.name}`, `Attacco tra ${dur((last - now) / H)}. Schieramento lento verso ${o[0].name}, con tutto a bordo. Richiamala dopo l'attacco.`, prep('Prepara il salvataggio', i, o[0].coord, o[0].moon ? 3 : 1, 4, sh, 'Controlla: Schieramento, 10%, tutto a bordo|Poi premi Invia tu', { speed: 1, all: true }), undefined, s.p.coord);
    else if (d) add(first, `Salva la flotta di ${s.p.name}`, `Attacco tra ${dur((last - now) / H)}. Attacco lento a un inattivo senza difese, con tutto a bordo.`, prep('Prepara il salvataggio', i, d.at, 1, 1, sh, 'Controlla: Attacco, 10%, tutto a bordo|Poi premi Invia tu', { speed: 1, all: true }), undefined, s.p.coord);
  }
  // 2. senza questi livelli le decisioni sarebbero sbagliate
  st.planets.forEach((p, i) => { const m = unread(i); if (m.length) add(i === h ? 900 : 640, `Fammi leggere ${p.name}`, `Apri ${m[0]}: poi decido io cosa conviene.`, visit(`Apri ${m[0]}`, p.pid, COMP[m[0]], 0, 0, `${m[0]} di ${p.name}|Leggo i livelli da qui, non toccare nulla`), `Apri ${m[0]}`); });
  // 3. notte: prima di dormire la flotta parte
  const bedLeft = 24 - toSleep < sleepHours() ? sleepHours() - 24 + toSleep : 0, dark = toSleep < .75 ? sleepHours() : autoOn() && does('save') && bedLeft > 1 ? bedLeft : 0; // di notte, tornata la flotta, riparte finché non ti svegli
  airTill = dark ? now + dark * H : 0;
  // protezione sempre accesa: le navi da combattimento volano di notte, i cargo restano per portare via le risorse. Di giorno conta quante spiate, qui, hanno preceduto un attacco.
  // shortcut: sotto un'ora di produzione dell'impero le navi restano a terra e i voli insieme sono al massimo un quarto dei posti; da rivedere se la flotta sta stabilmente su più pianeti
  const nest = onMoon(mainFleet()) ? mainFleet() : h, up = (st.events || []).filter(x => !x.foe && !x.back && x.m === 4 && x.at > now).length;
  if (watched() && !(st.chaseTo > now) && up < Math.max(1, Math.floor(max / 4))) st.planets.forEach((p, i) => {
    const m = mood(p.coord, now), s = seat(i), all = flyable(s), W = hunt(now), ready = !!W && !m.looks && !threats().length, near = dark && W && !W.on && W.wait < dark, h2 = near ? W.wait : dark || (m.looks >= m.need ? 3 : 0), every = dark && m.looks > 1, war = Object.fromEntries(Object.entries(all).filter(([id]) => every || (FIGHT.includes(id) && id !== 'pathfinder'))); if (!h2 || !total(war) || msu(worth(war)) < msu(prodAll()) || free < 2 || threats().some(t => assault(t) && t.to === p.coord)) return; // un posto resta per i cargo
    if (dark && ready && i === nest && (near ? W.wait < .7 : stalking(now))) return; // pronta a colpire
    const join = i !== nest && !every, rush = join && dark && ready && (near || stalking(now)), n = fleetsave({ ...s, p: { ...s.p, l: war } }, havens(i).filter(o => !join || o.coord === st.planets[nest].coord), rush ? .01 : h2, st.server || {}), x = rush ? n.list.filter(y => y.kind === 'deploy' && y.fuel <= s.p.res[2]).sort((a, b) => a.sec - b.sec)[0] : n.list.find(y => y.kind === 'transport' && y.fuel <= s.p.res[2]) || [n.long, ...n.list].find(y => y && y.sec > 1800 && y.fuel <= s.p.res[2]); if (!x || msu(worth(war)) < 20 * x.fuel) return;
    airTill = now + h2 * H; add(830, `Flotta al sicuro: navi da combattimento di ${p.name}`, `${every ? 'Spiato più volte di notte: parte tutto, risorse comprese' : dark ? 'È notte' : `Spiato ${m.looks} volte in tre ore`}: ${shipText(war)} in Schieramento ${rush ? '' : 'lento '}verso ${x.to.name}, ${rush ? 'subito: stanotte si va a caccia insieme' : join ? 'dove resta con le altre' : near ? 'richiamato per la caccia agli attivi' : 'richiamato prima dell\'arrivo'}.${every ? '' : ' I cargo restano per salvare le risorse.'}`, prep('Prepara il volo', i, x.to.coord, land(x), join ? 4 : 3, war, `Controlla: ${x.pct}%, ${every ? 'tutto a bordo' : 'senza risorse'}|Poi premi Invia tu`, every ? { speed: x.pct / 10, all: true } : { speed: x.pct / 10, res: [0, 0, 0] }));
  });
  if (dark && !watched()) st.planets.forEach((p, i) => {
    const n = night(i, dark), x = n.list[0] || (autoOn() && does('save') && n.long?.sec > 1800 && n.long.fuel <= p.res[2] ? n.long : null), d = !x && total(n.ships) && decoy(i, dark * 3600); if (!total(n.ships)) return;
    const u3 = n.luna && n.ships.recycler > 0 && !x?.to.moon && salvage(i, n.ships, n.hold, dark * 3600, []); // una luna sola: dai detriti si torna senza farsi vedere dalla falange
    if (u3) add(830, `Flotta al sicuro per la notte: ${p.name}`, `Dalla luna ai detriti di ${u3.at}, con le risorse a bordo. Rientra dopo ${dur(2 * u3.sec / 3600)}.`, prep('Prepara il volo di stanotte', i, u3.at, 2, 8, n.ships, `Controlla: Riciclaggio, ${u3.pct * 10}%|Poi premi Invia tu`, { speed: u3.pct, res: u3.load }));
    else if (x) add(830, `Flotta al sicuro per la notte: ${p.name}`, `${x.kind === 'deploy' ? 'Schieramento' : autoOn() && does('save') ? 'Schieramento richiamato poco prima dell\'arrivo,' : 'Trasporto'} verso ${x.to.name} al ${x.pct}%, con le risorse a bordo.`, prep('Prepara il volo di stanotte', i, x.to.coord, land(x), x.kind === 'deploy' ? 4 : 3, n.ships, `Controlla velocità ${x.pct}% e carico|Poi premi Invia tu`, { speed: x.pct / 10, all: true }));
    else if (d) add(830, `Flotta al sicuro per la notte: ${p.name}`, `Attacco lento a ${d.at}, inattivo senza difese. Rientra dopo ${dur(2 * d.sec / 3600)}.`, prep('Prepara il volo di stanotte', i, d.at, 1, 1, n.ships, 'Controlla: Attacco, 10%, tutto a bordo|Poi premi Invia tu', { speed: 1, all: true }));
  });
  // 4. classe gratuita
  if (st.cls === 'none' && st.planets[h].seen?.metal) { const c = perDay() >= 4 ? 'Esploratore' : 'Collezionista'; add(700, `Scegli la classe ${c}`, `${c === 'Esploratore' ? 'Apri il gioco spesso: spedizioni più ricche e una in più insieme.' : 'Più produzione da tutte le miniere.'} La prima scelta è gratis.`, visit('Apri le classi', st.planets[h].pid, 9, 0, 0, `Scegli ${c}|Conferma solo se il costo è zero`), 'Apri le classi'); }

  if (free > 0) {
    const s = seat(fi), u6 = u.bashlimit || 6, hit = at => (st.hits || []).filter(x => x.to === at).length, l = s.p.l;
    // 5. nuovo pianeta, un posto solo: il migliore
    const spot = 2 * (st.planets.length + 1) - 3 <= (st.tech.astro || 0) && !ev.some(x => x.m === 7) && st.planets.findIndex(p => p.l.colony > 0), sp = spot !== false && spot >= 0 && freeSpots()[0];
    st.planets.forEach((p, i) => {
      if (!p.drop || i === h || T.some(t => t.to === p.coord)) return; const x = leaving(i);
      if (x.v === 'go') { if (!T.some(t => t.to === x.to)) add(785, `Svuota ${p.name}`, `Prima di lasciarla: ${x.t}.`, prep('Prepara lo svuotamento', x.i, x.to, x.land, 4, x.ships, 'Controlla Schieramento e il carico|Poi premi Invia tu', x.load)); }
      else if (x.v === 'ready') add(790, `${p.name} si può abbandonare`, `È ${x.t}.`, visit('Apri la Panoramica per abbandonarla', p.pid, 11, 0, 0, `${p.name}: Abbandona/Rinomina|Lo confermi tu con la password`), 'Apri la Panoramica');
    });
    st.planets.forEach((p, i) => { if (doomed(i) && !p.drop) add(790, `Decidi su ${p.name}: solo ${p.fields.max} campi`, 'È quasi vuoto e troppo piccolo: abbandonandolo se ne fonda uno migliore. Finché non decidi non ci spendo niente, al massimo tre giorni.', `<button data-do="dropplanet" data-i="${i}">Svuotalo e lascialo</button><button data-do="keepplanet" data-i="${i}">Tienilo e costruisci</button>`, 'Apri la Panoramica'); });
    if (sp) add(800, `Fonda un pianeta a ${sp.at}`, spotWhy(sp), colonyBtn(spot, sp.at));
    // 6. detriti visti in Galassia
    const ri = l.recycler ? fi : st.planets.reduce((a, _, j) => (seat(j).p.l.recycler || 0) > (seat(a).p.l.recycler || 0) ? j : a, fi), rs2 = seat(ri), nr = rs2.p.l.recycler || 0;
    const stale = []; for (const x of st.debris || []) {
      const sum = x.v[0] + x.v[1] + (x.v[2] || 0), n = Math.ceil(sum / room(s, 'recycler')), a = coord(x.at), f = a && coord(rs2.p.coord) && flight(rs2, { recycler: 1 }, distance(coord(rs2.p.coord), a, u), 100, true, u); if (to(x.at, 8) || !f || a[2] > 15) continue;
      const send = Math.min(n, nr), gain = sum * Math.min(1, send / n) - f.fuel * send * 3;
      // i detriti lontani li prende chi passa prima: più il volo è lungo, meno se ne trovano. Una vista vecchia si ricontrolla in Galassia prima di occupare un posto per ore
      const mineHere = mineAt(x.at), trip = 2 * f.sec / 3600, hope = gain * (mineHere ? 1 : .7 ** Math.max(.5, trip)); if (send && !mineHere && hope <= 3000 * Math.max(1, trip)) continue;
      if (send && !mineHere && now - x.seen > 10 * MINUTE) { stale.push([hope / Math.max(.1, trip), x.at]); continue; }
      if (send && gain > 3000) add(mineHere ? 780 : 688, `Raccogli i detriti a ${x.at}`, `${num(sum)} risorse${mineAt(x.at) ? ' sopra il tuo pianeta' : ''}: ${num(send)} Riciclatrici, volo ${dur(f.sec / 3600)}.`, prep('Prepara le Riciclatrici', ri, x.at, 2, 8, { recycler: send }, 'Controlla Riciclaggio|Poi premi Invia tu'), undefined, undefined, mineHere ? undefined : hope, ri);
      else if (!nr && sum > 20000 && !missing(s, I.recycler.p).length) add(560, 'Costruisci Riciclatrici', `Ci sono ${num(sum)} risorse in detriti a ${x.at} e non hai come raccoglierle.`, visit('Apri il Cantiere', st.planets[fi].pid, 4, 209, Math.min(n, 5), 'Quantità già scritta|Controlla e premi Costruisci'), 'Apri il Cantiere');
    }
    const again = stale.sort((a, b) => b[0] - a[0])[0]?.[1].split(':').slice(0, 2).join(':'); if (again) add(769, `Guarda ancora i detriti a ${again}`, 'Li ho visti da più di dieci minuti: prima di mandare le Riciclatrici guardo se ci sono ancora.', visit('Apri la Galassia', st.planets[fi].pid, 8, 0, 0, 'Leggo i detriti da qui|Poi torna al coach', `${again}:1`), 'Apri la Galassia');
    // contrattacco: prima di tutto il resto, perché la finestra è breve
    if (st.pilot?.back?.m) for (const c of outside(now)) {
      const x = chase(c, now), n = Math.min(l.probe || 0, x?.more ? 3 * (st.pn?.[c.at] || 5) : 5), w = Math.round((c.back - now) / MINUTE);
      if (x?.go === 'spy' && !to(c.at, 6)) add(1003, `Spia ${c.at}, contrattacco`, `La flotta che ti attacca è partita da lì e non rientra prima di ${w} minuti: guardo cosa ha lasciato.`, prep('Prepara la spiata', fi, c.at, 1, 6, { probe: n }, 'Controlla Spionaggio|Poi premi Invia tu e apri il rapporto nei Messaggi'));
      else if (x?.go === 'attack' && hit(c.at) < u6) add(1002, `Contrattacca ${c.at}`, `La sua flotta è fuori: vittoria ${Math.round(x.v.win * 100)}%, bottino ${num(x.v.take.reduce((a, b) => a + b, 0) + x.v.harvest[0] + x.v.harvest[1])}, volo ${dur(x.v.sec / 3600)}. Rientra non prima delle ${clock(c.back).slice(0, 5)}.`, prep('Prepara il contrattacco', fi, c.at, 1, 1, x.v.fleet, 'Controlla Attacco e le navi|Poi premi Invia tu'));
    }
    if (st.pilot?.back?.m) for (const g of grudge(now)) for (const at of g.at) {
      const x = strike(at, now), w = `${esc(g.n)} ti ha attaccato ${g.t.length} volte in una settimana`;
      if (x?.go === 'spy') add(1001, `Spia ${at}, contrattacco`, `${w}: guardo che flotta e che difese ha davvero.`, prep('Prepara la spiata', fi, at, 1, 6, { probe: x.n }, 'Controlla Spionaggio|Poi premi Invia tu e apri il rapporto nei Messaggi'));
      else if (x?.go === 'attack' && hit(at) < u6) add(1000, `Contrattacca ${at}`, `${w}: vittoria ${Math.round(x.v.win * 100)}%, bottino ${num(x.v.take.reduce((a, b) => a + b, 0) + x.v.harvest[0] + x.v.harvest[1])}, volo ${dur(x.v.sec / 3600)}.`, prep('Prepara il contrattacco', fi, at, 1, 1, x.v.fleet, 'Controlla Attacco e le navi|Poi premi Invia tu'));
    }
    if (st.pilot?.acs?.m && st.scan?.me?.al) for (const x of together(fi, now)) if (hit(x.at) < u6 && !to(x.at, 1) && !to(x.at, 2) && !(x.spy && to(x.at, 6))) add(x.v, x.t, x.w, x.b);
    // 7. attacchi già verificati dalla simulazione
    // anche una colonia con i suoi Cargo attacca, se da lì rende di più: il bottino torna a lei. Solo inattivi senza navi né difese, perché le sonde stanno sul pianeta della flotta
    const bases = [fi, ...st.planets.map((_, i) => i).filter(i => i !== fi && !doomed(i) && st.planets[i].seen?.metal && !unread(i).length && !T.some(t => t.to === st.planets[i].coord) && CARGO.some(id => seat(i).p.l[id] > 0))];
    const launch = r => bases.filter(i => i === fi || (r.idle && bare(r.at))).map(i => ({ ...verdict(r, i), i })).filter(v => v.v === 'go' && v.fuel <= seat(v.i).p.res[2]).sort((a, b) => (b.perHour || 0) - (a.perHour || 0))[0];
    const good = (st.reports || []).filter(r => !r.moon && now - r.time < (r.idle && bare(r.at) ? 3 * H : 30 * 60000) && hit(r.at) < u6 && !to(r.at, 1) && !(st.hits || []).some(x => x.to === r.at && x.at > r.time)).map(r => [r, launch(r)]).filter(x => x[1] && (x[0].idle || quiet(x[0].at))).sort((a, b) => (b[1].perHour || 0) - (a[1].perHour || 0));
    const floor = raidFloor(), gets = v => v.take.reduce((a, b) => a + b, 0) + v.harvest[0] + v.harvest[1]; // se non ci sono bersagli ricchi si accettano anche i medi, mai le briciole
    { const top = good.filter(x => gets(x[1]) >= floor), keepers = top.length || free < 4 ? top : good.filter(x => gets(x[1]) >= floor * .6).slice(0, 1); good.splice(0, good.length, ...keepers); }
    const costs = (st.reports || []).filter(r => !r.moon && now - r.time < 30 * MINUTE).map(r => verdict(r, fi)).filter(v => v.v === 'go').map(v => v.fuel).sort((a, b) => b - a); if (costs.length) st.fuel = Math.round(costs.slice(0, 2).reduce((a, b) => a + b, 0) * 1.1);
    for (const [r, v] of good.slice(0, 3)) add(760, `Attacca ${r.at}`, `Vittoria ${Math.round(v.win * 100)}%, bottino ${num(v.take.reduce((a, b) => a + b, 0))}${v.harvest[0] + v.harvest[1] > 1000 ? `, detriti da raccogliere circa ${num(v.harvest[0] + v.harvest[1])}` : ''}, volo ${dur(v.sec / 3600)}${v.i !== fi ? ` da ${st.planets[v.i].name}, che tiene il bottino` : ''}.`, prep('Prepara questo attacco', v.i, r.at, 1, 1, v.fleet, 'Controlla Attacco e le navi|Poi premi Invia tu'), undefined, undefined, gets(v), v.i);
    // nessun rapporto utile: gli inattivi senza navi né difese si attaccano lo stesso, così un posto libero non aspetta le sonde
    if (!good.length && st.scan && (l.smallCargo || l.largeCargo) && (max === 1 || !l.probe || (st.reports || []).filter(r => r.idle && now - r.time < H).length >= 3)) {
      const known = new Set([...(st.reports || []).filter(r => now - r.time < 6 * H).map(r => r.at), ...(st.hits || []).filter(x => now - x.at < 8 * H).map(x => x.to)]), a = coord(s.p.coord), sum = v => v.reduce((x, y) => x + y, 0), real = (st.reports || []).filter(r => r.idle && !r.moon && now - r.time < 24 * H).map(r => sum(r.res) * r.pct / 100).sort((x, y) => x - y), least = real.length > 3 ? real[Math.floor(real.length / 4)] : 0; // tre inattivi su quattro avevano almeno tanto
      const x = targets(s, st.scan, u, known, 80).filter(x => x.risk === 0 && bare(x.at) && !to(x.at, 1) && !held('f.Attacca ' + x.at)).map(x => { const est = Math.max(sum(x.loot), least) * .6 * (u.learn?.loot || 1), c = takeCargo(s, est, {}).ships, f = total(c) && flight(s, c, distance(a, coord(x.at), u), 100, true, u), got = Math.min(est, Object.entries(c).reduce((v, [id, n]) => v + n * room(s, id), 0)); return f && { ...x, c, f, got, rate: (got - 3 * f.fuel) / (2 * f.sec + 300) }; }).filter(x => x && x.rate > 0 && x.got >= floor && x.f.fuel <= s.p.res[2]).sort((p, q) => q.rate - p.rate)[0];
      if (x) { st.fuel ||= x.f.fuel; add(max === 1 ? 755 : 685, `Attacca ${x.at}`, `Inattivo senza navi né difese, lo dice la classifica: bastano i cargo. Bottino stimato ${num(Math.round(x.got / 1000) * 1000)}, volo ${dur(x.f.sec / 3600)}.`, prep('Prepara questo attacco', fi, x.at, 1, 1, x.c, 'Controlla Attacco e le navi|Poi premi Invia tu'), undefined, undefined, x.got, fi); }
    }
    for (const at of new Set((st.ops || []).map(o => o.to))) {
      if (hit(at) >= u6 || !(idleAt(at) || sleepy(at))) continue; const w = nextWave(at, fi, now);
      if (w && gets(w) >= floor) add(758, `Ondata ${w.n} su ${at}`, `Resta ancora bottino: ${num(w.take.reduce((a, b) => a + b, 0))}. Arriva circa ${w.after < 100 ? `${w.after} secondi` : `${Math.round(w.after / 60)} minuti`} dopo la precedente, al ${w.pct}%.`, prep('Prepara questa ondata', fi, at, 1, 1, w.fleet, 'Controlla Attacco, velocità e navi|Poi premi Invia tu', { speed: w.pct / 10 }), undefined, undefined, gets(w), fi);
    }
    // 8. spedizione: una quota dei cargo, il resto serve ai raid
    const ex = trips(s), out15 = Math.max(ev.filter(x => x.m === 15 && x.back).length, st.slots && now - st.slots.at < 120000 ? st.slots.exp : 0), left = ex - out15;
    st.why15 = left <= 0 ? 'già in volo' : !(l.largeCargo || l.smallCargo) ? 'cargo tutti fuori' : 'proposta';
    if (left > 0 && (toSleep > 2.5 || watched()) && (l.largeCargo || l.smallCargo)) {
      // di giorno un quarto dei Caccia a terra per ogni spedizione: contano nel valore della flotta e valgono più di quel 10% che si perde. Di notte e prima di dormire no: volano per salvarsi
      const quarter = toSleep > 2.5 && !dark ? Object.fromEntries(['heavyFighter', 'lightFighter'].map(id => [id, Math.floor((l[id] || 0) / 4)])) : {};
      const crew = l => { const part = id => Math.floor((l[id] || 0) / (left > 1 || good.length ? left + 1 : left)), id = l.largeCargo ? 'largeCargo' : 'smallCargo'; return expFleet(s, id, Math.max(1, part(id)), u, { ...quarter, ...(id === 'largeCargo' ? { smallCargo: part('smallCargo') } : {}) }); }, sh = crew(l), c = coord(s.p.coord), at = expSpot(c, now, u), f = c && flight(s, sh, distance(c, at, u), 100, false, u), got = expGain(s, sh, u);
      // pochi Cargo a terra e altri in arrivo entro venti minuti: se con quelli rende molto di più si aspetta, invece di occupare il posto per due ore con una spedizione vuota
      const soon = ev.filter(x => x.back && x.from === s.p.coord && x.at > now && x.at - now < 20 * MINUTE && Object.keys(x.ships || {}).some(n => CARGO.includes(NAMES[n.toLowerCase()]))), more = { ...l }; for (const x of soon) for (const [n, q] of Object.entries(x.ships)) { const id = NAMES[n.toLowerCase()]; if (CARGO.includes(id)) more[id] = (more[id] || 0) + (q || 0); }
      const trip = f ? 2 * f.sec / 3600 + 1 : 0, wait = soon.length > 0 && expGain(s, crew(more), u) * trip / (trip + (Math.max(...soon.map(x => x.at)) - now) / H) > 1.5 * got; if (wait) st.why15 = 'aspetto i Cargo che rientrano';
      if (!wait && f && f.fuel <= s.p.res[2]) add(720, `Spedizione ${out15 + 1} di ${ex}`, `In media porta circa ${num(Math.round(got / 1000) * 1000)}: conta il valore della flotta che mandi. ${sh.lightFighter || sh.heavyFighter ? 'Un quarto dei Caccia la rende più ricca. ' : ''}${sh.pathfinder ? 'Il Pathfinder raddoppia i ritrovamenti. ' : Object.keys(sh).some(k => FIGHT.includes(k) && !/Fighter/.test(k)) ? 'Una nave grande permette di trovare il Pathfinder, che raddoppia i ritrovamenti. ' : ''}Le altre navi da guerra restano a casa.`, prep('Prepara la spedizione', fi, at.join(':'), 1, 15, sh, "Controlla Spedizione e un'ora di sosta|Poi premi Invia tu"), undefined, undefined, got, fi);
    }
    // 9. prossimo bersaglio da spiare
    if (l.probe && (l.smallCargo || l.largeCargo) && st.scan) {
      // da rivedere: chi nasconde qualcosa, chi aveva un rapporto buono ormai vecchio, chi ha ancora risorse dopo il mio attacco. Il più ricco passa davanti ai raid che rendono meno
      const again = (st.reports || []).filter(r => r.idle && !r.moon && now - r.time < 24 * H && !to(r.at, 6) && !to(r.at, 1) && hit(r.at) < u6 && !held('f.Attacca ' + r.at)).map(r => {
        const v = verdict(r, fi).v, sum = r.res.reduce((x, y) => x + y, 0), went = (st.hits || []).some(x => x.to === r.at && x.at > r.time), took = (st.fights || []).filter(x => x.me === 'A' && x.at === r.at && x.t > r.time).reduce((x, y) => x + y.loot, 0) || sum * r.pct / 100, n = v === 'spy' ? probesOf(r) : Math.min(st.pn?.[r.at] || 3, l.probe);
        const ok = v === 'spy' ? n <= MANY && l.probe >= n : v === 'go' && (went || now - r.time > (bare(r.at) ? 3 * H : 30 * MINUTE));
        return ok && { r, n, spy: v === 'spy', went, left: (went ? Math.max(0, sum - took) : sum) * r.pct / 100 };
      }).filter(Boolean).sort((a, b) => b.left - a.left)[0], best1 = Math.max(0, ...good.map(x => x[1].take.reduce((a, b) => a + b, 0)));
      const sent = Object.keys(st.did || {}).filter(t => now - st.did[t] < 2 * H).map(t => t.match(/^Spia (\d+:\d+:\d+)$/)?.[1]).filter(Boolean); // appena spiati: se il rapporto non si legge si passa a un altro, senza insistere
      // un pianeta già visto si rispia solo quando dovrebbe essersi riempito abbastanza; uno nuovo solo se la stima lo merita
      const seenAt = new Map(); for (const r of st.reports || []) if (!r.moon && !seenAt.has(r.at)) seenAt.set(r.at, r);
      const pick = (min, top, wait) => bases.flatMap(i => targets(i === fi ? s : seat(i), st.scan, u, skipped, 80)).sort((a, b) => b.score - a.score).filter(x => { const r = seenAt.get(x.at); return x.risk <= top && !held('f.Attacca ' + x.at) && (r ? now - r.time > wait * H && refill(r, now) >= min : x.loot.reduce((a, b) => a + b, 0) * .6 >= min); })[0];
      const skipped = new Set([...Object.keys(st.rested || {}).filter(x => st.rested[x] > now), ...ev.filter(x => x.m === 6 || (x.m === 1 && !x.back)).map(x => x.to), ...sent, ...(st.hits || []).filter(x => now - x.at < 2 * H).map(x => x.to)]);
      const x = pick(floor, 1, 2) || (free > 3 && pick(floor * .6, 1, 6)) || pick(floor, 2, 12); // senza bersagli buoni qualcuno medio; poi quelli con difese, per sapere quali navi servono
      if (again && (again.spy || again.left > 30000) && !held(`f.${again.spy ? 'Spia meglio' : 'Spia ancora'} ${again.r.at}`)) add(again.left > Math.max(1.5 * best1, x && x.at !== again.r.at ? .6 * x.loot.reduce((a, b) => a + b, 0) : 0, 30000) ? RICH : again.spy ? 700 : 650, `${again.spy ? 'Spia meglio' : 'Spia ancora'} ${again.r.at}`, again.spy ? `Il rapporto non mostra tutto: con ${again.n} sonde si vedono navi e difese.` : again.went ? `Dopo il mio attacco dovrebbero restare circa ${num(Math.round(again.left / 1000) * 1000)} risorse da prendere.` : `Aveva circa ${num(Math.round(again.left / 1000) * 1000)} risorse da prendere, ma il rapporto è vecchio.`, prep('Prepara la spiata', fi, again.r.at, 1, 6, { probe: again.n }, 'Controlla Spionaggio|Poi premi Invia tu e apri il rapporto nei Messaggi'), undefined, undefined, again.left * SPYV, fi);
      if (x) add(good.length ? 600 : 690, `Spia ${x.at}`, `Il miglior inattivo adesso: bottino stimato ${num(Math.round(x.loot.reduce((a, b) => a + b, 0) / 1000) * 1000)}, volo ${dur(x.sec / 3600)}.`, prep('Prepara la spiata', fi, x.at, 1, 6, { probe: l.probe >= 14 ? 7 : Math.min(3, l.probe) }, 'Controlla Spionaggio|Poi premi Invia tu e apri il rapporto nei Messaggi'), undefined, undefined, x.loot.reduce((a, b) => a + b, 0) * .6 * SPYV, fi);
    }
    if (st.pilot?.pvp?.m && l.probe && (l.smallCargo || l.largeCargo) && st.scan) { // solo se il giocatore ha scelto di affrontare gli attivi
      const skip = new Set([...(st.reports || []).filter(r => now - r.time < 3 * H).map(r => r.at), ...(st.hits || []).filter(x => now - x.at < 8 * H).map(x => x.to), ...ev.filter(x => x.m === 6).map(x => x.to), ...Object.keys(st.did || {}).filter(t => now - st.did[t] < 3 * H).map(t => t.match(/^Spia (\d+:\d+:\d+), attivo/)?.[1])]), x = Object.keys(st.did || {}).filter(t => t.endsWith(', attivo') && !dormant(t.match(/\d+:\d+:\d+/)[0]) && now - st.did[t] < H).length < 3 && rivals(s, st.scan, u, skip, 12, st.prey).filter(x => quiet(x.at)).sort((a, b) => dormant(b.at) - dormant(a.at) || b.score * worthy(b) * (1 - odds(ownerAt(b.at)[0], now)) - a.score * worthy(a) * (1 - odds(ownerAt(a.at)[0], now)))[0]; // pochi bersagli alla volta, seguiti bene
      for (const r of st.reports || []) { const t = verdict(r, fi).v === 'go' && !to(r.at, 6) && !to(r.at, 1) ? recheck(r) : 0; if (t && now >= t) add(735, `Ricontrolla ${r.at} prima di attaccare`, 'Seconda spiata: se non è collegato e non ha aggiunto difese, si può partire.', prep('Prepara la spiata', fi, r.at, 1, 6, { probe: Math.min(st.pn?.[r.at] || 3, l.probe) }, 'Controlla Spionaggio|Poi premi Invia tu e apri il rapporto nei Messaggi')); }
      if (x) add(dormant(x.at) ? 695 : 590, `Spia ${x.at}, attivo`, `${esc(x.name)} ${dormant(x.at) ? 'sembra aver smesso: i suoi punti sono fermi da più di un giorno' : 'gioca ancora ma è alla tua portata'}${x.hon ? ', bersaglio onorevole (po): bottino al 75% e punti onore' : ''}: bottino stimato ${num(Math.round(x.loot.reduce((a, b) => a + b, 0) / 1000) * 1000)}, volo ${dur(x.sec / 3600)}.`, prep('Prepara la spiata', fi, x.at, 1, 6, { probe: Math.min(3, l.probe) }, 'Controlla Spionaggio|Poi premi Invia tu e apri il rapporto nei Messaggi'));
    }
    // 10. dopo una battaglia restano detriti: guardare quel sistema costa pochissimo
    const fights = [ // luogo e ora: la Galassia va guardata dopo la battaglia, non prima
      ...(st.hits || []).filter(x => x.at < now && now - x.at < 6 * H && (st.reports || []).some(r => r.at === x.to && total({ ...r.fleet, ...r.def }))), ...(st.foes || []).filter(x => x.m !== 6 && !x.gone && x.at < now && now - x.at < 12 * H)].map(x => [x.to.split(':').slice(0, 2).join(':') + ':', x.at]);
    const look = fights.find(x => !((st.looked || {})[x[0]] > x[1]))?.[0];
    if (look) add(770, `Guarda i detriti a ${look.slice(0, -1)}`, 'Lì c\'è stata una battaglia: se restano risorse ti preparo le Riciclatrici.', visit('Apri la Galassia', st.planets[fi].pid, 8, 0, 0, 'Leggo i detriti da qui|Poi torna al coach', look + '1'), 'Apri la Galassia');
    else if (l.recycler && st.scan && coord(s.p.coord)) { // giro dei sistemi vicini più popolati, uno alla volta
      const [g, y] = coord(s.p.coord), cnt = {}; for (const [a, b, , k] of st.scan.ps) if (a === g && ring(b, y, u) <= 15 && st.scan.pl[k][7] > 0) cnt[b] = (cnt[b] || 0) + 1;
      const b = Object.entries(cnt).filter(x => !(st.looked || {})[`${g}:${x[0]}:`]).sort((p, q) => q[1] - p[1])[0];
      if (b) add(300, `Cerca detriti a ${g}:${b[0]}`, `${b[1]} giocatori con navi: le battaglie lasciano risorse gratis.`, visit('Apri la Galassia', st.planets[fi].pid, 8, 0, 0, 'Leggo i detriti da qui|Poi torna al coach', `${g}:${b[0]}:1`), 'Apri la Galassia');
    }
    // 11. i pianeti lavorano insieme: il centro manda ciò che serve a costruire, le colonie portano al centro ciò che avanza
    // quello che serve per i prossimi lavori, meno quello che nel frattempo la colonia produce da sola (quattro quinti, per prudenza): il resto fermo ad aspettare serve di più altrove
    const wants = (i, n) => { const pr = production(sim(i)); let sum = [0, 0, 0], out = [0, 0, 0]; for (const x of planFor(i, 8).filter(x => I[x.id]?.q === 'b').slice(0, n)) { sum = sum.map((v, k) => v + x.cost[k]); out = out.map((v, k) => Math.max(v, sum[k] - .8 * Math.max(0, pr[k]) * (x.start || 0))); } return out; }, sent = i => ev.some(x => !x.back && x.m === 3 && x.from === st.planets[i].coord), quietly = toSleep >= 1 || watched();
    const near = planFor(h, 6).filter(x => I[x.id] && I[x.id].q !== 's').filter((x, k) => !k || (x.id === 'astro' && x.start < 2)), keep = near.reduce((a, x) => a.map((v, k) => v + x.cost[k]), [0, 0, 0]), given = {}; // risorse già promesse a un altro volo di questo elenco
    // una colonia indietro cresce con poche migliaia di risorse, la madre con centinaia: per lei si tiene da parte solo la ricerca, le miniere della madre aspettano
    const thrift = Math.min(...st.planets.map((p, i) => i === h || !p.seen?.metal || doomed(i) ? Infinity : planFor(i, 8).find(x => I[x.id]?.q === 'b')?.pay ?? Infinity)); // la spesa migliore tra quelle che un carico può pagare
    const firsts = [1, 0].map(x => { let small = x * msu(production(sim(h))); return planFor(h, 10).filter((x, k) => I[x.id] && (I[x.id].q === 'r' || x.id === 'lab') && ((small -= msu(x.cost)) >= 0 || (k < 6 && near.includes(x) && !(x.pay > thrift)))) // i primi passi, fino a un'ora di produzione in tutto, restano sempre pagati: per poche migliaia di metallo si fermerebbe tutto il cristallo. Non davanti a una colonia appena nata: lei parte da zero
      .reduce((a, x) => a.map((v, k) => v + x.cost[k]), [0, 0, 0]); }), rank = i => urges[st.planets[i].pid] ?? 1e9, behind = i => i >= 0 && i !== h && (rank(i) < rank(h) || !grownUp(sim(i), st.planets[h].l));
    const nova = planFor(h, 8).find(x => x.id === 'astro'), novaLack = nova ? nova.cost.map((c, k) => Math.max(0, c - st.planets[h].res[k] - inbound(st.planets[h].coord)[k])) : [0, 0, 0]; // manca solo questo per il prossimo pianeta: vale un viaggio anche con mezzo carico
    const spare = (j, i = -1) => st.planets[j].res.map((x, k) => x - (j === h ? behind(i) ? firsts[missing(sim(i), COLONY[0].t).length ? 1 : 0] : keep : wants(j, 2))[k] - (given[j]?.[k] || 0));
    const gone = {}; // chi ha già dato Cargo in questo elenco
    const from = i => [h, ...st.planets.map((_, j) => j).filter(j => j !== h && j !== i && !doomed(j) && (st.planets[j].l.metal || 0) >= 14 && seat(j).p.l.largeCargo > 0)].filter(j => j !== i);
    let R = quietly ? requests(ev, T) : []; for (const x of R) { given[x.j] = x.load.map((v, k) => v + (given[x.j]?.[k] || 0)); if (x.i === h) given.hub = x.load.map((v, k) => v + (given.hub?.[k] || 0)); }
    // prima il pianeta dove le risorse rendono di più
    st.planets.map((p, i) => [p, i]).sort((a, b) => rank(a[1]) - rank(b[1])).forEach(([p, i]) => {
      if (doomed(i) || !p.seen?.metal || T.some(t => t.to === p.coord)) return; let gave = false;
      const young = (p.l.metal || 0) < 14, hour = production(sim(i)).reduce((a, b) => a + b, 0);
      if (i !== h && quietly && !to(p.coord, 3) && !to(p.coord, 4) && !R.some(x => x.j === i)) for (const [j, solo] of [...from(i).map(j => [j, false]), ...(idle(sim(h)) > 0 ? [[h, true]] : [])]) { // il centro per primo, poi una colonia a cui avanza, infine solo il deuterio che al centro trabocca
        const S = seat(j), way = flight(S, { largeCargo: 1 }, distance(coord(st.planets[j].coord), coord(p.coord), u), 100, false, u), mine = R.filter(x => x.i === i && x.j === j), bag = spare(j, i).map((x, k) => j !== h && lately('took', j, k) ? 0 : Math.max(0, x + mine.reduce((a, y) => a + y.load[k], 0)));
        const L = !way ? [] : onArrival(i, way.sec / 3600, threatened(i) ? 1 : young ? 10 : 5).reverse(), fuel = x => Math.min(x.need[2], bag[2]), w = way && (!solo ? L.find(x => x.need.every((v, k) => v <= bag[k] && !(v > 0 && lately('gave', i, k))) && x.sum > (young ? 2000 : hour) && haul(j, x.need)) // il carico più grande che si può pagare per intero: niente che resti lì a metà
          : L.filter(x => fuel(x) > 10000).map(x => ({ ...x, need: [0, 0, fuel(x)], sum: fuel(x), l: x.l.filter(y => y.cost[2] > 0) })).find(x => haul(j, x.need))); if (!w) continue; // metallo e cristallo li fa la colonia
        if (j === h && R.some(x => x.i === i && x.j !== h) && R.some(x => x.i === h && x.load.some((v, k) => v > 0 && w.need[k] > .2 * v))) continue; // il centro aspetta la stessa risorsa e un'altra colonia la può dare: parte da lì, senza giri
        const c = haul(j, w.need), f = flight(S, c, distance(coord(st.planets[j].coord), coord(p.coord), u), 100, false, u); if (!f || f.fuel > S.p.res[2] - w.need[2] || w.sum <= 3 * f.fuel) continue;
        const lack = j === h ? crewLack(i) : 0, [id, n] = lack > 0 ? crewOf(lack) : ['smallCargo', 0], big = CARGO.reduce((a, x) => a + (c[x] || 0) * room(S, x), 0) > 1.5 * lack + 2 * room(S, 'smallCargo'), stay = n > 0 && !big; if (stay && CARGO.every(x => (c[x] || 0) <= (x === id ? n : 0))) c[id] = n; // i Cargo che portano le risorse restano lì: la colonia ha con cosa salvarsi e il posto flotta si libera prima
        given[j] = w.need.map((v, k) => v + (given[j]?.[k] || 0)); add(650, `Manda risorse a ${p.name}`, `${costText(w.need)}: all'arrivo, tra ${dur(f.sec / 3600)}, servono per ${w.l.slice(0, 3).map(label).join(', ')}${w.l.length > 3 ? ` e altre ${w.l.length - 3}` : ''}.${stay ? ' I Cargo restano lì: servono a mettere in salvo le sue risorse.' : ''}`, prep('Prepara il trasporto', j, p.coord, 1, stay ? 4 : 3, c, `Controlla ${stay ? 'Schieramento' : 'Trasporto'} e il carico|Poi premi Invia tu`, { res: w.need }), undefined, undefined, w.sum, i, w.l.reduce((a, x) => a + msu(x.cost) * (x.pay || 24), 0) / Math.max(1, w.l.reduce((a, x) => a + msu(x.cost), 0))); R = R.filter(x => x.i !== i); if (stay) return; gave = true; break; // un carico completo vale più della richiesta
      }
      { // niente da mandare, ma senza Cargo resterebbe indifesa: glieli do dal pianeta madre, al massimo un quarto dei suoi
        const lack = i !== h && !to(p.coord, 4) ? crewLack(i) : 0; // prima chi ne ha più del suo bisogno, il più vicino; poi la madre, se la colonia non può farseli o è quasi vuota
        const rich = lack > 0 ? st.planets.map((_, j) => [j, j === i || gone[j] ? 0 : crewExtra(j)]).filter(x => x[1]).sort((a, b) => distance(coord(st.planets[a[0]].coord), coord(p.coord), u) - distance(coord(st.planets[b[0]].coord), coord(p.coord), u))[0] : null, from = rich ? rich[0] : h, S = seat(from);
        const [id, n] = rich ? ['largeCargo', Math.min(rich[1], Math.ceil(lack / room(S, 'largeCargo')))] : canBuild(i) && lack < .8 * crewWant(i) ? ['smallCargo', 0] : crewOf(lack), f = n > 0 && flight(S, { [id]: n }, distance(coord(S.p.coord), coord(p.coord), u), 100, false, u);
        if (f && f.fuel <= S.p.res[2]) { add(lack > 2 * hour ? 765 : 648, `Metti Cargo su ${p.name}`, `${shipText({ [id]: n })} restano di stanza: se la attaccano portano via le sue risorse, e può mandare da sola quello che le avanza.`, prep('Prepara lo schieramento', from, p.coord, 1, 4, { [id]: n }, 'Controlla Schieramento|Poi premi Invia tu', { res: [0, 0, 0] }), undefined, undefined, n * room(S, id), i); gone[from] = 1; return; }
      }
      const bk = bunkerAt(), hub = bk >= 0 && bk !== i && targeted(h).length && !targeted(bk).length ? bk : h; // centro sotto tiro: si raccoglie nel bunker
      if (i === h || young || gave || !quietly || sent(i) || R.some(x => x.i === i || (x.j === i && x.i !== h))) return;
      const asked = R.filter(x => x.j === i), mine = [0, 1, 2].map(k => asked.reduce((a, x) => a + x.load[k], 0)), hubHas = k => (given.hub?.[k] || 0) - mine[k]; // il viaggio con tutto ciò che avanza comprende anche quanto il centro ha chiesto qui
      const mineOwn = wants(i, 2), s2 = seat(i), crew = Object.fromEntries(CARGO.map(id => [id, s2.p.l[id] || 0])), n = total(crew), hold = CARGO.reduce((a, id) => a + crew[id] * room(s2, id), 0), H0 = st.planets[hub], coming = inbound(H0.coord), left = STORES.map((x, k) => Math.max(0, capacity(H0.l[x]) * .95 - H0.res[k] - coming[k] - hubHas(k)));
      const f = n && flight(s2, crew, distance(coord(p.coord), coord(H0.coord), u), 100, false, u); if (!f) return;
      const use = hubNeeds(hub, f.sec / 3600), full = STORES.map((x, k) => p.res[k] > capacity(p.l[x]) * .85), hot = targeted(i).length > 0 || hub !== h; // si sposta quello che al centro serve, quello che qui sta per traboccare, o tutto se sono sotto tiro
      const over = p.res.map((x, k) => lately('took', i, k) && !full[k] && !(hot && (hub !== h || targeted(i).some(f => f.m !== 6))) ? 0 : Math.max(0, Math.min(left[k], Math.floor(x - mineOwn[k]), full[k] || hot ? Infinity : Math.max(0, use[k] - hubHas(k))))), tot = over.reduce((a, b) => a + b, 0); if (!tot) return;
      const per = Math.min(1, hold * .97 / tot), load = over.map(x => Math.floor(x * per)); load[2] = Math.max(0, Math.min(load[2], Math.floor(p.res[2] - f.fuel * 1.1))); const got = load.reduce((a, b) => a + b, 0), own = haul(i, load), extra = hub === h ? crewExtra(i) : 0, back = own && !own.smallCargo && extra >= own.largeCargo, ships = back ? { largeCargo: extra } : own; // con Cargo in più il carico viaggia con loro e restano alla madre
      const speeds = hub === h && load.some((v, k) => { const z = novaLack[k] - hubHas(k); return z > 5000 && v >= Math.min(z, 20000); });
      if (ships && load.every((v, k) => v >= mine[k]) && got > (speeds ? 20000 : Math.max(20000, 2 * hour)) && got > 10 * f.fuel && f.fuel <= p.res[2]) { R = R.filter(x => x.j !== i); given.hub = load.map((v, k) => v + hubHas(k)); add(645, `Porta a ${H0.name} le risorse di ${p.name}`, `${costText(load)}: ${hub !== h ? 'il centro è sotto tiro, nel bunker sono più al sicuro' : full.some((x, k) => x && load[k]) ? 'qui i depositi si stanno riempiendo' : speeds ? 'al centro mancano per l\'Astrofisica che apre il prossimo pianeta' : 'al centro servono per ricerche, flotta e per gli altri pianeti'}.`, prep('Prepara il trasporto', i, H0.coord, 1, back ? 4 : 3, ships, `Controlla ${back ? 'Schieramento' : 'Trasporto'} e il carico|Poi premi Invia tu`, { res: load }), undefined, undefined, got, hub); }
    });
    if (st.prize && does('rew') && free > 2 && quietly && st.gift?.at) for (const x of errands()) { // un solo volo per compito, poi si rilegge il progresso
      const own = st.gift.own ||= {}; if (ev.some(e => e.m === x.m && e.from === st.planets[h].coord)) own[x.m] = now; if ((own[x.m] || 0) >= st.gift.at) continue;
      const S = seat(h), [d, i] = st.planets.map((p, i) => [distance(coord(st.planets[h].coord), coord(p.coord), u), i]).filter(y => y[1] !== h && !doomed(y[1]) && !T.some(t => t.to === st.planets[y[1]].coord)).sort((a, b) => a[0] - b[0])[0] || []; if (i === undefined) break;
      const res = x.m === 4 ? [0, 0, 0] : [0, 0, Math.min(x.b > 100 ? x.b - x.a : 5000, S.p.res[2] * .2)].map(Math.floor), c = x.m === 4 ? S.p.l.smallCargo > 20 && { smallCargo: 1 } : haul(h, res), f = c && flight(S, c, d, 100, false, u); if (!f || f.fuel + res[2] > S.p.res[2] || (x.m === 3 && res[2] < 1000)) continue;
      add(632, x.m === 4 ? `Metti Cargo su ${st.planets[i].name}` : `Manda risorse a ${st.planets[i].name}`, `Completa il compito "${x.t.split('.')[0]}": ${num(x.v)} Tritium per i premi gratuiti.`, prep(x.m === 4 ? 'Prepara lo schieramento' : 'Prepara il trasporto', h, st.planets[i].coord, 1, x.m, c, 'Controlla la missione|Poi premi Invia tu', { res }), undefined, undefined, total(res), i); break;
    }
    R = R.filter(x => x.i !== h || !x.load.some((v, k) => v > 0 && (given[h]?.[k] || 0) > .2 * v)); // il centro non chiede ciò che in questo elenco sta dando
    for (const x of R) add(x.i === h ? 645 : 650, `${x.i === h ? 'Porta a' : 'Manda risorse a'} ${st.planets[x.i].name}${x.i === h ? ` le risorse di ${st.planets[x.j].name}` : ''}`, `${costText(x.load)}: chiesti per ${label(x.big)}, che così parte ${dur(x.gain)} prima.`, prep('Prepara il trasporto', x.j, st.planets[x.i].coord, 1, 3, x.ships, 'Controlla Trasporto e il carico|Poi premi Invia tu', { res: x.load }), undefined, undefined, total(x.load), x.i, x.x.pay);
    // le navi rimaste sparse dopo un salvataggio tornano insieme: divise non attaccano e non si proteggono
    const base = onMoon(fi) ? fi : h, hotBase = (st.foes || []).some(x => x.to === st.planets[base].coord && x.m !== 6 && !x.gone && now - x.at < 3 * H);
    const inAir = st.ops?.length > 0; // con un attacco in volo restano ferme le navi da guerra, non i Cargo in più di una colonia: di attacchi in volo ce n'è quasi sempre uno
    if (quietly && !hotBase) st.planets.forEach((p, i) => {
      if (i === base || (inAir && i === fi) || p.drop || !p.seen?.metal || T.some(t => t.to === p.coord)) return;
      const s2 = seat(i), more = i === fi || gone[i] || out.some(t => t.t.startsWith('Porta a') && t.t.endsWith(' di ' + p.name)) ? 0 : crewExtra(i), sh = Object.fromEntries(Object.entries(flyable(s2)).map(([id, n]) => [id, i === fi || !CARGO.includes(id) ? (inAir ? 0 : n) : id === 'largeCargo' ? more : 0]).filter(x => x[1] > 0)), f = total(sh) && flight(s2, sh, distance(coord(p.coord), coord(st.planets[base].coord), u), 100, false, u); // i cargo di una colonia restano a lei, tranne quelli in più
      if (f && f.fuel <= s2.p.res[2] && msu(worth(sh)) > 20 * f.fuel) add(i === fi ? 755 : 640, `Riunisci la flotta: da ${p.name}`, `${shipText(sh)}. Tutte su ${st.planets[base].name} attaccano, trasportano e si salvano insieme.`, prep('Prepara lo schieramento', i, st.planets[base].coord, onMoon(base) ? 3 : 1, 4, sh, 'Controlla Schieramento|Poi premi Invia tu', { speed: 10, res: [0, 0, 0] }), undefined, undefined, i === fi ? undefined : hauls(sh, s2) * (msu(prodAll()) > 0 && CARGO.every(id => !(l[id] > 0)) ? 1 : .3), base);
    });
  }
  // 12. costruzioni, ricerche e navi: la prima avviabile per ogni coda, su ogni pianeta
  let labFree = true; const bed = q => toSleep < .75 && !(autoOn() && does(q, Date.now() + (toSleep + sleepHours() / 2) * H)); // se di notte costruisce l'automatico, si continua come di giorno
  st.planets.forEach((p, i) => {
    if (!p.seen?.metal || unread(i).length) return; const busy = busyOn(i), si = sim(i), P = planFor(i, 14);
    const day = startable(si, P, busy, i === h, () => true), go = ['b', 'r', 's'].some(bed) ? Object.fromEntries(Object.entries(away(si, P, sleepHours(), busy)).map(([q, x]) => [q, bed(q) ? x : day[q]])) : day; // prima di dormire: lavori che coprono la notte
    for (const q of ['b', 'r', 's']) {
      const x = go[q]; if (!x?.id || (q === 'r' && !labFree)) continue; if (q === 'r') labFree = false;
      const pg = PAGE(x.id), urgent = I[x.id].d && threatened(i);
      add((urgent ? 790 : P[0].id === x.id ? 745 : { b: 740, r: 730, s: 680 }[q]) + (i === h ? 5 : 0) - i * .1 + (bed(q) ? 100 : 0), // la notte prima si spende, poi la flotta porta via il resto
        `${label(x)}${st.planets.length > 1 ? `, ${p.name}` : ''}`, `${x.why.replace(/\.$/, '')}. ${costText(x.cost)}.`, visit(`Apri ${pg}`, p.pid, COMP[pg], TID[x.id], q === 's' ? x.n : 0, q === 's' ? `${label(x)}: quantità già scritta|Controlla e premi Costruisci` : `${label(x)}|È evidenziata: premi Migliora`), `Apri ${pg}`);
    }
    // forme di vita e lune hanno code proprie
    const f = p.lf && !(lfOn() && lfHold(i)) && lfPlan(p.lf, { ...sim(i), envoy: hasEnvoy() }), rs = p.res;
    if (f?.v === 'go' && f.cost.every((c, k) => c <= rs[k])) add(620, `${f.name || 'Forme di vita'} livello ${f.n}, ${p.name}`, f.why, visit('Apri Forme di vita', p.pid, f.id % 1000 < 200 ? 6 : 7, f.id, 0, `${f.name || 'Voce evidenziata'} livello ${f.n}|Controlla e premi Migliora`), 'Apri Forme di vita');
    if (p.slot && !lfOn() && LFPICK[p.slot - 1]) { const k = LFPICK[p.slot - 1]; add(615, `Scegli la ricerca del posto ${p.slot}, ${p.name}`, (k[st.cls === 'explorer' ? 1 : st.cls === 'general' ? 2 : 0] || k[0]) + '.', visit('Apri Forme di vita', p.pid, 7, 0, 0, `Posto ${p.slot}: scegli l'effetto indicato|Poi conferma tu`), 'Apri Forme di vita'); }
    const m = p.moon?.l?.lunarBase !== undefined && moonNext({ l: p.moon.l, cls: st.cls }, st.tech, moonsN());
    if (m && p.moon.res && msu(m.cost) < msu(production(sim(i))) * 24 * st.planets.length) {
      if (m.cost.every((c, k) => c <= p.moon.res[k])) add(660, `${m.name} ${m.n}, luna di ${p.name}`, m.why, visit('Apri la luna', p.moon.id, 2, TID[m.id], 0, `${m.name} ${m.n}|È evidenziato: premi Migliora`), 'Apri la luna');
      else if (free > 0 && !onMoon(i) && !to(p.coord, 3)) { const need = m.cost.map((c, k) => Math.max(0, Math.ceil(c - p.moon.res[k]))), c = need.every((v, k) => v <= rs[k]) && haul(i, need); if (c) add(605, `Risorse sulla luna di ${p.name}`, `Servono per ${m.name} ${m.n}: ${costText(need)}.`, prep('Prepara il trasporto', i, p.coord, 3, 3, c, 'Controlla Trasporto verso la luna|Poi premi Invia tu', { res: need })); }
    }
  });
  // 13. alleanza
  if (st.scan?.al && !st.scan.me.al && !st.noAlly) { const w = alliances(st.scan, st.planets[h].coord, u, 1, 1).find(x => x.pal); if (w) add(260, `Chiedi a ${w.pal} di farti entrare in ${w.name}`, `È tuo amico. Sigla ${w.tag}, posizione ${num(w.rank)}, ${w.members} membri: si entra solo su invito. Il messaggio pronto è in Impero, Alleanza.`, visit("Apri l'Alleanza", st.planets[h].pid, 10, 0), 'Apri l\'Alleanza'); const a = !w && alliances(st.scan, st.planets[h].coord, u, 6).find(x => !x.hard); if (a) add(250, `Chiedi di entrare in ${a.name}`, `Sigla ${a.tag}, ${a.members} membri, ${a.near} vicini a te. Il messaggio pronto è in Impero, Alleanza.`, visit("Apri l'Alleanza", st.planets[h].pid, 10, 0, 0, `Cerca la sigla ${a.tag}|Il messaggio pronto è in Impero, Alleanza`), "Apri l'Alleanza"); }
  // appena premuta, la mossa lascia il posto alla successiva; se dopo 8 minuti serve ancora, torna
  const did = st.did || {}; return oneScale(out.filter(x => !(now - (did[x.t] || 0) < 480000)).sort((a, b) => b.v - a.v));
}
const mineAt = at => st.planets.some(p => p.coord === at);
function actCard() {
  if (!st.auto) return '';
  const all = acts(), a = all.filter(x => !taken(x)), A = all.filter(taken), x = a[0], big = b => b.replace('<button', '<button class="p"'), L = st.loss && Date.now() - st.loss.at < 24 * H ? st.loss : null;
  const item = y => `<div class="row"><div><b>${esc(y.t)}</b><div class="mut">${esc(y.w)}</div>${y.b}</div></div>`, lost = L ? `<section class="card"><b>Su ${esc(L.on)} mancano: ${shipText(L.items)}</b><p>Ho rifatto il piano con quello che hai adesso: difese, ricostruzione, attacchi e detriti da raccogliere.</p></section>` : '';
  if (autoOn()) return `${lost}${a.length ? `<h2>Tocca a te</h2><section class="card next">${item({ ...x, b: big(x.b) })}${a.slice(1, 4).map(item).join('')}</section>` : ''}
  <section class="card pilot"><span class="mut">${resting() ? 'A riposo' : 'Ci pensa l\'automatico'}</span><b class="t">${resting() ? `Riparte alle ${wakeAt()}` : A[0] ? esc(A[0].t) : 'Niente da avviare adesso'}</b><p>${resting() ? does('save') ? 'La protezione della flotta resta attiva.' : 'Fino ad allora non fa niente.' : `${A[0] ? `${esc(A[0].w)} ` : ''}<span class="mut">${nextRound()}</span>`}</p><div class="btns"><button class="p" data-do="pilotnow">Fai un giro adesso</button><button data-do="tab" data-t="auto">Cosa fa</button></div></section>
  ${A.length ? `<details class="card"><summary>In programma per l'automatico: ${A.length}</summary><p class="mut">Non devi fare niente. I pulsanti servono solo se vuoi anticiparlo.</p>${A.slice(0, 6).map(item).join('')}</details>` : ''}`;
  return `${lost}
  ${x ? `<section class="card next"><span class="mut">Fai adesso</span><b class="t">${esc(x.t)}</b><p>${esc(x.w)}</p><div class="btns">${big(x.b)}</div></section>` : '<section class="card next"><b class="t">Tutto fatto</b><p>Niente di utile da avviare adesso. Ti avviso quando si libera una coda o arrivano le risorse.</p></section>'}
  ${a.length > 1 ? `<h2>Subito dopo</h2><section class="card">${a.slice(1, 6).map(item).join('')}${a.length > 6 ? `<p class="mut">E altre ${a.length - 6}: compaiono qui man mano.</p>` : ''}</section>` : ''}`;
}
const lfLabel = x => `${esc(x.name || `Edificio ${x.id % 100}`)} livello ${x.n}`;
const moonsN = () => st.planets.filter(p => p.moon).length;
function sideCard() { // cose con una coda o un luogo a parte, in parallelo al piano
  const p = st.planets[pi], l = [], x = p.lf && lfPlan(p.lf, sim(pi)), m = p.moon && p.moon.l && moonNext({ l: p.moon.l, cls: st.cls }, st.tech, moonsN()), day = msu(production(sim(pi))) * 24;
  if (x?.v === 'go') l.push(`Forme di vita: <b>${lfLabel(x)}</b>, ${costText(x.cost)}.`);
  if (m && msu(m.cost) < day) l.push(`Luna: <b>${m.name} ${m.n}</b>, ${costText(m.cost)}.`);
  return l.length ? `<h2>In parallelo</h2><section class="card"><ul>${l.map(t => `<li>${t}</li>`).join('')}</ul><button data-do="tab" data-t="empire">Dettagli in Impero</button></section>` : '';
}
function moonCard() {
  const own = st.planets.map((p, i) => [p, i]).filter(x => x[0].moon), day = st.planets.reduce((a, _, i) => a + msu(production(sim(i))), 0) * 24, sh = moonShot(st.server || {}, eventOn('moon') ? 40 : 20), h = home();
  return `<h2>Lune</h2>${own.map(([p, i]) => {
    const m = p.moon, x = m.l?.lunarBase !== undefined ? moonNext({ l: m.l, cls: st.cls }, st.tech, own.length) : undefined, r = phalanxRange(m.l?.phalanx || 0, st.cls), c = coord(p.coord);
    const see = r && st.scan && c ? new Set(st.scan.ps.filter(q => q[0] === c[0] && ring(q[1], c[1], st.server || {}) <= r && st.scan.pl[q[3]][7] > 0 && !/[iv]/i.test(st.scan.pl[q[3]][2]) && st.scan.pl[q[3]][0] !== st.scan.me.id).map(q => q[3])).size : 0;
    return `<section class="card"><b class="t">Luna di ${esc(p.name)} <span class="mut">${esc(p.coord)}</span></b>${x === undefined ? '<p>Aprila nel gioco, pagina Strutture, così leggo i suoi edifici.</p>' : x ? `<p>Prossima mossa: <b>${x.name} ${x.n}</b><br><span class="mut">${costText(x.cost)}. ${x.why} Campi ${x.used}/${x.max}.</span></p>${msu(x.cost) > day ? '<p class="mut">Costa più di un giorno di produzione: porta le risorse con i cargo solo quando ti avanzano.</p>' : '<p>Le risorse vanno portate con un Trasporto: la luna non produce nulla.</p>'}` : '<p class="ok">Completa per quello che ti serve adesso.</p>'}
    ${r ? `<p>La falange copre ${r} sistemi per lato${see ? `: puoi osservare ${see} giocatori attivi con navi` : ''}. Leggi l'orario di rientro di una flotta e usa il calcolo del contrattacco in Flotta, Attacco, Calcoli.</p>` : ''}${m.l?.jumpGate > 0 && fleetWorth(m.l) > 0 ? lunas('jumpGate').filter(q => q !== p).map(q => orderBtn(`Salta con la flotta alla luna di ${esc(q.name)}`, 'gate', m.id, [q.moon.id], { t: `Salto della flotta verso la luna di ${q.name}`, from: p.pid, to: q.pid }, 'Parte tutta la flotta, subito e senza carburante. Le risorse restano qui. Poi il portale si ricarica.')).join('') : ''}<p>${onMoon(i) ? 'La flotta è qui: parti sempre da questa luna.' : 'Tieni la flotta su questa luna invece che sul pianeta: la falange non la vede.'}</p></section>`; }).join('')}
  ${moonPlan()}${own.length ? '' : '<section class="card"><p>Non hai ancora una luna. Nasce per caso dai detriti di una battaglia sul tuo pianeta: 1% ogni 100.000, al massimo 20%.</p></section>'}
  <details class="card"><summary>${own.length ? 'Ottenere la prossima luna' : 'Come ottenerla'}</summary><p>Per il 20% servono 2.000.000 di detriti: nel tuo universo circa <b>${num(sh.n)} Caccia leggeri</b> distrutti da un amico più forte che attacca il tuo pianeta.</p><p>Costano ${num(sh.cost)} risorse. Con ${num(sh.recyclers)} Riciclatrici ne recuperi una parte: la perdita vera è circa ${num(sh.lost)} a tentativo, e in media servono 5 tentativi.</p>
  <p>${sh.lost * 1.5 < day * 2 ? '<span class="ok">Adesso puoi permettertelo: vale circa due giorni di produzione o meno.</span>' : `<b>Non ancora:</b> per te sono circa ${dur(sh.lost * 1.5 / day * 24)} di produzione. Prima fai crescere miniere e colonie.`}</p><p class="mut">Leggi prima le regole del tuo universo sugli attacchi concordati.</p></details>`;
}
function lfCard() {
  const explorer = st.cls === 'explorer', col = explorer ? 1 : st.cls === 'general' ? 2 : 0;
  const stat = lfOn() ? `<section class="card"><p>${hasEnvoy() ? `<b>Scoperte:</b> ${num(st.disc?.n || 0)} missioni mandate${st.disc?.count ? `, contatore del gioco ${esc(st.disc.count)}` : ''}.` : `<b>Prima</b> servono gli Inviati intergalattici su ${esc(st.planets[lfScout()].name)}: ci sta lavorando il coach.`}</p><p><b>Specie scoperte:</b> ${(st.races || []).map(r => LFR[r]).join(', ') || 'da leggere'}. <b>Obiettivo:</b> ${LFR[raceFor(home())]}.</p>${st.planets.some((_, i) => lfHold(i)) ? '<p class="mut">Gli altri pianeti aspettano la specie giusta, così gli edifici non si pagano due volte. Al massimo cinque giorni dalla prima missione.</p>' : ''}</section>` : '';
  return `<h2>Forme di vita</h2>${stat}${st.planets.map((p, i) => {
    const x = lfPlan(p.lf, sim(i)), pick = p.slot && LFPICK[p.slot - 1], free = pick ? `<p>Il posto di ricerca ${p.slot} è libero: scegli <b>${(pick[col] || pick[0]).replace(/^./, c => c.toLowerCase())}</b>.</p>` : '', title = `<b class="t">${esc(p.name)}${x.race ? ` <span class="mut">${LFR[x.race]}</span>` : ''}</b>`;
    if (x.v === 'open') return `<section class="card">${title}<p>Apri una volta nel gioco la pagina Forme di vita di questo pianeta: leggo specie e livelli.</p></section>`;
    if (x.v === 'done') return `<section class="card">${title}${free}<p>Niente di conveniente adesso.</p></section>`;
    return `<section class="card">${title}${x.v === 'go' ? `<p>Prossima mossa: <b>${lfLabel(x)}</b><br><span class="mut">${costText(x.cost)}. ${x.why}${x.goal ? ` Serve per ${esc(x.goal)}.` : ''}${x.payback ? ` Si ripaga in ${days(x.payback)}.` : ''}</span></p>` : `<p><b>Per ora aspetta.</b> ${st.planets.length < 4 ? 'Prima arriva a 4 pianeti: i bonus si sommano su tutti.' : `Si ripagherebbe in ${Number.isFinite(x.payback) ? days(x.payback) : 'troppo tempo'}, una miniera in ${days(x.mine)}.`}</p>`}${x.envoy ? '<p>Porta <b>Inviati intergalattici</b> al livello 1, solo su un pianeta: ti permette di scoprire le altre specie.</p>' : ''}${free}</section>`; }).join('')}
  <details class="card"><summary>Quale specie e quali ricerche</summary><p>${st.cls === 'general' ? '<b>Meca</b>, o Umani con un\'economia solida.' : "<b>Rock'tal</b> su tutti i pianeti."} È la scelta delle FAQ del forum per la tua situazione${st.cls === 'none' ? ', valida per il Collezionista e per chi fa meno di 100 spedizioni al giorno' : ''}. Si parte con gli Umani: le altre si scoprono con le missioni dalla Galassia, simbolo del DNA: non usano navi né i posti delle spedizioni, solo un posto flotta. Con Forme di vita in automatico fa tutto il coach, cambio di specie compreso. Gli edifici già fatti restano salvati.</p><p>Ogni pianeta ha 18 posti di ricerca. Quando se ne apre uno scegli ciò che dà:</p><ol>${LFPICK.map(x => `<li>${x[col] || x[0]}</li>`).join('')}</ol><p class="mut">Leggi l'effetto nel gioco prima di confermare. Scegliere una ricerca di un'altra specie costa manufatti, che si trovano con le scoperte.</p></details>`;
}
function allyCard() {
  const sc = st.scan, h = st.planets[home()].coord; if (!sc?.al) return '<h2>Alleanza</h2><section class="card"><p>Cambia pagina una volta nel gioco: leggo l\'elenco delle alleanze.</p></section>';
  const my = sc.al.find(a => a[0] === sc.me.al), A = alliances(sc, h, st.server || {}), W = alliances(sc, h, st.server || {}, 3, 1), help = allies(sc, h, st.server || {}, 5);
  if (sc.me.al) return `<h2>Alleanza</h2><section class="card"><b class="t">${esc(my?.[2] || 'La tua alleanza')} ${my ? `<span class="mut">[${esc(my[1])}]</span>` : ''}</b>${my ? `<p>Posizione ${num(my[4])}, ${num(my[6])} membri, ${num(my[7])} inattivi.${my[7] / my[6] >= .5 ? ' <span style="color:var(--ac)">Metà è inattiva: in caso di attacco non ti aiuterà nessuno. Valuta di cambiare.</span>' : ''}</p>` : ''}
    ${help.length ? `<p>Compagni attivi vicini, da contattare se ti attaccano:</p>${help.map(x => `<div class="row"><div><b>${esc(x.name)}</b> ${x.at}<div class="mut">A ${x.d} sistemi, ${num(x.ships)} navi.</div></div></div>`).join('')}` : '<p>Nessun compagno con navi nella tua galassia: contano poco per la difesa, ma restano utili per scambi e consigli.</p>'}<p>I membri della tua alleanza sono esclusi dai bersagli.</p></section>`;
  const text = `Ciao, cerco un'alleanza attiva. Gioco ogni giorno, sono in ${h}, posizione ${sc.me.rank || 'bassa'}. Sto crescendo con miniere, spedizioni e raid sugli inattivi. Posso collaborare con scambi e difese. Grazie!`;
  return `<h2>Alleanza</h2><section class="card"><p>Non sei in un'alleanza. Entrarci è gratis: scoraggia chi attacca e ti dà difese, scambi e consigli. Un'alleanza forte può però avere nemici che diventano anche i tuoi. Queste accettano richieste e sono le più adatte a te:</p>${A.length ? A.map(a => `<div class="row"><div><b>${esc(a.name)}</b> <span class="mut">[${esc(a.tag)}]</span><div class="mut">Posizione ${num(a.rank)}, ${a.members} membri${a.idle ? `, ${a.idle} inattivi` : ''}. ${a.near ? `${a.near} vicini a te: possono difenderti.` : 'Nessuno vicino a te.'}${a.hard ? ' Sono molto più forti: potrebbero rifiutare.' : ''}</div></div></div>`).join('') : '<p>Nessuna alleanza aperta adatta in questo momento.</p>'}
    ${W.length ? `<p><b>Solo su invito</b>: nel gioco non accettano richieste, quindi scrivi a un membro.</p>${W.map(a => `<div class="row"><div><b>${esc(a.name)}</b> <span class="mut">[${esc(a.tag)}]</span><div class="mut">${a.pal ? `<span class="ok">C'è il tuo amico ${esc(a.pal)}: chiedi a lui.</span> ` : ''}Posizione ${num(a.rank)}, ${a.members} membri. ${a.near ? `${a.near} vicini a te.` : 'Nessuno vicino a te.'} ${a.small ? `Hanno già preso giocatori non molto più grandi di te: almeno ${a.small}.` : ''}</div></div></div>`).join('')}` : ''}
    <p>Nel gioco: Alleanza, Cerca, scrivi la sigla e invia. Testo pronto, tienilo premuto per copiarlo:</p><textarea readonly rows="5" style="width:100%;font:inherit;background:#0f1a28;color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:8px">${esc(text)}</textarea><p class="mut">Non accettare chi ti chiede risorse in cambio dell'ingresso.</p></section>`;
}
const RISK = ['<span class="ok">Probabilmente senza difese</span>', '<span style="color:var(--ac)">Poche difese o navi</span>', '<span style="color:#ff9b9b">Difeso: solo se il rapporto è buono</span>'];
function targetCard() {
  const s = seat(pi), cargo = (s.p.l.smallCargo || 0) + (s.p.l.largeCargo || 0), probe = s.p.l.probe || 0; let start = '';
  if (cargo < 1 || !probe) { // quando partire: dal piano del pianeta principale
    const x = planFor(home(), 40).filter(y => y.id === 'probe' || y.id === 'smallCargo'), t = x.length === 0 ? null : Math.max(...['probe', 'smallCargo'].map(id => x.find(y => y.id === id)).filter(Boolean).map(y => y.start + y.dur));
    start = `<section class="card"><b>Non ancora: ti mancano ${[cargo < 1 && 'i Cargo leggeri', !probe && 'le Sonde spia'].filter(Boolean).join(' e ')}.</b><p>${t === null ? 'Segui il Piano: arrivano con la fase "Primi cargo e sonde".' : `Seguendo il Piano sono pronte ${when(Date.now() + t * H)}.`} Da quel momento puoi fare raid: la protezione principianti non riguarda gli inattivi.</p></section>`;
  }
  if (!st.scan) return start + '<section class="card"><p>Sto leggendo la mappa pubblica dell\'universo. Cambia pagina nel gioco una volta e torna qui.</p></section>';
  const fresh = new Set([...(st.reports || []).filter(r => Date.now() - r.time < 6 * H).map(r => r.at), ...(st.hits || []).filter(x => Date.now() - x.at < 8 * H).map(x => x.to)]);
  const T = targets(s, st.scan, st.server || {}, fresh, 8), bad = dangers(s, st.scan, st.server || {});
  return `${start}<section class="card"><p class="mut">Scelti tra tutti gli inattivi della tua galassia per bottino stimato, distanza e rischio. Non devi cercarli tu.</p>${T.length ? T.map((x, i) => `<div class="row"><div><b>${i + 1}. ${x.at}</b> ${esc(x.name)}<br>${RISK[x.risk]}<div class="mut">Volo ${dur(x.sec / 3600)}. Bottino stimato ${num(Math.round(x.loot.reduce((a, b) => a + b, 0) / 1000) * 1000)}. Posizione ${num(x.rank)}.</div>${prep('Prepara la spiata', pi, x.at, 1, 6, { probe: Math.min(3, probe) }, 'Controlla Spionaggio|Poi premi Invia tu e apri il rapporto nei Messaggi')}</div></div>`).join('') : '<p>Nessun inattivo libero nella tua galassia in questo momento.</p>'}<p class="mut">Il bottino è una stima dai punti. Solo il rapporto di spionaggio dice quanto c'è davvero.</p></section>
  ${bad.length ? `<details class="card"><summary>Vicini che possono attaccarti</summary>${bad.map(x => `<div class="row"><div><b>${esc(x.name)}</b> ${x.at}<div class="mut">A ${x.d} sistemi, posizione ${num(x.rank)}, ${num(x.ships)} navi.</div></div></div>`).join('')}<p>Non lasciare risorse o navi ferme quando sei via: sono loro a cercare bersagli come te.</p></details>` : ''}`;
}
const NEEDTXT = { go: ['Attacca', 'var(--ok)'], no: ['Non attaccare', '#ff9b9b'], spy: ['Spia meglio', 'var(--ac)'], build: ['Ti mancano le navi', 'var(--ac)'] };
function battleRows(x) {
  return `<div class="row"><div>Vittoria</div><div>${Math.round(x.win * 100)}%</div></div><div class="row"><div>Bottino medio</div><div>${costText(x.take) || 'zero'}</div></div><div class="row"><div>Navi perse</div><div>${shipText(x.lostA) || 'nessuna'}</div></div>
  ${x.recyclers ? `<div class="row"><div>Detriti</div><div>${num(x.debris.reduce((a, b) => a + b, 0))}: ${num(x.recyclers)} Riciclatrici</div></div>` : ''}<div class="row"><div>Volo, sola andata</div><div>${dur(x.sec / 3600)}, ${num(x.fuel)} deuterio</div></div>`;
}
function reportCard(r, open) {
  const v = verdict(r), [t, c] = NEEDTXT[v.v], foe = known({ ...r.fleet, ...r.def }), s = seat(pi), own = Object.keys(DRIVE).filter(id => id !== 'probe' && s.p.l[id] > 0);
  return `<details class="card" ${open ? 'open' : ''}><summary><span style="color:${c}">${t}</span>&nbsp;${esc(r.at)}${r.moon ? ' luna' : ''} ${esc(r.name)}${r.idle ? ' (inattivo)' : ''}</summary><p>${v.t}</p>${hitsOn(r.at) ? `<p style="color:var(--ac)">Già attaccato ${hitsOn(r.at)} volte in 24 ore${st.server?.bashlimit ? `, limite ${st.server.bashlimit}` : ''}.${st.server?.bashlimit && hitsOn(r.at) >= st.server.bashlimit ? ' <b>Fermati: oltre il limite rischi una sospensione.</b>' : ''}</p>` : ''}${v.warn.map(w => `<p style="color:var(--ac)">${w}</p>`).join('')}
  ${v.v === 'go' ? `<p>Manda da ${esc(s.p.name)}:</p><b class="t" style="font-size:19px">${shipText(v.fleet)}</b>${battleRows(v)}${v.short ? `<p style="color:var(--ac)">Cargo insufficienti: lasci lì ${num(v.short)} risorse. Puoi mandare una seconda ondata.</p>` : ''}
  ${prep('Prepara la spiata', pi, r.at, r.moon ? 3 : 1, 6, { probe: Math.min(5, s.p.l.probe || 0) }, 'Controlla Spionaggio|Poi premi Invia tu e apri il nuovo rapporto')}${prep("Prepara l'attacco", pi, r.at, r.moon ? 3 : 1, 1, v.fleet, 'Controlla Attacco, navi e velocità 100%|Se il rapporto è fresco, premi Invia tu')}${v.recyclers ? prep('Prepara le Riciclatrici', pi, r.at, 2, 8, { recycler: v.recyclers }, "Devono arrivare subito dopo l'attacco|Regola la velocità, poi premi Invia tu") : ''}
  <ol><li>Spia di nuovo subito prima di partire: flotta e difese devono essere uguali.</li><li>Missione Attacco, velocità 100%, queste navi.</li><li>Se è attivo, rispia un minuto prima dell'arrivo. Se è cambiato qualcosa, richiama.</li>${v.recyclers ? '<li>Riciclatrici in arrivo pochi secondi dopo l\'attacco, prima che i detriti li prenda un altro.</li>' : ''}<li>Il bottino è la metà o più di quello che c'è: se ne resta tanto, ripeti entro il limite di attacchi.</li></ol>` : ''}
  ${v.v === 'no' && v.take ? battleRows(v) : ''}${v.need?.length ? `<p>Ti servirebbero, in alternativa:</p><ul>${v.need.map(n => `<li>${num(n.n)} ${unitName(n.id)}${missing(s, I[n.id].p).length ? ' <span class="mut">(non ancora sbloccato)</span>' : ''}</li>`).join('')}</ul><p class="mut">${total(foe) ? 'Quantità da aggiungere alle navi che hai già. Costruirle solo per questo bersaglio conviene di rado.' : 'Basta una delle due.'}</p>` : ''}
  ${v.v === 'no' ? (x => !x ? '' : `<p><b>Con i missili diventa conveniente:</b> ${num(x.n)} missili interplanetari, prima ${unitName(x.prio)}. Costano ${num(x.cost)}, guadagno netto circa ${num(x.net)}.</p>${x.have >= x.n ? orderBtn(`Lancia ${num(x.n)} missili`, 'ipm', st.planets[x.i].pid, missileArgs(r, x), { t: `${x.n} missili su ${r.at}`, rid: r.id, pid: st.planets[x.i].pid, n: x.n }, 'I missili non tornano indietro. Poi rispia prima di attaccare.') : `<p class="mut">Ne hai ${num(x.have)} su ${esc(st.planets[x.i].name)}: ne mancano ${num(x.n - x.have)}.</p>${visit('Costruiscili nella pagina Difese del gioco', st.planets[x.i].pid, 5, 503, x.n - x.have, 'Missili interplanetari: quantità già scritta|Controlla e premi Costruisci')}`}`)(volleyAt(r)) : ''}${!r.idle && scanner(r.at) ? orderBtn('Guarda con la falange', 'look', scanner(r.at).moon.id, coord(r.at), { t: `Falange su ${r.at}`, at: r.at }, 'Costa 5.000 deuterio della luna.') : ''}
  ${!r.idle && habitText(r.at) ? `<p><b>I suoi orari:</b> ${habitText(r.at)}</p>` : ''}<p class="mut">Risorse: ${costText(r.res) || 'zero'}. Bottino ${r.pct}%${r.hon ? ', bersaglio onorevole (po)' : ''}.<br>${total(foe) ? `Ha: ${shipText(foe)}` : 'Nessuna flotta né difesa vista.'}<br>Rapporto di ${when(r.time)}.</p>
  ${own.length ? `<p><b>Prova una tua combinazione</b></p>${own.map(id => `<label class="row" style="margin:0"><div>${unitName(id)} <span class="mut">ne hai ${num(s.p.l[id])}</span></div><input inputmode="numeric" data-sim="${id}" value="${custom[r.id]?.fleet[id] ?? v.fleet?.[id] ?? 0}"></label>`).join('')}<button data-do="simula" data-id="${esc(r.id)}">Simula la battaglia</button>${v.fleet || custom[r.id] ? ` <button data-do="filmrep" data-id="${esc(r.id)}">Guarda in 3D</button>` : ''}${custom[r.id] ? battleRows(custom[r.id]) + prep('Prepara questa flotta', pi, r.at, r.moon ? 3 : 1, 1, custom[r.id].fleet, 'Controlla Attacco e le navi|Se il risultato ti convince, premi Invia tu') : ''}` : ''}</details>`;
}

function alertCard() {
  let e = null; try { e = JSON.parse(native?.event() || 'null'); } catch (x) { return ''; }
  if (!e || Date.now() - e.at > 6 * H) return '';
  return `<section class="card" style="border:2px solid ${e.attack ? '#ff7b7b' : 'var(--line)'}"><b>${esc(e.title)}</b><p>${esc(e.text)}</p><p class="mut">Notifica di OGame, ${when(e.at)}</p>${e.attack ? '<ul><li>Guarda in Eventi da dove arriva e a che ora.</li><li>Fai partire flotta e risorse prima dell\'impatto: Schieramento verso un altro tuo pianeta, o un trasporto lungo.</li><li>Spendi quello che resta in costruzioni o difese.</li><li>Se a terra resta poco, lascialo arrivare: non perdi quasi nulla.</li></ul>' : ''}</section>`;
}
const GUIDE = [
  ['Flotte, imboscate e luna', ['Una flotta madre unita, difese e cargo su ogni colonia: divisa perde ogni scontro, e i rientri da difendere si moltiplicano.', 'Il valore della flotta cresce con la produzione: poche ore con due pianeti, circa tre giorni con nove.', 'Imboscata: la flotta esce, si richiama a metà del tempo che manca e atterra 1-5 secondi prima dell\'attacco. Chi attacca non fa in tempo a richiamare e lascia i detriti a te. Solo se vedi tutta la sua flotta e la simulazione vince.', 'Chi torna da un attacco si vede dalla falange e l\'orario non si cambia. Uno Schieramento richiamato, secondo le guide, no.', 'Luna: sul pianeta della flotta, meglio se da lì la falange copre gli altri tuoi pianeti. Un attacco respinto in casa può regalartela.', 'In gruppo si arriva tutti nello stesso istante. Chi si unisce non deve rallentare gli altri.', 'Dopo ogni battaglia confronta previsione e risultato: se il bersaglio era cambiato la colpa è della spiata vecchia, se le perdite sono di più va corretto il calcolo.']],
  ['Spiato o attaccato con la flotta fuori', ['Una spiata non basta per richiamare un attacco: si perde il bottino e si paga il carburante. Si spendono le risorse a terra e si guarda spesso fino al rientro.', 'Impatto pochi secondi dopo il tuo rientro: cerca la flotta. Impatto in un altro momento: approfitta delle risorse.', 'All\'andata si può richiamare e cambiare l\'ora del rientro. Al ritorno no: restano difese, alleati o un\'altra tua flotta che atterra pochi secondi prima.', 'Un rinforzo si manda solo se la simulazione vince e i detriti, più la flotta salvata, valgono più di perdite e carburante. Per poche risorse a terra non si muove niente.', 'Le Riciclatrici non restano mai a terra: partono prima dell\'impatto e arrivano sui detriti 2 secondi dopo. Il gioco lo permette solo se lì c\'è già stato un campo detriti, dopo il lunedì all\'una.', 'Se hai già detriti da raccogliere vicino, tutta la flotta può salvarsi andando a prenderli: un volo solo, due risultati.']],
  ['Scalare la classifica', ['Ogni 1.000 risorse spese in edifici, ricerche, navi o difese valgono 1 punto. Le risorse ferme in deposito valgono zero.', 'Quindi conta quanto produci e quanto poco perdi: code sempre piene, mai depositi pieni.', 'Le navi distrutte tolgono punti. Una flotta persa di notte costa settimane di miniere.', 'All\'inizio rendono di più miniere, nuovi pianeti e spedizioni; la flotta cresce quando costa poche ore di produzione. Il Piano segue questa regola.', 'La Tecnologia dei plasma aumenta la produzione di tutti i pianeti insieme: più pianeti hai, più rende.', 'I punti alti attirano attaccanti: a ogni salto di classifica controlla fleetsave e difese.']],
  ['Economia', ['Energia mai negativa: rallenta tutte le miniere insieme.', 'Metallo un paio di livelli sopra il cristallo; il deuterio cresce quando servono ricerche e voli.', 'Pianeti freddi, posizioni 13-15: più deuterio. Pianeti caldi, posizioni 1-3: più energia dai satelliti. Posizione 8: di solito i più grandi.', 'I satelliti costano poco ma si perdono negli attacchi: se li usi, proteggili con qualche difesa.', 'Robot fino a 10, poi Naniti: ogni livello dimezza i tempi.', 'Crawler: aumentano le miniere, ma rendono solo a livelli alti e soprattutto per il Collezionista. Il massimo utile è 8 volte la somma dei livelli delle tre miniere.', 'Specializza le colonie poco: un impero equilibrato soffre meno se perde un pianeta.']],
  ['Pianeti e colonie', ['Impero, Pianeti ti dice dove fondare il prossimo pianeta e quali tenere o abbandonare. ','Astrofisica dà una colonia ai livelli 1, 3, 5, 7 e così via.', 'Tieni i pianeti grandi e abbandona quelli piccoli finché sono vuoti: i campi non bastano mai.', 'Le posizioni estreme chiedono più Astrofisica: livello 4 per la 3 e la 13, 6 per la 2 e la 14, 8 per la 1 e la 15.', 'Spostare il pianeta madre costa circa 240.000 Materia Oscura e la posizione cambia i punti solo dell\'1-2%: non conviene. Ha senso solo per allontanarsi da un vicino che ti attacca sempre.', 'Non mettere tutte le colonie nello stesso sistema: un solo nemico vicino le tiene tutte sotto tiro.', 'Due pianeti lontani tra loro servono per il fleetsave: più distanza, voli più lunghi.', 'Se attacchi molto, sparpaglia le colonie per avere più bersagli vicini. Se fai il minatore, tienile vicine e in zone tranquille.']],
  ['Classe e forme di vita', ['<b>Esploratore</b>: più spedizioni e ritrovamenti migliori, ricerca più veloce. La guida del forum ufficiale lo consiglia per partire in fretta, se giochi spesso.', '<b>Collezionista</b>: +25% miniere, cargo più veloci e capienti. Il migliore se entri poche volte al giorno.', '<b>Generale</b>: navi da guerra più veloci, metà carburante e livelli di combattimento in più. Per chi attacca ogni giorno.', '<b>Forme di vita</b>: la popolazione serve solo a sbloccare ricerche speciali. Si potenziano su ogni pianeta, ma i bonus si sommano e valgono per tutto l\'impero.', 'Non sono una priorità all\'inizio: prima miniere, colonie e spedizioni. Il Collezionista le inizia con un\'economia solida, l\'Esploratore quando fa già spedizioni.', 'Si parte con gli Umani. Inviati intergalattici al livello 1, su un solo pianeta, permette di cercare le altre specie dalla Galassia: livelli più alti non servono.', 'Le FAQ del forum consigliano una sola specie su tutti i pianeti: Rock\'tal per il Collezionista e per chi fa meno di 100 spedizioni al giorno.']],
  ['Proteggersi di notte: fleetsave', ['Una flotta ferma mentre dormi è il bersaglio numero uno: i detriti valgono più delle risorse.', '<b>Schieramento tra due tuoi pianeti</b>, lento, con tutte le risorse a bordo: è il metodo migliore senza luna: richiamato, sparisce dalla falange. Se il volo dura meno della notte, richiamalo poco prima dell\'arrivo.', '<b>Da luna a luna</b>: il più sicuro, la falange non vede le lune.', '<b>Da luna a campo di detriti</b> con una Riciclatrice: molto sicuro. Un nemico attento può però osservare il campo.', '<b>Da pianeta a detriti, trasporto o attacco</b>: la falange nemica vede l\'ora esatta del rientro. Solo all\'inizio.', 'Una spedizione può rientrare in anticipo o in ritardo, o perdere navi: non è un fleetsave.', 'Rientro sempre quando sei già collegato. Orari diversi ogni giorno: chi ti studia cerca un\'abitudine.', 'Lascia via anche i cargo vuoti e le Riciclatrici: anche loro diventano detriti.', 'Ricontrolla missione, coordinate e velocità prima di confermare: gli errori di battitura fanno perdere flotte.']],
  ['Attacco in arrivo', ['Non serve vincere: serve che non valga la pena. Svuota il pianeta e l\'attaccante brucia deuterio per niente.', 'Fai partire la flotta almeno due minuti prima, con le risorse, in Schieramento.', 'Richiamo: torna in un tempo uguale a quello già volato. Calcola l\'ora in Flotta, Attacco, Calcoli e rientra dopo l\'impatto.', 'Attenzione alla seconda ondata: guarda se ci sono altri attacchi pochi secondi o minuti dopo.', 'Fuga automatica: il gioco può far ritirare la flotta se il nemico è molto più forte (5 a 1) e hai deuterio sul pianeta. È una rete di sicurezza, non un piano.', 'Trappola (ninja): se tu o un alleato avete più forza, una difesa ACS che arriva pochi secondi prima dell\'impatto distrugge l\'attaccante. Lui può accorgersene spiando all\'ultimo.', 'Dopo una sconfitta le difese si ricostruiscono da sole in buona parte, circa il 70%. Le navi no.', 'Modalità vacanza se manchi per giorni: nessuno può attaccarti, ma la produzione si ferma e c\'è una durata minima.']],
  ['Spiato, attaccato, riattaccato', ['Chi fa sul serio non si ferma al primo colpo: ti spia, attacca, controlla quando rientri e colpisce di nuovo.', 'Con la <b>falange</b> vede arrivi e rientri di trasporti e attacchi al secondo: per questo non usarli per salvarti.', 'Secondo le guide dei giocatori la falange <b>non vede uno Schieramento richiamato</b>. È il motivo per cui il coach lo propone sempre per primo.', 'Però può indovinare: se trova il pianeta vuoto, lo rispia ogni pochi minuti. Quindi non rientrare a un orario prevedibile.', 'La scelta più sicura è non tornare: lascia la flotta arrivare sull\'altro pianeta, collegati prima e da lì falla ripartire.', 'Se rientri, riparti subito verso un\'altra destinazione. Una flotta ferma anche solo cinque minuti può essere colpita da un vicino.', 'Se vedi più attacchi, l\'ora di richiamo si calcola sull\'ultimo, non sul primo.', 'La falange funziona solo da una luna e a distanza limitata: chi è lontano da te non può usarla.', 'Una tua luna risolve quasi tutto: i voli da luna a luna non si vedono.']],
  ['Difese: quante e quali', ['Regola: chi attacca deve perdere più di quello che ruba. Flotta, Difesa calcola quanto ti serve.', 'Tante difese economiche davanti (Lanciamissili, Laser leggeri) assorbono i colpi, poche pesanti (Gauss, Plasma) fanno danno.', 'Le cupole costano poco e fermano i caccia leggeri, che non le scalfiscono.', 'Troppa difesa rallenta la crescita: le risorse spese lì non producono.', 'Missili anti-balistici: uno ferma un missile interplanetario. Tienine qualcuno quando le difese diventano importanti.']],
  ['Raid sugli inattivi', ['Sono i giocatori con (i) e (I): non reagiscono. È la crescita più rapida a inizio partita.', 'Spia tutti quelli entro qualche decina di sistemi, apri i rapporti, e il coach li ordina per guadagno.', 'Anche senza flotta possono avere difese: mai attaccare se il rapporto non le mostra.', 'Ogni attacco porta via solo una parte delle risorse: conviene tornare il giorno dopo.', 'Meglio tanti bersagli vicini che uno ricco ma lontano: conta il guadagno all\'ora.', 'Rispetta il limite di attacchi del tuo universo sullo stesso pianeta: superarlo può costare una sospensione.', 'Fai rientrare i cargo quando sei collegato e spendi subito il bottino.']],
  ['I simboli accanto ai nomi in Galassia', ['<b>(po)</b> bersaglio onorevole: bottino al 75% invece del 50%, punti onore, e la sua flotta non può ritirarsi. Il coach lo preferisce agli altri attivi.', '<b>(i)</b> inattivo da 7 giorni, <b>(I)</b> da 28: i bersagli migliori per i raid.', '<b>(d)</b> debole: il gioco lo protegge da te. <b>(f)</b> forte: non può attaccarti, ma se lo attacchi o lo spii diventi fuorilegge. Il coach non li tocca.', '<b>(o)</b> fuorilegge: ha perso la protezione per 7 giorni. <b>(v)</b> vacanza: intoccabile.', 'Il coach li legge ogni volta che apre la Galassia, quindi sono più freschi della classifica pubblica.']],
  ['Raid su giocatori attivi', ['Guarda la stellina o i minuti accanto al pianeta: indicano attività nell\'ultima ora. Spia più volte in orari diversi per capire quando dorme.', 'Le sonde lasciano traccia: lui sa che lo hai spiato. Attacca subito o molto più tardi.', 'Controlla se può avere alleati vicini che lo difendono.', 'Il guadagno vero è la flotta ferma: servono Riciclatrici che arrivino pochi secondi dopo la battaglia.', 'Rispia uno o due minuti prima dell\'impatto. Se flotta o difese sono cambiate, richiama.', 'Bersagli molto più deboli di te fanno perdere onore; quelli alla pari lo fanno guadagnare e danno più bottino.', 'Metti in conto la vendetta: fleetsave la notte dopo un attacco, sempre.']],
  ['Composizione della flotta', ['Caccia leggeri come scudo: assorbono i colpi al posto delle navi costose.', 'Incrociatore contro caccia leggeri e Lanciamissili. Incrociatore da battaglia contro navi da battaglia, incrociatori e cargo.', 'Bombardiere contro le difese. Corazzata contro incrociatori da battaglia e laser leggeri. Reaper contro navi pesanti.', 'Nave da battaglia: la base solida, poche debolezze.', 'Armi, scudi e corazze pari livello: ogni livello dà il 10% a tutta la flotta e a tutte le difese.', 'La flotta vola alla velocità della nave più lenta: manda le Riciclatrici a parte.', 'Usa il simulatore in Flotta, Attacco, Rapporti: prova combinazioni diverse prima di inviare.']],
  ['Spedizioni', ['Portano risorse, navi, oggetti e Materia Oscura: farne sempre il massimo possibile.', 'Il numero è la radice quadrata di Astrofisica, arrotondata in basso: una in più ai livelli 1, 4, 9, 16. L\'Esploratore ne ha due in più.', 'Dalla versione 13.1 del gioco anche Collezionista e Generale moltiplicano i ritrovamenti per la velocità dell\'economia: in un universo ×10 rendono dieci volte tanto.', 'Una Sonda spia sempre. Un Pathfinder raddoppia tutto: se manca, manda un Incrociatore o una nave più grande, così puoi trovarlo.', 'Il ritrovamento massimo dipende dai punti del primo in classifica. Oltre quel valore altre navi sono sprecate.', 'Se trovi più di quanto entra nella stiva, il resto si perde.', 'Pirati e alieni possono distruggere navi, e in casi rari un buco nero prende tutto: non mandare mai l\'intera flotta.', 'Molte spedizioni nello stesso sistema rendono meno: alterna.']],
  ['Luna, falange e portale', ['Una battaglia crea una luna con l\'1% di probabilità ogni 100.000 di detriti, massimo 20%.', 'Con un amico si può creare di proposito: controlla prima le regole del tuo universo.', 'Prima costruzione: Base lunare, che dà i campi. Poi falange o portale.', 'Falange: mostra le flotte dei pianeti vicini. Raggio in sistemi: livello al quadrato meno uno. Ogni scansione consuma deuterio.', 'Non vede le flotte ferme sulle lune né i voli da luna a luna.', 'Falange per attaccare: leggi il rientro di una flotta e arriva pochi secondi dopo. È la tecnica più redditizia contro chi salva male.', 'Portale: sposta la flotta tra due tue lune all\'istante, poi va in ricarica. Portare la flotta su un\'altra luna confonde chi ti osserva.', 'Una luna può essere distrutta dalle Morti Nere: non considerarla invincibile.']],
  ['Missili interplanetari', ['Distruggono solo difese. Servono a ridurre un bersaglio difeso prima dell\'attacco.', 'Raggio in sistemi: 5 volte il Propulsore a impulso, meno uno.', 'Prima guarda nel rapporto quanti missili anti-balistici ha: ognuno ne ferma uno.', 'Non si possono richiamare. Attacca subito dopo, prima che ricostruisca.']],
  ['Commerci e alleanza', ['Cambi consentiti di solito tra 3:2:1 e 2:1:1 (metallo, cristallo, deuterio).', 'Regalare risorse a chi ha più punti è vietato: nei commerci il più debole invia per primo.', 'Un\'alleanza attiva vale più di molte difese: aiuto negli attacchi, avvisi, commerci.', 'Vendere deuterio ai giocatori d\'attacco vicini è un modo classico per farseli amici.', 'Il Mercante cambia sempre, ma a condizioni peggiori: usalo nelle promozioni.']],
  ['Errori che costano caro', ['Lasciare la flotta ferma "solo per un\'ora".', 'Attaccare con un rapporto vecchio o incompleto.', 'Accumulare per una costruzione enorme invece di spendere ogni giorno.', 'Rispondere con rabbia a un attacco: prima simula, poi decidi.', 'Usare Materia Oscura per dimezzare i tempi: tienila per scelte che durano.']],
];
const pg = n => `<hr class="pg" data-p="${n}">`;
// La prima schermata: tutto in un colpo d'occhio, ogni riquadro porta alla pagina con i dettagli.
function nowCard() {
  const now = Date.now(), me = st.scan?.me, day = climb(8), foe = threats().filter(assault), mine1 = yours(), ev = (st.events || []).filter(x => !x.foe && x.at > now).sort((a, b) => a.at - b.at), post = (st.inbox || []).filter(x => now - x.at < 24 * H), keep = haven(), gifts = (st.directives || 0) + (st.prize ? 1 : 0), used = Math.max(0, slotsMax - slotsFree);
  const tile = (t, p, name, big, small, c = '') => `<button class="tile ${c}" data-do="tab" data-t="${t}" data-p="${p}"><span>${name}</span><b>${big}</b><i>${small}</i></button>`;
  return `<div class="tiles">${tile('war', 'Allarmi', 'Attacchi', foe.length ? `${foe.length} in arrivo` : st.alert ? 'Da controllare' : 'Nessuno', foe[0] ? `${esc(spot(foe[0].to))} tra ${down(foe[0].at)}` : 'all\'ultima lettura', foe.length || st.alert ? 'red' : 'green')}
    ${tile('empire', 'Classifica', 'Posizione', me?.rank ? num(me.rank) : '–', me?.rank ? `${brief(me.pts)} punti${day > 0 ? `, +${brief(day)}/giorno` : ''}` : 'da leggere')}
    ${tile('diary', 'In diretta', 'Posti flotta', slotsMax ? `${used} su ${slotsMax}` : '–', !slotsMax ? 'da leggere' : keep && slotsFree < keep ? 'protezione senza posto' : `${slotsFree} liberi`, keep && slotsFree < keep ? 'gold' : '')}
    ${tile('diary', 'In diretta', 'Prossimo volo', ev[0] ? down(ev[0].at) : '–', ev[0] ? `${(FLIGHT[ev[0].m] || 'Volo').toLowerCase()}${ev[0].back ? ', rientro' : ''}` : 'nessuno in viaggio')}
    ${tile('diary', 'Messaggi', 'Messaggi', post.length || 'Nessuno', post[0] ? `da ${esc(post[0].who || 'chat')}` : 'nelle ultime 24 ore', post.length ? 'gold' : '')}
    ${tile('free', 'Eventi', 'Gratis', gifts || 'Oggi', gifts ? 'da ritirare' : 'eventi e stagione', gifts ? 'gold' : '')}</div>
  ${mine1.length ? `<h2>Tocca a te</h2><section class="card">${mine1.slice(0, 3).map(x => `<div class="row"><div>${esc(x.t)}</div></div>`).join('')}<button data-do="tab" data-t="plan" data-p="Mosse">${mine1.length > 3 ? `Vedi tutte e ${mine1.length}` : 'Apri le mosse'}</button></section>` : ''}
  <h2>Pianeti</h2>${st.planets.map((p, i) => { const J = st.jobs.filter(j => j.pi === i && j.q !== 'r' && j.end > now).sort((a, b) => a.end - b.end); return `<button class="world" data-do="see1" data-i="${i}"><b>${esc(p.name)}</b><em>${J[0] ? `${label(J[0])}, ${down(J[0].end)}` : 'Niente in costruzione'}</em><div>${[0, 1, 2].map(k => { const w = Math.min(100, p.res[k] / capacity(p.l[STORES[k]]) * 100); return `<span><i style="--w:${w.toFixed(0)}%;--c:${w > 95 ? 'var(--bad)' : ['#9fb4c9', '#6fc3ff', '#5fe0c0'][k]}"></i>${'MCD'[k]} ${brief(p.res[k])}</span>`; }).join('')}</div></button>`; }).join('')}
  ${st.jobs.filter(j => j.q === 'r' && j.end > now).map(j => `<p class="mut">Ricerca: <b>${label(j)}</b>, ${down(j.end)}</p>`).join('')}`;
}
const V = {
  auto() {
    if (!native?.pilot) return '<h1>Autopilota</h1><section class="card"><p>Installa il pacchetto <b>3.9</b> per far lavorare il coach da solo.</p></section>';
    const L = st.pilotLog || [], c = k => st.pilot?.[k] || { m: 0 }, g = typeof st.goal === 'object' ? 'quello che hai scelto tu' : st.goal === 'eco' ? 'solo economia' : 'scalare la classifica';
    const HOW = () => `<details class="card"><summary>Come attacca e come si protegge</summary><ul><li><b>Prima di partire:</b> spia e simula la battaglia. Un giocatore attivo lo spia due volte, ad almeno 17 minuti: se risulta collegato, ha speso le risorse o ha aggiunto difese, lascia perdere.</li><li><b>Gli orari:</b> guarda la Galassia e i rapporti per capire quando ogni giocatore attivo è collegato. Chi è sveglio lo lascia stare e ci torna nelle ore in cui di solito è offline.</li><li><b>Contrattacco:</b> chi ti attacca lascia il suo pianeta senza quella flotta. Il coach lo spia, simula contro quello che è rimasto e parte solo se arriva almeno un minuto prima del rientro. Se richiama la flotta, torna indietro anche la tua.</li><li><b>Chi insiste:</b> dopo due attacchi con una flotta vera in una settimana lo spia ogni tre ore e lo colpisce appena la simulazione dice che si vince senza perdere troppe navi.</li><li><b>In volo:</b> rispia ${LEGS().length > 1 ? `due volte, 2 minuti e mezzo e circa ${LAST()} secondi` : 'circa 4 minuti'} prima dell'impatto (gli inattivi vicini una volta sola). È obbligatorio: se contro chi può difendersi l'ultima spiata non riesce, la flotta torna indietro.${LEGS().length > 1 ? ' I secondi li calcola su quanto è veloce il tuo telefono: meno di così non resterebbe il tempo di richiamare.' : ''}</li><li><b>Se qualcosa è cambiato o si è appena collegato:</b> richiama la flotta. Il carburante è perso, le navi no.</li><li><b>A casa:</b> se un attacco arriverebbe subito dopo il rientro della flotta, la richiama prima. Se la flotta fa in tempo a rientrare, la fa ripartire.</li><li><b>Se ti spiano:</b> per 20 minuti guarda ogni 2 minuti se parte un attacco.</li><li><b>Posti flotta:</b> ne tiene liberi per i ricontrolli e per il salvataggio.</li></ul><p class="mut">Restano scoperti ${LEGS().length > 1 ? `circa gli ultimi ${LAST()} secondi` : 'alcuni minuti'}: navi che arrivano sul bersaglio dopo il ricontrollo non si possono vedere.</p></details>`, MERC = () => `${canRaid() ? `<section class="card"><b>Mercante</b><p class="mut">${st.mer ? `Ultima visita ${when(st.mer.at)}. ${st.mer.no ? esc(st.mer.no) : st.merDay === new Date().toDateString() ? 'Contenitore di oggi già preso.' : st.mer.dear ? `Il contenitore costa ${num(st.mer.price)}: più di un'ora di produzione, aspetto.` : 'Niente da comprare.'}` : 'Mai visitato.'}</p>${st.mer?.poor ? `<p>Asta interessante, ma le risorse libere non bastano per l'offerta minima di ${num(st.mer.poor)}: le altre servono alle costruzioni.</p>` : ''}${st.mer?.bid ? `<p>Asta in corso: tua offerta ${num(st.mer.bid)}, tetto ${num(st.mer.top)}.</p>` : st.mer?.last ? `<p class="mut">Ultima asta giocata, ${when(st.mer.last.at)}: ${st.mer.last.won ? 'vinta' : 'persa'} con ${num(st.mer.last.bid)}.</p>` : ''}<p class="mut">Aste nelle ultime 24 ore: ${num(paidBids())} spesi su ${num(bidDay())}. Si usano solo le risorse che non servono ai lavori delle prossime quattro ore.</p>${orderBtn('Visita il Mercante adesso', 'mer', st.planets[home()]?.pid, [], { t: 'Mercante' })}</section>` : ''}`;
    return `
${pg('Stato')}${Object.keys(JOBS).every(k => c(k).m) ? '' : '<button data-do="pilotall">Metti tutto in automatico</button>'}
    <section class="card"><p id="pstate">${pilotNow()}</p>${pilotInfo()?.battery === false ? '<p><b>Android può bloccare l\'autopilota per risparmiare batteria.</b></p><button data-do="battery">Permetti di lavorare sempre</button>' : ''}
    <div class="btns">${autoOn() ? '<button class="p" data-do="pilotnow">Fai un giro adesso</button>' : ''}${Object.keys(JOBS).some(k => c(k).m) ? `<button data-do="pilotpause">${st.pilotPause ? 'Riprendi' : 'Metti in pausa'}</button>` : ''}</div></section>${auditCard()}
    ${waitCard()}
    ${st.ops?.length ? `<h2>Attacchi in volo</h2><section class="card">${st.ops.map(o => { const w = legsOf(o), t = w[0] && !o.s[w[0].j] && probeTime(o, w[0].lead); return `<div class="row"><div><b>${esc(o.to)}</b><div class="mut">${o.back ? `Da richiamare: ${esc(o.back)}` : o.wave ? 'Ondata successiva: torna indietro se torna la prima' : o.r?.some(x => x) && !w.length ? 'Ricontrollato' : w.some(x => o.s[x.j] > 0) ? 'Aspetto il rapporto di controllo' : t && t.last > Date.now() ? `Ricontrollo alle ${clock(t.from)}` : 'Senza ricontrollo'}</div></div><div>${clock(o.hit)}</div></div>`; }).join('')}</section>` : ''}
    ${L.length ? `<h2>Cosa ha fatto</h2><section class="card">${L.slice(0, 15).map(x => `<div class="row"><div>${esc(x.t)}</div><div class="mut">${when(x.at)}</div></div>`).join('')}</section>` : ''}
    ${GROUPS.map(([g, ks]) => `${pg(g)}${g === 'Protezione' ? '<p class="mut">Quello che lasci in Manuale lo fai tu: il coach ti dice cosa e quando.</p>' : ''}<section class="card">${ks.map(k => [k, JOBS[k]]).map(([k, [t, d]]) => `<div class="auto"><label class="job"><b>${t}</b><select data-ch="pilot" data-k="${k}" ${RAID[k] && !canRaid() ? 'disabled' : ''}>${['Manuale', 'Sempre', 'A orari'].map((x, m) => `<option value="${m}" ${c(k).m === m ? 'selected' : ''}>${x}</option>`).join('')}</select><span>${d}${RAID[k] && !canRaid() ? ' <b>Serve il pacchetto 3.10.</b>' : ''}</span></label>
      ${c(k).m === 2 ? `<div class="two"><label>Dalle${pickTime(`data-ch="pilottime" data-k="${k}" data-e="a"`, c(k).a || '23:00')}</label><label>Alle${pickTime(`data-ch="pilottime" data-k="${k}" data-e="z"`, c(k).z || '07:30')}</label></div><p class="mut">${bandText({ a: c(k).a || '23:00', z: c(k).z || '07:30' })}</p>` : ''}${k === 'save' && c(k).m ? `<label>Ricerca di attacchi<select data-ch="fast"><option value="">Ogni 5 minuti, ogni 2 dopo una spiata</option><option value="1" ${st.fast ? 'selected' : ''}>Sempre ogni 2 minuti: più sicura, più batteria e più accessi</option></select></label>` : ''}${k === 'pvp' && canRaid() ? `<label>Chi attaccare<select data-ch="prey" data-k="ally">${[['none', 'Solo chi non ha un\'alleanza'], ['small', 'Anche alleanze fino a 5 membri'], ['any', 'Tutti, tranne i miei alleati']].map(([v, t]) => `<option value="${v}" ${(st.prey?.ally || 'none') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Quanto deboli<select data-ch="prey" data-k="str">${[[.25, 'Molto: fino a un quarto della mia forza militare'], [.5, 'Fino a metà della mia, alla pari se è onorevole (po)'], [1, 'Fino alla mia']].map(([v, t]) => `<option value="${v}" ${(st.prey?.str || .5) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}</div>`).join('')}</section>${g === 'Attacchi' ? HOW() : g === 'Premi e scambi' ? MERC() : ''}`).join('')}
    ${pg('Orari')}
    <section class="card"><label><b style="color:var(--fg,#e8eef6)">Fermo di notte</b><br>Vale per tutte le attività accese, senza impostare gli orari una per una.<select data-ch="rest"><option value="">No, seguo le scelte qui sotto</option><option value="1" ${st.rest ? 'selected' : ''}>Sì, si ferma ogni notte</option></select></label>
    ${st.rest ? `<div class="two"><label>Fermo dalle${pickTime('data-ch="resttime" data-e="a"', st.rest.a)}</label><label>Riparte alle${pickTime('data-ch="resttime" data-e="z"', st.rest.z)}</label></div><p>Fermo dalle ${spoken(st.rest.a)} alle ${spoken(st.rest.z)}. Il resto del giorno lavora. ${watched() ? 'Di notte volano le navi da combattimento; i cargo partono se ti attaccano o ti spiano più volte.' : 'Vale anche come orario di sonno: la flotta parte prima.'}</p>
    <label>Se ti attaccano mentre è fermo<select data-ch="restall"><option value="">Salva comunque la flotta</option><option value="1" ${st.rest.all ? 'selected' : ''}>Resta fermo del tutto</option></select></label>` : ''}</section>
    ${Object.keys(JOBS).some(banded) ? `<section class="card"><label>Fuori dalle fasce orarie, se spiano o attaccano<select data-ch="burn"><option value="1">Usa le risorse che non riesce a portare via</option><option value="" ${st.burn === false ? 'selected' : ''}>Resta fermo</option></select></label><p class="mut">Segue il piano. Se non c'è niente da avviare fa difese, o cargo se mancano. Vale per le attività con una fascia oraria, non per quelle su Manuale.${does('save') ? '' : ' <b>Accendi anche Proteggi flotta e risorse</b>, altrimenti di notte controlla di rado.'}</p></section>` : ''}
    ${pg('Avvisi')}
    <section class="card"><label>Messaggio a chi ti attacca<select data-ch="msgtext">${Object.entries(SAY).map(([v, t]) => `<option value="${v}" ${String(st.msgText || 1) === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></section>
    <section class="card"><label>Notifiche di quello che fa<select data-ch="tell">${[['all', 'Ogni azione, appena la fa'], ['key', 'Solo voli, attacchi, richiami e problemi'], ['off', 'Nessuna']].map(([v, t]) => `<option value="${v}" ${(st.tell || 'all') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Se arriva un attacco<select data-ch="siren">${[['', 'Notifica silenziosa, ci pensa l\'autopilota'], ['on', 'Sveglia sempre']].map(([v, t]) => `<option value="${v}" ${(st.siren || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Messaggi degli altri giocatori<select data-ch="chat">${[['on', 'Notifica silenziosa con anteprima'], ['off', 'Nessuna notifica']].map(([v, t]) => `<option value="${v}" ${(st.chat || 'on') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><p class="mut">Con l'automazione accesa non arrivano sveglie né promemoria su cosa fare: restano, senza suono, solo per le attività su Manuale. La sveglia per un attacco suona se la protezione è su Manuale o a fascia oraria, o se l'autopilota non riesce a entrare.${native.hush ? '' : ' Per notifiche davvero mute serve il pacchetto <b>3.12</b>.'}</p><label>Ritmo: tempo minimo tra un giro e l'altro (dopo una spiata, con gli attacchi accesi, torna prima)<select data-ch="pace">${[[5, '5 minuti: rende di più'], [15, '15 minuti'], [30, '30 minuti'], [60, '1 ora: meno accessi al gioco']].map(([v, t]) => `<option value="${v}" ${(st.pace || 5) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><p>Obiettivo che segue: <b>${g}</b>.</p><button data-do="tab" data-t="setup">Cambia obiettivo e orari di sonno</button>
    <p>${st.pilot?.save?.m ? st.guard ? `Controllo attacchi ogni ${st.guard} minuti: se ne arriva uno, la flotta parte da sola.` : '<b style="color:#ff9b9b">La guardia attacchi è spenta:</b> accendila in Pianeti, Quando stacchi, altrimenti gli attacchi si scoprono solo ai giri dell\'autopilota.' : 'Con la protezione accesa parte anche la guardia attacchi.'}</p>
    <p class="mut">Restano a te la classe, la scelta delle ricerche delle forme di vita e l'alleanza. Il coach ti dice quando servono. Non usa mai Materia Oscura. OGame vieta l'automazione: puoi essere bannato.</p></section>
    ${pg('Controlli')}
    ${canRaid() ? `<section class="card"><b>Funziona sul tuo telefono?</b><p class="mut">Apre le pagine del gioco una per una e dice cosa riesce a leggere. Non costruisce e non invia nulla.</p><button data-do="check" ${st.check?.on && Date.now() - st.check.from < 300000 ? 'disabled' : ''}>${st.check?.on && Date.now() - st.check.from < 300000 ? `Controllo in corso, ${Math.min(st.check.i, TESTS.length + PEEK.length)} di ${TESTS.length + PEEK.length}` : 'Fai il controllo generale'}</button>${st.check?.at ? `<ul>${st.check.r.map(([n, v, why]) => `<li>${v === 1 ? '<span class="ok">Sì</span>' : v ? '<b style="color:var(--ac)">Non ancora</b>' : '<b style="color:#ff9b9b">No</b>'} ${n}${why ? `: ${esc(why)}` : ''}</li>`).join('')}</ul><p class="mut">${when(st.check.at)}. ${st.check.r.every(x => x[1]) ? 'Quello che si può provare adesso funziona.' : 'Per ogni No manda lo screenshot e le pagine.'}</p>` : ''}</section>` : ''}
    ${Object.keys(st.pages || {}).length ? `<section class="card"><b>Pagine raccolte: ${Object.keys(st.pages).length}</b><p class="mut">Servono per insegnare al coach le parti che non conosce. I tuoi nomi, le coordinate e i codici sono tolti.</p><button data-do="pages">Manda le pagine</button><button data-do="copy">Copia il testo</button></section>` : ''}`;
  },
  plan() {
    steps = fresh(planFor(pi, 12), pi); const g = currentGoal(sim(pi)), n = steps[0], p = st.planets[pi], pr = production(sim(pi)), e = energy(sim(pi));
    const jobs = st.jobs.filter(j => j.pi === pi || j.q === 'r'), seen = {};
    const btn = (x, i) => { if (st.auto) return ''; const q = x.id === 'colonize' ? 'c' : I[x.id].q, first = !seen[q]; seen[q] = 1; return first ? `<button data-do="${q === 'c' ? 'colonize' : 'start'}" data-i="${i}" ${i ? '' : 'class="p"'}>${q === 'c' ? 'Fondato' : 'Avviato'}</button>` : ''; };
    return `${pg('Mosse')}<h1>${esc(g.n)}</h1><p class="mut">${g.k !== undefined ? `Fase ${g.k + 1} di ${PHASES.length}. ` : ''}${esc(g.why)}</p>${actCard()}${st.auto ? modeCard() : ''}
    ${alertCard()}${whyCard()}
    ${pg('Pianeta')}${planetPick()}
    <section class="card"><div class="three res">${['Metallo', 'Cristallo', 'Deuterio'].map((x, i) => { const cap = capacity(p.l[STORES[i]]), w = Math.min(100, p.res[i] / cap * 100); return `<div style="--w:${w.toFixed(0)}%;--c:${w > 95 ? 'var(--bad)' : ['#9fb4c9', '#6fc3ff', '#5fe0c0'][i]}"><span class="mut">${x}</span><b>${brief(p.res[i])}</b><i></i><span class="mut">+${brief(pr[i])}/h</span></div>`; }).join('')}</div>
    <div class="btns"><button data-do="world" data-i="${pi}">Guarda ${esc(p.name)} in 3D</button></div><p class="mut">Energia ${num(e.made - e.used)}. La barra mostra quanto è pieno il deposito.${st.auto ? ` Lette ${when(p.at)}.` : ''}</p>${st.auto ? '' : '<button data-do="res">Correggi risorse</button>'}</section>
    ${jobs.length ? `<h2>In corso</h2><section class="card">${jobs.map(j => `<div class="row"><div>${label(j)}<div class="mut">Finisce ${when(j.end)}, tra ${dur((j.end - Date.now()) / H)}</div></div>${st.auto ? '' : `<button data-do="cancel" data-k="${j.k}">Annulla</button>`}</div>`).join('')}</section>` : ''}
    ${acts().length ? '' : `<section class="card next"><span class="mut">Prossima costruzione su ${esc(p.name)}</span><b class="t">${label(n)}</b><p>${n.id === 'colonize' ? colonyTip(n.n, st.planets[home()].coord) : `${esc(n.why)}. Pagina ${PAGE(n.id)}.`}</p>
    <p class="mut">${costText(n.cost)}${n.dur ? `<br>Durata stimata: ${dur(n.dur)}` : ''}</p><p>${n.start < 1 / 60 ? '<span class="ok">Puoi farlo adesso.</span>' : `Tra ${dur(n.start)} (${when(Date.now() + n.start * H)})`}</p>
    <div class="btns">${btn(n, 0)}<button data-do="ogame" ${st.auto ? 'class="p"' : ''}>Vai al gioco</button></div></section>`}
    ${st.auto && unread(pi).length ? `<p class="card">Apri una volta nel gioco: <b>${unread(pi).join(', ')}</b>. Leggo i livelli da lì.</p>` : ''}
    ${sideCard()}
    <details class="card" ${st.auto ? '' : 'open'}><summary>Il piano dopo questa mossa</summary>${steps.slice(1).map((x, i) => `<div class="row"><div>${label(x)}<div class="mut">${esc(x.why)}<br>${when(Date.now() + x.start * H)}</div></div>${btn(x, i + 1)}</div>`).join('')}</details>
    ${pg('Quando stacchi')}${awayCard()}${ringCard()}
    ${pg('Registro')}${pilotCard()}`;
  },
  war() {
    const T = threats(), R = (st.reports || []).map(r => [r, verdict(r)]).sort((a, b) => (b[0].id === focus) - (a[0].id === focus) || (b[1].v === 'go') - (a[1].v === 'go') || (b[1].perHour || 0) - (a[1].perHour || 0) || b[0].time - a[0].time);
    return `<h1>Attacco</h1>${pg('Allarmi')}${T.length ? T.map(threatCard).join('') : `<section class="card">${st.alert ? '<b>Il gioco segnala un attacco.</b> Tocca il triangolo in alto nel gioco per aprire gli Eventi, così leggo i dettagli.' : '<span class="ok">Nessun attacco in arrivo</span> all\'ultima lettura del gioco.'}<p class="mut">${st.guard ? `Controllo ogni ${st.guard} minuti, anche ad app chiusa.` : 'La guardia è spenta: controllo solo mentre Coach OGame è aperto. Si accende in Pianeti, Quando stacchi.'}</p></section>`}
    ${lookCard()}
    ${pg('Bersagli')}${raidCard()}<h2>Chi spiare adesso</h2>${planetPick()}${targetCard()}
    ${pg('Rapporti')}${R.length ? R.slice(0, 12).map(([r], i) => reportCard(r, i === 0)).join('') : `<section class="card"><p>Ancora nessun rapporto. Manda le sonde ai bersagli qui sopra, poi apri Messaggi, Spionaggio: leggo i rapporti, simulo la battaglia e ti dico se attaccare e con quali navi.</p></section>`}
    ${pg('In gruppo')}${groupCard() || '<section class="card"><p>Gli attacchi di gruppo servono un\'alleanza o un amico. Qui compaiono gli inviti e i compagni disponibili.</p></section>'}
    ${pg('Battaglie')}${filmCard()}
    ${pg('Calcoli')}<h2>Orario di richiamo</h2><section class="card"><p class="mut">Una flotta richiamata impiega a tornare quanto ha già volato. Scrivi ore, minuti e secondi separati da un punto, come 21.05.30.</p><div class="three"><label>Partenza<input inputmode="numeric" placeholder="21.05.30" id="ra"></label><label>Attacco<input inputmode="numeric" placeholder="21.05.30" id="rb"></label><label>Torna dopo (s)<input inputmode="numeric" id="rc" value="60"></label></div><button data-do="recall">Calcola</button><p id="rout" aria-live="polite"></p></section>
    <h2>Contrattacco sul ritorno</h2><section class="card"><p class="mut">Chi ti ha attaccato riporta la flotta al suo pianeta. Se arrivi pochi secondi dopo il rientro, la trovi ferma con il bottino. Un volo di un'ora e venti si scrive 1.20.00.</p><div class="three"><label>Impatto su di te<input inputmode="numeric" placeholder="21.05.30" id="ka"></label><label>Durata del suo volo<input inputmode="numeric" placeholder="1.20.00" id="kb"></label><label>Durata del tuo volo<input inputmode="numeric" placeholder="1.20.00" id="kc"></label></div><button data-do="counter">Calcola</button><p id="kout" aria-live="polite"></p><p class="mut">La durata del suo volo la conosci se hai visto la partenza, oppure con la falange. Prima spia il suo pianeta: difese e altre flotte contano.</p></section>`;
  },
  diary() {
    const now = Date.now(), days = st.diaryDays || 1, from = now - days * 24 * H, seen = st.diarySeen || 0, D = (st.diary || []).filter(x => x.at > from && x.at <= now), n = (k, re) => D.filter(x => x.k === k && (!re || re.test(x.t))).reduce((a, x) => a + (x.n ?? 1), 0);
    const L = D.filter(x => !diaryKind || x.k === diaryKind), log = (st.log || []).filter(x => x.at > from), a = log[0], z = log.at(-1), dp = a && z !== a ? z.pts - a.pts : null, dr = dp === null ? 0 : a.rank - z.rank;
    const fresh = D.filter(x => x.at > seen).length;
    const box = (t, v) => `<div style="font-size:12px">${t}<b>${v}</b></div>`; let day = '';
    return `${pg('Adesso')}${tgCard()}<div id="now">${nowCard()}</div>${pg('In diretta')}<div id="live">${liveHtml()}</div>${native?.pilotState ? `<section class="card"><label>Pausa dopo ogni azione<select data-ch="slow">${[[0, 'Nessuna: più veloce'], [8, '8 secondi'], [15, '15 secondi'], [30, '30 secondi']].map(([v, t]) => `<option value="${v}" ${slow() === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><p class="mut">Solo mentre guardi il coach. Se ti attaccano, o nei controlli prima di un impatto, non aspetta. Dopo due minuti finisce il giro senza pause.</p></section>` : ''}
    ${pg('Riassunto')}<div class="chips">${[[1, 'Ultime 24 ore'], [3, '3 giorni'], [7, '7 giorni'], [14, '14 giorni']].map(([v, t]) => `<button data-do="diarydays" data-n="${v}" aria-pressed="${v === days}">${t}</button>`).join('')}</div>
    <section class="card"><b class="t">In breve</b>${seen && fresh ? `<p><span class="ok">${num(fresh)} novità</span> dall'ultima volta che hai aperto questa pagina.</p>` : ''}
      <div class="res three">${box('Costruzioni', num(n('b')))}${box('Azioni auto', num(n('a', /(: avviato|: partito|: fatto|lanciati)\b/)))}${box('Attacchi fatti', num(n('f', /^Hai attaccato/)))}${box('Attacchi subiti', num(D.filter(x => x.k === 'x' && / (ti ha attaccato|ha colpito la tua luna|ti ha lanciato missili)/.test(x.t)).length))}${box('Spiate subite', num(D.filter(x => x.k === 'x' && / ti ha spiato/.test(x.t)).length))}${box('Messaggi', num(n('m')))}</div>
      ${dp !== null ? `<p>Punti: <b>${dp >= 0 ? '+' : '−'}${num(Math.abs(dp))}</b>${dr ? `, ${num(Math.abs(dr))} posizioni ${dr > 0 ? 'guadagnate' : 'perse'}` : ''}.</p>` : '<p class="mut">I punti guadagnati compaiono dopo due letture della classifica.</p>'}</section>
    ${raidCard()}${pg('Imparato')}${learnCard()}${arenaCard()}${filmCard()}
    ${pg('Messaggi')}${st.inbox?.length ? '' : '<section class="card"><p>Nessun messaggio ricevuto. Quando qualcuno ti scrive lo trovi qui, con quanto è forte e quanto è vicino.</p></section>'}
    ${st.inbox?.length ? `<h2>Messaggi ricevuti</h2><section class="card">${st.inbox.slice(0, 10).map(x => `<div class="row"><div><b>${esc(x.who || 'Chat')}</b>${x.al ? ' (alleanza)' : ''}<br>${esc(x.t || 'Apri la chat del gioco per leggerlo.')}${x.inf ? `<div class="mut">${whois(x.inf)}</div>` : ''}</div><div class="mut">${when(x.at)}</div></div>`).join('')}</section>` : ''}
    ${pg('Cronologia')}<div class="chips"><button data-do="diarykind" data-k="" aria-pressed="${!diaryKind}">Tutto</button>${Object.entries(DIARY).map(([k, t]) => `<button data-do="diarykind" data-k="${k}" aria-pressed="${k === diaryKind}">${t}</button>`).join('')}</div>
    ${L.length ? `<section class="card">${L.slice(0, diaryMore).map(x => { const d = new Date(x.at).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }), h = d === day ? '' : `<p class="mut"><b>${d}</b></p>`; day = d; return `${h}<div class="row"><div style="overflow-wrap:anywhere">${seen && x.at > seen ? '<span class="ok">Nuovo</span> ' : ''}${x.k === 'x' ? `<b style="color:#ff9b9b">${esc(x.t)}</b>` : esc(x.t)}<div class="mut">${DIARY[x.k]}</div></div><div class="mut">${clock(x.at).slice(0, 5)}</div></div>`; }).join('')}${L.length > diaryMore ? `<button data-do="diarymore">Mostra altre ${num(Math.min(25, L.length - diaryMore))} di ${num(L.length - diaryMore)}</button>` : ''}</section>` : '<section class="card"><p>Ancora niente qui. L\'elenco si riempie da adesso, a ogni lettura del gioco.</p></section>'}`;
  },
  empire() {
    const sc = st.scan, me = sc?.me, h = home(), n = st.planets.length + 1, g = currentGoal(sim(h)), need = 2 * n - 3, astro = st.tech.astro || 0, spots = freeSpots();
    const best = Math.max(...st.planets.map((_, i) => mine(i))), prot = me ? shielded(sc, st.server || {}) : 0, perDay1 = climb(8);
    const next = me && [...sc.dist].reverse().find(([r, p]) => r < me.rank && p > me.pts);
    const PORT = () => `${st.goal === 'guided' ? `<section class="card"><b>Porto Spaziale e Deposito dell'alleanza</b><p class="mut">${st.allyOn ? 'Nel piano: si costruiscono sul pianeta centrale, un livello alla volta, quando costano al massimo 6 ore di produzione.' : `Fuori dal piano: non fanno crescere. ${st.scan?.me?.al ? '<b>Sei in un\'alleanza: adesso possono servirti.</b> ' : 'Servono se entri in un\'alleanza. '}Il Porto recupera navi perse, il Deposito rifornisce gli alleati che ti difendono.`}</p><button data-do="allyon" ${!st.allyOn && st.scan?.me?.al ? 'class="p"' : ''}>${st.allyOn ? 'Togli dal piano' : 'Aggiungi al piano'}</button></section>` : ''}`;
    return `
    ${pg('Classifica')}<section class="card">${me?.rank ? `<b class="t">Posizione ${num(me.rank)} su ${num(sc.n)}</b><p>${num(me.pts)} punti${perDay1 > 0 ? `, circa ${num(perDay1)} al giorno` : ''}.</p>${next ? `<p>Traguardo vicino: <b>primi ${num(next[0])}</b>, servono ${num(next[1])} punti${perDay1 > 0 ? `, circa ${dur((next[1] - me.pts) / perDay1 * 24)} a questo ritmo` : ''}.</p>` : ''}
      <p>${me && outlaw(sc) ? '<b style="color:#ff9b9b">Sei fuorilegge:</b> per 7 giorni dall\'attacco chiunque può attaccarti. Tieni la flotta in volo e spendi le risorse.' : prot ? `<b>Protezione principianti:</b> chi ha più di ${prot} volte i tuoi punti non può attaccarti. Finisce del tutto a ${num(st.server.newbieProtectionLimit)} punti. Gli altri possono già attaccarti. La perdi per 7 giorni solo se attacchi o spii un attivo sopra quella soglia: l\'automatico non lo fa mai. Inattivi e attivi del tuo livello non la tolgono.` : st.server?.newbieProtectionLimit ? 'La protezione principianti è finita: flotta e risorse vanno salvate sempre.' : ''}</p><p class="mut">Classifica letta ${when(sc.at)}, si aggiorna ogni 12 ore.</p>` : '<p>Apri il gioco e cambia pagina una volta: leggo la classifica e la mappa dell\'universo.</p>'}
      <button data-do="forecast">Dove arrivo con questo piano?</button><div id="fore" aria-live="polite">${foreHtml}</div></section>${raceCard()}
    ${pg('Protezione')}${shieldCard() || '<section class="card"><p>Compare quando ho letto la classifica e la mappa.</p></section>'}
    ${pg('Pianeti')}<div class="deck">${st.planets.map((p, i) => { const v = planetView(p, i === h, i === bunkerAt()), s = planFor(i, 1)[0], lag = i !== h && st.planets.length > 1 && mine(i) < best * .35, c = v.v === 'drop' ? '#ff9b9b' : v.v === 'keep' ? 'var(--ok)' : 'var(--ac)';
      return `<section class="card"><b class="t">${esc(p.name)} <span class="mut">${esc(p.coord || '')}</span></b>${HEROES[p.hero]?.[0] === p.name ? `<p class="mut">${esc(HEROES[p.hero][0])}, ${HEROES[p.hero][2]}.</p>` : ''}<p>${v.role}${p.fields ? `. Campi ${p.fields.used}/${p.fields.max}` : ''}.</p>${v.t ? `<p style="color:${c}">${v.t}</p>` : ''}${p.drop ? `<p><b>La stai lasciando:</b> ${leaving(i).t}. ${p.moon ? 'Con il pianeta si perde anche la sua luna. ' : ''}Abbandona solo quando qui leggi che è vuota.</p>` : v.v === 'drop' ? '<p>Prima vanno portate via risorse e navi: ci pensa l\'automatico con <b>Trasporti</b> acceso. Poi la abbandoni tu dalla Panoramica del gioco.</p>' : st.auto && !p.seen?.metal ? '<p>Aprilo una volta nel gioco: non ho ancora letto i suoi edifici.</p>' : `${lag ? '<p style="color:var(--ac)">È rimasto indietro: portaci risorse con i cargo e tieni la coda sempre piena.</p>' : ''}<p>Prossima mossa: <b>${label(s)}</b>${s.start < 1 / 60 ? ', adesso' : `, ${when(Date.now() + s.start * H)}`}.</p>`}<div class="btns"><button data-do="see1" data-i="${i}">Piano di questo pianeta</button><button data-do="world" data-i="${i}">Guardalo in 3D</button>${i === h || !st.auto ? '' : p.drop ? `<button data-do="keepplanet" data-i="${i}">Non lasciarla più</button>` : `<button data-do="dropplanet" data-i="${i}">Svuotala e lasciala</button>`}</div></section>`; }).join('')}</div>
    ${st.auto ? `<button data-do="heroes" aria-pressed="${st.heroes !== false}">Nomi di The Seven Deadly Sins: ${st.heroes === false ? 'spenti' : 'accesi'}</button>${st.heroes === false ? '' : `<p class="mut">${(heroes(), st.planets).filter(p => HEROES[p.hero] && !p.drop).map(p => p.name === HEROES[p.hero][0] ? `${esc(p.name)}: fatto` : `${esc(p.name)} diventa ${HEROES[p.hero][0]}: ${held('nn' + p.pid) ? `riprovo alle ${clock(st.pilotSkip['nn' + p.pid]).slice(0, 5)}${st.nameNo ? `, motivo: ${esc(st.nameNo)}` : ''}` : autoOn() ? 'al prossimo giro' : 'serve l\'automatico acceso'}`).join('<br>')}</p>`}` : ''}
    <h2>Prossimo pianeta</h2><section class="card">${n > 12 ? '<p>Hai già molti pianeti: cresci su quelli che hai.</p>' : `<p>Il ${n}° pianeta richiede <b>Astrofisica ${need}</b>${astro >= need ? ' (ce l\'hai)' : ` (ora ${astro})`} e una Colonizzatrice. ${astro >= need ? '' : 'Il Piano ci arriva da solo, al momento giusto.'}</p>
      ${spots.length ? `<p>Vai a <b>${spots[0].at}</b>.</p><p class="mut">${spotWhy(spots[0])}</p>${astro >= need ? colonyBtn(h, spots[0].at) || '<p>Ti manca la Colonizzatrice: è nel Piano.</p>' : ''}<p class="mut">Il posto si ricalcola se qualcuno lo occupa.</p>` : `<p>${colonyTip(n, st.planets[h].coord)}</p>`}
`}</section>
    ${pg('Risorse')}${needsCard()}${balanceCard()}${pg('Flotta')}${fleetCard()}${fleetRoad(h)}${pg('Lune')}${moonCard()}
    ${pg('Forme di vita')}${lfCard()}
    ${pg('Alleanza')}${allyCard()}${PORT()}
    ${pg('La strada')}${roadCard(h, g)}
    <section class="card"><p>L'obiettivo è il <b>posto più alto possibile in classifica senza pagare</b>. Le miniere danno la base, colonie e spedizioni la moltiplicano, i raid sugli inattivi accelerano, difese e fleetsave evitano di tornare indietro.</p><p>L'alleanza non è obbligatoria, ma senza rinunci ad aiuti in difesa e attacchi di gruppo: il salvataggio della flotta conta il doppio.</p></section>`;
  },
  guide() { return `<h1>Guida completa</h1><p class="mut">Le regole che contano, per situazione. I numeri possono cambiare tra universi: nel dubbio vale quello che mostra il gioco.</p><section class="card"><b>La strategia da regalare</b><p>Tappe, giorni in cui le hai superate, colonie e regole in un testo solo. Senza il tuo nome né le tue coordinate.</p><button class="p" data-do="gift">Condividi la strategia</button></section>${GUIDE.map(([t, l], i) => `<details class="card" ${i ? '' : 'open'}><summary>${t}</summary><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></details>`).join('')}`; },
  levels() {
    const grp = (t, f, open) => `<details class="card" ${open ? 'open' : ''}><summary>${t}</summary>${Object.keys(I).filter(k => f(I[k])).map(k => `<label class="row" style="margin:0"><div>${I[k].n}</div><input inputmode="numeric" data-ch="lvl" data-id="${k}" value="${lvl(sim(pi), k)}"></label>`).join('')}</details>`;
    return `<h1>Livelli attuali</h1><p class="mut">${st.auto ? 'Letti dal gioco quando apri le sue pagine. Correggi qui solo le navi, se ne hai perse.' : 'Copia qui i valori che vedi in OGame. Si salvano da soli.'}</p>${planetPick()}
    ${grp('Edifici', x => x.q === 'b', 1)}${grp('Ricerche (tutti i pianeti)', x => x.q === 'r')}${grp('Navi', x => x.q === 's' && !x.d)}${grp('Difese', x => x.d)}`;
  },
  fleet() {
    const s = seat(pi), d = defence(sim(pi)), n = night(pi), x = n.list[0], ex = expedition(s, st.server || {}), max = trips(s), res = s.p.res.reduce((a, b) => a + b, 0);
    return `<h1>Difesa</h1>${planetPick()}
    ${pg('Notte')}<section class="card"><p class="mut">Dalle ${esc(st.sleep || '23:00')} alle ${esc(st.wake || '07:30')}. Gli orari si cambiano in Altro.</p>${watched() ? '<p><span class="ok">Ci pensa l\'automatico:</span> le navi da combattimento volano tutta la notte, i cargo partono con le risorse se arriva un attacco. Quello che segue ti serve se lo spegni o se il telefono resta spento.</p>' : ''}${!total(n.ships) ? '<p>Non hai ancora navi da salvare qui. Prima di dormire <b>spendi tutte le risorse</b>: quello che è speso non si ruba.</p>' : `
    ${x ? `<b class="t" style="font-size:19px">${x.kind === 'deploy' ? 'Schieramento' : 'Trasporto'} verso ${esc(x.to.name)} ${esc(x.to.coord)}${x.to.moon ? ' (luna)' : ''}, velocità ${x.pct}%</b><p>${safeText(n, x)}</p><p>${x.kind === 'deploy' ? `Arriva dopo ${dur(x.total / 3600)}.` : `Rientra dopo ${dur(x.total / 3600)}. Le risorse a bordo vengono scaricate all'arrivo.`} Carburante ${num(x.fuel)}.</p>${prep('Prepara il volo di stanotte', pi, x.to.coord, land(x), x.kind === 'deploy' ? 4 : 3, n.ships, `Controlla velocità ${x.pct}% e carico|Controlla ${x.kind === 'deploy' ? 'Schieramento' : 'Trasporto'}, poi premi Invia tu`, { speed: x.pct / 10, all: true })}` : n.far ? `<p>Nessun tuo altro pianeta va bene per questa durata. Soluzione di ripiego: <b>Attacco a un inattivo senza flotta né difese, velocità 10%</b>, ${n.far.d ? `a circa ${n.far.d} sistemi di distanza` : 'anche nel tuo sistema'}. Rientra dopo ${dur(n.far.total / 3600)}, carburante ${num(n.far.fuel)}. Spialo prima. È meno sicuro dello Schieramento.</p>` : '<p>Con questa durata non trovo un volo adatto: accorcia le ore o fonda una colonia più lontana.</p>'}
    <ol><li>Metti tutto in costruzione o ricerca.</li><li>Carica il resto sulla flotta: stiva ${num(n.hold)}, risorse ${num(res)}.${n.hold < res ? ' Non basta per tutto: deuterio e cristallo prima.' : ''}${n.luna ? ' La flotta è sulla luna: le risorse del pianeta restano a terra, spendile o portale prima sulla luna.' : ''}</li><li>Manda via tutte le navi insieme, meno i satelliti che restano a terra.</li><li>Cambia orario e destinazione ogni sera.</li><li>Collegati prima dell'arrivo e falla ripartire subito.</li></ol>`}</section>
    ${pg('Spedizioni')}<section class="card">${max ? `<p>Puoi averne <b>${max}</b> insieme. Per ognuna, al massimo rendimento:</p><b>${num(ex.cargo)} Cargo pesanti${ex.path ? ', 1 Pathfinder' : ''}, 1 Sonda spia${ex.escort ? `, 1 ${unitName(ex.escort)}` : ''}</b><p class="mut">Oppure ${num(ex.small)} Cargo leggeri. Ritrovamento massimo stimato ${num(ex.find)} metallo, la metà in cristallo o un terzo in deuterio. ${st.server?.topScore ? '' : 'Stima senza i punti del primo in classifica.'}</p>${prep('Prepara una spedizione', pi, `${String(s.p.coord).split(':').slice(0, 2).join(':')}:16`, 1, 15, s.p.l.largeCargo ? { largeCargo: ex.cargo, probe: 1, pathfinder: ex.path ? 1 : 0, [ex.escort || 'probe']: 1 } : { smallCargo: ex.small, probe: 1 }, "Controlla Spedizione e un'ora di sosta|Poi premi Invia tu")}<p>Con meno navi va bene lo stesso: porti a casa in proporzione. Posizione 16, un'ora di sosta, e alterna i sistemi perché quelli molto battuti rendono meno. ${ex.path ? '' : 'Quando puoi aggiungi un Pathfinder: raddoppia i ritrovamenti.'}</p>` : '<p>Servono Astrofisica 1 e qualche cargo. Sono tra le fonti di crescita migliori: il piano ci arriva con la prima colonia.</p>'}</section>
    ${pg('Inventario')}${forceCard()}
    ${pg('Difese')}<section class="card"><p>${guardText(pi)}</p>${d.list.length ? d.list.map(x => { const n = I[x.id].max || step(x.n * (guards[st.planets[pi].pid]?.k ?? 1)); return `<div class="row"><div>${I[x.id].n}</div><div class="${x.have >= n ? 'ok' : ''}">${num(x.have)} su ${num(n)}</div></div>`; }).join('') : '<p>Ti serve prima il Cantiere spaziale.</p>'}</section>
    ${knownCard()}
    ${pg('Navi')}${need ? '' : '<section class="card"><p>Le navi che ti servono compaiono dopo la prossima lettura del gioco.</p></section>'}${need ? `<section class="card">${need.why.map(([id, n, t]) => `<div class="row"><div>${unitName(id)}<br><span class="mut">${esc(t)}. ${whereShips(id).t}.</span></div><div class="${whereShips(id).all >= n ? 'ok' : ''}">${num(whereShips(id).all)} su ${num(n)}</div></div>`).join('')}${need.why.some(x => WARSHIP.test(x[0])) ? '' : '<p class="mut">Navi da guerra: nessuna, finché un bersaglio spiato non le ripaga prima di una miniera.</p>'}</section>` : ''}
    <h2>Quanti cargo mandare</h2><section class="card"><div class="three">${['Metallo', 'Cristallo', 'Deuterio'].map((x, i) => `<label>${x}<input inputmode="numeric" id="c${i}"></label>`).join('')}</div>
    <label>Bottino<select id="pct"><option value=".5">50% (normale)</option><option value=".75">75% (Esploratore su inattivi, bersagli onorevoli)</option><option value="1">100% (banditi)</option></select></label><button class="p" data-do="cargo">Calcola</button><p id="cout" aria-live="polite"></p></section>`;
  },
  free() {
    const s = sim(pi), t = today(), ex = trips(s);
    const extra = { dir: st.directives ? `<span class="ok">${st.directives} da ritirare adesso${does('rew') ? ': li prende il coach al prossimo giro' : ''}.</span>` : '', rew: st.prize ? `<span class="ok">Evento aperto adesso${does('rew') ? ': i premi gratuiti li prende il coach' : ''}.${st.gift?.gotAt ? ` Ultimi presi ${when(st.gift.gotAt)}: ${esc(st.gift.got.join(', '))}.` : ''}</span>` : '', far: does('raid') ? '<span class="ok">Lo fa il coach.</span>' : '', imp: does('mer') ? '<span class="ok">Lo fa il coach, se costa al massimo un\'ora di produzione.</span>' : '', auc: does('mer') ? '<span class="ok">Lo fa il coach, solo con le risorse che avanzano.</span>' : '', exp: ex ? `${does('exp') ? '<span class="ok">Le manda il coach.</span> ' : ''}Puoi averne ${ex} insieme.` : 'Serve Astrofisica 1.' };
    const nowOn = [...new Set([...EVENTS.map(x => x[0]).filter(k => eventOn(k)), ...(fastLab() < 1 ? ['research'] : []), ...(st.prize ? ['gift'] : []), ...(hunting() ? ['item'] : [])])], dayOf = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }), tell = { item: `Il coach prova fino a ${HUNTS} attacchi al giorno, uno solo può dare l'oggetto. Oggi: ${st.odd?.day === new Date().toDateString() ? st.odd.tried?.length || 0 : 0}.`, gift: st.gift?.tasks?.length ? `Compiti: ${st.gift.tasks.join(' | ')}` : 'Il Tritium non si consuma: ogni soglia apre un premio gratuito, che il coach ritira. A fine evento si perde.', research: `Ricerche davanti alle altre spese, ${Math.round((1 - fastLab()) * 100)}% più veloci.`, moon: 'Buon momento per tentare la luna.', imp: 'Il coach compra più contenitori, sempre entro un\'ora di produzione l\'uno.' }, evs = `<h2>Eventi in corso</h2><section class="card">${nowOn.map(k => `<div class="row"><div><b>${EVNAME[k]}</b>${eventOn(k) ? ` fino al ${dayOf(eventOn(k))}` : ''}<div class="mut">${esc(tell[k])}</div></div></div>`).join('') || '<p class="mut">Nessun evento noto.</p>'}${st.news?.say ? `<p><b>Avviso del gioco:</b> ${esc(st.news.say.slice(0, 400))}</p>` : ''}${st.news?.menu?.length ? `<p><b>Voci nuove nel menu:</b> ${st.news.menu.map(x => esc(x[1])).join(', ')}</p>` : ''}</section>`;
    return `<h1>Gratis oggi</h1>${pg('Eventi')}${evs}${pg('Stagione')}${seasonCard() || '<section class="card"><p>Gli obiettivi di stagione compaiono dopo la prossima lettura del gioco.</p></section>'}${dirCard()}${pg('Ogni giorno')}<p class="mut">È una lista di promemoria: sono cose da ritirare o fare nel gioco, senza pagare. Tocca la casella quando ne hai fatta una. Ogni giorno le caselle si azzerano.</p>
    <section class="card">${DAILY.map(x => `<label class="row" style="margin:0;color:inherit;font-size:16px"><div>${x.n}<div class="mut">${extra[x.id] || ''} ${x.d}</div></div><input type="checkbox" style="width:28px;flex:none" data-ch="free" data-id="${x.id}" ${t.includes(x.id) ? 'checked' : ''}></label>`).join('')}</section>
    ${pg('Una volta')}<section class="card"><ul>${st.auto && st.cls === 'none' ? '<li><b>Scegli la classe</b>: se apri il gioco più volte al giorno prendi <b>Esploratore</b> (spedizioni in più, crescita rapida all\'inizio); se entri una o due volte prendi <b>Collezionista</b> (+25% miniere). Controlla il costo prima di confermare.</li>' : ''}<li>Entra in un\'alleanza attiva: protezione, consigli e scambi.</li><li>In Impostazioni risorse tieni le miniere al 100% finché l\'energia basta.</li><li>La Materia Oscura trovata non sprecarla per dimezzare i tempi: tienila per scelte che durano.</li></ul></section>`;
  },
  setup() {
    const sel = (k, o) => `<select data-ch="set" data-k="${k}">${o.map(([v, t]) => `<option value="${v}" ${String(st[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const sp = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(x => [x, `x${x}`]), mode = typeof st.goal === 'string' ? st.goal : 'item';
    return `<h1>Altro</h1>${pg('Obiettivo')}<section class="card"><label>Obiettivo<select data-ch="goal">${[['guided', 'Scalare la classifica (consigliato)'], ['eco', 'Solo economia, senza flotta'], ['item', 'Lo scelgo io']].map(([v, t]) => `<option value="${v}" ${mode === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    ${mode === 'item' ? `<label>Voglio ottenere<select data-ch="gid"><option value="planets">Pianeti</option>${Object.keys(I).map(k => `<option value="${k}" ${st.goal.id === k ? 'selected' : ''}>${I[k].n}</option>`).join('')}</select></label><label>Livello o quantità<input inputmode="numeric" data-ch="gn" value="${st.goal.n}"></label>` : ''}</section>
    <section class="card"><div ${st.auto ? 'hidden' : ''}><label>Velocità economia${sel('speed', sp)}</label><label>Velocità ricerca${sel('rspeed', [...sp, [12, 'x12'], [14, 'x14'], [16, 'x16'], [18, 'x18'], [20, 'x20']])}</label><label>Classe${sel('cls', [['none', 'Nessuna'], ['collector', 'Collezionista'], ['general', 'Generale'], ['explorer', 'Esploratore']])}</label></div>
    <label>A che ora vai a dormire (promemoria flotta)${pickTime('data-ch="set" data-k="sleep"', st.sleep || '23:00')}</label><label>A che ora ti svegli${pickTime('data-ch="set" data-k="wake"', st.wake || '07:30')}</label><label>Promemoria cose gratis${pickTime('data-ch="set" data-k="daily"', st.daily ?? '', true)}</label></section>
    ${st.auto ? `${pg('Universo')}<h2>Universo ${esc(st.uniName || '')}</h2><section class="card"><p class="mut">Economia x${st.speed}, ricerca x${st.rspeed}</p>${st.server ? `<ul>${universeTips(st.server).map(x => `<li>${x}</li>`).join('')}</ul>` : ''}</section>` : ''}
    ${pg('Pianeti')}<section class="card">${st.planets.map((p, i) => `<div class="row"><div>${esc(p.name)}<div class="mut">${esc(p.coord || '')} Massima ${p.temp} °C${i === home() ? ', principale' : ''}</div></div>${st.auto ? '' : `<button data-do="editp" data-i="${i}">Modifica</button>`}</div>`).join('')}${st.auto ? '' : '<button data-do="addp">Aggiungi pianeta</button>'}</section>
    ${pg('App')}${native?.update ? '<button class="p" data-do="update">Cerca aggiornamenti</button>' : ''}${voiceCard()}${forumCard()}${mailCard()}
    ${native?.canSee && !lite ? `<h2>Se giochi nell'app ufficiale o nel browser</h2><section class="card"><p>${native.canSee() ? '<span class="ok">Attivo.</span> Sopra OGame vedi il riquadro del coach. Trascinalo per spostarlo.' : 'Il coach può riconoscere OGame nell\'app ufficiale, in Chrome, Firefox e Samsung Internet, e mostrarti la mossa sopra il gioco. Legge soltanto, non tocca.'}</p><p class="mut">Sperimentale. La lettura completa e sicura è quella dentro Coach OGame.</p>${native.canSee() ? '' : '<div class="btns"><button class="p" data-do="see">Attiva</button></div>'}</section>` : ''}
    ${!listens() ? '<section class="card"><button data-do="diag">Invia diagnostica</button></section>' : native ? `<h2>Notifiche di OGame</h2><section class="card"><p>${native.canListen() ? '<span class="ok">Attive.</span> Se OGame segnala un attacco ti dico cosa fare.' : 'Il coach può leggere le notifiche della sola app ufficiale OGame, per dirti cosa fare se ti attaccano.'}</p><div class="btns">${native.canListen() ? '' : '<button class="p" data-do="listen">Attiva</button>'}<button data-do="diag">Invia diagnostica</button></div></section>` : ''}
    <p class="mut">Versione ${VERSION}. App non ufficiale. Legge le pagine di OGame e prepara le mosse. Avvia e invia da sola soltanto le attività che accendi in Automatico: per il resto la conferma è tua. Non manda dati ad altri.</p>`;
  },
};
const NAV = [['diary', 'Oggi', 'M4 12 12 4l8 8M6 10v10h12V10M10 20v-6h4v6', [['diary', 'Oggi'], ['free', 'Gratis']]], ['plan', 'Pianeti', 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M3 16c4 2 14-2 18-8', [['plan', 'Piano'], ['levels', 'Livelli']]], ['war', 'Flotta', 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 2v5M12 17v5M2 12h5M17 12h5', [['war', 'Attacco'], ['fleet', 'Difesa']]], ['empire', 'Impero', 'M4 20V10M10 20V4M16 20v-7M21 20H3', [['empire', 'Impero']]], ['auto', 'Auto', 'M13 2 4 14h7l-1 8 9-12h-7z', [['auto', 'Auto']]], ['setup', 'Altro', 'M5 12h.01M12 12h.01M19 12h.01', [['setup', 'Impostazioni'], ['guide', 'Guida']]]];
// ---- Pianeta in 3D (world.js): qui solo i dati, letti dal gioco ----
const FLIGHT = { 1: 'Attacco', 2: 'Attacco di gruppo', 3: 'Trasporto', 4: 'Schieramento', 5: 'Difesa', 6: 'Spionaggio', 7: 'Colonizzazione', 8: 'Recupero detriti', 9: 'Distruzione luna', 10: 'Missili', 15: 'Spedizione', 18: 'Scoperta' };
function worldData(i) {
  accrue(i); const p = st.planets[i], c = coord(p.coord) || [1, 1, 8], now = Date.now(), lf = (p.lf || []).filter(x => x.t % 1000 < 200), E = (st.events || []).filter(x => x.at > now && (x.from === p.coord || x.to === p.coord));
  const flights = E.filter(x => !x.back || !E.some(y => !y.back && y.m === x.m && y.from === x.from && y.to === x.to && y.at < x.at)).map(x => { // del viaggio di andata e ritorno si vede una flotta sola
    const inb = (x.back ? x.from : x.to) === p.coord, other = x.from === p.coord ? x.to : x.from, ships = Object.keys(x.ships || {}).map(n => NAMES[n.toLowerCase()]).filter(k => I[k]).sort((a, b) => I[b].c[0] - I[a].c[0]);
    return { id: x.id, m: x.m, foe: x.foe, inb, at: x.at, ships, other: coord(other), fresh: true, label: () => `${x.foe ? `${HOSTILE[x.m] || 'Volo'} nemico da` : x.back ? 'Rientro da' : `${FLIGHT[x.m] || 'Volo'} ${inb ? 'in arrivo da' : 'verso'}`} ${other}<br><b>${x.back ? 'torna' : inb ? 'arriva' : 'lì'} tra ${dur((x.at - Date.now()) / H)}</b>` }; });
  const near = new Map(); for (const [g, s, q, k] of st.scan?.ps || []) if (g === c[0] && s === c[1]) { const w = st.scan.pl[k]; near.set(q, { p: q, t: `${q}. ${esc(w[1])}`, who: w }); }
  st.planets.forEach((x, k) => { const q = coord(x.coord); if (q && q[0] === c[0] && q[1] === c[1]) near.set(q[2], { p: q[2], t: esc(x.name), own: k, temp: x.temp }); });
  return { i, pid: p.pid || i, name: esc(p.name), coord: p.coord || '1:1:8', sys: `${c[0]}:${c[1]}`, pos: c[2], temp: p.temp, seed: World.hashOf(`${p.coord}`), l: ground(i, p.l, true), used: p.fields?.used, max: p.fields?.max, fill: STORES.map((k, n) => p.res[n] / capacity(p.l[k])), jobs: st.jobs.filter(j => j.pi === i && j.q !== 'r' && j.end > now).map(j => ({ id: j.id, n: j.n, end: j.end })), lf: Object.fromEntries(lf.filter(x => x.v > 0 || x.up > now).map(x => [x.t % 1000, x.v])), lfUp: lf.filter(x => x.up > now).map(x => x.t % 1000), race: lf[0] ? Math.floor(lf[0].t / 1000) % 10 - 1 : 0, moon: p.moon ? esc(p.moon.name || 'Luna') : null, moonL: p.moon ? ground(i, p.moon.l || {}, false) : {}, flights, near: [...near.values()] };
}
const lfNamed = (i, k) => (st.planets[i].lf || []).find(x => x.t % 1000 === +k.slice(2));
const worldSig = d => JSON.stringify([d.l, d.used, d.max, d.jobs, d.lf, d.lfUp, d.race, d.moon, d.moonL, d.fill.map(x => Math.round(x * 10)), d.flights.map(x => x.id)]);
const WORLD = {
  list: () => st.planets.map((p, i) => [i, esc(p.name)]), get: i => { pi = i; const d = worldData(i); worldLast = worldSig(d); return d; },
  name: (i, k, n) => k === 'hq' ? 'Centro' : k.startsWith('lf') ? `${esc(lfNamed(i, k)?.n || 'Forme di vita')} <b>${lfNamed(i, k)?.v || 0}</b>` : k === 'moon' ? 'Luna' : MOON[k] ? `${MOON[k].n} <b>${n || 0}</b>` : I[k]?.q === 's' ? `${I[k].max ? I[k].n : `${num(n ?? (st.planets[i].l[k] || 0))} × ${I[k].n}`}` : `${I[k]?.n || k} <b>${n || 0}</b>`,
  sum: i => { const p = st.planets[i], l = p.l, n = f => Object.keys(I).filter(k => f(I[k])).reduce((a, k) => a + (l[k] || 0), 0); return `${num(n(x => x.q === 'b'))} livelli di edifici, ${num(n(x => x.q === 's' && !x.d))} navi, ${num(n(x => x.d))} difese.`; },
  about(i, x) {
    if (x.flight) { const f = x.flight; return `<b>${f.label().replace('<br><b>', ', ').replace('</b>', '')}</b>${f.foe ? '' : `Flotta tua, missione ${(FLIGHT[f.m] || 'sconosciuta').toLowerCase()}. `}${f.ships.length ? f.ships.map(k => I[k].n).join(', ') : f.foe ? 'Non so con quali navi.' : ''}`; }
    if (x.who) return `<b>${x.who.t}</b>${x.who.who ? `Posizione ${x.who.p}, ${num(x.who.who[4])} punti${/i/i.test(x.who.who[2] || '') ? ', inattivo' : ''}.` : ''}`;
    const p = st.planets[i], k = x.k, j = st.jobs.find(j => j.pi === i && j.id === k && j.end > Date.now()), s = STORES.indexOf(k), m = MINES.indexOf(k), pr = production(sim(i));
    if (k === 'hq') return `<b>${esc(p.name)} ${esc(p.coord || '')}</b>${p.fields ? `${p.fields.used} campi usati su ${p.fields.max}: ogni livello di un edificio ne occupa uno, quelli tracciati a terra sono liberi. ` : ''}${WORLD.sum(i)}`;
    if (k === 'moon') return `<b>${esc(p.moon?.name || 'Luna')}</b>${Object.entries(p.moon?.l || {}).filter(([q, v]) => MOON[q] && v).map(([q, v]) => `${MOON[q].n} ${v}`).join(', ') || 'Ancora senza edifici.'}`;
    if (k?.startsWith('lf')) { const x = lfNamed(i, k); return `<b>${WORLD.name(i, k).replace(/<[^>]+>/g, '')}</b>${x ? `Edificio delle forme di vita: ${LFR[Math.floor(x.t / 1000) - 10]}. ` : ''}Non occupa campi del pianeta; il quartiere si allarga con i livelli.${x?.up > Date.now() ? ` In costruzione il livello ${x.v + 1}, finisce ${when(x.up)}.` : ''}`; }
    if (k === 'free') return `<b>Campo libero</b>Ne restano ${p.fields ? Math.max(0, p.fields.max - p.fields.used) : 0}: qui può crescere un edificio.`;
    if (!I[k]) return '';
    return `<b>${WORLD.name(i, k, p.l[k]).replace(/<[^>]+>/g, '')}</b>${m >= 0 ? `Produce ${num(pr[m])} ogni ora. ` : ''}${I[k].q === 'b' && k !== 'dock' ? `Occupa ${num(p.l[k] || 0)} camp${p.l[k] === 1 ? 'o' : 'i'}. ` : ''}${s >= 0 ? `Pieno al ${Math.round(clampPct(p.res[s] / capacity(p.l[k])))}%. ` : ''}${j ? `In costruzione${I[k].q === 'b' ? ` il livello ${j.n}` : `: ${num(j.n)}`}, finisce ${when(j.end)}.` : ''}`;
  },
};
const clampPct = x => Math.min(100, Math.max(0, x * 100));
let worldLast = '';
function worldTick() { const w = World.now; if (!w || w.dead || w.fight) return; const d = worldData(Math.min(w.D.i, st.planets.length - 1)), s = worldSig(d); if (s !== worldLast) { worldLast = s; w.set(d); } } // il gioco è cambiato: cambia anche la colonia
let drawn = '', diaryKind = '', beat = 0;
const live1 = () => { const e = $('#live'); if (!e || document.hidden) return; if (Date.now() - swiped < 1500) return; if (pageAt.diary === 'In diretta') { const x = e.querySelector('.deck')?.scrollLeft; e.innerHTML = liveHtml(); if (x) e.querySelector('.deck').scrollLeft = x; } else if (pageAt.diary === 'Adesso') $('#now').innerHTML = nowCard(); };
// Ogni scheda è fatta di pagine affiancate: pg() segna dove comincia una pagina, draw() le mette in un carosello da scorrere di lato.
const pageAt = {}, wide = new Set(); let diaryMore = 25, swiped = 0, touched = 0, fit = null;
const roll = () => document.querySelector('#roll'), leaves = () => [...document.querySelectorAll('#roll>.pg')];
function draw() {
  if (drawn === tab && Date.now() - swiped < 300) { clearTimeout(draw.wait); draw.wait = setTimeout(draw, 400); return; } // non si ridisegna mentre il dito sfoglia
  const key = d => d.querySelector('summary').textContent.replace(/[\d:]+/g, ''), was = drawn === tab ? new Map([...document.querySelectorAll('#app details')].map(d => [key(d), d.open])) : new Map(), decks = drawn === tab ? [...document.querySelectorAll('.deck')].map(x => x.scrollLeft) : []; // quello che hai aperto resta aperto
  const parts = V[tab]().split(/<hr class="pg" data-p="([^"]*)">/), names = parts.filter((_, i) => i % 2), kin = NAV.find(([k, , , sub]) => sub.some(x => x[0] === tab))?.[3] || [];
  $('#app').innerHTML = `${kin.length > 1 ? `<div class="seg">${kin.map(([k, t]) => `<button data-do="tab" data-t="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div>` : ''}${kin.length > 1 ? parts[0].replace(/<h1>[^<]*<\/h1>/, m => names.length ? '' : m) : parts[0]}${names.length ? `<div class="tabs chips">${names.map(n => `<button data-do="page" data-p="${n}">${n}</button>`).join('')}</div><div id="roll">${names.map((n, i) => `<section class="pg" data-p="${n}" aria-label="${n}">${parts[i * 2 + 2]}</section>`).join('')}</div>` : ''}`;
  drawn = tab; clearInterval(beat); if (tab === 'diary') beat = setInterval(live1, 1000); document.querySelectorAll('#app details').forEach(d => { if (was.has(key(d))) d.open = was.get(key(d)); });
  document.querySelectorAll('.deck').forEach((x, i) => { x.scrollLeft = decks[i] || 0; });
  for (const e of document.querySelectorAll('#app p, #app .mut, #app .job span')) if (e.textContent.length > 150 && !e.querySelector('button,input,select,.cut') && !e.closest('.cut,#live,#now,summary,.next,.pilot,.whole')) { e.classList.add('cut'); if (wide.has(e.textContent.slice(0, 60))) e.classList.add('all'); } // i testi lunghi si aprono con un tocco
  if (names.length) { turnTo(names.includes(pageAt[tab]) ? pageAt[tab] : names[0]); const R = roll(); fit?.disconnect(); if (window.ResizeObserver) { fit = new ResizeObserver(tall); leaves().forEach(x => fit.observe(x)); } let end = 0; R.addEventListener('scroll', () => { finger(); tall(true); clearTimeout(end); end = setTimeout(() => { if (R.isConnected) { R.scrollTop = 0; tall(); } }, 120); }, { passive: true }); }
  if (st.auto) head(); else $('#top').hidden = true;
  $('#nav').innerHTML = NAV.map(([k, t, d, sub]) => `<button data-do="tab" data-t="${k}" ${sub.some(x => x[0] === tab) ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${t}</button>`).join('');
}
// La pagina che si vede: il carosello prende la sua altezza e il suo nome si accende in alto.
const finger = () => { if (Date.now() - touched < 1500) swiped = Date.now(); };
function tall(moved) {
  const R = roll(), L = leaves(); if (!R || !R.clientWidth) return; const i = Math.min(L.length - 1, Math.max(0, Math.round(R.scrollLeft / R.clientWidth))), n = L[i].dataset.p; R.style.height = `${L[i].offsetHeight}px`;
  if (R.dataset.p === n) return; R.dataset.p = n; const old = pageAt[tab]; pageAt[tab] = n;
  for (const b of document.querySelectorAll('.tabs button')) { const on = b.dataset.p === n; b.setAttribute('aria-pressed', on); if (on) { const c = b.parentElement; c.scrollLeft = b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2; } }
  if (moved === true && old && old !== n) { const y = document.querySelector('.tabs').offsetTop - 70; if (scrollY > y) scrollTo(0, Math.max(0, y)); }
  if (tab === 'diary' && n === 'Cronologia' && st.diary?.[0]?.at > (st.diarySeen || 0)) { st.diarySeen = Date.now(); save(); }
}
function turnTo(n, soft) { const R = roll(), i = leaves().findIndex(x => x.dataset.p === n); if (!R || i < 0) return; R.scrollLeft = i * R.clientWidth; tall(soft); }
const int = x => Math.max(0, parseInt(String(x).replace(/[.\s]/g, ''), 10) || 0);
function ask(title, body, ok, onOk) {
  $('#dlg').innerHTML = `<form method="dialog"><h2 style="margin-top:0">${title}</h2>${body}<div class="btns"><button class="p" value="ok">${ok}</button><button value="no" formnovalidate>Chiudi</button></div></form>`;
  $('#dlg').onclose = () => { if ($('#dlg').returnValue === 'ok') onOk(); }; $('#dlg').returnValue = ''; $('#dlg').showModal();
}
function planetForm(i) {
  const p = st.planets[i] || { name: `Colonia ${st.planets.length}`, temp: 40 };
  ask(i === undefined ? 'Nuovo pianeta' : 'Modifica pianeta', `<label>Nome<input id="pn" maxlength="30" required value="${esc(p.name)}"></label><label>Temperatura massima in °C<input id="pt" type="number" min="-200" max="300" required value="${p.temp}"></label>${i ? '<label><input type="checkbox" id="pd" style="width:24px;min-height:24px;vertical-align:middle"> Elimina questo pianeta</label>' : ''}`, 'Salva', () => {
    const name = $('#pn').value, temp = parseInt($('#pt').value, 10) || 0;
    if (i === undefined) { st.planets.push(newPlanet(name, temp)); const m = st.planets[0].l; if (m.colony) m.colony--; }
    else if (i && $('#pd').checked) { st.planets.splice(i, 1); st.jobs = st.jobs.filter(j => j.pi !== i).map(j => j.pi > i ? { ...j, pi: j.pi - 1 } : j); pi = 0; }
    else Object.assign(p, { name, temp });
    commit();
  });
}
const DO = {
  dropplanet(d) { const p = st.planets[+d.i]; if (p && +d.i !== home()) { p.drop = Date.now(); delete p.keep; } best = null; save(); draw(); },
  heroes() { st.heroes = st.heroes === false; save(); draw(); },
  keepplanet(d) { const p = st.planets[+d.i]; if (p) { p.keep = 1; delete p.drop; } best = null; save(); draw(); },
  diarydays(d) { st.diaryDays = +d.n; save(); draw(); },
  diarykind(d) { diaryKind = d.k; draw(); },
  film(d) { const x = (st.fights || []).find(y => y.id === d.id)?.film; if (x) showFilm(x); },
  tg(d) { showTg(d.old ? st.tgPrev || Date.now() - 24 * H : tgFrom()); },
  voicetry() { voiceTry(); },
  reads() { const a = $('#rdA').value.trim(), b = $('#rdB').value.trim(); if (!a || !b) return; st.reads = { ...st.reads, [a]: b }; save(); draw(); voiceTry(`${a}.`); },
  unread(d) { delete st.reads?.[d.k]; save(); draw(); },
  filmtest(d) { showFilm(FILMS[d.k]()); },
  filmrep(d) { const r = (st.reports || []).find(y => y.id === d.id), v = r && (custom[r.id] || verdict(r)), s = seat(pi); if (v?.fleet) showFilm(filmSim(r.at, { units: known(v.fleet), ...military(s.tech, s.cls) }, { units: known({ ...r.fleet, ...r.def }), ...military(r.tech || {}, r.cls) }, { who: ['Tu', r.name], res: r.res, pct: r.pct })); },
  raidon() { st.pilot.raid = { ...st.pilot.raid, m: 1 }; save(); draw(); },
  world(d) { World.open(WORLD.get(+d.i), WORLD); },
  pick(d) { pi = +d.i; const x = $('.chips').scrollLeft; draw(); $('.chips').scrollLeft = x; },
  see1(d) { pi = +d.i; pageAt.plan = 'Pianeta'; tab = 'plan'; draw(); scrollTo(0, 0); },
  forecast() { foreHtml = foreText(); $('#fore').innerHTML = foreHtml; },
  go(d) { const [t, s] = d.tip.split('|'); hint = { t, s, until: Date.now() + 60000 }; const a = (best || []).find(x => x.b.includes(`data-q="${esc(d.q)}"`)); if (a) { const now = Date.now(); st.did = { ...Object.fromEntries(Object.entries(st.did || {}).filter(x => now - x[1] < 480000)), [a.t]: now }; best = null; save(); } if (native?.go) native.go(d.q.replace('type=N', `type=${Date.now() % 1e9}`)); bar(); },
  tab(d) { if (d.p) pageAt[d.t] = d.p; else if (d.t === tab) delete pageAt[tab]; tab = d.t; draw(); scrollTo(0, 0); },
  page(d) { turnTo(d.p, true); },
  diarymore() { diaryMore += 25; draw(); },
  order(d) {
    const o = JSON.parse(d.o); if (o.pend.mate) o.args.push(+$('#mate')?.value || 0);
    const go = () => { st.order = { ...o, at: Date.now() }; save(); native.pilotNow(); hint = { t: o.pend.t, s: 'Lo sto facendo: l\'esito è in Auto, Stato', until: Date.now() + 20000 }; bar(); showPilot(); };
    if (d.w) ask(esc(o.pend.t), `<p>${esc(d.w)}</p>`, 'Conferma', go); else go();
  },
  update() { native.update(); },
  timer(d) { const m = d.m === '0' ? 0 : Math.min(int($('#tmin').value), 2880); st.timer = m ? Date.now() + m * 60000 : 0; commit(); },
  pilotnow() { st.full = 0; save(); native.pilotNow(); hint = { t: 'Autopilota al lavoro', s: 'Il giro dura da pochi secondi a qualche minuto', until: Date.now() + 15000 }; bar(); },
  pilotall() {
    ask('Tutto in automatico?', '<p>Il coach gioca al posto tuo per l\'obiettivo del Piano: costruisce, vola, spia e attacca, anche giocatori attivi. Chi viene attaccato può rispondere. Le fasce orarie che hai già scelto restano.</p>', 'Accendi tutto', () => {
      st.pilot = Object.fromEntries(Object.keys(JOBS).map(k => [k, { ...dayBand(), ...st.pilot?.[k], ...(st.pilot?.[k]?.m ? {} : st.rest && (!GUARDS.includes(k) || st.rest.all) ? { ...dayBand(), m: 2 } : { m: 1 }) }])); st.pilotPause = false; st.full = 0;
      if (!st.guard) { st.guard = 5; native.guard(5); }
      st.due = 0; native.pilot(1); best = null; commit();
    });
  },
  battery() { native.askBattery(); },
  allyon() { st.allyOn = !st.allyOn; best = null; commit(); },
  copy() {
    const x = document.createElement('textarea'); x.value = pagesText(); document.body.append(x); x.select(); const ok = document.execCommand('copy'); x.remove();
    ask(ok ? 'Copiato' : 'Copia non riuscita', ok ? '<p>Apri la chat con Claude, tieni premuto sul campo del messaggio e tocca Incolla.</p>' : '<p>Usa Manda le pagine e scegli Claude o un\'app per le note.</p>', 'Ok', () => {});
  },
  gift() { const t = strategyText(); if (native?.share) native.share(t); else ask('Strategia', `<textarea readonly rows="12" style="width:100%">${esc(t)}</textarea>`, 'Ok', () => {}); },
  msgnow() { st.msgNow = Date.now(); for (const t of threats()) if (st.warned?.[t.id] < 0) delete st.warned[t.id]; commit(); native.pilotNow(); },
  pages() {
    native.share(pagesText());
    ask('Pagine mandate?', '<p>Se le hai mandate, le tolgo dalla lista.</p>', 'Sì, mandate', () => { st.sent = { ...st.sent, ...Object.fromEntries(Object.keys(st.pages).map(k => [k, st.game])) }; st.pages = {}; commit(); });
  },
  check() { st.check = { on: true, from: Date.now(), i: 0, r: [] }; tour = null; commit(); native.pilotNow(); },
  pilotpause() { st.pilotPause = !st.pilotPause; st.due = 0; native.pilot(autoOn() ? 1 : -1); commit(); },
  ringtest() { st.test = Date.now() + 5000; save(); },
  see() { native.askSee(); },
  listen() { native.askListen(); },
  diag() { native.share(situation()); },
  mail() { const on = !st.mail?.code; if (!on) return ask('Fermare l\'invio?', '<p>Claude non riceve più la situazione da solo.</p>', 'Ferma', () => { st.mail = null; commit(); }); st.mail = { code: 'c' + [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('') }; commit(); native.share(MAILTEXT()); },
  mailcode() { native.share(MAILTEXT()); },
  mailgh() {
    const k = ($('#ghkey')?.value || '').trim(), stop = (t, s) => ask(t, `<p>${esc(s)}</p>`, 'Ho capito', () => {}); if (!/^github_pat_\w{20,}$/.test(k)) return stop('Permesso non valido', 'Incolla il codice intero: comincia con github_pat_.');
    github(k, 'GET', '/user', null, (no, x) => { if (no) return stop('Non collegato', no); let u = ''; try { u = JSON.parse(x.responseText).login; } catch (e) {} if (!/^[\w-]{1,39}$/.test(u)) return stop('Non collegato', 'GitHub ha risposto in modo inatteso');
      github(k, 'GET', `/repos/${u}/${DEPOT}`, null, (no, x) => { if (no) return stop('Non collegato', no); let p; try { p = JSON.parse(x.responseText); } catch (e) {} if (p?.private !== true) return stop('Deposito pubblico', `Rendi privato ${DEPOT} su GitHub, poi riprova.`);
        st.mail = { code: st.mail?.code || 'c' + [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join(''), gh: { u, t: k } }; mailing = 0; mail(); commit(); }); });
  },
  forumin() { if (st.forum) st.forum.at = st.forum.try = 0; native.openForum(); }, forumnow() { forum(Date.now(), 1); }, forumoff() { const f = st.forum ||= { L: [], seen: {}, in: {} }; f.off = !f.off; commit(); },
  mailnow() { st.mail = { ...st.mail, at: 0, no: '' }; mail(); commit(); },
  ogame() { native ? native.openGame() : open('https://lobby.ogame.gameforge.com'); },
  start(d) {
    const x = steps[d.i], m = Math.max(1, Math.round(x.dur * 60)), q = I[x.id].q;
    ask(label(x), `<p class="mut">Avvialo in OGame, poi copia qui la durata che vedi nel gioco.</p><div class="three"><label>Giorni<input id="jd" inputmode="numeric" value="${Math.floor(m / 1440)}"></label><label>Ore<input id="jh" inputmode="numeric" value="${Math.floor(m % 1440 / 60)}"></label><label>Minuti<input id="jm" inputmode="numeric" value="${m % 60}"></label></div>`, 'Conferma', () => {
      accrue(pi); const p = st.planets[pi]; p.res = p.res.map((r, k) => Math.max(0, r - x.cost[k]));
      const busy = Math.max(Date.now(), ...st.jobs.filter(j => j.q === q && (q === 'r' || j.pi === pi)).map(j => j.end));
      st.jobs.push({ k: Date.now(), id: x.id, n: x.n, q, pi, cost: x.cost, end: busy + (int($('#jd').value) * 24 + int($('#jh').value) + int($('#jm').value) / 60) * H }); commit();
    });
  },
  cancel(d) { const j = st.jobs.find(x => x.k == d.k); if (j) ask('Annullare?', `<p>${label(j)}: le risorse tornano disponibili.</p>`, 'Annulla lavoro', () => { const p = st.planets[j.pi]; p.res = p.res.map((r, k) => r + j.cost[k]); st.jobs = st.jobs.filter(x => x !== j); commit(); }); },
  res() { const p = st.planets[pi]; ask('Risorse attuali', ['Metallo', 'Cristallo', 'Deuterio'].map((x, i) => `<label>${x}<input inputmode="numeric" id="r${i}" value="${Math.floor(p.res[i])}"></label>`).join(''), 'Salva', () => { p.res = [0, 1, 2].map(i => int($(`#r${i}`).value)); p.at = Date.now(); commit(); }); },
  cargo() { const c = cargos(sim(pi), [0, 1, 2].map(i => int($(`#c${i}`).value)), +$('#pct').value); $('#cout').textContent = `Bottino fino a ${num(c.loot)}: ${num(c.small)} cargo leggeri oppure ${num(c.large)} pesanti.`; },
  simula(d) {
    const r = st.reports.find(x => x.id === d.id), f = {}; document.querySelectorAll('details[open] [data-sim]').forEach(e => { if (e.closest('details').contains(document.querySelector(`[data-do=simula][data-id="${CSS.escape(d.id)}"]`))) f[e.dataset.sim] = Math.min(int(e.value), 1e6); });
    if (!r || !total(f)) return; focus = r.id; custom = { [r.id]: tryFleet(seat(pi), r, f, st.server || {}, 10) }; draw();
  },
  recall() { const a = hms('ra'), b = hms('rb'); if (a === null || b === null) { $('#rout').textContent = 'Scrivi partenza e orario dell\'attacco, per esempio 21.05.30.'; return; } const imp = b < a ? b + 86400 : b; $('#rout').textContent = `Richiama alle ${showT(recallAt(a, imp, int($('#rc').value)))}. Il volo deve durare più di ${dur((recallAt(a, imp, int($('#rc').value)) - a) / 3600)}, altrimenti arriva prima.`; },
  counter() { const a = hms('ka'), b = hms('kb'), c = hms('kc'); if (a === null || b === null || c === null) { $('#kout').textContent = 'Scrivi i tre valori, per esempio 21.05.30.'; return; } $('#kout').textContent = `La sua flotta rientra alle ${showT(a + b)}. Parti alle ${showT(a + b - c + 3)} per arrivare 3 secondi dopo.${b < c ? ' Il tuo volo è più lungo del suo: devi partire prima che ti colpisca.' : ''}`; },
  colonize() { planetForm(); }, addp() { planetForm(); }, editp(d) { planetForm(+d.i); },
};
const hms = id => { const m = $('#' + id).value.trim().match(/^(\d{1,2})[.:, ](\d{1,2})(?:[.:, ](\d{1,2}))?$/); return !m || m[1] > 23 || m[2] > 59 || m[3] > 59 ? null : m[1] * 3600 + m[2] * 60 + (+m[3] || 0); };
const showT = t => { t = Math.round((t + 172800) % 86400); return [t / 3600, t / 60 % 60, t % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':'); };
const CH = {
  away(e) { st.away = e.value; commit(); },
  free(e) { const t = today().filter(x => x !== e.dataset.id); if (e.checked) t.push(e.dataset.id); st.free = { day: new Date().toDateString(), ids: t }; save(); },
  lvl(e) { const k = e.dataset.id, v = Math.min(int(e.value), I[k].q === 's' ? 1e9 : 60); accrue(pi); (I[k].q === 'r' ? st.tech : st.planets[pi].l)[k] = v; e.value = v; save(); },
  pilot(e) {
    st.full = 0; // una scelta nuova vale dal prossimo giro
    const k = e.dataset.k, c = st.pilot?.[k], own = c?.a && !(c.a === '23:00' && c.z === '07:30'); st.pilot = { ...st.pilot, [k]: { ...(own ? { a: c.a, z: c.z } : dayBand()), m: st.rest && c?.m !== 1 && c?.m !== 2 && +e.value === 1 && !GUARDS.includes(k) ? 2 : +e.value } }; if (+e.value) st.pilotPause = false;
    if (k === 'save' && +e.value && !st.guard) { st.guard = 5; native.guard(5); } // senza guardia un attacco si scoprirebbe tardi
    st.due = 0; native.pilot(autoOn() ? 1 : -1); best = null; commit();
  },
  msgtext(e) { st.msgText = +e.value; save(); },
  burn(e) { st.burn = !!e.value; save(); },
  tell(e) { st.tell = e.value; save(); },
  siren(e) { st.siren = e.value; save(); },
  chat(e) { st.chat = e.value; save(); },
  voice(e) { const k = e.dataset.k; st.voice = { ...st.voice, [k]: k === 'r' ? +e.value : e.value, ...(k === 'e' ? { v: '' } : {}) }; save(); if (k === 'e') { voiceList = null; voiceDue = true; native.askVoices(e.value); draw(); } else voiceTry(); },
  slow(e) { st.slow = +e.value; save(); },
  fast(e) { st.fast = !!e.value; if (autoOn()) native.pilot(1); save(); },
  prey(e) { st.prey = { ...st.prey, [e.dataset.k]: e.dataset.k === 'str' ? +e.value : e.value }; best = null; save(); },
  pace(e) { st.pace = +e.value; save(); },
  pilottime(e) { if (/^\d\d:\d\d$/.test(e.value)) { st.pilot[e.dataset.k][e.dataset.e] = e.value; st.full = 0; st.due = 0; native.pilot(autoOn() ? 1 : -1); best = null; commit(); } },
  rest(e) { setRest(e.value ? {} : null); },
  resttime(e) { if (/^\d\d:\d\d$/.test(e.value)) setRest({ [e.dataset.e]: e.value }); },
  restall(e) { if (e.value) st.burn = false; else delete st.burn; setRest({ all: !!e.value }); },
  guard(e) { st.guard = +e.value; native.guard(st.guard); commit(); },
  set(e) { const k = e.dataset.k; st.planets.forEach((_, i) => accrue(i)); st[k] = /speed/.test(k) ? +e.value : e.value; save(); },
  goal(e) { st.goal = e.value === 'item' ? { id: 'cruiser', n: 10 } : e.value; commit(); },
  gid(e) { st.goal = { id: e.value, n: e.value !== 'planets' && I[e.value].q === 's' && !I[e.value].max ? 10 : 1 }; if (e.value === 'planets') st.goal.n = st.planets.length + 1; commit(); },
  gn(e) { const k = st.goal.id, max = k === 'planets' ? 15 : I[k].max || (I[k].q === 's' ? 1e6 : 40); st.goal.n = Math.min(max, Math.max(1, int(e.value))); commit(); },
};
addEventListener('click', e => { const b = e.target.closest('[data-do]'), c = !b && e.target.closest('.cut'); if (c) { e.preventDefault(); const k = c.textContent.slice(0, 60); wide.has(k) ? wide.delete(k) : wide.add(k); c.classList.toggle('all'); } if (b) { swiped = 0; DO[b.dataset.do](b.dataset); } });
for (const k of ['touchstart', 'touchmove', 'touchend']) addEventListener(k, () => { touched = Date.now(); }, { passive: true });
addEventListener('scroll', e => { if (e.target.classList?.contains('deck')) finger(); }, true);
addEventListener('change', e => { const f = CH[e.target.dataset.ch]; if (f) { swiped = 0; f(e.target); } });
const refresh = () => { if (st && !$('#dlg').open && !document.hidden) { if (tick()) save(); if (['plan', 'diary'].includes(tab) && !document.activeElement?.matches('input,select')) draw(); } };
setInterval(refresh, 30000); setInterval(() => { openRound(); showPilot(); worldTick(); if ($('#pstate') && !document.hidden && st.check?.on && document.activeElement?.tagName !== 'SELECT') draw(); }, 3000); document.addEventListener('visibilitychange', refresh);

if (!st) { st = { speed: 1, rspeed: 1, cls: 'none', goal: 'guided', sleep: '23:00', daily: '18:07', tech: {}, planets: [newPlanet('Pianeta madre', 40)], jobs: [] }; tab = 'setup'; }
if (st.pilot && !st.pilot.fix && st.pilot.save?.m) st.pilot.fix = { a: '23:00', z: '07:30', m: 1 }; // chi aveva già l'autopilota: riparazioni e rifornimenti partono accesi
if (st.rest && st.sleep === '23:00' && (st.wake || '07:30') === '07:30') { st.sleep = st.rest.a; st.wake = st.rest.z; }
if (st.pilot && !st.pilot.rew && (st.pilot.b?.m || st.pilot.save?.m)) st.pilot.rew = st.pilot.b?.m ? { ...st.pilot.b } : { ...dayBand(), m: st.rest ? 2 : 1 }; // premi: accesi con gli stessi orari degli Edifici
if (st.pilot) for (const [k, from] of [['mer', 'b'], ['ipm', 'raid'], ['look', 'save']]) if (!st.pilot[k] && st.pilot[from]?.m) st.pilot[k] = { ...st.pilot[from] }; // attività nuove: accese con gli orari di quella più vicina
st.daily ??= '18:07';
if (st.pilot?.save?.m && !st.pilot.msg) st.pilot.msg = { ...st.pilot.save }; // chi ha già la protezione accesa ha anche il messaggio: chiesto dal giocatore, si spegne in Autopilota
tune(true); tick(); save(); draw();
bar();
if (!native && tab === 'setup') ask('Benvenuto', '<p>Imposta l\'universo, copia i livelli, poi segui il Piano.</p>', 'Inizia', () => {});
