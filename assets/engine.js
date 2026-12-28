// Formule e pianificatore di OGame. Nessun accesso al DOM: gira anche in Node per i test.
// q: b = edifici, r = ricerca, s = cantiere. c = costo base [metallo, cristallo, deuterio], f = fattore per livello.
const VERSION = 9; // aumentala a ogni pubblicazione: le app installate scaricano solo versioni più alte
const I = {
  metal: { n: 'Miniera di metallo', q: 'b', c: [60, 15, 0], f: 1.5 },
  crystal: { n: 'Miniera di cristallo', q: 'b', c: [48, 24, 0], f: 1.6 },
  deut: { n: 'Sintetizzatore di deuterio', q: 'b', c: [225, 75, 0], f: 1.5 },
  solar: { n: 'Centrale solare', q: 'b', c: [75, 30, 0], f: 1.5 },
  fusion: { n: 'Centrale a fusione', q: 'b', c: [900, 360, 180], f: 1.8, p: { deut: 5, energy: 3 } },
  robot: { n: 'Fabbrica dei robot', q: 'b', c: [400, 120, 200], f: 2 },
  nanite: { n: 'Fabbrica dei naniti', q: 'b', c: [1e6, 5e5, 1e5], f: 2, p: { robot: 10, computer: 10 } },
  shipyard: { n: 'Cantiere spaziale', q: 'b', c: [400, 200, 100], f: 2, p: { robot: 2 } },
  lab: { n: 'Laboratorio di ricerca', q: 'b', c: [200, 400, 200], f: 2 },
  mStore: { n: 'Deposito di metallo', q: 'b', c: [1000, 0, 0], f: 2 },
  cStore: { n: 'Deposito di cristallo', q: 'b', c: [1000, 500, 0], f: 2 },
  dStore: { n: 'Serbatoio di deuterio', q: 'b', c: [1000, 1000, 0], f: 2 },

  energy: { n: 'Tecnologia energetica', q: 'r', c: [0, 800, 400], f: 2, p: { lab: 1 } },
  laser: { n: 'Tecnologia dei laser', q: 'r', c: [200, 100, 0], f: 2, p: { lab: 1, energy: 2 } },
  ion: { n: 'Tecnologia ionica', q: 'r', c: [1000, 300, 100], f: 2, p: { lab: 4, laser: 5, energy: 4 } },
  hyper: { n: 'Tecnologia iperspaziale', q: 'r', c: [0, 4000, 2000], f: 2, p: { lab: 7, energy: 5, shield: 5 } },
  plasma: { n: 'Tecnologia dei plasma', q: 'r', c: [2000, 4000, 1000], f: 2, p: { lab: 4, energy: 8, laser: 10, ion: 5 } },
  combustion: { n: 'Propulsore a combustione', q: 'r', c: [400, 0, 600], f: 2, p: { lab: 1, energy: 1 } },
  impulse: { n: 'Propulsore a impulso', q: 'r', c: [2000, 4000, 600], f: 2, p: { lab: 2, energy: 1 } },
  hyperDrive: { n: 'Propulsore iperspaziale', q: 'r', c: [10000, 20000, 6000], f: 2, p: { lab: 7, hyper: 3 } },
  spy: { n: 'Tecnologia per lo spionaggio', q: 'r', c: [200, 1000, 200], f: 2, p: { lab: 3 } },
  computer: { n: 'Tecnologia informatica', q: 'r', c: [0, 400, 600], f: 2, p: { lab: 1 } },
  astro: { n: 'Astrofisica', q: 'r', c: [4000, 8000, 4000], f: 1.75, p: { lab: 3, spy: 4, impulse: 3 } },
  weapon: { n: 'Tecnologia delle armi', q: 'r', c: [800, 200, 0], f: 2, p: { lab: 4 } },
  shield: { n: 'Tecnologia degli scudi', q: 'r', c: [200, 600, 0], f: 2, p: { lab: 6, energy: 3 } },
  armour: { n: 'Tecnologia delle corazze', q: 'r', c: [1000, 0, 0], f: 2, p: { lab: 2 } },

  smallCargo: { n: 'Cargo leggero', q: 's', c: [2000, 2000, 0], p: { shipyard: 2, combustion: 2 } },
  largeCargo: { n: 'Cargo pesante', q: 's', c: [6000, 6000, 0], p: { shipyard: 4, combustion: 6 } },
  probe: { n: 'Sonda spia', q: 's', c: [0, 1000, 0], p: { shipyard: 3, combustion: 3, spy: 2 } },
  colony: { n: 'Colonizzatrice', q: 's', c: [10000, 20000, 10000], p: { shipyard: 4, impulse: 3 } },
  recycler: { n: 'Riciclatrice', q: 's', c: [10000, 6000, 2000], p: { shipyard: 4, combustion: 6, shield: 2 } },
  sat: { n: 'Satellite solare', q: 's', c: [0, 2000, 500], p: { shipyard: 1 } },
  lightFighter: { n: 'Caccia leggero', q: 's', c: [3000, 1000, 0], p: { shipyard: 1, combustion: 1 } },
  heavyFighter: { n: 'Caccia pesante', q: 's', c: [6000, 4000, 0], p: { shipyard: 3, armour: 2, impulse: 2 } },
  cruiser: { n: 'Incrociatore', q: 's', c: [20000, 7000, 2000], p: { shipyard: 5, impulse: 4, ion: 2 } },
  battleship: { n: 'Nave da battaglia', q: 's', c: [45000, 15000, 0], p: { shipyard: 7, hyperDrive: 4 } },
  battlecruiser: { n: 'Incrociatore da battaglia', q: 's', c: [30000, 40000, 15000], p: { shipyard: 8, hyper: 5, hyperDrive: 5, laser: 12 } },
  bomber: { n: 'Bombardiere', q: 's', c: [50000, 25000, 15000], p: { shipyard: 8, impulse: 6, plasma: 5 } },
  destroyer: { n: 'Corazzata', q: 's', c: [60000, 50000, 15000], p: { shipyard: 9, hyperDrive: 6, hyper: 5 } },

  rocket: { n: 'Lanciamissili', q: 's', d: 1, c: [2000, 0, 0], p: { shipyard: 1 } },
  lightLaser: { n: 'Laser leggero', q: 's', d: 1, c: [1500, 500, 0], p: { shipyard: 2, energy: 1, laser: 3 } },
  heavyLaser: { n: 'Laser pesante', q: 's', d: 1, c: [6000, 2000, 0], p: { shipyard: 4, energy: 3, laser: 6 } },
  gauss: { n: 'Cannone Gauss', q: 's', d: 1, c: [20000, 15000, 2000], p: { shipyard: 6, energy: 6, weapon: 3, shield: 1 } },
  ionCannon: { n: 'Cannone ionico', q: 's', d: 1, c: [5000, 3000, 0], p: { shipyard: 4, ion: 4 } },
  plasmaCannon: { n: 'Cannone al Plasma', q: 's', d: 1, c: [50000, 50000, 30000], p: { shipyard: 8, plasma: 7 } },
  smallDome: { n: 'Cupola scudo piccola', q: 's', d: 1, max: 1, c: [10000, 10000, 0], p: { shipyard: 1, shield: 2 } },
  largeDome: { n: 'Cupola scudo potenziata', q: 's', d: 1, max: 1, c: [50000, 50000, 0], p: { shipyard: 6, shield: 6 } },
};
const MINES = ['metal', 'crystal', 'deut'], STORES = ['mStore', 'cStore', 'dStore'];

const PHASES = [
  { n: 'Partenza', why: 'Miniere ed energia prima di tutto: ogni ora di produzione persa qui pesa dopo.', t: { metal: 6, crystal: 4, deut: 3, robot: 2 } },
  { n: 'Primi cargo e sonde', why: 'Con cargo e sonde puoi raccogliere risorse dai giocatori inattivi: è la spinta più forte a inizio partita.', t: { smallCargo: 5, probe: 3 } },
  { n: 'Difesa di base', why: 'Poche difese economiche bastano a scoraggiare chi cerca bersagli facili.', t: { rocket: 15, lightLaser: 10 } },
  { n: 'Prima colonia', why: 'Un secondo pianeta aumenta produzione e punti più di qualsiasi miniera avanzata.', t: { planets: 2 } },
  { n: 'Raccolta e spedizioni', why: 'Cargo pesanti per inattivi e spedizioni, riciclatrici per i detriti.', t: { spy: 6, computer: 4, largeCargo: 10, recycler: 3 } },
  { n: 'Impero a 4 pianeti', why: 'Più pianeti significa più miniere che rendono in fretta.', t: { planets: 4 } },
  { n: 'Prima flotta da combattimento', why: 'Incrociatori contro lanciamissili e caccia leggeri; i caccia fanno da scudo.', t: { weapon: 5, shield: 5, armour: 5, lightFighter: 40, cruiser: 15 } },
  { n: 'Economia forte', why: 'La Tecnologia dei plasma aumenta la produzione di tutti i pianeti insieme.', t: { metal: 20, crystal: 17, deut: 14, plasma: 5, planets: 6 } },
  { n: 'Flotta pesante', why: 'Le navi da battaglia sono la spina dorsale della flotta. Da qui salvarla ogni notte è obbligatorio.', t: { weapon: 9, shield: 9, armour: 9, largeCargo: 40, recycler: 15, battleship: 25, battlecruiser: 10 } },
  { n: 'Livelli alti', why: 'Naniti per costruire in fretta, plasma e nuove colonie per crescere.', t: { nanite: 2, plasma: 9, planets: 8, destroyer: 10 } },
];

const lvl = (s, id) => (I[id].q === 'r' ? s.tech[id] : s.p.l[id]) || 0;
const msu = c => c[0] + c[1] * 1.5 + c[2] * 3; // cambio 3:2:1
const curve = n => n * 1.1 ** n;

function cost(id, n) { // per navi e difese n = quantità, altrimenti livello da raggiungere
  const i = I[id];
  if (i.q === 's') return i.c.map(x => x * n);
  if (id === 'astro') return i.c.map(x => Math.round(x * i.f ** (n - 1) / 100) * 100);
  return i.c.map(x => Math.floor(x * i.f ** (n - 1)));
}
function energy(s) {
  const l = s.p.l, k = s.cls === 'collector' ? 1.1 : 1;
  const made = 20 * curve(l.solar || 0) + 30 * (l.fusion || 0) * (1.05 + 0.01 * (s.tech.energy || 0)) ** (l.fusion || 0) + (l.sat || 0) * satEnergy(s);
  const used = Math.ceil(10 * curve(l.metal || 0)) + Math.ceil(10 * curve(l.crystal || 0)) + Math.ceil(20 * curve(l.deut || 0));
  return { made: Math.floor(made * k), used };
}
const satEnergy = s => Math.max(1, Math.floor((s.p.temp + 140) / 6));
function production(s, full) { // all'ora
  const l = s.p.l, e = energy(s), pl = s.tech.plasma || 0;
  const eff = full || !e.used ? 1 : Math.min(1, e.made / e.used);
  const cl = s.cls === 'collector' ? 0.25 : 0;
  const base = [30 * curve(l.metal || 0), 20 * curve(l.crystal || 0), 10 * curve(l.deut || 0) * (1.44 - 0.004 * s.p.temp)];
  const out = base.map((b, i) => b * eff * (1 + cl + pl * [0.01, 0.0066, 0.0033][i]));
  out[0] += 30; out[1] += 15; out[2] -= 10 * curve(l.fusion || 0);
  return out.map((x, i) => x * s.speed * (s.p.k?.[i] || 1)); // k = produzione reale letta dal gioco / formula
}
const capacity = n => 5000 * Math.floor(2.5 * Math.exp(20 * (n || 0) / 33));
const caps = s => STORES.map(x => capacity(s.p.l[x]));

function duration(s, id, n) { // ore
  const i = I[id], c = cost(id, n), mc = c[0] + c[1], l = s.p.l;
  if (i.q === 'r') return mc / (1000 * (1 + (l.lab || 0)) * s.rspeed) * (s.cls === 'explorer' ? 0.75 : 1);
  const nan = 2 ** (l.nanite || 0) * s.speed;
  if (i.q === 's') return mc / (2500 * (1 + (l.shipyard || 0)) * nan);
  return mc / (2500 * (id === 'nanite' ? 1 : Math.max(4 - (n - 1) / 2, 1)) * (1 + (l.robot || 0)) * nan);
}

const withLevel = (s, id, n) => I[id].q === 'r' ? { ...s, tech: { ...s.tech, [id]: n } } : { ...s, p: { ...s.p, l: { ...s.p.l, [id]: n } } };
function apply(s, st) {
  if (st.id === 'colonize') return { ...s, nPlanets: s.nPlanets + 1, p: { ...s.p, l: { ...s.p.l, colony: Math.max(0, (s.p.l.colony || 0) - 1) } } };
  return withLevel(s, st.id, I[st.id].q === 's' ? lvl(s, st.id) + st.n : st.n);
}

function missing(s, targets) { // passi mancanti, prerequisiti per primi
  const out = [], have = {};
  const cur = id => have[id] ?? lvl(s, id);
  const need = (id, n) => {
    if (cur(id) >= n) return;
    for (const [p, k] of Object.entries(I[id].p || {})) need(p, k);
    if (I[id].q === 's') out.push({ id, n: n - cur(id) });
    else for (let k = cur(id) + 1; k <= n; k++) out.push({ id, n: k });
    have[id] = n;
  };
  for (const [id, n] of Object.entries(targets)) {
    if (id !== 'planets') { need(id, n); continue; }
    if (s.nPlanets < n) {
      need('astro', 2 * s.nPlanets - 1); // una colonia ogni due livelli dispari di Astrofisica
      need('colony', 1);
      out.push({ id: 'colonize', n: s.nPlanets + 1 });
    }
  }
  return out;
}

function energyStep(s) {
  const n = (s.p.l.solar || 0) + 1, k = s.cls === 'collector' ? 1.1 : 1;
  const solarPer = msu(cost('solar', n)) / (20 * (curve(n) - curve(n - 1)) * k);
  const satPer = msu(cost('sat', 1)) / satEnergy(s);
  // I satelliti si perdono negli attacchi: li preferisco solo se costano molto meno.
  if ((s.p.l.shipyard || 0) >= 1 && solarPer > 3 * satPer) {
    const e = energy(s);
    return { id: 'sat', n: Math.max(5, Math.ceil((e.used * 1.08 - e.made) / satEnergy(s))), per: satPer };
  }
  return { id: 'solar', n, per: solarPer };
}
function bestMine(s) {
  const now = msu(production(s, true)), e = energy(s), per = energyStep(s).per;
  return MINES.map(id => {
    const n = lvl(s, id) + 1, a = withLevel(s, id, n), short = Math.max(0, energy(a).used - e.used);
    return { id, n, payback: (msu(cost(id, n)) + short * per) / (msu(production(a, true)) - now) };
  }).sort((a, b) => a.payback - b.payback)[0];
}

function currentGoal(s) {
  if (!s.p.main || s.goal === 'eco') return { n: s.p.main ? 'Crescita economica' : 'Crescita della colonia', why: 'Si costruisce sempre ciò che si ripaga prima.', t: {} };
  if (s.goal !== 'guided') return { n: s.goal.id === 'planets' ? `${s.goal.n} pianeti` : `${I[s.goal.id].n} ${s.goal.n}`, why: 'Obiettivo scelto da te.', t: { [s.goal.id]: s.goal.n } };
  const k = PHASES.findIndex(f => missing(s, f.t).length);
  return k < 0 ? { n: 'Percorso completato', why: 'Continua a far crescere miniere e flotta.', t: {} } : { ...PHASES[k], k };
}

const days = h => h < 48 ? `${Math.max(1, Math.round(h))} ore` : `${Math.round(h / 24)} giorni`;
function nextStep(s) {
  const goal = currentGoal(s), miss = missing(s, goal.t), mine = bestMine(s), prod = production(s);
  let st;
  // Una miniera accorcia l'obiettivo solo se si ripaga prima del tempo che manca per finirlo.
  const left = miss.reduce((a, x) => a + (I[x.id] ? msu(cost(x.id, x.n)) : 0), 0) / msu(prod);
  if (miss.length && (mine.payback >= left || miss[0].id === 'colonize')) st = { ...miss[0], why: `Serve per: ${goal.n}` };
  else {
    st = { id: mine.id, n: mine.n, why: `Si ripaga in ${days(mine.payback)}` };
    const mc = msu(cost(mine.id, mine.n));
    for (const [id, max, k] of [['robot', 10, 0.5], ['nanite', 6, 1]]) {
      const n = lvl(s, id) + 1;
      if (n <= max && !missing(s, I[id].p || {}).length && msu(cost(id, n)) < mc * k) st = { id, n, why: 'Accorcia tutte le costruzioni successive' };
    }
  }
  if (st.id === 'colonize') return st;

  const after = MINES.includes(st.id) ? energy(withLevel(s, st.id, st.n)) : energy(s);
  if (after.made < after.used && st.id !== 'solar') {
    const e = energyStep(s);
    st = { id: e.id, n: e.n, why: 'Senza energia le miniere rallentano' };
  }
  if (I[st.id].q === 's') { // lotti da circa 4 ore di produzione, così non blocchi tutte le risorse
    const unit = cost(st.id, 1), cap = caps(s);
    const fit = Math.min(4 * msu(prod) / msu(unit), ...unit.map((u, i) => u ? cap[i] / u : Infinity));
    st.n = Math.max(1, Math.min(st.n, Math.floor(fit)));
  }
  let c = cost(st.id, st.n);
  const cap = caps(s);
  // Deposito solo se il costo non ci sta, oppure se si riempie in 8 ore e costa meno della mossa in programma: prima vengono le miniere.
  const full = c.findIndex((x, i) => x > cap[i] || (prod[i] * 8 > cap[i] && msu(cost(STORES[i], lvl(s, STORES[i]) + 1)) < msu(c)));
  if (full >= 0) {
    st = { id: STORES[full], n: lvl(s, STORES[full]) + 1, why: 'Il deposito attuale è troppo piccolo' };
    c = cost(st.id, st.n);
  }
  if (c[2] > (s.p.res[2] || 0) && prod[2] <= 0) st = { id: 'deut', n: lvl(s, 'deut') + 1, why: 'Ti serve produzione di deuterio' };
  return st;
}

// Simula i prossimi passi. s.free = ore prima che ogni coda si liberi, s.done = ore prima che un livello in corso sia finito.
// shortcut: la produzione di una miniera conta dall'avvio e non dalla fine lavori, da rifinire se i tempi stimati risultano corti
function plan(s, count) {
  let t = 0, res = [...s.p.res];
  const free = { b: 0, r: 0, s: 0, ...s.free }, done = { ...s.done }, out = [];
  for (let k = 0; k < count; k++) {
    const st = nextStep(s);
    if (st.id === 'colonize') {
      out.push({ ...st, start: Math.max(t, done.colony || 0), dur: 0, cost: [0, 0, 0] });
      s = apply(s, st); continue;
    }
    const q = I[st.id].q, c = cost(st.id, st.n), prod = production(s), cap = caps(s);
    let start = Math.max(t, free[q]);
    for (const p of Object.keys(I[st.id].p || {})) start = Math.max(start, done[p] || 0);
    if (st.id === 'lab') start = Math.max(start, free.r);
    if (q === 'r') start = Math.max(start, done.lab || 0);
    c.forEach((x, i) => { if (x > res[i]) start = Math.max(start, t + (x - res[i]) / prod[i]); });
    const dur = duration(s, st.id, st.n);
    res = res.map((x, i) => Math.max(0, (x >= cap[i] ? x : Math.min(cap[i], x + prod[i] * (start - t))) - c[i]));
    out.push({ ...st, start, dur, cost: c });
    t = start; free[q] = start + dur; done[st.id] = start + dur;
    s = apply(s, st);
  }
  return out;
}

// Dove colonizzare: posizione 8 per campi e metallo, poi le vicine; le fredde rendono di più in deuterio.
function colonyTip(n, home) {
  const [g, sy] = (home || '').split(':'), pos = [8, 9, 7, 8, 10, 6, 14, 15][n - 2] || 8;
  const why = pos >= 13 ? 'fredda, ideale per il deuterio' : pos === 8 ? 'pianeti grandi e bonus sul metallo' : 'buona dimensione e bonus sul metallo';
  return `Posizione ${pos}: ${why}. ${g ? `Resta nella galassia ${g}, a qualche decina di sistemi dal ${sy}, così trasporti e schieramenti costano poco.` : ''} Se esce piccolo, sotto i 160 campi, abbandonalo e riprova.`;
}
function universeTips(u) {
  const t = [];
  t.push(u.speed >= 6 ? `Economia x${u.speed}: le miniere si ripagano in fretta, tieni sempre la coda piena.` : `Economia x${u.speed}: si cresce piano, quindi gli inattivi contano quanto le miniere.`);
  if (u.speedFleetWar) t.push(u.speedFleetWar >= 4 ? `Flotte da guerra x${u.speedFleetWar}: gli attacchi arrivano presto, salva la flotta ogni volta che esci.` : `Flotte da guerra x${u.speedFleetWar}: voli lunghi, il fleetsave notturno è facile da programmare.`);
  if (u.debrisFactor) t.push(`Detriti al ${Math.round(u.debrisFactor * 100)}%: ${u.debrisFactor >= 0.5 ? 'una flotta ferma è un bersaglio ricchissimo, e le riciclatrici rendono molto.' : 'attaccare solo per i detriti rende poco.'}`);
  if (u.defToTF || u.debrisFactorDef) t.push('Anche le difese lasciano detriti: non esagerare con quelle costose.');
  if (u.globalDeuteriumSaveFactor < 1) t.push(`Le flotte consumano solo il ${Math.round(u.globalDeuteriumSaveFactor * 100)}% del deuterio: raid e spedizioni convengono di più.`);
  if (u.bashlimit) t.push(`Massimo ${u.bashlimit} attacchi in 24 ore allo stesso pianeta.`);
  return t;
}
const expeditions = s => (s.tech.astro ? Math.floor(Math.sqrt(s.tech.astro)) : 0) + (s.cls === 'explorer' && s.tech.astro ? 2 : 0);
// Forme di vita: alloggi e cibo (edifici 01 e 02) crescono insieme, poi il meno sviluppato tra quelli che il gioco dà per disponibili.
function lifeform(list) {
  const on = (list || []).filter(x => x.on), base = on.filter(x => x.t % 100 <= 2);
  return (base.length ? base : on).sort((a, b) => a.v - b.v || a.t - b.t)[0];
}
const DAILY = [
  { id: 'dir', n: 'Direttive', d: 'Missioni guidate che regalano risorse. Riscuotile appena completate: seguono quasi le stesse mosse del piano.' },
  { id: 'rew', n: 'Ricompense', d: 'Se nel menu compare Ricompense, c\'è un evento: apri e ritira i premi gratuiti.' },
  { id: 'exp', n: 'Spedizioni', d: 'Portano risorse, navi, oggetti e Materia Oscura. Manda cargo pesanti, una sonda e una nave da combattimento alla posizione 16.' },
  { id: 'far', n: 'Inattivi', d: 'Spia e raccogli dai giocatori (i) e (I) vicini senza flotta né difese.' },
  { id: 'dis', n: 'Scoperta forme di vita', d: 'Dalla Galassia, simbolo del DNA. Serve la ricerca Inviati intergalattici.' },
  { id: 'imp', n: 'Import / Export', d: 'Dal Mercante: un contenitore al giorno in cambio di risorse. Prendilo solo se ne hai in eccesso e non cambiare l\'offerta con Materia Oscura.' },
  { id: 'auc', n: 'Asta', d: 'Oggetti pagati in risorse. Se ti superano, le risorse offerte non tornano: punta poco e solo verso la fine.' },
];

const PAGE = id => I[id].d ? 'Difesa' : I[id].q === 'r' ? 'Ricerca' : I[id].q === 's' && id !== 'sat' ? 'Cantiere' : ['robot', 'nanite', 'shipyard', 'lab'].includes(id) ? 'Strutture' : 'Risorse';

// Difesa pari al bottino di una notte: chi attacca deve perdere più di quanto ruba.
function defence(s) {
  const loot = msu(production(s).map((x, i) => Math.min(caps(s)[i], Math.max(0, x) * 10 + (s.p.res[i] || 0)))) / 2;
  const ok = id => !missing(s, I[id].p).length;
  const mix = [['rocket', .35], ['lightLaser', .25], ['heavyLaser', .1], ['gauss', .15], ['plasmaCannon', .15]].filter(([id]) => ok(id));
  const tot = mix.reduce((a, m) => a + m[1], 0);
  const list = mix.map(([id, w]) => ({ id, n: Math.ceil(loot * w / tot / msu(cost(id, 1))) }));
  for (const [id, min] of [['smallDome', 40000], ['largeDome', 400000]]) if (ok(id) && loot > min) list.push({ id, n: 1 });
  return { loot, list: list.map(x => ({ ...x, have: lvl(s, x.id) })) };
}
function cargos(s, res, pct) {
  const loot = res.reduce((a, b) => a + b, 0) * pct;
  const k = 1 + 0.05 * (s.tech.hyper || 0) + (s.cls === 'collector' ? 0.25 : 0);
  return { loot, small: Math.ceil(loot / (5000 * k)), large: Math.ceil(loot / (25000 * k)) };
}

if (typeof module !== 'undefined') module.exports = { VERSION, expeditions, lifeform, DAILY, colonyTip, universeTips, PAGE, I, PHASES, cost, energy, production, capacity, duration, missing, nextStep, plan, defence, cargos, apply, currentGoal, lvl };
