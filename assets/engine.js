// Formule e pianificatore di OGame. Nessun accesso al DOM: gira anche in Node per i test.
// q: b = edifici, r = ricerca, s = cantiere. c = costo base [metallo, cristallo, deuterio], f = fattore per livello.
const VERSION = 169; // aumentala a ogni pubblicazione: le app installate scaricano solo versioni più alte
const I = {
  metal: { n: 'Miniera di metallo', q: 'b', c: [60, 15, 0], f: 1.5 },
  crystal: { n: 'Miniera di cristallo', q: 'b', c: [48, 24, 0], f: 1.6 },
  deut: { n: 'Sintetizzatore di deuterio', q: 'b', c: [225, 75, 0], f: 1.5 },
  solar: { n: 'Centrale solare', q: 'b', c: [75, 30, 0], f: 1.5 },
  fusion: { n: 'Centrale a fusione', q: 'b', c: [900, 360, 180], f: 1.8, p: { deut: 5, energy: 3 } },
  robot: { n: 'Fabbrica dei robot', q: 'b', c: [400, 120, 200], f: 2 },
  nanite: { n: 'Fabbrica dei naniti', q: 'b', c: [1e6, 5e5, 1e5], f: 2, p: { robot: 10, computer: 10 } },
  shipyard: { n: 'Cantiere spaziale', q: 'b', c: [400, 200, 100], f: 2, p: { robot: 2 } },
  silo: { n: 'Base missilistica', q: 'b', c: [20000, 20000, 1000], f: 2, p: { shipyard: 1 } },
  depot: { n: 'Deposito dell\'alleanza', q: 'b', c: [20000, 40000, 0], f: 2 },
  dock: { n: 'Porto Spaziale', q: 'b', c: [200, 0, 50], f: 5, p: { shipyard: 2 } }, // non occupa campi
  scanner: { n: 'Scanner di anomalie interstellari', q: 'b', c: [90, 45, 15], f: 1.5, p: { astro: 5, shipyard: 5, combustion: 1 } }, // costo letto dalla scheda del gioco
  terraformer: { n: 'Terraformatore', q: 'b', c: [0, 50000, 100000], f: 2, p: { nanite: 1, energy: 12 } },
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
  network: { n: 'Rete di ricerca intergalattica', q: 'r', c: [240000, 400000, 160000], f: 2, p: { lab: 10, computer: 8, hyper: 8 } },
  graviton: { n: 'Tecnologia gravitonica', q: 'r', c: [0, 0, 0], f: 3, p: { lab: 12 } }, // non costa risorse: chiede 300.000 di energia libera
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

  pathfinder: { n: 'Pathfinder', q: 's', c: [8000, 15000, 8000], p: { shipyard: 5, hyperDrive: 2 } },
  reaper: { n: 'Reaper', q: 's', c: [85000, 55000, 20000], p: { shipyard: 10, hyper: 6, hyperDrive: 7, shield: 6 } },
  deathstar: { n: 'Morte Nera', q: 's', c: [5e6, 4e6, 1e6], p: { shipyard: 12, hyper: 6, hyperDrive: 7, graviton: 1 } },
  crawler: { n: 'Crawler', q: 's', c: [2000, 2000, 1000], p: { shipyard: 5, combustion: 4, armour: 4, laser: 4 } },

  rocket: { n: 'Lanciamissili', q: 's', d: 1, c: [2000, 0, 0], p: { shipyard: 1 } },
  lightLaser: { n: 'Laser leggero', q: 's', d: 1, c: [1500, 500, 0], p: { shipyard: 2, energy: 1, laser: 3 } },
  heavyLaser: { n: 'Laser pesante', q: 's', d: 1, c: [6000, 2000, 0], p: { shipyard: 4, energy: 3, laser: 6 } },
  gauss: { n: 'Cannone Gauss', q: 's', d: 1, c: [20000, 15000, 2000], p: { shipyard: 6, energy: 6, weapon: 3, shield: 1 } },
  ionCannon: { n: 'Cannone ionico', q: 's', d: 1, c: [5000, 3000, 0], p: { shipyard: 4, ion: 4 } },
  plasmaCannon: { n: 'Cannone al Plasma', q: 's', d: 1, c: [50000, 50000, 30000], p: { shipyard: 8, plasma: 7 } },
  abm: { n: 'Missili anti balistici', q: 's', d: 1, c: [8000, 0, 2000], p: { silo: 2 } },
  ipm: { n: 'Missili interplanetari', q: 's', d: 1, c: [12500, 2500, 10000], p: { silo: 4, impulse: 1 } },
  smallDome: { n: 'Cupola scudo piccola', q: 's', d: 1, max: 1, c: [10000, 10000, 0], p: { shipyard: 1, shield: 2 } },
  largeDome: { n: 'Cupola scudo potenziata', q: 's', d: 1, max: 1, c: [50000, 50000, 0], p: { shipyard: 6, shield: 6 } },
};
const FIXED = ['sat', 'crawler']; // unità del cantiere che non volano e si leggono in Risorse
const MINES = ['metal', 'crystal', 'deut'], STORES = ['mStore', 'cStore', 'dStore'];

const PHASES = [
  { n: 'Partenza', why: 'Miniere ed energia prima di tutto: ogni ora di produzione persa qui pesa dopo.', t: { metal: 6, crystal: 4, deut: 3, robot: 2 } },
  { n: 'Primi cargo e sonde', why: 'Con cargo e sonde puoi raccogliere risorse dai giocatori inattivi: è la spinta più forte a inizio partita.', h: 48, t: { smallCargo: 5, probe: 3 } },
  { n: 'Difesa di base', why: 'Poche difese economiche bastano a scoraggiare chi cerca bersagli facili.', t: { rocket: 15, lightLaser: 10 } },
  { n: 'Prima colonia', why: 'Un secondo pianeta aumenta produzione e punti più di qualsiasi miniera avanzata.', t: { planets: 2 } },
  { n: 'Raccolta e spedizioni', why: 'Cargo pesanti per inattivi e spedizioni, riciclatrici per i detriti.', t: { spy: 6, computer: 4, largeCargo: 10, recycler: 3 } },
  { n: 'Impero a 4 pianeti', why: 'Più pianeti significa più miniere che rendono in fretta. Con Spionaggio 8 vedi navi e quantità di chi ti attacca.', t: { planets: 4, spy: 8 } },
  { n: 'Prima flotta da combattimento', why: 'Incrociatori contro lanciamissili e caccia leggeri; i caccia fanno da scudo.', t: { weapon: 5, shield: 5, armour: 5, lightFighter: 100, cruiser: 30 } },
  { n: 'Economia forte', why: 'La Tecnologia dei plasma aumenta la produzione di tutti i pianeti insieme.', t: { metal: 20, crystal: 17, deut: 14, plasma: 5, planets: 6 } },
  { n: 'Ricerca in rete', why: 'La Rete intergalattica somma i laboratori dei pianeti: da qui ogni ricerca dura molto meno.', t: { lab: 10, computer: 10, energy: 8, network: 1 } },
  { n: 'Flotta pesante', why: 'Le navi da battaglia sono la spina dorsale della flotta. Da qui salvarla ogni notte è obbligatorio.', t: { weapon: 9, shield: 9, armour: 9, largeCargo: 40, recycler: 15, lightFighter: 400, cruiser: 120, battleship: 60, battlecruiser: 30, bomber: 15 } },
  { n: 'Livelli alti', why: 'Naniti per costruire in fretta, plasma e nuove colonie per crescere.', t: { nanite: 2, plasma: 9, planets: 8, destroyer: 10 } },
  { n: 'Account completo', why: 'Dieci pianeti, tecnologie alte e una flotta che può affrontare quasi tutti. Da qui si cresce sempre, senza un punto finale.', t: { planets: 10, plasma: 12, nanite: 4, weapon: 14, shield: 14, armour: 14, largeCargo: 150, recycler: 60, lightFighter: 1500, cruiser: 400, battleship: 200, battlecruiser: 120, bomber: 60, destroyer: 60 } },
  { n: 'Impero maturo', why: 'Miniere alte, dodici pianeti e motori veloci: rendono più punti della Morte Nera e servono comunque per pagarla.', t: { metal: 30, crystal: 27, deut: 26, planets: 12, plasma: 14, network: 4, hyperDrive: 10, impulse: 12, combustion: 14 } },
  { n: 'Morte Nera', why: 'La nave più potente. Serve la Tecnologia gravitonica: non costa risorse ma chiede 300.000 di energia, che si raggiunge con molti satelliti solari. Da sola è lenta e si perde: prima si completa la scorta, che vale oltre quattro volte la nave.', t: { lightFighter: 2000, cruiser: 500, battleship: 250, battlecruiser: 150, bomber: 80, destroyer: 100, recycler: 100, deathstar: 1 } },
];
// ==== bilancio dell'impero: di cosa ha bisogno ogni pianeta al livello che ha adesso ====
// Tappe di ogni colonia: senza robot e difese minime una colonia resta indietro e diventa un bersaglio facile.
const COLONY = [
  { n: 'Avvio della colonia', why: 'Miniere ed energia, con risorse portate dal pianeta principale.', h: 48, t: { metal: 8, crystal: 6, deut: 3, robot: 3 } },
  { n: 'Colonia stabile', why: 'Robot per costruire in fretta e poche difese contro i raid facili.', h: 24, t: { metal: 14, crystal: 11, deut: 8, robot: 6, rocket: 20, lightLaser: 10 } },
  { n: 'Colonia sviluppata', why: 'Deve reggersi da sola e difendersi mentre non ci sei.', t: { metal: 20, crystal: 17, deut: 13, robot: 10, shipyard: 6, rocket: 60, lightLaser: 40, smallDome: 1 } },
];

const SLOW = 60; // confrontato con 8, 15, 30, 120 e 400: da 60 in su i punti non crescono più. Più le miniere si ripagano lentamente, più spazio alla flotta
const AFFORD = 12; // ore di produzione a velocità 1. Valore scelto confrontando 6, 12, 24, 48, 96 e 200 in simulazione
const STEP = 2; // come AFFORD, ma per le tappe: con 2 le colonie arrivano prima a velocità 1, 4 e 10 e navi e tecnologie le segue keepUp()
const lvl = (s, id) => (I[id].q === 'r' ? s.tech[id] : s.p.l[id]) || 0;
const owned = (s, id) => lvl(s, id) + (s.away?.[id] || 0); // con le navi da guerra ferme, o in arrivo, su un altro pianeta: la flotta dorme spesso altrove e non va ricomprata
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
  const used = Math.ceil(10 * curve(l.metal || 0)) + Math.ceil(10 * curve(l.crystal || 0)) + Math.ceil(20 * curve(l.deut || 0)) + 50 * crawlers(s);
  return { made: Math.floor(made * k), used };
}
const maxCrawlers = s => 8 * MINES.reduce((a, x) => a + (s.p.l[x] || 0), 0);
const crawlers = s => Math.min(s.p.l.crawler || 0, maxCrawlers(s));
const satEnergy = s => Math.max(1, Math.floor((s.p.temp + 140) / 6));
function production(s, full) { // all'ora
  const l = s.p.l, e = energy(s), pl = s.tech.plasma || 0;
  const eff = full || !e.used ? 1 : Math.min(1, e.made / e.used);
  const cl = (s.cls === 'collector' ? 0.25 : 0) + Math.min(0.5, crawlers(s) * (s.cls === 'collector' ? 0.0003 : 0.0002));
  const base = [30 * curve(l.metal || 0), 20 * curve(l.crystal || 0), 10 * curve(l.deut || 0) * (1.44 - 0.004 * s.p.temp)];
  const out = base.map((b, i) => b * eff * (1 + cl + pl * [0.01, 0.0066, 0.0033][i]));
  out[0] += 30; out[1] += 15; out[2] -= 10 * curve(l.fusion || 0);
  return out.map((x, i) => x * s.speed * (s.p.k?.[i] || 1)); // k = produzione reale letta dal gioco / formula
}
const capacity = n => 5000 * Math.floor(2.5 * Math.exp(20 * (n || 0) / 33));
const caps = s => STORES.map(x => capacity(s.p.l[x]));

// Rete di ricerca: a ogni livello si aggiunge il laboratorio migliore di un altro pianeta, se da solo potrebbe fare quella ricerca. s.labs = laboratori degli altri pianeti.
const linked = (s, min) => !s.tech.network || !s.labs ? 0 : s.labs.filter(x => x >= min && x > 0).sort((a, b) => b - a).slice(0, s.tech.network).reduce((a, b) => a + b, 0);
function duration(s, id, n) { // ore
  const i = I[id], c = cost(id, n), mc = c[0] + c[1], l = s.p.l;
  if (i.q === 'r') return mc / (1000 * (1 + (l.lab || 0) + linked(s, i.p?.lab || 0)) * s.rspeed) * (s.cls === 'explorer' ? 0.75 : 1);
  const nan = 2 ** (l.nanite || 0) * s.speed;
  if (i.q === 's') return mc / (2500 * (1 + (l.shipyard || 0)) * nan);
  return mc / (2500 * (id === 'nanite' ? 1 : Math.max(4 - (n - 1) / 2, 1)) * (1 + (l.robot || 0)) * nan);
}

// Ogni livello di edificio occupa un campo; il Terraformatore ne dà 5, uno in più ai livelli pari.
const grown = (f, id, a, b) => f?.max && I[id].q === 'b' && id !== 'dock' && b > a ? { ...f, used: f.used + b - a, max: f.max + (id === 'terraformer' ? Math.floor(5.5 * b) - Math.floor(5.5 * a) : 0) } : f;
const withLevel = (s, id, n) => I[id].q === 'r' ? { ...s, tech: { ...s.tech, [id]: n } } : { ...s, p: { ...s.p, fields: grown(s.p.fields, id, s.p.l[id] || 0, n), l: { ...s.p.l, [id]: n } } };
const roomLeft = s => s.p.fields?.max ? s.p.fields.max - s.p.fields.used : Infinity;
function apply(s, st) {
  if (st.id === 'colonize') return { ...s, nPlanets: s.nPlanets + 1, p: { ...s.p, l: { ...s.p.l, colony: Math.max(0, (s.p.l.colony || 0) - 1) } } };
  return withLevel(s, st.id, I[st.id].q === 's' ? lvl(s, st.id) + st.n : st.n);
}

function missing(s, targets) { // passi mancanti, prerequisiti per primi
  const out = [], have = {};
  const cur = id => have[id] ?? owned(s, id);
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

// Energia: a ogni passo vince la fonte che costa meno per i prossimi 30 giorni. s.lost = quante volte in 30 giorni hai perso tutti i satelliti, misurato dalle letture.
// Satelliti: il triplo del prezzo, o quello che gli attacchi ti fanno ricomprare se cadono spesso (oltre 5 volte al mese: con meno, in simulazione conviene ricomprarli). Fusione: impianto più il deuterio che brucia. Solare: solo l'impianto.
const BURN = 720; // ore di deuterio contate per la fusione
function energyStep(s, v = msu) {
  const n = (s.p.l.solar || 0) + 1, k = s.cls === 'collector' ? 1.1 : 1, out = [{ id: 'solar', n, per: v(cost('solar', n)) / (20 * (curve(n) - curve(n - 1)) * k) }];
  if ((s.p.l.shipyard || 0) >= 1) { const per = v(cost('sat', 1)) / satEnergy(s), e = energy(s); out.push({ id: 'sat', n: Math.max(5, Math.ceil((e.used * 1.08 - e.made) / satEnergy(s))), per, real: per * (s.lost > 5 ? 1 + s.lost : 3) }); }
  if (!missing(s, I.fusion.p).length) {
    const f = lvl(s, 'fusion') + 1, g = x => energy(withLevel(s, 'fusion', x)).made, deut = 10 * (curve(f) - curve(f - 1)) * s.speed, gain = g(f) - g(f - 1);
    if (gain > 0 && production(s, true)[2] > 2 * deut) out.push({ id: 'fusion', n: f, per: (v(cost('fusion', f)) + v([0, 0, deut * BURN])) / gain });
  }
  return out.sort((a, b) => (a.real || a.per) - (b.real || b.per))[0];
}
// Che cosa rende un pianeta nuovo in ogni posizione. Il bonus del cristallo arriva dai dati dell'universo, quello del metallo e le temperature medie sono regole fisse del gioco.
const POSM = { 6: .17, 7: .23, 8: .35, 9: .23, 10: .17 }, POSC = { 1: .4, 2: .3, 3: .2 }, POST = [0, 240, 190, 140, 90, 80, 70, 60, 50, 40, 30, 20, 10, -30, -70, -110];
function positions(s, u = {}) { // dalla migliore; v = valore rispetto alla posizione 8
  const w = prices(s), l = { metal: Math.max(22, lvl(s, 'metal')), crystal: Math.max(19, lvl(s, 'crystal')), deut: Math.max(17, lvl(s, 'deut')) };
  const at = pos => { const c = u[`resourceProductionIncreaseCrystalPos${pos}`]; return 30 * curve(l.metal) * (1 + (POSM[pos] || 0)) * w[0] + 20 * curve(l.crystal) * (1 + Number(c ?? POSC[pos] ?? 0)) * w[1] + 10 * curve(l.deut) * (1.44 - .004 * POST[pos]) * w[2]; };
  const ref = at(8); return Array.from({ length: 15 }, (_, i) => ({ pos: i + 1, v: at(i + 1) / ref })).sort((a, b) => b.v - a.v);
}
// Quanto vale oggi ogni risorsa: quella che manca per i prossimi acquisti vale di più, quella che avanza di meno. s.pool = produzione e scorte di tutto l'impero.
const PULL = 1; // 0 = valori fissi
function prices(s) {
  const base = [1, 1.5, 3], prod = (s.pool?.prod || production(s)).map(x => Math.max(1, x)), res = s.pool?.res || s.p.res || [0, 0, 0], want = [0, 0, 0];
  for (const id of [...MINES, 'astro', 'plasma']) cost(id, lvl(s, id) + 1).forEach((x, i) => { want[i] += x; });
  const hours = want.map((x, i) => Math.max(0, x - res[i] * .5) / prod[i] + x * .02 / prod[i]), mean = Math.max(1e-9, (hours[0] + hours[1] + hours[2]) / 3);
  return base.map((b, i) => b * Math.min(3, Math.max(.25, hours[i] / mean)) ** PULL);
}
// Deposito pieno: quella miniera non produce più niente, alzarla è una spesa persa finché non si svuota
const fits = (s, c) => c.every((x, i) => x <= Math.max(caps(s)[i], s.p.res?.[i] || 0)); // i bottini superano la capienza: ciò che è già a terra si può spendere anche senza ampliare il deposito
const brim = (s, k, paid = 0) => (s.p.res?.[k] || 0) - paid >= caps(s)[k]; // paid = quanto la spesa stessa toglie da quel deposito: se lo svuota, la miniera riparte
function bestMine(s) {
  const w = prices(s), v = c => c[0] * w[0] + c[1] * w[1] + c[2] * w[2], pays = c => v([c[0], c[1], Math.max(0, c[2] - idle(s))]);
  const now = v(production(s, true)), e = energy(s), per = energyStep(s, v).per;
  const out = MINES.map(id => {
    const n = lvl(s, id) + 1, a = withLevel(s, id, n), short = Math.max(0, energy(a).used - e.used);
    return { id, n, payback: brim(s, MINES.indexOf(id), cost(id, n)[MINES.indexOf(id)]) ? 1e6 : (pays(cost(id, n)) + short * per) / (v(production(a, true)) - now) };
  });
  const free = maxCrawlers(s) - (s.p.l.crawler || 0), sum = m => pays(m.reduce((a, x) => (I[x.id] ? cost(x.id, x.n) : [0, 0, 0]).map((y, i) => y + a[i]), [0, 0, 0]));
  if (free > 0) { // i Crawler si valutano anche quando mancano i requisiti: in simulazione rendono quasi un quinto in più a partita avanzata
    const chain = missing(s, I.crawler.p), n = chain.length ? free : Math.min(20, free), gain = v(production(withLevel(s, 'crawler', (s.p.l.crawler || 0) + n), true)) - now;
    const payback = (sum(chain) + v(cost('crawler', n)) + n * 50 * per) / gain;
    if (gain > 0 && (!chain.length || s.p.main)) out.push(chain.length ? { ...chain[0], payback, why: 'Sbloccare i Crawler' } : { id: 'crawler', n, payback });
  }
  if (s.p.main) { // ricerche che rendono su tutto l'impero. Stimo le colonie simili al pianeta principale.
    // il costo comprende i prerequisiti che mancano, e si parte dal primo di questi
    const n = lvl(s, 'plasma') + 1, chain = missing(s, { plasma: n });
    out.push({ ...chain[0], payback: sum(chain) / (s.nPlanets * (v(production(withLevel(s, 'plasma', n), true)) - now)), why: 'La Tecnologia dei plasma' });
    if (s.nPlanets < 15 && !s.hold) {
      const grow = missing(s, { planets: s.nPlanets + 1 }); let c = sum(grow);
      // una colonia nuova va portata due livelli sotto il pianeta principale per rendere circa il 70%
      for (const id of [...MINES, 'solar']) for (let k = 1; k <= lvl(s, id) - 2; k++) c += v(cost(id, k)) * (s.nPlanets > 1 ? 1 : .5); // la prima colonia arriva quando non c'è altro da tenere: metà delle miniere se le paga da sola
      out.push({ ...grow[0], payback: c / (0.7 * now), why: 'Un altro pianeta' });
    }
  }
  const ok = s.skip ? out.filter(x => x.id !== 'colonize' && !s.skip.has(I[x.id].q) && !s.skip.has(x.id) && !missing(s, I[x.id].p || {}).length) : out;
  const L = (ok.length ? ok : out).sort((a, b) => a.payback - b.payback); return { ...L[0], astro: L.find(x => x.id === 'astro') };
}

// Difesa che cresce con la produzione: vale quanto il bottino di circa 10 ore, metà di ciò che c'è a terra, quindi la spesa totale resta intorno a 5 ore di produzione.
// Solo ciò che è già sbloccato. Le quantità salgono a scatti di un quarto, altrimenti ogni livello di miniera chiederebbe qualche pezzo in più.
const step = n => { if (n < 5) return Math.ceil(n); let k = 5; while (k * 1.25 <= n) k = Math.ceil(k * 1.25); return k; };
// Il pianeta centrale è la cassaforte: ci passano le risorse di tutti, quindi va difeso di più delle colonie.
const vault = s => s.bunker ? 2 : s.p.main && s.pool ? Math.min(3, Math.max(1, msu(s.pool.prod) / 3 / Math.max(1, msu(production(s))))) : 1;
function shield(s) {
  if ((s.p.l.rocket || 0) < 15) return null; // prima le difese di base delle tappe
  const t = Object.fromEntries(defence({ ...s, p: { ...s.p, res: [0, 0, 0] } }).list.map(x => [x.id, I[x.id].max || step(x.n * (s.guard?.k ?? 1) * vault(s))]));
  return missing(s, t).length ? { n: 'Difesa in proporzione', why: 'Produci di più, quindi c\'è più da rubare: le difese salgono insieme, con una spesa di poche ore di produzione.', h: AFFORD * s.speed, t } : null; // la notte dura uguale a ogni velocità
}
// Quanto difendere, da 0,5 a 3 volte la misura base: si simula l'attacco di chi può davvero arrivare e si sceglie la spesa che in un mese costa meno, tra difese e furti.
// foes = [{ name, mil, p }]: punteggio militare e attacchi attesi al giorno se gli conviene. Contro chi vince comunque più difese non servono: entrano solo come costo.
// Se la sua flotta è già stata vista (units, m = ricerche) si usa quella.
// shortcut: altrimenti flotta nemica stimata dal punteggio militare (30%, incrociatori e navi da battaglia) e ricerche pari alle mie, finché non lo si vede arrivare o lo si spia
// (guardLevel più sotto) Le difese di un pianeta al suo livello: quota della misura piena che sale con le miniere, da un quinto a tutta con miniere al 20. La misura piena dipende da quanto c'è da rubare e da chi può arrivare.
function wall(s) {
  const L = defence({ ...s, p: { ...s.p, res: [0, 0, 0] } }).list, aim = Math.min(1, Math.max(.2, (Math.min(lvl(s, 'metal'), lvl(s, 'crystal') + 3) - 8) / 12)), k = aim * (s.guard?.k ?? 1) * vault(s);
  const t = L.length ? Object.fromEntries(L.filter(x => !I[x.id].max || aim > .6).map(x => [x.id, I[x.id].max || step(x.n * k)])) : { rocket: 20 }, val = f => msu(worth(Object.fromEntries(Object.keys(t).map(id => [id, f(id)]))));
  const all = Object.keys(I).filter(id => I[id].d && !['abm', 'ipm'].includes(id)).reduce((a, id) => a + lvl(s, id) * msu(cost(id, 1)), 0), need = val(id => t[id]); // conta il valore di tutte le difese, di qualunque tipo
  return { t, have: all, need, part: need ? Math.min(1, all / need) : 1 };
}
// Il prossimo pezzo di difesa di una colonia: il tipo più indietro, un lotto da circa due ore
function nextWall(s, w) {
  const id = Object.keys(w.t).filter(id => w.t[id] > lvl(s, id)).sort((a, b) => lvl(s, a) / w.t[a] - lvl(s, b) / w.t[b])[0];
  return id ? { n: 'Difese del pianeta', why: `Al suo livello le servono difese per ${num0(w.need)}: ne ha per ${num0(w.have)}. Salgono insieme alle miniere e contano chi può attaccarla.`, t: { [id]: Math.min(w.t[id], lvl(s, id) + Math.max(1, Math.floor(2 * msu(production(s)) / msu(cost(id, 1))))) } } : null;
}
// Difese del pianeta principale: quanto vale la misura piena e quanto ne ha già
function guarded(s) { const t = defence({ ...s, p: { ...s.p, res: [0, 0, 0] } }).list, k = (s.guard?.k ?? 1) * vault(s), v = x => msu(cost(x.id, 1)); return { need: t.reduce((a, x) => a + v(x) * (I[x.id].max ? 1 : step(x.n * k)), 0), have: t.reduce((a, x) => a + v(x) * Math.min(x.have, I[x.id].max ? 1 : step(x.n * k)), 0) }; }
// Miniere minime di una colonia prima di pensare a un altro pianeta: tre livelli sotto quello principale, mai oltre la tappa "Colonia stabile".
const COLONYLAG = 3;
const grownUp = (s, main) => ['metal', 'crystal'].every(id => lvl(s, id) >= Math.min(COLONY[1].t[id], (main[id] || 0) - COLONYLAG)) && lvl(s, 'robot') >= 3;
function guardLevel(s, foes, u = {}) {
  const d = defence({ ...s, p: { ...s.p, res: [0, 0, 0] } }), m = military(s.tech, s.cls), df = u.debrisFactor ?? .3, dd = u.debrisFactorDef || 0;
  if (!d.list.length || d.loot <= 0) return { k: 1, foes: [] };
  let best = null;
  for (const k of [.5, 1, 1.5, 2, 3]) {
    const def = Object.fromEntries(d.list.map(x => [x.id, I[x.id].max || step(x.n * k)])), units = { ...def, ...(s.p.l.sat ? { sat: s.p.l.sat } : {}) };
    let sum = msu(worth(def)); const hit = [];
    const body = worth(def), top = 15 * (body[0] + body[1]); // nessuno manda più di quanto basta a vincere quasi senza perdite
    for (const f of foes) {
      const v = Math.min(f.mil * 300, top), big = v > 2e6, fleet = f.units && total(f.units) ? f.units : { [big ? 'battleship' : 'lightFighter']: Math.ceil(v * .6 / (big ? 60000 : 4000)), cruiser: Math.ceil(v * .4 / 29000) };
      const b = simulate({ units: fleet, ...(f.m || m) }, { units, ...m }, 6), dead = worth(b.lostD), { sat = 0, ...rest } = b.lostD, wreck = msu(worth({ sat })) * df + msu(worth(rest)) * dd;
      const gain = d.loot + wreck - msu(worth(b.lostA)) * (1 - df); // i detriti attirano: contano come bottino suo
      if (b.win > .6 && gain > d.loot * .1) { hit.push(f.name); sum += 30 * f.p * (d.loot + msu(dead) * .3); } // il 70% delle difese si ripara da solo
    }
    if (!best || sum < best.sum * .98) best = { k, sum, foes: hit };
  }
  return { k: best.k, foes: best.foes, all: foes.length };
}
// Navi secondo lo scopo. w = { raids: carichi dei raid da tenere in volo insieme, exp, each: spedizioni e carico di ognuna, debris: detriti visti, war: { id, n, t } scontro che si ripaga }
// Confrontato con .15, .4, .6 e 1 in simulazione a velocità 10: con 1 (tre giorni di produzione) il sesto pianeta arriva tre giorni dopo e a 30 giorni i punti sono il 40% in meno
const ARMY = .25;
function fleetNeed(s, w) {
  const pr = production(s).map(x => Math.max(0, x)), sum = a => a.reduce((x, y) => x + y, 0), hold = room(s, 'largeCargo'), day = 24 * msu(pr) * Math.max(1, (s.nPlanets - 1) * .4 + 1), t = {}, why = [];
  // il massimo teorico delle spedizioni non arriva quasi mai: al più quanto una notte di produzione. I leggeri che ci sono già contano
  const night = sum(pr.map((x, i) => Math.min(x * 10, caps(s)[i]))), trips = sum(w.raids || []), exp = Math.min((w.exp || 0) * (w.each || 0), night), max = Math.floor(day * (trips ? 1.5 : .5) / msu(cost('largeCargo', 1)));
  const small = lvl(s, 'smallCargo') * room(s, 'smallCargo'), want = Math.max(0, Math.max(night, trips + exp) * 1.05 + (w.guard || 0) - small) / hold, n = Math.max(5, step(Math.min(want, Math.max(5, max)))); // mezza giornata di produzione in cargo, una e mezza se ci sono raid che li ripagano
  t.largeCargo = n; why.push(['largeCargo', n, night > trips + exp ? 'per portare via le risorse di notte' : 'per attaccare: ' + [trips ? `${w.raids.length} raid` : '', exp ? `${w.exp} ${w.exp > 1 ? 'spedizioni' : 'spedizione'}` : ''].filter(Boolean).join(' e ') + ' insieme' + (w.guard ? ', più quelli da lasciare sulle colonie' : '')]);
  // all'inizio il Cargo pesante non c'è ancora: i raid di oggi li fanno i leggeri
  const young = trips && missing(s, I.largeCargo.p).length > 0; if (young) { const m = Math.max(5, Math.min(60, Math.ceil(trips / room(s, 'smallCargo')), Math.floor(day * .75 / msu(cost('smallCargo', 1))))); t.smallCargo = m; why.push(['smallCargo', m, 'per i raid di adesso, in attesa dei Cargo pesanti']); }
  // Una battaglia contro una flotta da circa metà della propria lascia detriti da entrambe le parti: devono starci in un viaggio, contando solo le navi da guerra che ci sono già.
  const wreck = FIGHT.reduce((a, id) => { const c = cost(id, 1); return a + lvl(s, id) * (c[0] + c[1]); }, 0) * .7 * (w.df ?? .3), field = Math.max(w.debris || 0, wreck);
  const rec = Math.max(1, Math.min(step(Math.max(1, field / room(s, 'recycler'))), Math.floor(day / 4 / msu(cost('recycler', 1)))), Math.min(30, Math.floor(day * .08 / msu(cost('recycler', 1))))); // crescono con l'impero: raccolgono dopo ogni attacco, proprio o altrui
  t.recycler = rec; why.push(['recycler', rec, wreck > (w.debris || 0) && rec > 30 ? 'per raccogliere in un viaggio i detriti di una battaglia' : w.debris ? 'per i detriti visti in Galassia' : rec > 1 ? 'crescono con la produzione: ripuliscono dopo ogni battaglia' : 'una basta finché non ci sono detriti']);
  // Flotta madre: il suo valore segue la produzione dell'impero. Con due pianeti vale un paio d'ore, con nove circa 17.
  if (w.army && s.nPlanets >= 2) {
    // quote di valore scelte provando le flotte nel simulatore contro cinque tipi di nemico: leggeri come scudo, Incrociatori come massa, Bombardieri per le difese
    const wing = !missing(s, I.battlecruiser.p).length, mix = wing ? Object.fromEntries(Object.entries({ lightFighter: .25, cruiser: .3, battleship: .12, battlecruiser: .13, bomber: .13, destroyer: .07 }).filter(([id]) => !missing(s, I[id].p).length)) : { lightFighter: .35, cruiser: .45, battleship: .2 };
    // finché le miniere si ripagano in ore la flotta resta piccola; quando ci mettono giorni la produzione va sempre più in navi, fino a otto giorni di impero
    const sum = day * Math.max(ARMY * Math.min(3, (s.nPlanets - 1) * .35), Math.min(8, bestMine(s).payback / 24 * ARMY));
    if (sum > 3e5 * ARMY) for (const [id, k] of Object.entries(mix)) { const n = step(Math.floor(sum * k / msu(cost(id, 1)))); if (n > 0) { t[id] = n; why.push([id, n, 'per la flotta madre, che cresce con la produzione']); } }
  }
  if (w.war && !(t[w.war.id] >= w.war.n)) { t[w.war.id] = w.war.n; why.push([w.war.id, w.war.n, w.war.t]); }
  return { t, why, one: Math.max(0, ...(w.raids || [])), loads: w.raids || [], hunt: Math.ceil(Math.max(0, trips * 1.05 - small) / hold), slots: w.slots || 0, guard: w.guard || 0, pay: w.war?.pay || 0, now: [...(w.war ? [w.war.id] : []), ...(trips ? [young ? 'smallCargo' : 'largeCargo'] : [])] };
}
const WARSHIP = /^(lightFighter|heavyFighter|cruiser|battleship|battlecruiser|bomber|destroyer)$/;
// Le tappe con le navi che servono davvero a questa partita: mai più di quelle previste, il resto lo aggiunge la "Flotta in proporzione".
function phasesFor(s) {
  if (!s.need) return PHASES;
  return PHASES.map(f => {
    if (f.t.deathstar) return f; // la scorta non si riduce mai: misurato, una Morte Nera sola cade contro una flotta da tre volte il suo valore, con una scorta da quattro volte resta quasi sempre in piedi
    const t = {}; let war = false, cut = false;
    for (const [id, n] of Object.entries(f.t)) { if (WARSHIP.test(id) || id === 'largeCargo' || id === 'recycler') { const k = Math.min(n, s.need.t[id] || 0); if (k) t[id] = k; if (WARSHIP.test(id)) k ? war = true : cut = true; } else t[id] = n; }
    return cut && !war && t.weapon ? { ...f, n: t.weapon < 9 ? 'Tecnologie militari' : t.weapon < 14 ? 'Tecnologie avanzate' : 'Tecnologie al massimo', why: 'Rinforzano le difese e preparano la flotta. Nessun bersaglio visto finora ripaga le navi da guerra: niente spesa a vuoto.', t } : { ...f, t };
  });
}
// Spionaggio come investimento: 4 mostra i tipi di nave in arrivo, 8 anche le quantità; oltre serve solo se i rapporti restano nascosti. Un livello alla volta, quando costa meno di mezza giornata.
// Regola del gioco: sonde meno (o più) il quadrato della differenza di Spionaggio. Con 2 si vede la flotta, con 3 le difese, con 5 gli edifici, con 7 le ricerche.
// Quello che un rapporto nasconde dice quanti livelli ha in più il bersaglio, quindi quante sonde servono: 3 che non vedono la flotta = almeno 2 livelli = 7 sonde, poi 12, 19, 28.
const MANY = 28; // oltre conviene la ricerca
// Ricerche non viste e qualcosa che spara: il rapporto non basta. Contarle zero vuol dire perdere la flotta.
const noTech = r => total(known({ ...r.fleet, ...r.def })) > 0 && (!!r.hidTech || !total(r.tech || {}));
function probesFor(sent, hidFleet, hidDef, hidTech) { if (!hidFleet) return hidDef ? sent + 1 : hidTech ? sent + 4 : sent; // difese viste = bastano quattro sonde in più per le ricerche
  let d = 0; while (sent - d * d >= 2) d++; return d * d + 3; }
function scoutTech(s) {
  if (s.blind > lvl(s, 'probe') && !missing(s, I.probe.p).length) return { n: 'Sonde per vedere tutto', why: 'Alcuni rapporti nascondono navi o difese di bersagli ricchi: più sonde costano molto meno di un livello di Spionaggio.', h: AFFORD * s.speed, t: { probe: s.blind } };
  const n = lvl(s, 'spy') + 1; if (!(s.spyAim >= n) || missing(s, I.spy.p).length || msu(cost('spy', n)) > AFFORD / (s.speed || 1) * msu(production(s))) return null; // solo se costa poco: con tanti livelli davanti un pianeta nuovo rende di più
  return { n: 'Vedere chi attacca', why: s.spyAim > 8 ? 'Alcuni rapporti nascondono flotta o difese: serve più Spionaggio.' : 'Con Spionaggio 4 vedi i tipi di nave in arrivo, con 8 anche quante sono: il coach può simulare la battaglia prima che arrivi.', h: AFFORD * s.speed, t: { spy: n } };
}
// Più bersagli che posti in volo: ogni livello di Tecnologia informatica è un raid in più, sempre in volo.
function slotTech(s) {
  const n = lvl(s, 'computer') + 1; if (!(s.need?.slots > n) || n > 10 || missing(s, I.computer.p).length || msu(cost('computer', n).map((x, i) => Math.max(0, x - Math.max(0, (s.p.res?.[i] || 0) - caps(s)[i] * .5)))) > AFFORD * 2 / (s.speed || 1) * msu(production(s))) return null; // oltre, un posto in più rende meno di una colonia: in simulazione a velocità 10 i pianeti arrivano prima e il bottino non cala
  if (s.nPlanets > 1) { const b = bestMine(s); if (b.id === 'astro' && b.payback < 12 && cost('computer', n)[1] > cost('astro', b.n)[1]) return null; } // un pianeta che si ripaga in poche ore e chiede meno cristallo passa prima del posto in volo
  return { n: 'Più flotte in volo', why: `Ci sono più bersagli da raccogliere che posti in volo: ne servono ${s.need.slots}. Ogni livello ne aggiunge uno.`, h: AFFORD * 2 * s.speed, t: { computer: n } };
}
// Quante navi da guerra ripagano se stesse contando TUTTI i bersagli che aprono, non uno solo. L = [{ at, need: [{ id, n, gain, lost }] }], trips = attacchi al giorno possibili.
function warPack(L, trips) {
  let best = null; for (const id of new Set(L.flatMap(x => x.need.map(y => y.id)))) {
    const A = L.map(x => ({ at: x.at, ...x.need.find(y => y.id === id) })).filter(x => x.n && x.gain > 0 && x.lost).sort((a, b) => a.n - b.n);
    for (let i = 0; i < A.length; i++) { const day = A.slice(0, i + 1).map(x => x.gain).sort((a, b) => b - a).slice(0, trips).reduce((a, b) => a + b, 0), c = msu(cost(id, A[i].n)), pay = c / day * 24; if (!best || pay < best.pay) best = { id, n: A[i].n, pay, open: A.slice(0, i + 1).map(x => x.at) }; }
  }
  return best;
}
function growFleet(s, now) { // now = solo le navi che i raid di oggi ripagano subito
  if (!s.need || (now && !s.need.now?.length)) return null;
  const t = Object.fromEntries(Object.entries(s.need.t).filter(([id]) => (!now || s.need.now.includes(id)) && (!missing(s, I[id].p).length || (!now && WARSHIP.test(id)))));
  if (now && t.largeCargo && s.need.hunt !== undefined) t.largeCargo = Math.min(t.largeCargo, s.need.hunt); // prima di tutto solo quelli che riempiono i raid, gli altri con calma
  const lack = Object.keys(t).find(id => t[id] > owned(s, id)); if (!lack) return null;
  // un lotto alla volta, da circa 4 ore di produzione: tutto insieme bloccherebbe il piano ad aspettare
  const lot = { [lack]: Math.min(t[lack], owned(s, lack) + Math.max(1, Math.floor(4 * msu(production(s)) / msu(cost(lack, 1))))) };
  return missing(s, lot).length ? { h: AFFORD * s.speed, n: 'Flotta in proporzione', why: `Solo le navi che servono: ${s.need.why.filter(x => t[x[0]] > owned(s, x[0])).map(x => `${unitName(x[0])} ${x[2]}`).join(', ')}.`, t: lot } : null;
}

// Navi e tecnologie collegate salgono insieme ai pianeti: ogni pianeta alza il livello minimo di armi, motori e flotta. Un passo alla volta, solo se costa al massimo un'ora di produzione dell'impero.
const paceTech = s => { const p = s.nPlanets; return { weapon: p, shield: p, armour: p, combustion: p + 3, impulse: p + 1, hyperDrive: p - 1, hyper: p - 1 }; };
const fleetShare = s => Math.min(1, (s.nPlanets - 1) / 6); // con due pianeti un sesto della flotta prevista, con sette tutta
function keepUp(s) { // tutte le proposte di flotta e tecnologie, ognuna con il suo "pay"
  if (!s.p.main || s.nPlanets < 2 || !s.need) return [];
  const p = s.nPlanets, prod = msu(s.pool?.prod || production(s).map(x => x * (s.emp || 1 + .4 * (p - 1)))), army = msu(worth(Object.fromEntries(FIGHT.map(id => [id, owned(s, id)])))), able = id => !missing(s, I[id].p || {}).length, off = id => s.skip?.has(I[id].q) || s.skip?.has(id), out = [];
  for (const [id, aim] of Object.entries(paceTech(s))) {
    const n = lvl(s, id) + 1, c = price(s, cost(id, n)), war = ['weapon', 'shield', 'armour'].includes(id); if (off(id) || !able(id)) continue;
    // sotto il livello dei pianeti pesa poco; oltre conta solo la flotta che migliora: con tante navi un livello in più vale quanto quelle che sostituisce
    const pay = Math.min(n <= aim ? c / prod * WEIGH.tech : 1e9, army > 0 ? c / (army * (war ? .02 : .012) / (1 + .1 * n)) * WEIGH.tech : 1e9);
    if (pay < 1e8) out.push({ pay, n: `Tecnologie da ${p} pianeti`, why: 'Armi, scudi, corazze e motori salgono insieme ai pianeti: una flotta che cresce con tecnologie ferme perde navi per niente.', t: { [id]: n } });
  }
  // armi, scudi o navi previste ma ancora chiuse: si apre un requisito alla volta. Pesa tutto il ramo, non solo il primo passo
  if (p > 2) for (const [id, n] of [['weapon', 1], ['shield', 1], ...['cruiser', 'battleship', 'bomber', 'battlecruiser', 'destroyer'].filter(x => s.need.t[x]).map(x => [x, 1])]) {
    if (lvl(s, id) >= n || able(id)) continue; const chain = missing(s, I[id].p), x = chain.find(x => !missing(s, I[x.id].p || {}).length && !off(x.id));
    if (x) out.push({ pay: price(s, chain.reduce((a, x) => cost(x.id, x.n).map((v, i) => v + a[i]), [0, 0, 0])) / prod * WEIGH.road, n: `Verso ${I[id].n}`, why: `Serve per sbloccare ${I[id].n}: la flotta madre cresce con navi di ogni tipo, non solo caccia.`, t: { [x.id]: x.n } });
  }
  const share = fleetShare(s), freight = (s.need.hunt || 0) + Math.ceil((s.need.guard || 0) / room(s, 'largeCargo'));
  for (const [id, n] of Object.entries(s.need.t)) {
    if (off(id) || !able(id)) continue; const want = Math.ceil(n * (WARSHIP.test(id) ? share : 1)), have = owned(s, id); if (have >= want) continue;
    const lack = 1 / Math.max(.02, 1 - have / want) ** 2, pay = id === 'largeCargo' && have < freight ? 3 * lack : WEIGH.army / s.speed * lack;
    out.push({ pay, n: `Flotta da ${p} pianeti`, why: `Le navi crescono con i pianeti: ${unitName(id)} ${num0(have)} su ${num0(want)}.`, t: { [id]: Math.min(want, have + Math.max(1, Math.floor(prod / 2 / msu(cost(id, 1))))) } });
  }
  return out;
}
const num0 = n => n.toLocaleString('it-IT');

// Missili interplanetari: distruggono le difese senza rischiare navi. Ogni livello di base tiene 10 missili anti balistici, ognuno ne ferma uno. s.missiles = 2 li hai già ricevuti, 1 hai vicino qualcuno molto forte.
function umbrella(s) {
  if (!s.missiles || (s.p.l.rocket || 0) < 15) return null; const t = { silo: s.missiles * 2, abm: s.missiles * 20 };
  // finché nessuno ne ha lanciati, si spende solo se le difese da proteggere valgono più degli intercettori
  const walls = Object.keys(I).filter(id => I[id].d && !['abm', 'ipm'].includes(id)).reduce((a, id) => a + lvl(s, id) * msu(cost(id, 1)), 0); if (s.missiles < 2 && walls < msu(cost('abm', t.abm)) + msu(cost('silo', 1)) + msu(cost('silo', 2))) return null;
  return missing(s, t).length ? { n: 'Scudo antimissile', why: 'I missili interplanetari tolgono le difese prima di un attacco: gli anti balistici li fermano uno a uno.', h: AFFORD * s.speed, t } : null;
}
// Scanner: un solo livello, quasi gratis, che apre le missioni sulle anomalie. Oltre si sale solo quando le pagine vere dicono quanto rende.
const anomalyWork = s => s.orion && s.p.main && !lvl(s, 'scanner') && !s.skip?.has('scanner') && !missing(s, I.scanner.p).length && !(s.p.fields?.max - s.p.fields?.used < 5) && msu(cost('scanner', 1)) < .1 * msu(production(s)) ? { n: I.scanner.n, why: 'Costa pochissimo e apre le anomalie: il coach legge premi e costi veri prima di spenderci di più.', t: { scanner: 1 } } : null;
// Edifici per chi è in un'alleanza, scelti con il tasto nel Piano (s.ally). Un livello alla volta, solo quando costa al massimo 6 ore di produzione.
function allyWork(s) {
  if (!(s.ally || s.ward) || !s.p.main) return null; const prod = msu(production(s)), spare = energy(s).made - energy(s).used;
  for (const [id, max, why] of [['dock', 2, 'Recupera una parte delle navi perse in battaglia dal campo relitti.'], ['depot', 3, 'Rifornisce di deuterio le flotte degli alleati ferme da te in difesa: restano più a lungo.']]) {
    const n = lvl(s, id) + 1; if (n > (s.ally ? max : id === 'dock' ? 2 : 0) || msu(cost(id, n)) > 6 * prod || s.skip?.has(id)) continue;
    const lack = id === 'dock' ? 50 * 2.5 ** (n - 1) - spare : 0; // il Porto chiede energia libera per partire
    return { n: I[id].n, why, t: { ...(lack > 0 ? { sat: lvl(s, 'sat') + Math.ceil(lack / satEnergy(s)) } : {}), [id]: n } };
  }
  return null;
}
// Oltre le tappe: le ricerche militari, i motori e le comunicazioni salgono sempre con l'economia. Un livello alla volta, il più conveniente, se costa poche ore dell'impero e non tiene occupato a lungo il laboratorio.
const BEYOND = 16; // ore di produzione dell'impero per livello
const BEYONDT = 150; // ore di laboratorio per livello. In simulazione, a tappe finite questa coppia non toglie punti; cominciare prima ne toglie fino al 30% perché ferma Astrofisica e Plasma
const longRun = s => {
  const has = (...ids) => ids.some(id => lvl(s, id) > 0);
  return [['weapon', 1, 'Navi e difese colpiscono più forte.'], ['shield', 1, 'Navi e difese assorbono più colpi.'], ['armour', 1, 'Navi e difese resistono di più.'],
    ['combustion', .5, 'I cargo volano più in fretta: più raid, spedizioni e trasporti nello stesso tempo.', has('smallCargo', 'largeCargo')], ['computer', .5, 'Ogni livello aggiunge una flotta in volo.'], ['hyper', .5, 'Ogni livello aggiunge il 5% di stiva.', has('largeCargo')],
    ['impulse', .25, 'Incrociatori e bombardieri più veloci.', has('cruiser', 'bomber')], ['hyperDrive', .5, 'Le navi grandi volano più in fretta e si salvano meglio.', has('battleship', 'battlecruiser', 'destroyer')]];
};
function beyond(s) {
  if (!s.p.main || s.skip?.has('r')) return null; const prod = msu(s.pool?.prod || production(s)); let best = null;
  for (const [id, w, why, ok = true] of longRun(s)) {
    const n = lvl(s, id) + 1, c = msu(cost(id, n)) / w; if (!ok || s.skip?.has(id) || c > BEYOND * prod || missing(s, I[id].p || {}).length || duration(s, id, n) > BEYONDT) continue;
    if (!best || c < best.c) best = { c, id, n, why };
  }
  return best && { n: 'Crescita continua', why: `${best.why} Sale insieme alla produzione, senza un livello finale.`, h: AFFORD * s.speed, t: { [best.id]: best.n } };
}
// ==== il cervello: un solo decisore per tutto l'impero ====
// Ogni reparto (tappe, Cargo, flotta, difese, ricerche, stiva) propone una spesa e il suo "pay": in quante ore si ripaga, lo stesso metro delle miniere. Vince il numero più basso, non l'ordine in cui sono scritte.
const HITS = 3; // attacchi al giorno attesi su un pianeta che conviene derubare, a velocità 1: con flotte più veloci crescono
const SAFE = .7; // quota della misura piena (che segue miniere e vicini) sotto cui le difese non rallentano mai: poche difese attirano, e un rientro si può sempre intercettare
// dread = quanto del rischio atteso si è visto davvero in questa partita. Conta solo sopra la quota minima
const hitsOf = (s, part = 1) => HITS * Math.sqrt(s.speed) * (part < SAFE ? 1 : s.dread ?? 1);
const TRIP = 2; // ore tra andata, ritorno e attesa del raid medio
const WEIGH = { stage: 30, tech: 25, road: 40, army: 240, info: 25 }; // quanto pesa ogni reparto; "stage" confrontato con 15, 60 e 120 fino a 60 giorni
// Deuterio oltre il deposito: lì la sua miniera è ferma, quindi spenderlo non toglie niente. Le proposte non lo contano nel prezzo; resta fuori mezzo deposito per voli e salvataggi.
const flush = s => !s.p.main && !!s.pool?.res && !!s.pool.prod && s.pool.res[2] > 24 * s.pool.prod[2]; // colonia di un impero pieno di deuterio: arriva coi trasporti
const idle = s => (s.p.main && brim(s, 2) ? Math.max(0, s.p.res[2] - caps(s)[2] / 2) : 0);
const price = (s, c) => msu([c[0], c[1], Math.max(0, c[2] - idle(s))]);
const hoursOf = (s, t) => price(s, missing(s, t).reduce((a, x) => (I[x.id] ? cost(x.id, x.n) : [0, 0, 0]).map((v, i) => v + a[i]), [0, 0, 0])) / Math.max(1, (s.p.main && s.loot ? msu(s.loot) : 0) + msu(s.pool?.prod || production(s).map(x => Math.max(0, x) * (s.emp || 1 + .4 * (s.nPlanets - 1)))));
function offers(s) {
  const out = [], main = s.p.main, off = id => s.skip?.has(I[id].q) || s.skip?.has(id), prod = msu(production(s));
  const add = (pay, g) => { if (g && Object.keys(g.t).length && missing(s, g.t).length) out.push({ ...g, pay }); };
  // quello che manca costa caro all'inizio e sempre meno man mano che ci si avvicina alla misura giusta
  const gap = (have, want) => want > 0 ? 1 / Math.max(.02, 1 - Math.min(1, have / want)) ** 2 : 1e6;
  const stages = main ? phasesFor(s) : COLONY, k = stages.findIndex(f => missing(s, f.t).length), stage = stages[k];
  // tappa in corso: pochi minuti di produzione dell'impero = subito, altrimenti pesa per quanto dura
  if (stage) { const h = hoursOf(s, stage.t); add((main || !k) && h <= (stage.h || s.step || STEP) / s.speed ? .1 : h * WEIGH.stage, { ...stage, ...(main ? { k } : {}) }); }
  // difese: valgono i furti che evitano. Più vicini pericolosi, più attacchi attesi
  if (!main || k < 0 || k > 3) {
    const w = main ? null : wall(s), m = main ? guarded(s) : w, risk = hitsOf(s, m.need ? m.have / m.need : 1) * (.5 + (s.guard?.k ?? 1) / 2), left = main ? shield(s) : w.part < 1 && !off('rocket') && nextWall(s, w);
    if (left) { const loot = defence({ ...s, p: { ...s.p, res: [0, 0, 0] } }).loot; add(24 * m.need / Math.max(1, loot) / risk * gap(m.have, m.need), left); }
  }
  // cupole: una sola per tipo. Dentro la misura delle difese resterebbero sempre ultime, perché i pezzi da comprare in quantità crescono con la produzione
  if ((k < 0 || main && k > 3) && lvl(s, 'rocket') >= 15) for (const x of defence({ ...s, p: { ...s.p, res: [0, 0, 0] } }).list) if (I[x.id].max && !x.have) add(hoursOf(s, { [x.id]: 1 }) * WEIGH.tech / (s.dread ?? 1), { n: I[x.id].n, why: 'Se ne costruisce una sola: copre tutto il pianeta e il suo scudo si ricarica a ogni round.', h: AFFORD * s.speed, t: { [x.id]: 1 } });
  add(s.missiles > 1 ? .2 : 3, umbrella(s)); // missili già ricevuti: subito
  if (!main) {
    // stiva: ogni Cargo mette in salvo il suo carico a ogni attacco e intanto porta le risorse dove servono
    const holds = CARGO.reduce((a, x) => a + lvl(s, x) * room(s, x), 0), c = s.crew && { want: s.crew.want, lack: s.crew.lack - Math.max(0, holds - (s.crew.hold ?? holds)) }; if (c && c.lack > .3 * c.want && // quelli già messi in programma contano
      s.tech.combustion >= 2 && !missing(s, COLONY[0].t).length && !off('smallCargo')) {
      const id = s.tech.combustion >= 6 ? 'largeCargo' : 'smallCargo', n = Math.max(1, Math.min(Math.ceil(c.lack / room(s, id)), Math.floor(2 * prod / msu(cost(id, 1)))));
      add(msu(cost(id, 1)) / (room(s, id) * 1.3) * 24 / hitsOf(s) * gap(c.want - c.lack, c.want), { n: 'Cargo della colonia', why: 'Le servono per mettere in salvo quello che produce e per portarlo dove manca.', t: { [id]: lvl(s, id) + n } });
    }
    if (s.link > lvl(s, 'lab') && k !== 0) add(hoursOf(s, { lab: s.link }) * 2, { n: 'Laboratorio per la Rete', why: 'La Rete di ricerca intergalattica somma i laboratori dei pianeti: tutte le ricerche durano meno.', t: { lab: s.link } });
    return out;
  }
  const wide = k < 0 || k > 1; // prima della difesa di base ogni ora di produzione serve a crescere
  const hunt = k !== 0 && growFleet(s, true);
  if (hunt) { // navi che aspettano solo di partire: un Cargo riporta il suo carico a ogni giro
    const id = Object.keys(hunt.t)[0]; if (WARSHIP.test(id)) add(s.need.pay || 12, hunt);
    else { const have = CARGO.reduce((a, x) => a + lvl(s, x) * room(s, x), 0), want = (s.need.loads || []).reduce((a, b) => a + b, 0); add(msu(cost(id, 1)) / (room(s, id) * 1.3) * TRIP * (have < Math.min(s.need.one, 60000) ? .1 : Math.min(8, gap(have, want))), hunt); }
  }
  // un posto in volo in più rende un raid ogni giro, ma servono anche i Cargo per riempirlo
  if (wide || lvl(s, 'computer') < 3) { const x = slotTech(s), load = s.need?.loads?.length ? s.need.loads.reduce((a, b) => a + b, 0) / s.need.loads.length : 30000; if (x) add((msu(cost('computer', x.t.computer)) + load / room(s, 'smallCargo') * msu(cost('smallCargo', 1))) / (load * 1.3) * TRIP, x); }
  if (wide) {
    add(.1, allyWork(s)); add(.1, anomalyWork(s)); const x = scoutTech(s); if (x) add(hoursOf(s, x.t) * WEIGH.info, x);
    for (const x of keepUp(s)) add(x.pay, x);
  }
  if (k < 0) { const x = beyond(s); if (x) add(hoursOf(s, x.t) * WEIGH.tech, x); }
  return out;
}
// La spesa che pesa di più adesso, miniere escluse: è l'obiettivo che si vede nel Piano
function currentGoal(s, list) {
  if (s.wreck && !lvl(s, 'dock') && lvl(s, 'shipyard') >= 2 && energy(s).made - energy(s).used >= 50 && !s.skip?.has('dock')) return { pay: 0, n: 'Porto Spaziale', why: 'C\'è un campo relitti: con il Porto recuperi una parte delle navi perse, prima che sparisca.', t: { dock: 1 } };
  if (s.threat && s.goal === 'guided') { // qualcuno ti ha preso di mira: difese in proporzione a ciò che può rubare
    const d = defence({ ...s, p: { ...s.p, res: [0, 0, 0] } }), k = Math.min(1, 2 * msu(production(s)) / Math.max(1, d.loot)) * Math.min(1.5, s.guard?.k ?? 1); // al massimo due ore di produzione, poi si cresce
    const t = Object.fromEntries(d.list.filter(x => ['rocket', 'lightLaser', 'heavyLaser', 'smallDome'].includes(x.id)).map(x => [x.id, x.id === 'smallDome' ? 1 : Math.ceil(x.n * k / 10) * 10]));
    if (!total(t)) t.rocket = 10;
    const at = phasesFor(s).findIndex(f => missing(s, f.t).length);
    if (missing(s, t).length) return { pay: 0, n: 'Difesa urgente', why: 'Ti hanno spiato o attaccato da poco: prima si rende il pianeta poco conveniente, poi si torna a crescere.', urgent: true, t, ...(s.p.main && at >= 0 ? { k: at } : {}) };
  }
  if (s.goal === 'eco') return { pay: 1e9, n: s.p.main ? 'Crescita economica' : 'Crescita della colonia', why: 'Si costruisce sempre ciò che si ripaga prima.', t: {} };
  if (s.goal !== 'guided') { if (!s.p.main) return { pay: 1e9, n: 'Crescita della colonia', why: 'Si costruisce sempre ciò che si ripaga prima.', t: {} }; const t = { [s.goal.id]: s.goal.n }; return { pay: missing(s, t).reduce((a, x) => a + (I[x.id] ? msu(cost(x.id, x.n)) : 0), 0) / Math.max(1, msu(production(s))), n: s.goal.id === 'planets' ? `${s.goal.n} pianeti` : `${I[s.goal.id].n} ${s.goal.n}`, why: 'Obiettivo scelto da te.', t }; }
  const at = s.p.main ? phasesFor(s).findIndex(f => missing(s, f.t).length) : -1, able = x => todo(s, x).length, /* una proposta ferma, per esempio un pianeta nuovo che deve aspettare, non blocca le altre */ best = (list || offers(s)).filter(able).sort((a, b) => a.pay - b.pay)[0];
  return best ? { ...best, ...(at >= 0 ? { k: at } : {}) } : { pay: 1e9, n: s.p.main ? 'Crescita continua' : 'Crescita della colonia', why: 'Si costruisce sempre ciò che si ripaga prima, su tutti i pianeti.', t: {}, ...(at >= 0 ? { k: at } : {}) };
}
// Passi di una proposta che si possono fare adesso, con le code libere
function todo(s, goal) {
  const skip = s.skip; let miss = missing(s, goal.t);
  if (s.hold && !(s.tech.astro >= 2 * s.nPlanets - 1)) miss = miss.filter(x => !['astro', 'colony', 'colonize'].includes(x.id)); // prima si finiscono i pianeti che ci sono; un posto già pagato con Astrofisica invece si usa
  if (flush(s)) miss = miss.filter(x => x.id !== 'deut' && x.id !== 'dStore'); // l'impero ha già deuterio per più di un giorno: la colonia pensa prima al resto
  if (skip) { const wait = miss.some(x => x.id === 'astro'); miss = miss.filter(x => x.id === 'colonize' ? !wait && !skip.has('colonize') : !skip.has(I[x.id].q) && !skip.has(x.id) && !missing(s, I[x.id].p || {}).length); }
  return miss;
}
// In quante ore si ripaga la spesa migliore di un pianeta: con questo l'impero decide a chi dare le risorse
const urge = s => Math.min(currentGoal(s).pay, bestMine(s).payback);

const days = h => h < 48 ? `${Math.max(1, Math.round(h))} ore` : `${Math.round(h / 24)} giorni`;
// Conviene accorciare i tempi? Confronta le ore per i prossimi lavori così come sei e con Robot, Naniti, Laboratorio o Cantiere in più, compresi il loro costo, la loro costruzione e i requisiti.
// Un lavoro dura quanto la sua coda o quanto serve a raccogliere le risorse: se a frenare sono le risorse, andare più veloce non serve e non si spende.
const AHEAD = 8; // lavori guardati in avanti
const WORTH = 6; // ore risparmiate chieste per ogni ora investita. Coppia scelta tra 40 in simulazione: con valori più bassi si spende troppo in velocità, più alti e i naniti arrivano tardi
const NET = 3; // ricerche guardate in avanti per la Rete: a 180 giorni rende l'11% in più a velocità 8, con 6 o 8 arriva troppo presto e si perde
function quicker(s, st) {
  const prod = msu(production(s)), skip = s.skip, q = I[st.id].q;
  // ciò che è già a terra e il bottino all'ora contano come la produzione: chi ha materiale fermo aspetta la coda, non le miniere
  const inflow = msu(income(s));
  const hours = (x, jobs, stock) => jobs.reduce((a, [id, n]) => { const c = msu(cost(id, n)), have = Math.min(stock, c); stock -= have; return a + Math.max(duration(x, id, n), (c - have) / inflow); }, 0);
  const next = q === 'r' ? Array.from({ length: AHEAD }, (_, k) => [st.id, st.n + (k >> 2)]) : q === 's' ? Array.from({ length: AHEAD }, () => [st.id, Math.max(1, Math.min(st.n, 4 * prod / msu(cost(st.id, 1))))]) : Array.from({ length: AHEAD }, (_, k) => [MINES[k % 3], lvl(s, MINES[k % 3]) + 1 + (k / 3 | 0)]);
  const sum = next.reduce((a, [id, n]) => a.map((v, i) => v + cost(id, n)[i]), [0, 0, 0]), stock = msu(sum.map((v, i) => Math.min(v, s.p.res[i] || 0)));
  const base = hours(s, next, stock); let best = null;
  for (const id of q === 'r' ? ['lab', 'network'] : q === 's' ? ['shipyard', 'nanite'] : ['robot', 'nanite']) {
    if (id === 'network' && !(s.p.main && s.labs?.filter(Boolean).length > lvl(s, 'network'))) continue;
    const chain = missing(s, { [id]: lvl(s, id) + 1 }); let x = s, b = 0, r = 0, left = stock; if (!s.p.main && chain.some(y => I[y.id].q === 'r')) continue; // le ricerche le decide il pianeta principale
    for (const y of chain) { const c = msu(cost(y.id, y.n)), h = Math.max(duration(x, y.id, y.n), c / inflow); left = Math.max(0, left - c); if (I[y.id].q === 'r') r += h; else b += h; x = withLevel(x, y.id, y.n); }
    const few = id === 'network' ? next.slice(0, NET) : next, cut = id === 'network' ? hours(s, next.slice(NET), 0) : 0; // la Rete costa molto: deve rendere presto
    const all = WORTH * Math.max(b, r) + hours(x, few, left) + cut, first = chain.find(y => !(skip && (skip.has(I[y.id].q) || skip.has(y.id))) && !missing(s, I[y.id].p || {}).length);
    if (first && all < (best ? best.all : base)) best = { all, first, id };
  }
  return best && { id: best.first.id, n: best.first.n, why: best.id === 'network' ? 'Unisce i laboratori dei tuoi pianeti: ogni ricerca dura meno' : best.id === 'lab' ? 'Accorcia tutte le ricerche successive' : best.id === 'shipyard' ? 'Accorcia navi e difese successive' : best.first.id === best.id ? 'Accorcia tutte le costruzioni successive' : `Serve per ${I[best.id].n}: accorcia tutte le costruzioni` };
}
// Fin dove portare il laboratorio di una colonia: conta solo in Rete, quindi il conto comprende anche i livelli di Rete che mancano. s = pianeta principale, c = colonia con c.at = suo posto in s.labs. 0 = non conviene.
// LINKW: ore risparmiate chieste per ogni ora investita nei laboratori delle colonie. Lavorano mentre la cassa è di tutti: con 2 la Rete arriva prima e i punti a 90 giorni salgono dell'1%, con 1 scendono.
const LINKW = 2;
function linkLab(s, c) {
  const prod = msu(production(s)), own = msu(production(c)), now = lvl(c, 'lab'), jobs = Array.from({ length: NET }, (_, k) => k % 2 ? ['plasma', lvl(s, 'plasma') + 1 + (k >> 1)] : ['astro', lvl(s, 'astro') + 1 + (k >> 1)]);
  if (!(prod > 0 && own > 0)) return 0;
  const hours = x => jobs.reduce((a, [id, n]) => a + Math.max(duration(x, id, n), msu(cost(id, n)) / prod), 0), base = hours(s); let spent = 0, best = 0, least = base, x = c;
  for (let n = now + 1; n <= 12; n++) {
    spent += Math.max(duration(x, 'lab', n), msu(cost('lab', n)) / own); x = withLevel(x, 'lab', n);
    const labs = s.labs.map((v, i) => i === c.at ? n : v), rank = labs.filter((v, i) => v > n || (v === n && i < c.at)).length + 1; let h = s, net = 0;
    for (const y of missing(s, { network: rank })) { net += Math.max(I[y.id].q === 'r' ? duration(h, y.id, y.n) : 0, msu(cost(y.id, y.n)) / prod); h = withLevel(h, y.id, y.n); }
    const all = LINKW * (spent + net) + hours({ ...h, labs }); if (all < least) { least = all; best = n; }
  }
  return best;
}
// Campi quasi finiti: prima il Terraformatore. Se non si può ancora fare si restituisce un lavoro che non occupa campi.
function makeRoom(s, st) {
  const left = roomLeft(s); if (left > 4 || I[st.id].q !== 'b' || st.id === 'terraformer' || st.id === 'dock') return st;
  const n = lvl(s, 'terraformer') + 1, chain = missing(s, { terraformer: n }).filter(x => s.p.main || I[x.id].q !== 'r'), fits = chain.filter(x => I[x.id].q === 'b').length <= left, spare = energy(s).made - energy(s).used, need = 1000 * 2 ** (n - 1) - spare;
  const why = `Restano ${Math.max(0, left)} campi: il Terraformatore ne aggiunge`, can = x => !(s.skip && (s.skip.has(I[x.id].q) || s.skip.has(x.id))) && !missing(s, I[x.id].p || {}).length;
  if (fits && chain.length) {
    if (chain[0].id === 'terraformer' && need > 0 && !s.skip?.has('s') && lvl(s, 'shipyard')) return { id: 'sat', n: Math.ceil(need / satEnergy(s)), why: 'Il Terraformatore chiede energia libera per partire' };
    const x = chain.find(can); if (x && !(x.id === 'terraformer' && need > 0)) return { ...x, why };
  }
  if (left > 1) return st; // l'ultimo campo resta per quando il Terraformatore sarà possibile
  const d = defence(s).list.find(x => !I[x.id].max && !s.skip?.has('s')); return d ? { id: d.id, n: Math.max(10, d.n - d.have), why: 'Campi finiti: qui le risorse vanno in difese o ad altri pianeti' } : st;
}
// Provati in simulazione a code vere: a 15 giorni +10% di punti a velocità 8-10, +23% a velocità 4, uguale a velocità 1.
const MIX = 6; // ore: una miniera che si ripaga prima si alterna ai cargo
const MEANTIME = 3; // una miniera passa davanti se si ripaga entro tre volte l'attesa del passo in programma
// Entrate vere all'ora: miniere più il bottino che arriva su questo pianeta. Con queste si contano i tempi; per scegliere tra una miniera adesso e un risparmio valgono solo le miniere, perché il bottino di domani non è certo.
const income = s => s.loot ? production(s).map((x, i) => x + s.loot[i]) : production(s);
function nextStep(s) {
  const skip = s.skip, goal = currentGoal(s), best = bestMine(s), nova = best.astro, prod = production(s), miss = todo(s, goal), ready = !!nova && nova.payback <= 1.5 * best.payback && !goal.urgent && (brim(s, 1) || brim(s, 2)) && cost('astro', nova.n).every((x, i) => x <= s.p.res[i]), mine = ready ? nova : best, // depositi oltre la capienza e un pianeta nuovo già tutto pagabile: quelle risorse ferme non rendono niente, passa prima delle altre ricerche
    forGoal = miss.length && ((goal.pay <= mine.payback && !ready) || miss[0].id === 'colonize');
  let pay = forGoal ? goal.pay : mine.payback; // ore in cui si ripaga: il metro unico con cui si confrontano i passi di tutti i pianeti
  let st = forGoal ? { ...miss[0], why: `Serve per: ${goal.n}` }
    : { id: mine.id, n: mine.n, why: mine.why ? `${mine.why} si ripaga in ${days(mine.payback)}` : `Si ripaga in ${days(mine.payback)}` };
  if (st.id === 'colonize') return { ...st, pay };
  // Se il passo deve aspettare le sue risorse, intanto una miniera che si ripaga in tempi simili: metterne da parte per ore e lasciare ferme le altre code costa più della miniera.
  if (!goal.urgent && !skip && mine.id !== 'colonize' && st.id !== mine.id && I[st.id]) { const c = cost(st.id, I[st.id].q === 's' ? 1 : st.n), wait = Math.max(0, ...c.map((x, i) => x > s.p.res[i] ? (x - s.p.res[i]) / Math.max(prod[i], 1e-9) : 0)); if (mine.payback < wait * MEANTIME) pay = mine.payback, st = { id: mine.id, n: mine.n, why: `Si ripaga in ${days(mine.payback)}, intanto che arrivano le risorse per: ${I[st.id].n}` }; }
  if (!goal.urgent && !skip && !MINES.includes(st.id) && !CARGO.includes(st.id)) st = scarce(s, prod) || st; // i cargo che riempiono i raid rendono ancora prima
  if (!goal.urgent) st = quicker(s, st) || st;
  st = makeRoom(s, st);
  if (st.id === 'graviton') { const e = energy(s), gap = 300000 * 3 ** (st.n - 1) - (e.made - e.used); if (gap > 0) st = { id: 'sat', n: Math.ceil(gap / satEnergy(s)), why: 'La Tecnologia gravitonica chiede 300.000 di energia libera' }; }

  const after = [...MINES, 'crawler'].includes(st.id) ? energy(withLevel(s, st.id, st.id === 'crawler' ? lvl(s, 'crawler') + st.n : st.n)) : energy(s);
  if (after.made < after.used && !['solar', 'fusion'].includes(st.id)) {
    const e = energyStep(s);
    st = { id: e.id, n: e.n, why: 'Senza energia le miniere rallentano' };
  }
  if (I[st.id].q === 's') { // lotti da circa 4 ore di produzione, così non blocchi tutte le risorse
    const unit = cost(st.id, 1), cap = caps(s);
    const fit = Math.min(4 * msu(prod) / msu(unit), ...unit.map((u, i) => u ? cap[i] / u : Infinity));
    st.n = Math.max(1, Math.min(st.n, Math.floor(fit)));
    if (CARGO.includes(st.id) && goal.t[st.id] && s.need?.now?.includes(st.id)) st.n = Math.max(1, Math.min(st.n, Math.floor(Math.min(...unit.map((u, i) => u ? s.p.res[i] / u : Infinity))))); // ogni cargo rende da solo: mai aspettare le risorse per tutti
    if (goal.urgent) st.n = Math.max(Math.min(st.n, 10), Math.min(st.n, Math.floor(Math.min(...unit.map((u, i) => u ? s.p.res[i] / u : Infinity))))); // subito quelle che puoi pagare
  }
  let c = cost(st.id, st.n);
  const cap = caps(s);
  // Deposito solo se il costo non ci sta, oppure se si riempie in 8 ore e costa meno della mossa in programma: prima vengono le miniere.
  const full = c.findIndex((x, i) => x > Math.max(cap[i], s.p.res[i] || 0) || (!goal.urgent && prod[i] * 8 > cap[i] && msu(cost(STORES[i], lvl(s, STORES[i]) + 1)) < msu(c)));
  if (full >= 0) {
    st = { id: STORES[full], n: lvl(s, STORES[full]) + 1, why: 'Il deposito attuale è troppo piccolo' };
    c = cost(st.id, st.n);
  }
  if (c[2] > (s.p.res[2] || 0) && prod[2] <= 0) st = { id: 'deut', n: lvl(s, 'deut') + 1, why: 'Ti serve produzione di deuterio' };
  return { ...sooner(s, st, prod), pay };
}
// Verso il prossimo pianeta manca quasi sempre una risorsa sola: se la sua miniera la restituisce prima che la strada finisca, alzarla subito non ritarda niente e dopo rende per sempre.
const SLACK = 1.6; // con 1,6 produzione pari o più alta che con 0 e 1,1 in tre partite simulate
function scarce(s, prod) {
  if (!s.p.main || s.goal !== 'guided' || s.nPlanets >= 15) return null;
  const need = missing(s, { planets: s.nPlanets + 1 }).reduce((a, x) => I[x.id] ? a.map((v, i) => v + cost(x.id, x.n)[i]) : a, [0, 0, 0]), wait = need.map((v, i) => Math.max(0, v - s.p.res[i]) / Math.max(1, prod[i])), k = wait.indexOf(Math.max(...wait)), id = MINES[k], n = lvl(s, id) + 1, a = withLevel(s, id, n), e = energy(a), c = cost(id, n);
  if (brim(s, k, c[k]) || e.made < e.used || !fits(s, c)) return null;
  return c[k] / (production(a)[k] - prod[k]) <= wait[k] * SLACK ? { id, n, why: `È la risorsa che frena il prossimo pianeta: si ripaga prima di arrivarci` } : null;
}
// Se la mossa aspetta una sola risorsa, alzare prima quella miniera può farla arrivare prima.
function sooner(s, st, prod) {
  const c = cost(st.id, st.n), res = s.p.res, time = (r, p, need) => Math.max(0, ...need.map((x, i) => x > r[i] ? (p[i] > 0 ? (x - r[i]) / p[i] : Infinity) : 0));
  const wait = time(res, prod, c); if (wait < .2 || MINES.includes(st.id)) return st;
  const k = c.reduce((b, x, i) => (x - res[i]) / Math.max(prod[i], 1e-9) > (c[b] - res[b]) / Math.max(prod[b], 1e-9) ? i : b, 0), id = MINES[k], n = lvl(s, id) + 1; if (k === 2 && flush(s)) return st;
  let s2 = withLevel(s, id, n), spend = cost(id, n), first = { id, n }, build = duration(s, id, n);
  const e = energy(s2);
  if (e.made < e.used) { const x = energyStep(s2); if (I[x.id].q !== 'b') return st; first = x; s2 = withLevel(s2, x.id, x.n); spend = spend.map((v, i) => v + cost(x.id, x.n)[i]); build += duration(s, x.id, x.n); }
  if (!fits(s, cost(first.id, first.n))) return st;
  const start = time(res, prod, spend) + build, at = res.map((x, i) => x + prod[i] * start - spend[i]);
  return start + time(at, production(s2), c) < wait * .95 ? { id: first.id, n: first.n, why: `Fa arrivare prima: ${I[st.id].n}` } : st;
}

// Simula i prossimi passi. s.free = ore prima che ogni coda si liberi, s.done = ore prima che un livello in corso sia finito.
// shortcut: la produzione di una miniera conta dall'avvio e non dalla fine lavori, da rifinire se i tempi stimati risultano corti
function plan(s, count) {
  let t = 0, res = [...s.p.res];
  const free = { b: 0, r: 0, s: 0, ...s.free }, done = { ...s.done }, out = [], stage = s.p.main && phasesFor(s).find(f => missing(s, f.t).length); let merged = 0;
  const when = (st, t, res) => { // quando può partire, e quanto dipende solo dalle risorse
    if (st.id === 'colonize') return { c: [0, 0, 0], start: Math.max(t, done.colony || 0, done.astro || 0), money: t };
    const q = I[st.id].q, c = cost(st.id, st.n), prod = income(s);
    let start = Math.max(t, free[q]), money = t;
    for (const p of Object.keys(I[st.id].p || {})) start = Math.max(start, done[p] || 0);
    if (st.id === 'lab') start = Math.max(start, free.r);
    if (q === 'r') start = Math.max(start, done.lab || 0);
    c.forEach((x, i) => { if (x > res[i]) money = Math.max(money, t + (x - res[i]) / prod[i]); });
    return { c, start: Math.max(start, money), money };
  };
  for (let k = 0; k < count; k++) {
    let st = nextStep({ ...s, p: { ...s.p, res } }), w = when(st, t, res);
    for (let skip = new Set(), x = st, y = w; y.start - y.money > .5 && skip.size < 4;) {
      const why = x.id === 'lab' || x.id === 'colonize' ? x.id : I[x.id].q;
      if (skip.has(why)) break; // nessuna alternativa
      skip.add(why);
      x = nextStep({ ...s, skip, p: { ...s.p, res } }); y = when(x, t, res);
      if (y.start < w.start - .25) { st = x; w = y; }
    }
    // Laboratorio vuoto: la ricerca che manca alla tappa di adesso passa avanti, se la sua risorsa principale è già in magazzino e ritarda la mossa scelta meno di tre quarti d'ora e meno di quanto dura lei. Altrimenti, ricalcolando ogni volta, resterebbe "tra qualche ora" per giorni.
    if (s.p.main && !s.skip && I[st.id]?.q !== 'r' && free.r <= t && !currentGoal(s).urgent) {
      const f = stage, x = f && missing(s, f.t).find(x => I[x.id]?.q === 'r'), y = x && x.n === lvl(s, x.id) + 1 && !missing(s, I[x.id].p || {}).length && when(x, t, res);
      if (y && y.c.every((v, i) => v < Math.max(...y.c) || v <= res[i])) { const m = Math.min(.75, duration(s, x.id, x.n)), pr = income(s), z = when(st, y.start, res.map((v, i) => v + pr[i] * (y.start - t) - y.c[i])); if (y.start - t <= m && z.start - w.start <= m) { st = { ...x, pay: st.pay, why: `Serve per: ${f.n}. Il laboratorio è libero e ritarda poco il resto` }; w = y; } }
    }
    if (st.id === 'colonize') {
      out.push({ ...st, start: w.start, dur: 0, cost: [0, 0, 0] });
      s = apply(s, st); continue;
    }
    const q = I[st.id].q, c = w.c, start = w.start, prod = income(s), cap = caps(s);
    const dur = duration(s, st.id, st.n);
    res = res.map((x, i) => Math.max(0, (x >= cap[i] ? x : Math.min(cap[i], x + prod[i] * (start - t))) - c[i]));
    // cargo comprati uno alla volta: il primo parte appena si può, i seguenti sono una voce sola, altrimenti riempiono il piano e tutte le altre code restano ferme
    const last = out.at(-1), join = CARGO.includes(st.id) && last?.id === st.id && out.at(-2)?.id === st.id && merged < 60;
    if (join) { merged++; k--; last.n += st.n; last.dur += dur; last.cost = last.cost.map((x, i) => x + c[i]); } else out.push({ ...st, start, dur, cost: c });
    t = start; free[q] = start + dur; done[st.id] = start + dur;
    s = apply(s, st);
  }
  return out;
}
// Una coda senza voci nel piano resterebbe ferma: in fondo si aggiunge il suo prossimo passo utile, che parte con ciò che avanza.
function allQueues(s, steps) {
  const out = [...steps];
  for (const q of s.p.main ? ['b', 'r'] : ['b']) if (!s.skip && !out.some(x => I[x.id]?.q === q)) {
    const x = nextStep({ ...s, skip: new Set(['b', 'r', 's', 'colonize'].filter(y => y !== q)) }); if (I[x.id]?.q !== q || x.n !== lvl(s, x.id) + 1) continue;
    const c = cost(x.id, x.n), pr = income(s); out.push({ ...x, cost: c, dur: duration(s, x.id, x.n), start: Math.max(s.free?.[q] || 0, ...c.map((v, i) => v > s.p.res[i] ? (v - s.p.res[i]) / Math.max(pr[i], 1e-9) : 0)) });
  }
  return out;
}

// Cosa avviare adesso: la prima mossa possibile per ogni coda libera. Le mosse che vengono prima nel piano tengono da parte le loro risorse.
// Laboratorio fermo in attesa di risorse: intanto una ricerca breve ed economica che servirà comunque, se finisce prima che tocchi a quella del piano.
// Coppia scelta in simulazione: a parità di punti, a 45 giorni armi 12 invece di 9 e combustione 11 invece di 6. Prima del settimo pianeta, o spendendo di più, l'inizio rallenta.
const FILL = .3; // ore di produzione dell'impero per livello
const FILLT = 12; // ore di laboratorio per livello
const FILLP = 7; // pianeti
function filler(s, steps) {
  if (!s.p.main || s.goal !== 'guided' || s.nPlanets < FILLP) return null;
  const prod = msu(s.pool?.prod || production(s)), next = steps.find(x => I[x.id]?.q === 'r'), wait = Math.min(FILLT, next?.start ?? FILLT); let best = null;
  for (const [id, w, , ok = true] of [...longRun(s), ['laser', .25, '', lvl(s, 'laser') < 12], ['ion', .25, '', lvl(s, 'ion') < 5], ['energy', .25, '', lvl(s, 'energy') < 12]]) {
    const n = lvl(s, id) + 1, c = cost(id, n), v = msu(c) / w, dur = duration(s, id, n);
    if (!ok || s.skip?.has(id) || missing(s, I[id].p || {}).length || c.some((x, i) => x > s.p.res[i]) || msu(c) > FILL * prod || dur > wait) continue;
    if (!best || v < best.v) best = { v, id, n, cost: c, dur, start: 0, why: 'Il laboratorio era fermo: serve più avanti e non rallenta il piano' };
  }
  return best;
}
// fill = si può usare il laboratorio fermo per una ricerca fuori dal piano
// can = quali attività si possono avviare: con questo, ciò che avanza va in difese finché non superano la misura normale
function startable(s, steps, busy = {}, fill = false, can = null) {
  let res = [...s.p.res], ships = [0, 0, 0]; const out = {}; // ships = le prossime navi del piano, se aspettano risorse: le difese non gliele portano via
  const site = ['shipyard', 'nanite'], free = (x, q) => !out[q] && !(busy[q] > 0) && (q === 's' || x.n === lvl(s, x.id) + 1) && !missing(s, I[x.id].p || {}).length
    && !(q === 'r' && (busy.lab || out.b?.id === 'lab')) && !(x.id === 'lab' && (busy.r > 0 || out.r)) && !(q === 's' && (busy.site || site.includes(out.b?.id))) && !(site.includes(x.id) && (busy.s > 0 || out.s))
    && (!MINES.includes(x.id) || (a => a.made >= a.used)(energy(withLevel(s, x.id, x.n))));
  for (const x of steps) {
    const q = I[x.id]?.q; if (!q) continue;
    const pay = x.cost.every((c, i) => c <= res[i]), ok = pay && free(x, q);
    if (ok) out[q] = x;
    if (ok || q !== 's' || pay) res = res.map((r, i) => Math.max(0, r - x.cost[i])); else if (!total(ships)) ships = x.cost;
  }
  // Le risorse prenotate per un passo lontano intanto si usano, se la produzione le rimette prima che tocchi a lui e la coda torna libera in tempo: niente si ferma e niente ritarda.
  const pr = production(s), used = [0, 0, 0]; for (const x of Object.values(out)) x.cost.forEach((c, i) => { used[i] += c; });
  for (const [k, x] of steps.entries()) {
    const q = I[x.id]?.q; if (!q || out[q] || x.cost.some((c, i) => c + used[i] > s.p.res[i]) || !free(x, q)) continue;
    const sum = [...used], first = steps.slice(0, k).find(y => I[y.id]?.q === q); let late = !!first && x.dur > first.start + .05;
    for (const y of steps.slice(0, k)) if (I[y.id] && out[I[y.id].q] !== y) y.cost.forEach((c, i) => { sum[i] += c; if (c && sum[i] + x.cost[i] > s.p.res[i] + pr[i] * y.start && x.cost[i]) late = true; });
    if (!late) { out[q] = x; x.cost.forEach((c, i) => { used[i] += c; res[i] = Math.max(0, res[i] - c); }); }
  }
  // Un lotto di navi o difese che costa troppo non tiene fermo il Cantiere: se ne avvia subito la parte già pagabile, senza toccare né ritardare ciò che nel piano viene prima.
  const lotAt = steps.findIndex(x => I[x.id]?.q === 's'), big = steps[lotAt];
  if (big && !out.s && big.n > 1 && !I[big.id].max && free(big, 's')) {
    const sum = [...used], unit = cost(big.id, 1); let n = Math.min(big.n - 1, ...unit.map((c, i) => c ? Math.floor((s.p.res[i] - used[i]) / c) : Infinity));
    for (const y of steps.slice(0, lotAt)) if (I[y.id] && out[I[y.id].q] !== y) {
      y.cost.forEach((c, i) => { sum[i] += c; if (c && unit[i]) n = Math.min(n, Math.floor((s.p.res[i] + pr[i] * y.start - sum[i]) / unit[i])); });
      if (site.includes(y.id)) n = Math.min(n, Math.floor(y.start / duration(s, big.id, 1))); // il Cantiere deve essere libero quando tocca a lui
    }
    const c = n > 0 && cost(big.id, n); if (c && msu(c) >= .25 * msu(pr)) { out.s = { ...big, n, cost: c, dur: duration(s, big.id, n) }; c.forEach((v, i) => { used[i] += v; res[i] = Math.max(0, res[i] - v); }); }
  }
  if (can?.({ id: 'rocket' }) && !out.s && !(busy.s > 0) && !busy.site && !['shipyard', 'nanite'].includes(out.b?.id) && s.p.l.shipyard > 0 && s.goal !== 'eco') {
    const lot = defence(s).list.map(x => { const c = cost(x.id, 1), n = Math.min(x.n - x.have, ...c.map((v, i) => v ? Math.floor((res[i] - ships[i]) / v) : Infinity)); return { id: x.id, n, cost: cost(x.id, Math.max(0, n)), start: 0, spare: true, why: 'Risorse che avanzano al piano: protette in difese invece che ferme a terra' }; })
      .filter(x => x.n > 0 && msu(x.cost) >= .25 * msu(production(s)) && !s.skip?.has(x.id)).sort((a, b) => msu(b.cost) - msu(a.cost))[0];
    if (lot) { out.s = { ...lot, dur: duration(s, lot.id, lot.n) }; res = res.map((x, i) => x - lot.cost[i]); }
  }
  // Metallo che sta per riempire il deposito mentre il piano aspetta altro: dopo la miniera si ferma e la risorsa è persa. Diventa navi della flotta prevista, con poco cristallo, oppure Lanciamissili
  const left = s.p.res[0] - used[0] - (out.s?.spare ? out.s.cost[0] : 0), top = caps(s)[0];
  if (can && !out.s && !(busy.s > 0) && !busy.site && !['shipyard', 'nanite'].includes(out.b?.id) && s.p.l.shipyard > 0 && s.goal !== 'eco' && left > .8 * top && !steps.some(x => I[x.id]?.q === 's' && !I[x.id].d && x.start < 6 && x.cost[0] > .3 * left)) { // un lotto grosso di navi già in programma: il metallo aspetta lui
    const over = left - .6 * top, drop = [over, Math.min(s.p.res[1] - used[1], pr[1] * .3), s.p.res[2] - used[2]], fit = id => Math.min(...cost(id, 1).map((v, i) => v ? Math.floor(drop[i] / v) : Infinity));
    const lot = ['cruiser', 'battleship', 'lightFighter', 'rocket'].filter(id => can({ id }) && !s.skip?.has(id) && !s.skip?.has('s') && !missing(s, I[id].p || {}).length).map(id => ({ id, n: Math.min(fit(id), id === 'rocket' ? Math.max(0, 2 * (defence(s).list.find(x => x.id === id)?.n || 0) - lvl(s, id)) : (s.need?.t[id] || 0) - lvl(s, id)) })).find(x => x.n > 0 && x.n * cost(x.id, 1)[0] > .02 * top);
    if (lot) { out.s = { ...lot, cost: cost(lot.id, lot.n), start: 0, dur: duration(s, lot.id, lot.n), spare: true, why: 'Il deposito di metallo si sta riempiendo: meglio navi e difese che una miniera ferma' }; res = res.map((x, i) => Math.max(0, x - out.s.cost[i])); }
  }
  if (fill && !out.r && !(busy.r > 0) && !busy.lab && out.b?.id !== 'lab') { const x = filler({ ...s, p: { ...s.p, res: res.map((v, i) => Math.max(v, s.p.res[i] - (out.b?.cost[i] || 0) - (out.s?.cost[i] || 0))) } }, steps); if (x) out.r = x; }
  return out;
}

// Cosa avviare prima di stare via: per ogni coda libera, tra le prossime mosse del piano già pagabili, quella che copre meglio le ore.
function away(s, steps, hours, busy = {}) {
  let res = [...s.p.res]; const out = {};
  for (const q of ['b', 'r', 's']) {
    if (busy[q] > 0) { out[q] = { busy: busy[q] }; continue; }
    const list = steps.filter(x => I[x.id]?.q === q && (q === 's' || x.n === lvl(s, x.id) + 1) && !missing(s, I[x.id].p || {}).length && !(q === 'r' && busy.lab) && !(x.id === 'lab' && busy.r > 0) && !((x.id === 'shipyard' || x.id === 'nanite') && busy.s > 0));
    const ok = list.filter(x => x.cost.every((c, i) => c <= res[i]) && (![...MINES, 'crawler'].includes(x.id) || (a => a.made >= a.used)(energy(withLevel(s, x.id, q === 's' ? lvl(s, x.id) + x.n : x.n)))));
    const cover = x => Math.min(1, x.dur / hours);
    const best = ok.reduce((a, x) => !a || cover(x) > cover(a) + 0.02 ? x : a, null); // a parità vince l'ordine del piano
    if (best) { out[q] = best; res = res.map((x, i) => x - best.cost[i]); } else out[q] = { wait: list[0] };
  }
  const pr = production(s), cap = caps(s);
  return { ...out, left: res, grow: res.map((x, i) => x >= cap[i] ? x : Math.min(cap[i], x + Math.max(0, pr[i]) * hours)) };
}

// ---- universo: dati pubblici ufficiali (pianeti, giocatori, classifica) ----
// scan = { at, me:{id,rank,pts,eco,mil}, n, dist:[[rank,pts]], pl:[[id,nome,stato,rank,punti,economia,militare,navi,pianeti]], ps:[[g,s,p,indice in pl]] }
const ring = (a, b, u) => { const d = Math.abs(a - b), n = u.systems || 499; return u.donutSystem === 0 ? d : Math.min(d, n - d); };
const mineCost = [], mineOut = [];
for (let l = 1; l <= 45; l++) { // livello medio delle miniere ricavato dai punti economia
  const m = { metal: l, crystal: Math.max(0, l - 2), deut: Math.max(0, l - 4), solar: l + 1 };
  mineCost[l] = (mineCost[l - 1] || 0) + Object.entries(m).reduce((a, [id, n]) => a + (n > 0 ? cost(id, n).reduce((x, y) => x + y, 0) : 0), 0);
  mineOut[l] = [30 * curve(m.metal), 20 * curve(m.crystal), 12 * curve(m.deut)];
}
const guessOutput = (eco, speed) => { let l = 1; while (l < 45 && mineCost[l + 1] < eco * 600) l++; return mineOut[l].map(x => x * speed); };
// Bersagli inattivi, dal più redditizio. Le risorse sono una stima dai punti economia: la conferma è sempre il rapporto di spionaggio.
function targets(s, scan, u = {}, skip = new Set(), count = 10) {
  const from = coord(s.p.coord); if (!scan || !from) return [];
  const out = [];
  for (const [g, sy, p, k] of scan.ps) {
    const x = scan.pl[k], at = `${g}:${sy}:${p}`;
    if (g !== from[0] || !/i/i.test(x[2]) || /[vba]/.test(x[2]) || skip.has(at) || friend(scan, x) || (scan.me.al && x[9] === scan.me.al)) continue;
    const f = flight(s, { smallCargo: 1 }, distance(from, [g, sy, p], u), 100, true, u), hour = guessOutput(x[5] / x[8], u.speed || s.speed);
    const loot = hour.map((v, i) => Math.min(v * 10, capacity(Math.max(1, Math.round(Math.log10(x[5] + 10) * 1.6)))) * .5), mil = x[6] / x[8];
    const risk = x[6] <= 2 ? 0 : mil * 1000 < loot.reduce((a, b) => a + b, 0) * 4 ? 1 : 2;
    out.push({ at, name: x[1], rank: x[3], mil: x[6], ships: x[7], risk, sec: f.sec, loot, long: /I/.test(x[2]), score: msu(loot) * [1, .5, .08][risk] / (f.sec * 2 + 600) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, count);
}
// Chi può attaccarti: attivi vicini con navi, esclusi quelli fermati dalla protezione principianti.
const protection = (pts, u = {}) => !u.newbieProtectionLimit ? 0 : pts < (u.newbieProtectionHigh || 0) ? 5 : pts < u.newbieProtectionLimit ? 10 : 0;
// Fuorilegge: chi attacca un attivo troppo più forte perde la protezione per 7 giorni, e tutti possono attaccarlo.
const outlaw = scan => /o/.test(scan.pl.find(x => x[0] === scan.me.id)?.[2] || ''), shielded = (scan, u) => outlaw(scan) ? 0 : protection(scan.me.pts, u);
const maps = new WeakMap(); // coordinate -> giocatore, una volta per ogni lettura della classifica
const holder = (scan, at) => { if (!scan?.ps) return null; if (!maps.has(scan)) maps.set(scan, new Map(scan.ps.map(x => [`${x[0]}:${x[1]}:${x[2]}`, x[3]]))); return scan.pl[maps.get(scan).get(at)] || null; };
function tooStrong(scan, at, u = {}) {
  const x = scan?.me && holder(scan, at), k = scan?.me && protection(scan.me.pts, u);
  return !!(x && k && x[0] !== scan.me.id && !/[ivbao]/i.test(x[2]) && (/s/.test(x[2]) || x[4] > scan.me.pts * k));
}
// Chi è nella tua lista amici non si spia e non si attacca.
const friend = (scan, x) => !!x?.[1] && (!!scan?.me.pals?.includes(x[1]) || !!x[9] && !!scan?.me.palAl?.includes(x[9])); // e nemmeno i compagni di alleanza di un amico
// Un attivo si può attaccare se il gioco lo permette (protezione principianti nei due sensi), non è alleato e ha un punteggio militare non superiore al mio: può rispondere.
function prey(scan, x, u = {}, { ally = 'none', str = .5 } = {}) { // ally: none = solo senza alleanza, small = anche fino a 5 membri, any = tutti; str = quota massima del mio punteggio militare: con la scelta normale un onorevole (h) vale anche alla pari, perché rende il 75% e punti onore. n e s = debole e forte: il gioco li protegge o fa perdere la protezione a me. o = fuorilegge, senza protezione
  const me = scan.me, mine = protection(me.pts, u), his = protection(x[4], u);
  return x[0] !== me.id && !friend(scan, x) && !/[ivbans]/i.test(x[2]) && !(me.al && x[9] === me.al) && (!x[9] || ally === 'any' || (ally === 'small' && (scan.al?.find(a => a[0] === x[9])?.[6] ?? 99) <= 5)) && x[6] <= me.mil * (str === .5 && /h/.test(x[2]) ? 1 : str) && (/o/.test(x[2]) || (!(mine && x[4] > me.pts * mine) && !(his && me.pts > x[4] * his)));
}
// Chi gioca spende: si stimano solo 4 ore di produzione, contro le 10 di un inattivo.
function rivals(s, scan, u = {}, skip = new Set(), count = 5, who) {
  const from = coord(s.p.coord), out = []; if (!scan || !from) return out;
  for (const [g, sy, p, k] of scan.ps) {
    const x = scan.pl[k], at = `${g}:${sy}:${p}`; if (g !== from[0] || skip.has(at) || !prey(scan, x, u, who)) continue;
    const f = flight(s, { smallCargo: 1 }, distance(from, [g, sy, p], u), 100, true, u), hon = /h/.test(x[2]), loot = guessOutput(x[5] / x[8], u.speed || s.speed).map(v => v * (hon ? 3 : 2)), sum = loot.reduce((a, b) => a + b, 0);
    out.push({ at, name: x[1], sec: f.sec, loot, hon, score: msu(loot) * (x[6] / x[8] * 1000 < sum * 4 ? 1 : .15) / (f.sec * 2 + 600) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, count);
}
// pts: punti che avrò, per vedere in anticipo chi potrà attaccarmi quando la protezione cala.
function dangers(s, scan, u = {}, count = 4, pts = scan?.me.pts, min = scan?.me.mil) {
  const from = coord(s.p.coord); if (!scan || !from) return [];
  const k = outlaw(scan) ? 0 : protection(pts, u), seen = {};
  for (const [g, sy, p, i] of scan.ps) {
    const x = scan.pl[i]; if (g !== from[0] || x[0] === scan.me.id || /[ivba]/i.test(x[2]) || (scan.me.al && x[9] === scan.me.al) || !(x[7] > 0) || (k && x[4] > pts * k)) continue;
    const d = ring(sy, from[1], u); if (d <= 60 && (!seen[i] || d < seen[i].d)) seen[i] = { i, name: x[1], at: `${g}:${sy}:${p}`, d, rank: x[3], pts: x[4], al: x[9], mil: x[6], ships: x[7] };
  }
  return Object.values(seen).filter(x => x.mil > min).sort((a, b) => b.mil / (b.d + 5) - a.mil / (a.d + 5)).slice(0, count);
}
// Ruoli delle colonie, nell'ordine in cui conviene fondarle. Provato con le regole dell'universo Dawn, pianeta per pianeta: unire metallo e cristallo rende circa il 20% in più che tutte in posizione 8.
const ROLES = { metal: { n: 'Metallo e spazio', pos: [8, 9, 7], t: 'più metallo e più campi' }, crystal: { n: 'Cristallo ed energia', pos: [1, 2, 3], t: 'più cristallo, e i satelliti rendono quasi il doppio' }, deut: { n: 'Deuterio', pos: [15, 14, 13], t: 'il carburante della flotta' } };
const ORDER = ['metal', 'metal', 'crystal', 'crystal', 'crystal', 'metal', 'crystal', 'metal', 'deut', 'metal', 'crystal', 'deut'];
const reach = (pos, astro, shut = {}) => !(shut[pos] >= astro) && astro >= ({ 1: 8, 2: 6, 3: 4, 13: 4, 14: 6, 15: 8 }[pos] || 1); // le posizioni estreme chiedono più Astrofisica
const roleAt = pos => Object.keys(ROLES).find(k => ROLES[k].pos.includes(pos)) || null;
function nextRole(own, astro = 99, shut = {}) { // own = posizioni delle colonie che hai già
  const have = {}; for (const p of own) { const k = roleAt(p); if (k) have[k] = (have[k] || 0) + 1; }
  for (const k of ORDER) { if (have[k]) have[k]--; else if (ROLES[k].pos.some(p => reach(p, astro, shut))) return k; } return 'metal';
}
// Nomi dei pianeti: i protagonisti di The Seven Deadly Sins, scelti per ruolo. L'ordine deve restare uguale a HEROES in read.js: al gioco passa solo il numero.
const HEROES = [
  ['Meliodas', 'home', 'il capitano: comanda da qui, con la flotta e le ricerche'],
  ['Diane', 'metal', 'la gigantessa della terra: pianeta grande e pieno di metallo'],
  ['Ban', 'metal', 'l\'Avidità: scava e accumula senza fermarsi'],
  ['Hawk', 'metal', 'il capitano degli Avanzi: non lascia indietro niente'],
  ['Gilthunder', 'metal', 'il cavaliere in armatura: metallo e difese'],
  ['Howzer', 'metal', 'il cavaliere del vento: tanto spazio per crescere'],
  ['Escanor', 'crystal', 'il Leone del sole: vicino alla stella rende di più'],
  ['Merlin', 'crystal', 'la maga dell\'Infinito: cristallo ed energia'],
  ['Gowther', 'crystal', 'la magia della luce: cristallo per le ricerche'],
  ['Elizabeth', 'crystal', 'la luce della Dea: satelliti ed energia'],
  ['Arthur', 'crystal', 'il re di Camelot: cristallo per l\'impero'],
  ['King', 'deut', 'fa volare la lancia Chastiefol: il deuterio fa volare la flotta'],
  ['Jericho', 'deut', 'la dama del ghiaccio: pianeta freddo, tanto deuterio'],
  ['Elaine', 'deut', 'la custode della Fonte: la riserva di deuterio'],
  ['Boar Hat', 'bunker', 'la taverna che si sposta: il rifugio lontano dalla folla'],
  ['Tristan', '', 'il principe: un pianeta che deve ancora crescere'],
  ['Lancelot', '', 'il figlio di Ban: pronto a ogni compito'],
  ['Percival', '', 'il giovane cavaliere: tutto da costruire'],
  ['Zeldris', '', 'il fratello di Meliodas: guardia dell\'impero'],
];
function heroFor(role, used) { // il primo libero con quel ruolo, poi i jolly, poi chiunque
  const free = HEROES.map((_, i) => i).filter(i => i && !used.includes(i)); return free.find(i => HEROES[i][1] === role) ?? free.find(i => !HEROES[i][1]) ?? free[0] ?? -1;
}
// Bunker: il pianeta grande lontano dalla folla. Dal sesto pianeta in poi, uno solo, in una galassia confinante (l'universo può essere circolare: la 7 tocca la 1).
const needsBunker = (scan, own, home, n, u) => n >= 6 && scan.far && (u.galaxies || 1) > 1 && !own.some(x => coord(x) && coord(x)[0] !== coord(home)[0]);
// La protezione sta per calare, o è già calata: il bunker non aspetta il turno del metallo.
const thinning = (scan, u = {}) => !!u.newbieProtectionLimit && scan.me?.pts > (u.newbieProtectionHigh || 0) / 2;
// Sistemi con il posto libero: vicini abbastanza per trasporti economici, lontani abbastanza per un fleetsave lungo, con inattivi intorno e pochi giocatori forti.
function colonySpots(scan, own, home, n, u = {}, count = 3, astro = 99, shut = {}) { // shut = posizioni rifiutate dal gioco: livello di Astrofisica che non è bastato
  const h = coord(home); if (!scan || !h) return [];
  const N = u.systems || 499, G = u.galaxies || 1, role = nextRole(own.filter(x => x !== home).map(x => coord(x)?.[2]), Math.max(astro, 2 * n - 3), shut), group = ROLES[role === 'metal' || thinning(scan, u) && needsBunker(scan, own, home, n, u) ? 'metal' : role].pos.filter(p => reach(p, Math.max(astro, 2 * n - 3), shut));
  const taken = new Set([...scan.ps, ...(scan.far || []), ...own.map(coord).filter(Boolean)].map(x => `${x[0]}:${x[1]}:${x[2]}`)), mine = own.map(coord).filter(Boolean), out = [], bunker = (role === 'metal' || thinning(scan, u)) && needsBunker(scan, own, home, n, u);
  const side = g => ((g - 1 + G) % G) + 1, gals = !bunker ? [h[0]] : u.donutGalaxy === 0 ? [h[0] - 1, h[0] + 1].filter(g => g > 0 && g <= G) : [...new Set([side(h[0] - 1), side(h[0] + 1)])];
  for (const g of gals) {
    const near = bunker ? scan.far.filter(x => x[0] === g).map(x => [x[1], [0, '', x[3] ? '' : 'v', 0, 0, 0, x[4]]]) : scan.ps.filter(x => x[0] === g).map(x => [x[1], scan.pl[x[3]]]);
    for (let sy = 1; sy <= N; sy++) {
      const d = ring(sy, h[1], u); if (!bunker && d > 60) continue; if (mine.filter(m => m[0] === g && m[1] === sy).length >= 2) continue; // al massimo due per sistema: uno solo scoperto non li espone tutti
      const p = group.find(x => !taken.has(`${g}:${sy}:${x}`)); if (!p) continue;
      let prey = 0, full = 0, crowd = 0; const strong = new Set(), wide = bunker ? 25 : 8;
      for (const [y, pl] of near) { const q = ring(y, sy, u); if (q > 25) continue; if (q === 0) full++; const idle = /i/i.test(pl[2]) && !/[vb]/.test(pl[2]); if (idle && q <= 15) prey++; else if (!idle && !/v/.test(pl[2]) && pl[0] !== scan.me.id) { crowd++; if (q <= wide && pl[6] > Math.max(500, scan.me.mil * 3)) strong.add(pl[0]); } }
      // vicino a casa: i cargo fanno la spola. I satelliti dei pianeti di cristallo si perdono negli attacchi, quindi lì i vicini forti pesano di più. Il bunker cerca solo la calma.
      const score = bunker ? -strong.size * 2 - crowd * .3 - full * .15 : prey * .1 - strong.size * (role === 'crystal' ? 1.2 : .6) - group.indexOf(p) * 1.5 - full * .15 - d * .08;
      out.push({ at: `${g}:${sy}:${p}`, pos: p, role, bunker, d, prey, foe: strong.size, crowd, score });
    }
  }
  out.sort((a, b) => b.score - a.score);
  const pick = [];
  for (const x of out) if (pick.length < count && !pick.some(y => coord(y.at)[0] === coord(x.at)[0] && ring(coord(y.at)[1], coord(x.at)[1], u) < 5)) pick.push(x);
  return pick;
}
// Il pianeta vale il posto che occupa? Un impianto completo (miniere, energia, depositi, fabbriche) riempie circa 160-180 campi.
function planetView(p, main, bunker) {
  const pos = coord(p.coord)?.[2], f = p.fields, kind = roleAt(pos), role = main ? 'Centro e cassaforte: ricerca, cantiere, flotta e difese più alte' : bunker ? 'Bunker: grande, in una zona tranquilla, difese doppie. Tiene le risorse quando il centro è sotto tiro' : kind ? `${ROLES[kind].n}: ${ROLES[kind].t}` : 'Produzione equilibrata';
  if (!f?.max) return { role };
  const built = Object.entries(p.l).reduce((a, [id, n]) => a + (I[id]?.q === 'b' ? n : 0), 0) || f.used, left = f.max - f.used, low = pos >= 13 ? 100 : 130;
  if (main) return { role, v: left <= 8 && f.used > 60 ? 'full' : 'keep', t: left <= 8 && f.used > 60 ? `Restano ${left} campi: costruisci il Terraformatore (serve Naniti 1).` : `${f.max} campi: non si abbandona, qui hai già investito.` };
  if (left <= 8 && f.used > 60) return { role, v: 'full', t: `Restano ${left} campi: Terraformatore, oppure fermati e punta sugli altri pianeti.` };
  if (f.max < low) return built <= 40 ? { role, v: 'drop', t: `Solo ${f.max} campi e quasi vuoto: abbandonalo e ricolonizza. Perdi poco e guadagni un pianeta vero.` } : { role, v: 'small', t: `Solo ${f.max} campi, ma ci hai già costruito: sfruttalo com'è, per ultimo. Sostituiscilo solo quando avrai tutti i posti occupati.` };
  return { role, v: 'keep', t: f.max >= 200 ? `${f.max} campi: ottimo, tienilo.` : f.max >= 160 ? `${f.max} campi: buono, basta per un impianto completo.` : `${f.max} campi: va bene, evita edifici inutili.` };
}
// Punti previsti seguendo il piano dal pianeta principale. Le colonie contano come nella strategia: 40% del principale. Senza raid né spedizioni.
// open(id, h): prima ora, da h in poi, in cui quel lavoro si può avviare (fasce orarie, sonno)
function forecast(s, pts, marks, open = (id, h) => h) {
  let h = 0, m = 0; const out = [];
  s = { ...s, p: { ...s.p } }; const own = s.p.k || [1, 1, 1], F = { ...s.free }, D = { ...s.done }, rel = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.max(0, v - h)]));
  const shut = f => Object.fromEntries([['b', ['metal']], ['r', ['energy']], ['s', ['smallCargo', 'rocket']]].map(([q, ids]) => { const t = h + (f[q] || 0); return [q, Math.min(...ids.map(id => open(id, t))) - h]; }));
  for (let i = 0; i < 2500 && m < marks.length; i++) {
    s.emp = 1; s.p.k = own.map(k => k * (1 + .4 * (s.nPlanets - 1)));
    const [st] = plan({ ...s, free: shut(rel(F)), done: rel(D) }, 1), pr = production(s), cap = caps(s), nh = Math.max(h, open(st.id, h + st.start + 1e-6)), dt = nh - h;
    const gain = st.cost.reduce((a, b) => a + b, 0) / 1000; // durante un'attesa lunga i punti salgono in proporzione, non a scatti
    while (m < marks.length && nh >= marks[m] * 24) out.push({ days: marks[m], pts: pts + gain * (marks[m++] * 24 - h) / Math.max(1e-6, dt), planets: s.nPlanets, l: { ...s.p.l }, tech: { ...s.tech } });
    if (I[st.id]) { F[I[st.id].q] = D[st.id] = nh + st.dur; }
    h = nh; pts += gain;
    s = apply(s, st); s.p = { ...s.p, res: s.p.res.map((x, k) => Math.max(0, (x >= cap[k] ? x : Math.min(cap[k], x + pr[k] * dt)) - st.cost[k])) };
  }
  return out;
}
// ---- lune ----
const MOON = { lunarBase: { n: 'Avamposto lunare', c: [20000, 40000, 20000] }, phalanx: { n: 'Falange di sensori', c: [20000, 40000, 20000] }, jumpGate: { n: 'Portale iperspaziale', c: [2e6, 4e6, 2e6], p: { hyper: 7 } } };
const phalanxRange = (l, cls) => Math.round((l < 2 ? l : l * l - 1) * (cls === 'explorer' ? 1.2 : 1));
function moonNext(m, tech, moons) {
  const l = m.l || {}, base = l.lunarBase || 0, used = ['lunarBase', 'phalanx', 'jumpGate', 'robot', 'shipyard', 'nanite', 'mStore', 'cStore', 'dStore'].reduce((a, id) => a + (l[id] || 0), 0), max = 1 + 3 * base;
  const goals = [['lunarBase', 1], ['phalanx', 3], ...(moons > 1 ? [['jumpGate', 1]] : []), ['phalanx', 6], ['phalanx', 8]];
  const g = goals.find(([id, n]) => (l[id] || 0) < n && Object.entries(MOON[id].p || {}).every(([t, k]) => (tech[t] || 0) >= k)); if (!g) return null;
  const id = g[0] !== 'lunarBase' && max - used <= 1 ? 'lunarBase' : g[0], n = (l[id] || 0) + 1; // l'ultimo campo libero serve all'Avamposto, altrimenti la luna si blocca
  return { id, n, name: MOON[id].n, cost: MOON[id].c.map(x => x * 2 ** (n - 1)), used, max, why: id === 'lunarBase' ? 'Ogni livello dà 3 campi, uno lo occupa.' : id === 'phalanx' ? `Raggio ${phalanxRange(n, m.cls)} ${phalanxRange(n, m.cls) === 1 ? 'sistema' : 'sistemi'}.` : 'Sposta la flotta tra due lune all\'istante.' };
}
// Una luna nasce dai detriti: 1% ogni 100.000, massimo 20%.
function moonShot(u = {}, chance = 20) { const df = u.debrisFactor || .3, n = Math.ceil(chance * 1e5 / (4000 * df)); return { n, chance, cost: n * 4000, lost: Math.round(n * 4000 * (1 - df)), recyclers: Math.ceil(chance * 1e5 / 20000) }; }

// ---- forme di vita ---- id: [costo base, crescita, requisiti]; costo del livello n = base * crescita^(n-1) * n
const LFB = {11101:[[7,2,0],1.2,{}],11102:[[5,2,0],1.23,{}],11103:[[20000,25000,10000],1.3,{11101:21,11102:22}],11104:[[5000,3200,1500],1.7,{11101:41}],11105:[[50000,40000,50000],1.7,{11101:41,11104:1,11108:1,11109:5}],11106:[[9000,6000,3000],1.5,{11101:21,11102:22,11103:5}],11107:[[25000,13000,7000],1.09,{11101:21,11102:22,11103:5,11106:3}],11108:[[50000,25000,15000],1.5,{11101:41,11104:1}],11109:[[75000,20000,25000],1.09,{11101:41,11104:1,11108:1}],11110:[[150000,30000,15000],1.12,{11101:41,11104:1,11108:2}],11111:[[80000,35000,60000],1.5,{11101:41,11104:1,11108:1,11109:6,11105:1}],11112:[[250000,125000,125000],1.2,{11108:5}],12101:[[9,3,0],1.2,{}],12102:[[7,2,0],1.2,{}],12103:[[40000,10000,15000],1.3,{12101:21,12102:22}],12104:[[5000,3800,1000],1.7,{12101:41}],12105:[[50000,40000,50000],1.65,{12101:41,12104:1,12108:1,12109:5}],12106:[[10000,8000,1000],1.4,{12101:21,12102:22,12103:5}],12107:[[20000,15000,10000],1.2,{12101:21,12102:22,12103:5,12106:3}],12108:[[50000,35000,15000],1.5,{12101:41,12104:1}],12109:[[85000,44000,25000],1.4,{12101:41,12104:1,12108:1}],12110:[[120000,50000,20000],1.4,{12101:41,12104:1,12108:2}],12111:[[250000,150000,100000],1.8,{12101:41,12104:1,12108:1,12109:6,12105:1}],12112:[[250000,125000,125000],1.5,{12101:41,12102:22,12104:1,12108:5,12109:6,12105:5,12103:5,12106:3,12107:4,12111:5}],13101:[[6,2,0],1.21,{}],13102:[[5,2,0],1.18,{}],13103:[[30000,20000,10000],1.3,{13101:17,13102:20}],13104:[[5000,3800,1000],1.8,{13101:41}],13105:[[50000,40000,50000],1.8,{13101:41,13104:1,13108:1,13109:5}],13106:[[7500,7000,1000],1.3,{13101:17,13102:20,13103:5}],13107:[[35000,15000,10000],1.5,{13101:17,13102:20,13103:5,13106:3}],13108:[[50000,20000,30000],1.07,{13101:41,13104:1}],13109:[[100000,10000,3000],1.14,{13101:41,13104:1,13108:1}],13110:[[100000,40000,20000],1.5,{13101:41,13104:1,13108:2}],13111:[[55000,50000,30000],1.5,{13101:41,13104:1,13108:1,13109:6,13105:1}],13112:[[250000,125000,125000],1.4,{13101:41,13102:20,13108:5,13103:5,13107:4,13109:6,13105:5,13111:11}],14101:[[4,3,0],1.21,{}],14102:[[6,3,0],1.2,{}],14103:[[20000,20000,30000],1.3,{14101:20,14102:21}],14104:[[7500,5000,800],1.8,{14101:42}],14105:[[60000,30000,50000],1.8,{14101:42,14104:1,14108:1,14109:5}],14106:[[8500,5000,3000],1.25,{14101:20,14102:21,14103:5}],14107:[[15000,15000,5000],1.2,{14101:20,14102:21,14103:5,14106:3}],14108:[[75000,25000,30000],1.05,{14101:42,14104:1}],14109:[[87500,25000,30000],1.2,{14101:42,14104:1,14108:1}],14110:[[150000,30000,30000],1.5,{14101:42,14104:1,14108:2}],14111:[[75000,50000,55000],1.2,{14101:42,14104:1,14108:1,14109:6,14105:1}],14112:[[500000,250000,250000],1.4,{14101:42,14102:21,14103:5,14106:3,14107:4,14104:1,14108:5,14109:6,14105:5,14111:5}]};
const LFT = {11201:[[5000,2500,500],1.3,[0,0,0]],11202:[[7000,10000,5000],1.5,[0.06,0.06,0.06]],11208:[[80000,50000,20000],1.5,[0.06,0.06,0.06]],12202:[[7500,12500,5000],1.5,[0,0.08,0]],12203:[[15000,10000,5000],1.5,[0,0,0.08]],12205:[[25000,20000,10000],1.5,[0.08,0.08,0.08]],12207:[[70000,40000,20000],1.5,[0.08,0,0]],12210:[[85000,40000,35000],1.5,[0.08,0,0]],12211:[[120000,30000,25000],1.5,[0,0.08,0]],12212:[[100000,40000,30000],1.5,[0,0,0.08]],13201:[[10000,6000,1000],1.5,[0,0,0.08]],13206:[[50000,50000,20000],1.5,[0.06,0.06,0.06]],13213:[[200000,100000,100000],1.5,[0.06,0.06,0.06]],14202:[[7500,12500,5000],1.5,[0,0,0.08]],14212:[[100000,40000,30000],1.5,[0.06,0.06,0.06]]}; // ricerche economiche: costo, crescita, % per livello su tutto l'impero
const LFE = { 11106: [1.5, 0, 0], 11108: [0, 1.5, 1], 12106: [2, 0, 0], 12109: [0, 2, 0], 12110: [0, 0, 2], 13110: [0, 0, 2] }; // edifici economici: % per livello, solo sul pianeta
const LFR = { 1: 'Umani', 2: "Rock'tal", 3: 'Meca', 4: 'Kaelesh' };
const lfCost = (id, n) => (LFB[id] || LFT[id])[0].map(x => Math.floor(x * (LFB[id] || LFT[id])[1] ** (n - 1) * n));
// Prossimo passo delle forme di vita su un pianeta. Va avanti solo se si ripaga in tempi paragonabili alle miniere.
function lfPlan(list, s) {
  const L = Object.fromEntries((list || []).map(x => [x.t, x.v])), b = (list || []).find(x => x.t % 1000 < 200); if (!b) return { v: 'open' };
  const race = Math.floor(b.t / 1000) - 10, home = 10000 + race * 1000 + 101, farm = home + 1, lab = home + 2, prod = production(s), emp = s.emp || s.nPlanets, name = id => list.find(x => x.t === id)?.n;
  const chain = (id, n, have = {}, out = []) => { if ((have[id] ?? L[id] ?? 0) >= n) return out; for (const [r, k] of Object.entries(LFB[id][2])) chain(+r, k, have, out); for (let k = (have[id] ?? L[id] ?? 0) + 1; k <= n; k++) out.push([id, k]); have[id] = n; return out; };
  const sum = c => c.reduce((a, [id, n]) => a + msu(lfCost(id, n)), 0), first = c => { // alloggi e cibo crescono insieme
    const pop = c.filter(x => x[0] === home), food = c.filter(x => x[0] === farm); if (!pop.length && !food.length) return c[0];
    return food.length && (!pop.length || food[0][1] <= pop[0][1]) ? food[0] : pop[0]; };
  const mine = bestMine(s).payback, out = [];
  if (!(L[lab] > 0)) { const c = chain(lab, 1); out.push({ step: first(c), total: sum(c), payback: sum(c) / (msu(prod) * emp) <= 12 ? 0 : Infinity, why: 'Apre le ricerche delle forme di vita.' }); }
  for (const id of Object.keys(LFE).map(Number).filter(x => Math.floor(x / 1000) - 10 === race)) { const c = chain(id, (L[id] || 0) + 1), gain = msu(LFE[id].map((x, i) => x / 100 * Math.max(0, prod[i]))); out.push({ step: first(c), goal: id, total: sum(c), payback: sum(c) / gain, why: 'Aumenta la produzione di questo pianeta.' }); }
  for (const x of list) if (LFT[x.t] && x.on) { const c = lfCost(x.t, x.v + 1); out.push({ step: [x.t, x.v + 1], total: msu(c), payback: msu(c) / msu(LFT[x.t][2].map((k, i) => k / 100 * Math.max(0, prod[i]) * emp)), why: 'Aumenta la produzione di tutto l\'impero.' }); }
  const envoy = !s.envoy && L[11201] !== undefined && L[11201] < 1 && list.find(x => x.t === 11201)?.on; if (envoy) out.unshift({ step: [11201, 1], total: msu(lfCost(11201, 1)), payback: 0, why: 'Permette le missioni di scoperta delle altre specie.' });
  out.sort((a, b) => a.payback - b.payback); const x = out[0]; if (!x) return { v: 'done', race };
  const [id, n] = x.step;
  return { v: s.nPlanets >= 4 && x.payback <= mine * 1.3 ? 'go' : 'wait', race, id, n, name: name(id), goal: x.goal && x.goal !== id ? name(x.goal) : null, cost: lfCost(id, n), total: x.total, payback: x.payback, mine, why: x.why, envoy };
}
// Quale ricerca mettere in un posto libero: quella che rende di più tra le quattro specie; 0 = quella della specie del pianeta, che non costa manufatti.
function lfWant(slot, race, prod, envoy) {
  if (slot === 1 && !envoy) return race === 1 ? 0 : 11201; // senza Inviati niente scoperte
  const gain = r => msu((LFT[10000 + r * 1000 + 200 + slot]?.[2] || [0, 0, 0]).map((x, i) => x * Math.max(0, prod[i]))), own = gain(race), b = [1, 2, 3, 4].sort((x, y) => gain(y) - gain(x))[0];
  return gain(b) > own * 1.2 ? 10000 + b * 1000 + 200 + slot : 0;
}
// La specie giusta per un pianeta. Collezionista: Rock'tal ovunque, come consigliano le FAQ del forum, che sconsigliano di mescolare. Con una flotta che vale più dell'economia il pianeta della flotta passa ai Meca, dopo che gli altri sono a posto.
const lfRace = (cls, fleetBase, planets, me) => cls === 'general' ? 3 : fleetBase && planets >= 8 && me && me.mil > me.eco ? 3 : 2;
// Scelte consigliate per i 18 posti di ricerca: [per tutti, se diverso per Esploratore, per Generale]
const LFPICK = [['Inviati intergalattici, solo livello 1 e su un pianeta. Sugli altri: energia'], ['Tutte le risorse, oppure cristallo'], ['Deuterio'], ['Stiva dei cargo', 'Navi trovate nelle spedizioni'], ['Tutte le risorse', 'Risorse trovate nelle spedizioni'], ['Tutte le risorse'], ['Metallo'], ['Tutte le risorse'], ['Costo della Tecnologia dei plasma', 0, 'Incrociatori'], ['Metallo'], ['Cristallo', 'Risorse trovate nelle spedizioni'], ['Tutte le risorse, oppure deuterio', 0, 'Navi da battaglia'], ['Tutte le risorse'], ['Cargo pesanti', 0, 'Incrociatori da battaglia'], ['Materia Oscura dalle spedizioni', 0, 'Bombardieri'], ['Corazzate o navi da battaglia'], ['Costi di costruzione e ricerca'], ['Bonus del Collezionista', 'Bonus dell\'Esploratore', 'Bonus del Generale']];

// ---- alleanze ---- scan.al = [[id, sigla, nome, aperta, posizione, punti, membri, inattivi]], pl[9] = alleanza
// Chi non accetta richieste entra solo su invito: shut = 1 mostra queste, prima quelle dove hai un amico.
function alliances(scan, homeAt, u = {}, count = 4, shut = 0) {
  const h = coord(homeAt); if (!scan?.al || !h) return [];
  const near = {}; for (const [g, sy, , k] of scan.ps) { const x = scan.pl[k]; if (x[9] && g === h[0] && ring(sy, h[1], u) <= 60 && !/[iv]/i.test(x[2]) && x[0] !== scan.me.id) (near[x[9]] ||= new Set()).add(x[0]); }
  const small = {}, pal = {}; for (const x of scan.pl) if (x[9]) { if (x[4] > 0 && x[4] <= scan.me.pts * 4 && !/[ivb]/i.test(x[2])) small[x[9]] = (small[x[9]] || 0) + 1; if (scan.me.pals?.includes(x[1])) pal[x[9]] ||= x[1]; }
  return scan.al.filter(a => !a[3] === !!shut && a[6] >= 3 && a[7] / a[6] < .5).map(([id, tag, name, , rank, pts, members, idle]) => {
    const n = near[id]?.size || 0, avg = pts / members, hard = avg > Math.max(1, scan.me.pts) * 100;
    return { id, tag, name, rank, members, idle, near: n, avg, hard, small: small[id] || 0, pal: pal[id] || '', score: (pal[id] ? 100 : 0) + Math.min(n, 8) * 1.5 + Math.log10(avg + 1) + Math.min(members, 30) / 10 - idle / members * 6 - (hard ? 3 : 0) };
  }).sort((a, b) => b.score - a.score).slice(0, count);
}
function allies(scan, at, u = {}, count = 3) { // compagni attivi vicini, a cui chiedere una difesa
  const h = coord(at), seen = {}; if (!scan?.me.al || !h) return [];
  for (const [g, sy, p, k] of scan.ps) { const x = scan.pl[k], d = ring(sy, h[1], u); if (g === h[0] && x[9] === scan.me.al && x[0] !== scan.me.id && x[7] > 0 && !/[iv]/i.test(x[2]) && (!seen[k] || d < seen[k].d)) seen[k] = { id: x[0], name: x[1], at: `${g}:${sy}:${p}`, d, mil: x[6], ships: x[7] }; }
  return Object.values(seen).sort((a, b) => a.d - b.d).slice(0, count);
}
// Classifica tra d giorni, dalla crescita vista posto per posto: [se crescono come ora, se accelerano]. null finché non c'è quasi un giorno di storia.
function rivalsIn(scan, hist, d) {
  const old = (hist || []).find(x => x.k === scan.key && scan.at - x.at < 15 * 864e5), days = old ? (scan.at - old.at) / 864e5 : 0; if (days < .8) return null;
  const was = Object.fromEntries(old.d), go = f => { let top = Infinity; return { n: scan.n, dist: scan.dist.map(([r, p]) => [r, top = Math.min(top, was[r] > 0 && was[r] < p ? f(p, was[r]) : p)]) }; };
  return [go((p, q) => p + (p - q) / days * d), go((p, q) => (Math.sqrt(p) + (Math.sqrt(p) - Math.sqrt(q)) / days * d) ** 2)];
}
// Una foto al giorno dei punti miei e degli attivi più vicini in classifica. Si tiene l'ultimo mese.
const chasers = scan => { const L = scan.pl.filter(x => x[0] !== scan.me.id && x[4] > 0 && !/[ivba]/i.test(x[2])).sort((a, b) => a[4] - b[4]), k = L.findIndex(x => x[4] >= scan.me.pts), c = k < 0 ? L.length : k; return [L.slice(Math.max(0, c - 25), c), L.slice(c, c + 25)]; }; // [dietro, davanti], in ordine di punti
function raceLog(log, scan) {
  const L = (log || []).filter(x => x.k === scan.key), { rank, pts, eco, mil } = scan.me; if (!rank || scan.at - (L.at(-1)?.at ?? -Infinity) < 20 * 36e5) return L;
  return [...L, { k: scan.key, at: scan.at, rank, pts, eco, mil, p: Object.fromEntries(chasers(scan).flat().map(x => [x[0], x[4]])) }].slice(-30);
}
// Crescita al giorno, mia e dei vicini, dalla foto più vecchia dell'ultima settimana. mid = quella di mezzo tra i vicini
function race(log, scan) {
  const old = (log || []).find(x => x.k === scan.key && scan.at - x.at < 7.5 * 864e5), days = old ? (scan.at - old.at) / 864e5 : 0; if (days < .8) return null;
  const mine = (scan.me.pts - old.pts) / days, all = chasers(scan).map(l => l.filter(x => old.p[x[0]] !== undefined).map(x => { const day = (x[4] - old.p[x[0]]) / days, gap = x[4] - scan.me.pts, t = gap / (mine - day); return { name: x[1], rank: x[3], pts: x[4], day, meet: gap && t > 0 && t < 60 ? t : 0 }; }));
  const d = all.flat().map(x => x.day).sort((a, b) => a - b); if (!d.length) return null;
  return { days, mine, mid: d[d.length >> 1], faster: d.filter(x => x > mine).length, of: d.length, up: old.rank - scan.me.rank, near: [...all[1].slice(0, 3).reverse(), ...all[0].slice(-3).reverse()] };
}
const rankAt = (scan, pts) => { let r = scan.n; for (const [k, p] of scan.dist) if (pts >= p) { r = k; break; } return r; };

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
// Eventi annunciati sul forum ufficiale: [genere, primo giorno, ultimo giorno]. Si aggiornano con il coach; quelli che il gioco lascia vedere (premi, ricerche veloci, pianeti con oggetti) si riconoscono anche senza calendario.
// item = pianeti con oggetti, gift = ricompense, research = ricerche veloci, moon = lune più probabili, imp = più contenitori al giorno
const EVENTS = [['item', '2026-12-28', '2027-01-03'], ['gift', '2026-12-30', '2027-01-08']];
const EVNAME = { item: 'Pianeti con oggetti in Galassia', gift: 'Ricompense', research: 'Ricerche più veloci', moon: 'Lune più probabili', imp: 'Più contenitori al giorno' };
const eventOn = (k, at = Date.now(), L = EVENTS) => { const e = L.filter(x => x[0] === k).map(x => [new Date(x[1] + 'T00:00:00').getTime(), new Date(x[2] + 'T23:59:59').getTime()]).filter(x => x[0] <= at && x[1] > at); return e.length ? Math.max(...e.map(x => x[1])) : 0; }; // quando finisce, 0 se non è in corso
const eventSoon = (k, at = Date.now(), L = EVENTS) => Math.min(Infinity, ...L.filter(x => x[0] === k).map(x => new Date(x[1] + 'T00:00:00').getTime()).filter(x => x > at));
const DAILY = [
  { id: 'dir', n: 'Direttive', d: 'Missioni guidate che regalano risorse. Riscuotile appena completate: seguono quasi le stesse mosse del piano.' },
  { id: 'rew', n: 'Ricompense', d: 'Se nel menu compare Ricompense, c\'è un evento: ogni giorno arriva Tritium e sblocca premi gratuiti. Vanno ritirati prima che finisca.' },
  { id: 'exp', n: 'Spedizioni', d: 'Portano risorse, navi, oggetti e Materia Oscura. Manda cargo pesanti, una sonda e una nave da combattimento alla posizione 16.' },
  { id: 'far', n: 'Inattivi', d: 'Spia e raccogli dai giocatori (i) e (I) vicini senza flotta né difese.' },
  { id: 'dis', n: 'Scoperta forme di vita', d: 'Dalla Galassia, simbolo del DNA. Serve la ricerca Inviati intergalattici.' },
  { id: 'imp', n: 'Import / Export', d: 'Dal Mercante: un contenitore al giorno in cambio di risorse. Prendilo solo se ne hai in eccesso e non cambiare l\'offerta con Materia Oscura.' },
  { id: 'auc', n: 'Asta', d: 'Oggetti pagati in risorse. Se ti superano, le risorse offerte non tornano: punta poco e solo verso la fine.' },
];

const PAGE = id => I[id].d ? 'Difesa' : I[id].q === 'r' ? 'Ricerca' : I[id].q === 's' && !FIXED.includes(id) ? 'Cantiere' : ['robot', 'nanite', 'shipyard', 'lab', 'terraformer', 'silo', 'depot', 'dock', 'scanner'].includes(id) ? 'Strutture' : 'Risorse';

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

// ==== combattimento e voli ====
// [corazza = metallo + cristallo, scudo, arma, stiva, velocità, consumo]
const U = {
  smallCargo: [4000, 10, 5, 5000, 5000, 10], largeCargo: [12000, 25, 5, 25000, 7500, 50], lightFighter: [4000, 10, 50, 50, 12500, 20], heavyFighter: [10000, 25, 150, 100, 10000, 75],
  cruiser: [27000, 50, 400, 800, 15000, 300], battleship: [60000, 200, 1000, 1500, 10000, 500], colony: [30000, 100, 50, 7500, 2500, 1000], recycler: [16000, 10, 1, 20000, 2000, 300],
  probe: [1000, 0, 0, 0, 1e8, 1], bomber: [75000, 500, 1000, 500, 4000, 700], sat: [2000, 1, 1, 0, 0, 0], destroyer: [110000, 500, 2000, 2000, 5000, 1000], deathstar: [9e6, 50000, 200000, 1e6, 100, 1],
  battlecruiser: [70000, 400, 700, 750, 10000, 250], crawler: [4000, 1, 1, 0, 0, 0], reaper: [140000, 700, 2800, 10000, 7000, 1100], pathfinder: [23000, 100, 200, 10000, 12000, 300],
  rocket: [2000, 20, 80], lightLaser: [2000, 25, 100], heavyLaser: [8000, 100, 250], gauss: [35000, 200, 1100], ionCannon: [8000, 500, 150], plasmaCannon: [100000, 300, 3000], smallDome: [20000, 2000, 1], largeDome: [100000, 10000, 1],
};
const PREY = { probe: 5, sat: 5, crawler: 5 }; // fuoco rapido comune a tutte le navi, sonde e satelliti esclusi
const RF = {
  smallCargo: PREY, largeCargo: PREY, colony: PREY, recycler: PREY, lightFighter: PREY, heavyFighter: { ...PREY, smallCargo: 3 }, cruiser: { ...PREY, lightFighter: 6, rocket: 10 }, battleship: { ...PREY, pathfinder: 5 },
  battlecruiser: { ...PREY, smallCargo: 3, largeCargo: 3, heavyFighter: 4, cruiser: 4, battleship: 7 }, bomber: { ...PREY, rocket: 20, lightLaser: 20, heavyLaser: 10, ionCannon: 10, gauss: 5, plasmaCannon: 5 }, destroyer: { ...PREY, lightLaser: 10, battlecruiser: 2 },
  pathfinder: { ...PREY, cruiser: 3, lightFighter: 3, heavyFighter: 2 }, reaper: { ...PREY, battleship: 7, bomber: 4, destroyer: 3 }, ionCannon: { reaper: 2 },
  deathstar: { smallCargo: 250, largeCargo: 250, lightFighter: 200, heavyFighter: 100, cruiser: 33, battleship: 30, colony: 250, recycler: 250, probe: 250, sat: 250, bomber: 25, destroyer: 5, rocket: 200, lightLaser: 200, heavyLaser: 100, gauss: 50, ionCannon: 100, battlecruiser: 15, crawler: 250, pathfinder: 30, reaper: 10 },
};
const TYPES = Object.keys(U), MAXU = 4000;
const unitName = id => I[id]?.n || id;
const total = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const known = o => Object.fromEntries(Object.entries(o || {}).filter(([k, n]) => U[k] && n > 0));

// Una battaglia: 6 round, bersagli a caso, scudi che si ricaricano, esplosione sotto il 70% dello scafo.
// shortcut: oltre MAXU unità riduco in proporzione i due schieramenti, il risultato resta una stima
function battle(A, D, log) { // log: elenco da riempire con le navi rimaste e i colpi di ogni round
  const f = Math.min(1, MAXU / (total(A.units) + total(D.units)));
  const side = x => {
    const t = [], part = {}, q = TYPES.map(id => { const [w, s, a] = x.b?.[id] || [0, 0, 0]; return [U[id][0] / 10 * (1 + 0.1 * (x.a || 0) + a), U[id][1] * (1 + 0.1 * (x.s || 0) + s), U[id][2] * (1 + 0.1 * (x.w || 0) + w)]; }); // b: bonus delle forme di vita per tipo, sommati alle ricerche come nel gioco
    for (const [id, n] of Object.entries(x.units)) {
      const k = n * f, i = TYPES.indexOf(id); let c = Math.floor(k) + (Math.random() < k % 1 ? 1 : 0);
      if (f < 1 && k > 0 && k < 12) { c = Math.ceil(k); part[i] = k / c; q[i] = [q[i][0] * part[i], q[i][1] * part[i], q[i][2]]; } // poche navi giganti in una flotta enorme: arrotondarle a una o a nessuna falserebbe tutto
      for (; c > 0; c--) t.push(i);
    }
    const n0 = {}; for (const i of t) n0[i] = (n0[i] || 0) + 1; return { t, n0, part, q, h: t.map(i => q[i][0]), s: t.map(i => q[i][1]) };
  };
  const a = side(A), d = side(D);
  let hits; const fire = (x, y) => { hits = 0;
    for (const i of x.t) {
      if (x.part[i] < 1 && Math.random() >= x.part[i]) continue;
      const w = x.q[i][2], rf = RF[TYPES[i]];
      for (;;) {
        hits++; const j = Math.floor(Math.random() * y.t.length), k = y.t[j], [hull, sh] = y.q[k];
        if (y.h[j] > 0 && w >= sh / 100) {
          if (w <= y.s[j]) y.s[j] -= w; else { y.h[j] -= w - y.s[j]; y.s[j] = 0; }
          if (y.h[j] < 0.7 * hull && Math.random() < 1 - y.h[j] / hull) y.h[j] = 0;
        }
        const r = rf?.[TYPES[k]];
        if (!r || Math.random() >= (r - 1) / r) break;
      }
    }
  };
  const clean = x => { const ok = x.h.map((h, i) => h > 0 ? i : -1).filter(i => i >= 0); x.h = ok.map(i => x.h[i]); x.t = ok.map(i => x.t[i]); x.s = x.t.map(i => x.q[i][1]); };
  const left = (x, units) => { const o = {}; for (const i of x.t) o[TYPES[i]] = (o[TYPES[i]] || 0) + (f < 1 ? units[TYPES[i]] / x.n0[i] : 1); // in scala conta la parte rimasta: arrotondare il numero di partenza inventerebbe perdite
    for (const k in o) o[k] = Math.min(units[k], o[k]); return o; };
  let round = 0;
  for (; round < 6 && a.t.length && d.t.length; round++) { fire(a, d); const n = hits; fire(d, a); clean(a); clean(d); log?.push([left(a, A.units), left(d, D.units), Math.round(n / f), Math.round(hits / f)]); }
  return { a: left(a, A.units), d: left(d, D.units), win: !d.t.length && a.t.length ? 1 : 0, lose: !a.t.length ? 1 : 0, round };
}
function simulate(A, D, runs = 5) {
  const r = { win: 0, lose: 0, lostA: {}, lostD: {}, worst: 0 };
  for (let i = 0; i < runs; i++) {
    const b = battle(A, D); r.worst = Math.max(r.worst, msu(worth(Object.fromEntries(Object.keys(A.units).map(id => [id, A.units[id] - (b.a[id] || 0)]))))); r.win += b.win / runs; r.lose += b.lose / runs;
    for (const [k, u, x] of [['lostA', A.units, b.a], ['lostD', D.units, b.d]]) for (const id in u) r[k][id] = (r[k][id] || 0) + (u[id] - (x[id] || 0)) / runs;
  }
  return r;
}
const military = (tech, cls) => { const g = cls === 'general' ? 2 : 0; return { w: (tech.weapon || 0) + g, s: (tech.shield || 0) + g, a: (tech.armour || 0) + g }; };
const worth = o => { const c = [0, 0, 0]; for (const [id, n] of Object.entries(o)) (I[id]?.c || [5e6, 4e6, 1e6]).forEach((x, i) => { c[i] += x * n; }); return c; };

const DRIVE = { smallCargo: ['combustion', .1], largeCargo: ['combustion', .1], recycler: ['combustion', .1], probe: ['combustion', .1], lightFighter: ['combustion', .1], heavyFighter: ['impulse', .2], cruiser: ['impulse', .2], colony: ['impulse', .2], bomber: ['impulse', .2],
  battleship: ['hyperDrive', .3], battlecruiser: ['hyperDrive', .3], destroyer: ['hyperDrive', .3], reaper: ['hyperDrive', .3], pathfinder: ['hyperDrive', .3], deathstar: ['hyperDrive', .3] };
const CARGO = ['smallCargo', 'largeCargo'], FIGHT = ['lightFighter', 'heavyFighter', 'cruiser', 'battleship', 'battlecruiser', 'bomber', 'destroyer', 'reaper', 'pathfinder'];
const flies = id => !!DRIVE[id];
function speedOf(s, id) {
  const T = s.tech; let [t, f] = DRIVE[id], b = U[id][4], m = 1;
  if (id === 'smallCargo' && T.impulse >= 5) { t = 'impulse'; f = .2; b = 10000; }
  if (id === 'bomber' && T.hyperDrive >= 8) { t = 'hyperDrive'; f = .3; b = 5000; }
  if (id === 'recycler') { if (T.hyperDrive >= 15) { t = 'hyperDrive'; f = .3; m = 3; } else if (T.impulse >= 17) { t = 'impulse'; f = .2; m = 2; } }
  const cls = (s.cls === 'collector' && CARGO.includes(id)) || (s.cls === 'general' && (id === 'recycler' || FIGHT.includes(id))) ? 1 : 0;
  return b * (1 + f * (T[t] || 0) + cls) * m;
}
function room(s, id) { // stiva di una nave
  const extra = s.cls === 'collector' && CARGO.includes(id) ? .25 : s.cls === 'general' && id === 'recycler' ? .2 : 0;
  return U[id][3] * (1 + .05 * (s.tech.hyper || 0) + extra);
}
const coord = x => { const m = String(x || '').match(/(\d+):(\d+):(\d+)/); return m && m.slice(1).map(Number); };
function distance(a, b, u = {}) {
  const ring = (x, y, n, on) => { const d = Math.abs(x - y); return on === 0 || !n ? d : Math.min(d, n - d); };
  if (a[0] !== b[0]) return 20000 * ring(a[0], b[0], u.galaxies, u.donutGalaxy);
  if (a[1] !== b[1]) return 2700 + 95 * ring(a[1], b[1], u.systems || 499, u.donutSystem);
  return a[2] === b[2] ? 5 : 1000 + 5 * Math.abs(a[2] - b[2]);
}
// Sola andata. pct 10..100, war = attacco, raccolta detriti, spionaggio. Senza bonus delle forme di vita: il gioco mostra i valori esatti.
function flight(s, ships, d, pct, war, u = {}) {
  const ids = Object.keys(ships).filter(k => ships[k] > 0 && flies(k)); if (!ids.length) return null;
  const k = Math.max(1, (war ? u.speedFleetWar : u.speedFleetPeaceful) || 1), v = Math.min(...ids.map(id => speedOf(s, id)));
  const sec = Math.max(1, Math.round((350000 / pct * Math.sqrt(d * 10 / v) + 10) / k));
  let fuel = 0;
  for (const id of ids) {
    let c = U[id][5];
    if (id === 'smallCargo' && s.tech.impulse >= 5) c *= 2;
    if (id === 'recycler') c *= s.tech.hyperDrive >= 15 ? 3 : s.tech.impulse >= 17 ? 2 : 1;
    c = Math.max(1, Math.floor(c * (u.globalDeuteriumSaveFactor || 1) / (s.cls === 'general' ? 2 : 1)));
    const x = 35000 / Math.max(.5, sec * k - 10) * Math.sqrt(d * 10 / speedOf(s, id));
    fuel += Math.max(1, c * ships[id] * d / 35000 * (x / 10 + 1) ** 2);
  }
  return { sec, fuel: Math.round(fuel) + 1 };
}
const flyable = s => Object.fromEntries(Object.keys(DRIVE).filter(id => id !== 'probe' && s.p.l[id] > 0).map(id => [id, s.p.l[id]]));

function takeCargo(s, load, fleet = {}) { // cargo che servono per portare via "load", pesanti per primi
  let need = load - Object.entries(fleet).reduce((a, [id, n]) => a + n * room(s, id), 0); const out = {};
  for (const id of ['largeCargo', 'smallCargo']) { const n = Math.min(s.p.l[id] || 0, Math.max(0, Math.ceil(need / room(s, id)))); if (n) { out[id] = n; need -= n * room(s, id); } }
  return { ships: out, short: Math.max(0, need) };
}
// Valuta una flotta precisa contro un rapporto di spionaggio.
function tryFleet(s, r, fleet, u = {}, runs = 5) {
  if (noTech(r)) { const g = id => Math.max(10, (s.tech[id] || 0) + 5); r = { ...r, tech: { weapon: g('weapon'), shield: g('shield'), armour: g('armour') } }; } // mai supporle zero
  const foe = known({ ...r.fleet, ...r.def }), a = coord(s.p.coord), b = coord(r.at), fl = a && b ? flight(s, fleet, distance(a, b, u), 100, true, u) : { sec: 0, fuel: 0 };
  const sim = total(foe) ? simulate({ units: fleet, ...military(s.tech, s.cls), b: u.perks }, { units: foe, ...military(r.tech || {}, r.cls), b: r.perks }, runs) : { win: 1, lose: 0, lostA: {}, lostD: {}, worst: 0 };
  const hold = Object.entries(fleet).reduce((x, [id, n]) => x + (n - (sim.lostA[id] || 0)) * room(s, id), 0) - fl.fuel;
  const loot = r.res.map(x => x * r.pct / 100), k = sim.win * Math.min(1, Math.max(0, hold) / Math.max(1, loot[0] + loot[1] + loot[2])), take = loot.map(x => x * k);
  // Ritirata tattica: sotto il limite della protezione principianti una flotta attaccata con 5 volte la sua forza può andarsene, tranne negli scontri onorevoli. I suoi detriti allora non si contano.
  const flee = r.pts < (u.newbieProtectionLimit || 0) && !r.hon && msu(worth(fleet)) >= 5 * msu(worth(r.fleet));
  const deb = [0, 0, 0]; for (const o of [sim.lostA, sim.lostD]) for (const [id, n] of Object.entries(o)) { if (flee && o === sim.lostD && !I[id]?.d) continue; const c = I[id]?.c || [5e6, 4e6], q = I[id]?.d ? (u.debrisFactorDef || 0) : (u.debrisFactor ?? .3); deb[0] += c[0] * n * q; deb[1] += c[1] * n * q; if (u.deuteriumInDebris) deb[2] += (c[2] || 0) * n * q; }
  // i detriti sono il guadagno vero contro le flotte: contano quelli che le mie Riciclatrici possono caricare, al 60% perché li può prendere anche un altro
  const sum = deb[0] + deb[1] + deb[2], bring = sum ? Math.min(1, (s.p.l.recycler || 0) * room(s, 'recycler') / sum) * .6 : 0, harvest = deb.map(x => x * bring);
  const k2 = u.learn || {}; if (k2.loot) take.forEach((x, i) => { take[i] = x * k2.loot; }); // correzioni imparate dalle battaglie vere
  const lost = worth(sim.lostA).map(x => x * (k2.loss || 1)), gain = msu(take) + msu(harvest) - msu(lost) - (fl.fuel * 3);
  return { fleet, ...sim, take, lost, harvest, flee: flee && total(r.fleet) > 0, debris: deb, recyclers: Math.ceil(sum / room(s, 'recycler')), sec: fl.sec, fuel: fl.fuel, gain, perHour: gain / Math.max(1 / 60, fl.sec / 1800) };
}
// Il bersaglio dopo un'ondata: le navi non tornano, le difese quasi tutte sì. Si contano tutte in piedi.
const aftermath = (r, take) => ({ ...r, fleet: {}, res: r.res.map((x, k) => Math.max(0, x - take[k])) });
// Decide se attaccare, con quali navi, oppure cosa manca.
// Le navi non si sacrificano: nel caso peggiore simulato, contro un nemico più forte di quello visto, si accetta al massimo un dodicesimo del guadagno, o una nave sola se il bottino la ripaga quattro volte.
const worthIt = (risk, gain) => risk <= Math.max(gain / 12, Math.min(60000, gain / 4));
function raid(s, r, u = {}, now = Date.now()) {
  const warn = [], foe = known({ ...r.fleet, ...r.def }), loot = r.res.reduce((a, b) => a + b, 0) * r.pct / 100, age = (now - r.time) / 60000;
  if (age > 30) warn.push(`Il rapporto ha ${age < 120 ? `${Math.round(age)} minuti` : `${Math.round(age / 60)} ore`}: spia di nuovo prima di partire.`);
  if (r.activity >= 0) warn.push(r.activity < 15 ? 'Attività negli ultimi 15 minuti: può essere online e spostare tutto, o prepararti una trappola.' : `Attività ${r.activity} minuti fa.`);
  if (r.vac) return { v: 'no', t: 'È in modalità vacanza: non si può attaccare.', warn };
  if (r.hidFleet || r.hidDef) return { v: 'spy', t: `Non vedi ${r.hidFleet && r.hidDef ? 'flotta e difese' : r.hidFleet ? 'la flotta' : 'le difese'}. Rimanda più sonde, circa il triplo: attaccare alla cieca è il modo più comune di perdere le navi.`, warn };
  if (noTech(r) && !r.deep) return { v: 'spy', t: 'Vedo navi o difese ma non le sue ricerche: possono renderle molto più forti. Servono più sonde.', warn };
  // margine: la vittoria deve reggere anche con più difese e ricerche migliori di quelle viste, di più dopo una sconfitta
  const extra = 1.15 + .25 * Math.min(3, (u.learn?.fear || 0) + (r.scar || 0)), up = o => Object.fromEntries(Object.entries(o || {}).map(([k, n]) => [k, /Dome$/.test(k) ? n : Math.ceil(n * extra)])), more = 2 + Math.min(4, u.learn?.gap || 0), hard = { ...r, fleet: up(r.fleet), def: up(r.def), tech: noTech(r) ? {} : { ...r.tech, ...Object.fromEntries(['weapon', 'shield', 'armour'].map(k => [k, (r.tech?.[k] || 0) + more])) } }, firm = t => { if (!total(foe)) return true; const x = tryFleet(s, hard, t.fleet, u, 12); t.risk = x.worst; return x.win >= .99; };
  const own = Object.fromEntries(FIGHT.filter(id => s.p.l[id] > 0).map(id => [id, s.p.l[id]])), tries = [];
  const attack = (f, more = 1) => { const c = takeCargo(s, loot * 1.05, f); for (const id of CARGO) if (more > 1 && s.p.l[id] > 0 && (c.ships[id] || id === 'largeCargo')) c.ships[id] = Math.min(s.p.l[id], Math.ceil(Math.max(c.ships[id] || 0, loot / room(s, id) * .3) * more)); const fleet = { ...f, ...c.ships }; if (!total(fleet)) return null; const t = tryFleet(s, r, fleet, u, 5); t.short = c.short; t.war = f; tries.push(t); return t; };
  // la nave più lenta decide il passo di tutti: si prova anche senza le navi da guerra più lente dei cargo
  const pace = Math.min(...CARGO.filter(id => s.p.l[id] > 0).map(id => speedOf(s, id))), quick = Object.fromEntries(Object.entries(own).filter(([id]) => speedOf(s, id) >= pace)), packs = Number.isFinite(pace) && total(quick) && total(quick) < total(own) ? [own, quick] : [own];
  for (const pack of packs) for (const k of total(foe) ? [0, .05, .1, .2, .35, .6, 1] : [0]) {
    if (k && !total(pack)) break; if (!k && pack !== own) continue;
    const f = Object.fromEntries(Object.entries(pack).map(([id, n]) => [id, Math.ceil(n * k)]).filter(x => x[1]));
    const t = attack(f); if (t && k === 1) t.full = 1; // tutta la flotta si prova sempre: più navi, meno perdite
  }
  if (total(foe)) { const big = Object.fromEntries(Object.entries(own).filter(([id]) => !['lightFighter', 'heavyFighter'].includes(id))), t = total(big) && total(big) < total(own) && attack(big); if (t) t.full = 1; } // tutte le navi pesanti: i caccia sono i primi a cadere
  // Ogni nave ha il suo scopo: contro queste difese e questa flotta un tipo può servire tutto e un altro restare a casa.
  // Un colpo solo con i ruoli giusti perde molto meno di ondate separate per ruolo: ognuna prenderebbe il fuoco di tutti, e tra una e l'altra le difese si riparano.
  const top = () => tries.filter(t => t.win >= .99 && t.sec <= (u.within ?? Infinity)).sort((a, b) => b.gain - a.gain)[0];
  if (total(foe) && Object.keys(own).length > 1) { const seed = top()?.war || own; for (const id of Object.keys(own)) for (const n of [0, own[id]]) { const b = top()?.war || seed; if ((b[id] || 0) !== n) attack(Object.fromEntries(Object.entries({ ...b, [id]: n }).filter(x => x[1]))); } }
  if (total(foe) && loot) for (const k of [1.5, 2.5]) { const b = top()?.war; if (b) attack(b, k); } // cargo in più: alcuni cadono, e con meno stiva il bottino resterebbe lì
  const safe = tries.filter(t => t.win >= .99 && t.gain > 0 && t.sec <= (u.within ?? Infinity)).sort((a, b) => b.gain - a.gain).filter((t, i) => i < 10 || t.full).filter(firm), poor = tries.filter(t => t.win >= .99 && t.gain <= 0).sort((a, b) => b.gain - a.gain)[0], rate = t => t.gain / (t.sec + 300);
  // prima le navi: ogni perdita possibile pesa il triplo di una risorsa, poi a parità conta il tempo
  const net = t => t.gain - 3 * (t.risk || 0), rank = () => safe.filter(t => worthIt(t.risk || 0, t.gain)).sort((a, b) => net(b) - net(a)), pick = l => l.filter(t => net(t) >= net(l[0]) * .75).sort((a, b) => rate(b) - rate(a))[0]; // a guadagno simile vince chi torna prima
  let calm = rank(); for (let t; total(foe) && (t = pick(calm)) && !t.sure; calm = rank()) { t.sure = 1; t.risk = Math.max(t.risk || 0, tryFleet(s, hard, t.fleet, u, 40).worst); } // la scelta si ricontrolla con molte più battaglie: una flotta tirata può essere stata solo fortunata
  if (safe.length && !calm.length) { const t = [...safe].sort((a, b) => a.risk - b.risk)[0]; return { ...t, warn, v: 'no', t: `Vinceresti, ma nel caso peggiore perderesti navi per ${Math.round(t.risk).toLocaleString('it-IT')}.`, foe }; }
  const good = calm.length ? pick(calm) : poor && firm(poor) ? poor : undefined;
  if (good && good.gain > 0) return { v: 'go', t: 'Attacco conveniente.', warn, ...good, foe };
  if (u.within !== undefined) return { v: 'no', t: 'Non conviene o non si fa in tempo.', warn, foe };
  if (good) return { v: 'no', t: msu(good.lost) ? 'Vinceresti, ma perderesti più di quello che guadagni.' : 'Bottino troppo piccolo rispetto al carburante.', warn, ...good, foe };
  if (!total(foe)) return { v: 'build', t: 'Bersaglio senza flotta né difese. Ti mancano i cargo.', warn, foe, need: [{ id: 'largeCargo', n: Math.ceil(loot * 1.05 / room(s, 'largeCargo')) }, { id: 'smallCargo', n: Math.ceil(loot * 1.05 / room(s, 'smallCargo')) }] };
  const need = [];
  for (const id of ['lightFighter', 'heavyFighter', 'cruiser', 'battleship', 'battlecruiser', 'bomber', 'destroyer']) {
    const x = n => tryFleet(s, hard, { ...own, [id]: (own[id] || 0) + n }, u, 2), ok = t => t.win === 1 && msu(t.lost) < msu(cost(id, 1)) * total(t.fleet) * .3;
    let hi = 1; const cap = 3e8 / msu(cost(id, 1));
    while (hi < cap && !ok(x(hi))) hi *= 2;
    if (hi >= cap) continue;
    let lo = hi / 2; for (let i = 0; i < 5 && hi - lo > Math.max(1, hi * .06); i++) { const m = Math.round((lo + hi) / 2); if (ok(x(m))) hi = m; else lo = m; }
    const n = Math.ceil(hi * 1.1), t = x(n); need.push({ id, n, cost: msu(cost(id, n)), gain: msu(r.res) * r.pct / 100 - msu(t.lost) - t.fuel * 3, lost: t.lost });
  }
  need.sort((a, b) => a.cost - b.cost);
  return { v: 'no', t: need.length ? 'Con le navi che hai non vinci in modo sicuro.' : 'Troppo forte per te adesso.', warn, foe, need: need.slice(0, 3), ways: need, lose: tries.length ? Math.max(...tries.map(t => t.win)) : 0 };
}

// Missili interplanetari per aprire la strada a un attacco. Raggio 5 sistemi per livello di Impulso meno uno; 12.000 danni, più il 10% per livello di Armi; ogni anti balistico ne ferma uno.
const ipmRange = impulse => Math.max(0, 5 * (impulse || 0) - 1), WALL = ['rocket', 'lightLaser', 'heavyLaser', 'gauss', 'ionCannon', 'plasmaCannon', 'smallDome', 'largeDome'];
function blast(def, n, prio, weapon = 0, armour = 0) {
  let dmg = Math.max(0, n - (def.abm || 0)) * 12000 * (1 + weapon / 10); const left = { ...def, abm: Math.max(0, (def.abm || 0) - n) };
  for (const id of [prio, ...WALL.filter(x => x !== prio)]) { const hull = (I[id].c[0] + I[id].c[1]) / 10 * (1 + armour / 10), k = Math.min(left[id] || 0, Math.floor(dmg / hull)); if (k) { left[id] -= k; dmg -= k * hull; } if (left[id] > 0) break; }
  return Object.fromEntries(Object.entries(left).filter(x => x[1] > 0));
}
// Quanti missili rendono conveniente un bersaglio che adesso le difese proteggono. null = i missili non bastano o costano più del guadagno.
function volley(s, r, u = {}, max = 0, now = Date.now()) {
  if (!(max > 0) || r.hidDef || r.hidFleet || noTech(r) || r.vac || r.moon || !WALL.some(id => r.def?.[id] > 0) || raid(s, r, u, now).v === 'go') return null;
  const price = msu(cost('ipm', 1)), prio = WALL.filter(id => r.def[id] > 0).sort((a, b) => msu(cost(b, 1)) * r.def[b] - msu(cost(a, 1)) * r.def[a])[0]; let best = null;
  if (msu(r.res) * r.pct / 100 <= price * ((r.def.abm || 0) + 1)) return null;
  for (let n = (r.def.abm || 0) + 1, i = 0; i < 9; i++) {
    const x = raid(s, { ...r, def: blast(r.def, n, prio, s.tech.weapon, r.tech?.armour) }, u, now), net = x.v === 'go' ? x.gain - n * price : 0;
    if (net > 0 && (!best || net > best.net)) best = { n, prio, net, cost: n * price }; else if (best) break; if (n >= max) break; n = Math.min(max, Math.ceil(n * 1.6));
  }
  return best;
}

// Richiamo: una flotta richiamata impiega a tornare quanto ha già volato.
const recallAt = (start, impact, late = 60000) => start + (impact + late - start) / 2;
// Fleetsave: schieramento verso un tuo pianeta che arriva quando sei sveglio, con il minor carburante.
function fleetsave(s, others, hours, u = {}) {
  const ships = flyable(s), a = coord(s.p.coord), need = hours * 3600, hold = Object.entries(ships).reduce((x, [id, n]) => x + n * room(s, id), 0);
  if (!total(ships) || !a) return { ships, hold, list: [] };
  const list = []; let long = null; // il volo più lungo verso un proprio pianeta: se nessuno copre tutta l'attesa, si ripete
  for (const o of others) {
    const b = coord(o.coord); if (!b) continue;
    for (let pct = 10; pct <= 100; pct += 10) {
      const f = flight(s, ships, distance(a, b, u), pct, false, u);
      if (f.sec >= need) list.push({ to: o, pct, kind: 'deploy', ...f, total: f.sec });
      if (!long || f.sec > long.sec) long = { to: o, pct, kind: 'transport', ...f, total: 2 * f.sec };
      if (f.sec < need && 2 * f.sec >= need) list.push({ to: o, pct, kind: 'transport', ...f, total: 2 * f.sec });
    }
  }
  list.sort((x, y) => (x.kind === 'deploy' ? 0 : 1) - (y.kind === 'deploy' ? 0 : 1) || (y.to.moon ? 1 : 0) - (x.to.moon ? 1 : 0) || x.fuel - y.fuel); // una luna di arrivo batte il carburante: la falange non la vede
  let far = null; // senza altri pianeti adatti: quanto lontano deve stare il bersaglio, andata e ritorno
  for (let d = 0; !list.length && !far && d <= Math.floor((u.systems || 499) / 2); d++) {
    const f = flight(s, ships, d ? 2700 + 95 * d : 1020, 10, true, u);
    if (2 * f.sec >= need) far = { d, ...f, total: 2 * f.sec };
  }
  return { ships, hold, list, far, long };
}
// Limiti di una spedizione secondo i punti del primo in classifica. Dalla versione 13.1 la velocità dell'economia vale anche per Collezionista e Generale (cambiamenti ufficiali); l'Esploratore ha in più la metà.
const since = (v, a, b) => { const m = String(v || '').match(/^(\d+)\.(\d+)/); return !!m && (+m[1] > a || (+m[1] === a && +m[2] >= b)); };
function expedition(s, u = {}) {
  const top = u.topScore || 0, max = [[1e4, 4e4], [1e5, 5e5], [1e6, 12e5], [5e6, 18e5], [25e6, 24e5], [5e7, 3e6], [75e6, 36e5], [1e8, 42e5]].find(x => top < x[0])?.[1] || 5e6;
  const path = (s.p.l.pathfinder || 0) > 0, find = max * (s.cls === 'explorer' ? 1.5 * (u.speed || s.speed) : ['collector', 'general'].includes(s.cls) && since(u.ver, 13, 1) ? u.speed || s.speed || 1 : 1) * (path ? 2 : 1), points = max / 200;
  const n = Math.max(Math.ceil(points / 60), Math.ceil(find / room(s, 'largeCargo'))), escort = [...FIGHT].reverse().find(id => id !== 'pathfinder' && s.p.l[id] > 0);
  return { find, points, cargo: n, small: Math.max(Math.ceil(points / 20), Math.ceil(find / room(s, 'smallCargo'))), path, escort };
}

// Quanto porta davvero una spedizione: conta il valore della flotta mandata (punti = struttura x 5 / 1000, fino al tetto dell'universo), non la stiva.
// Una su tre trova risorse, di solito 10-50 per punto; una su cinque trova navi. In media circa 14 per punto, meno il 2% della flotta che si perde. Regole della comunità: i rapporti letti correggono il numero.
const EXPT = 14, explore = sh => Object.entries(sh).reduce((a, [id, n]) => { const c = cost(id, 1); return a + n * (c[0] + c[1]) * 5 / 1000; }, 0);
function expGain(s, sh, u = {}) {
  const x = expedition(s, u), hold = Object.entries(sh).reduce((a, [id, n]) => a + n * room(s, id), 0), p = Math.min(x.points, explore(sh)), k = x.find / (x.points * 200) * (u.learn?.exp || 1);
  const war = Object.fromEntries(Object.entries(sh).filter(([id]) => FIGHT.includes(id))); // pirati e alieni: in simulazione le navi da guerra perdono circa il 10%
  return Math.max(0, Math.min(p * EXPT * k * .55, hold) + p * EXPT * k * .45 - .02 * msu(worth(sh)) - .08 * msu(worth(war))); // poco meno di metà del valore sono navi trovate, che non occupano stiva
}
// Flotta di una spedizione: solo i Cargo che contano per i punti o per la stiva, tra quelli dati.
// Si trovano navi fino a un gradino sopra la più grande mandata: senza Pathfinder una nave dall'Incrociatore in su permette di trovarlo, e poi raddoppia ogni ritrovamento.
// spare = l'altro tipo di Cargo e i Caccia che possono andare: alzano il valore della flotta, quindi quello che si trova
function expFleet(s, cargoId, cargos, u = {}, spare = {}) {
  const key = ['cruiser', 'battleship', 'battlecruiser', 'bomber'].find(id => s.p.l[id] > 0);
  const best = ['bomber', 'battlecruiser', 'battleship', 'cruiser'].find(id => s.p.l[id] > 0); // trovato il Pathfinder, la più grande apre le navi migliori
  const x = expedition(s, u), sh = { probe: 1, ...(s.p.l.pathfinder > 0 ? { pathfinder: 1, ...(best ? { [best]: 1 } : {}) } : key ? { [key]: 1 } : {}) }, one = explore({ [cargoId]: 1 });
  sh[cargoId] = Math.max(1, Math.min(cargos, Math.max(Math.ceil((x.points - explore(sh)) / one), Math.ceil(x.find / 4 / room(s, cargoId)))));
  for (const id of ['largeCargo', 'smallCargo', 'heavyFighter', 'lightFighter']) { if (id === cargoId) continue; const n = Math.min(spare[id] || 0, Math.floor((x.points - explore(sh)) / explore({ [id]: 1 }))); if (n > 0 && expGain(s, { ...sh, [id]: n }, u) > expGain(s, sh, u)) sh[id] = n; } return sh; // con un'economia lenta non ripagano le perdite
}
if (typeof module !== 'undefined') module.exports = { thinning, allyWork,  RF, lfWant, lfRace, explore, expGain, expFleet, raceLog, race, income, fleetShare, offers, urge, wall, grownUp, noTech, probesFor, MANY, allQueues, warPack, fleetNeed, aftermath, blast, volley, ipmRange, filler, beyond, energyStep, ROLES, nextRole, roleAt, positions, prices, linkLab, quicker, rivalsIn, guardLevel, fleetNeed, phasesFor, prey, rivals, VERSION, MOON, moonNext, moonShot, startable, phalanxRange, lfPlan, lfCost, LFR, LFB, alliances, allies, targets, dangers, protection, colonySpots, planetView, forecast, rankAt, guessOutput, away, U, battle, simulate, raid, tryFleet, flight, distance, coord, fleetsave, recallAt, expedition, room, unitName, missing, bestMine, expeditions, DAILY, colonyTip, universeTips, PAGE, I, PHASES, cost, energy, production, capacity, duration, nextStep, plan, defence, cargos, apply, currentGoal, lvl };
