const assert = require('assert'), E = require('./assets/engine.js');
const S = o => ({ speed: 1, rspeed: 1, cls: 'none', goal: 'guided', nPlanets: 1, tech: {}, p: { main: true, temp: 40, l: {}, res: [500, 500, 0] }, ...o });
// valori noti del gioco
assert.deepEqual(E.cost('metal', 1), [60, 15, 0]);
assert.deepEqual(E.cost('metal', 2), [90, 22, 0]);
assert.deepEqual(E.cost('astro', 2), [7000, 14000, 7000]);
assert.equal(E.capacity(0), 10000); assert.equal(E.capacity(1), 20000); assert.equal(E.capacity(2), 40000);
assert.equal(Math.floor(E.production(S({ p: { temp: 40, l: { metal: 10, solar: 20 } } }))[0]), 808);
assert.equal(E.energy(S({ p: { temp: 40, l: { metal: 1, solar: 1 } } })).used, 11);
assert.equal(E.cargos(S(), [100000, 50000, 0], .5).small, 15);

// percorso completo: ogni passo ha i prerequisiti, sta nei depositi e il percorso finisce
for (const speed of [1, 5]) for (const cls of ['none', 'collector']) {
  let s = S({ speed, rspeed: speed, cls }), n = 0, h = 0, phase = -1;
  while (E.currentGoal(s).k !== undefined) {
    const g = E.currentGoal(s);
    const [st] = E.plan(s, 1);
    if (g.k !== phase) { phase = g.k; console.log(`v${speed} ${cls} giorno ${(h / 24).toFixed(1)} -> ${g.n} (M${s.p.l.metal || 0} C${s.p.l.crystal || 0} D${s.p.l.deut || 0} S${s.p.l.solar || 0})`); }
    assert(Number.isFinite(st.start) && st.start >= 0 && Number.isFinite(st.dur), JSON.stringify(st));
    if (E.I[st.id]) {
      assert.equal(E.missing(s, E.I[st.id].p || {}).length, 0, 'prerequisiti ' + st.id);
      const cap = ['mStore', 'cStore', 'dStore'].map(x => E.capacity(s.p.l[x]));
      assert(st.cost.every((c, i) => c <= Math.max(cap[i], s.p.res[i])), 'deposito ' + st.id); // ciò che è già a terra oltre la capienza si può spendere
      if (n < 12 && speed === 1 && cls === 'none') console.log('  ', E.I[st.id].n, st.n, st.why);
    }
    const pr = E.production(s);
    s = E.apply(s, st); h += st.start;
    s.p = { ...s.p, res: s.p.res.map((x, i) => Math.max(0, x + pr[i] * st.start - st.cost[i])) };
    assert(++n < 5000, 'il percorso non finisce');
  }
  console.log(`  fine: ${n} passi`);
}
// caso reale: inizio partita, il deposito base da 10.000 basta
for (const speed of [1, 5, 8, 10]) {
  const [x] = E.plan(S({ speed, p: { main: true, temp: 67, l: { metal: 3, crystal: 1, solar: 3 }, res: [908, 939, 0] } }), 1);
  console.log(`v${speed}`, x.id, x.n); assert(['metal', 'crystal', 'deut', 'solar'].includes(x.id));
}
const p = E.plan(S(), 15); assert.equal(p.length, 15);
assert(p.every((x, i) => !i || x.start >= p[i - 1].start));

// ---- voli, combattimento, raid ----
const near = (a, b, t, m) => assert(Math.abs(a - b) <= t, `${m}: ${a} invece di ${b}`);
assert.equal(E.distance([1, 73, 6], [1, 73, 8]), 1010); assert.equal(E.distance([1, 1, 1], [1, 499, 1], { systems: 499, donutSystem: 1 }), 2795); assert.equal(E.distance([1, 1, 1], [2, 1, 1]), 20000);
// formula nota: cargo leggero senza ricerche, stesso sistema, 100%
near(E.flight(S(), { smallCargo: 1 }, 1010, 100, false).sec, Math.round(3500 * Math.sqrt(10100 / 5000) + 10), 0, 'volo');
assert.equal(E.recallAt(0, 100000, 0), 50000);
// il fuoco rapido e la soglia dell'1% decidono: gli incrociatori battono i caccia, i caccia non scalfiscono la cupola grande
assert.equal(E.simulate({ units: { cruiser: 100 } }, { units: { lightFighter: 300 } }).win, 1);
assert.equal(E.simulate({ units: { lightFighter: 200 } }, { units: { largeDome: 1 } }).win, 0);
const eq = E.simulate({ units: { battleship: 200 } }, { units: { battleship: 200 } }, 20); near(E.simulate({ units: { battleship: 200 } }, { units: { battleship: 200 } }, 20).lostA.battleship, eq.lostD.battleship, 15, 'simmetria');
assert(E.simulate({ units: { cruiser: 50 }, w: 10, s: 10, a: 10 }, { units: { cruiser: 50 } }).win > .9);
const T0 = 1e12, rep = o => ({ at: '1:73:8', res: [200000, 100000, 50000], pct: 50, fleet: {}, def: {}, tech: { spy: 1 }, activity: -1, time: T0, ...o });
const me = l => S({ p: { main: true, temp: 40, coord: '1:73:6', res: [0, 0, 0], l } });
const g1 = E.raid(me({ largeCargo: 20, smallCargo: 5 }), rep(), {}, T0); assert.equal(g1.v, 'go'); assert.deepEqual(g1.fleet, { largeCargo: 8 }); near(g1.take[0], 100000, 1, 'bottino');
assert.equal(E.raid(me({}), rep(), {}, T0).v, 'build');
assert.equal(E.raid(me({ largeCargo: 20 }), rep({ hidDef: true }), {}, T0).v, 'spy');
assert.equal(E.raid(me({ largeCargo: 20 }), rep({ vac: true }), {}, T0).v, 'no');
const g2 = E.raid(me({ largeCargo: 20, cruiser: 60 }), rep({ def: { rocket: 40 } }), {}, T0); assert.equal(g2.v, 'go'); assert(g2.fleet.cruiser > 0);
let t0 = Date.now(); const g3 = E.raid(me({ largeCargo: 20, lightFighter: 5 }), rep({ def: { rocket: 500, lightLaser: 300, gauss: 30, plasmaCannon: 10, largeDome: 1 } }), {}, T0);
assert.equal(g3.v, 'no'); assert(g3.need.length > 0); console.log('serve', g3.need.map(x => x.id + ' ' + x.n).join(', '), Date.now() - t0, 'ms');
const fs1 = E.fleetsave(me({ largeCargo: 10 }), [{ coord: '1:120:8' }], 8, {}); assert(fs1.list[0].total >= 8 * 3600); assert(fs1.list.length);
const fs2 = E.fleetsave(me({ largeCargo: 10 }), [], 8, {}); assert(fs2.far && fs2.far.total >= 8 * 3600); console.log('fleetsave', fs1.list[0].kind, fs1.list[0].pct, fs2.far.d);
assert.equal(E.expedition(me({}), { topScore: 5e4 }).cargo, 42);
{ // senza traguardi l'impero continua a crescere: plasma e pianeti entrano da soli
  let s = S({ goal: 'eco', speed: 5, rspeed: 5, p: { main: true, temp: 40, l: { metal: 22, crystal: 19, deut: 16, solar: 24, robot: 10, shipyard: 8, lab: 8, mStore: 8, cStore: 8, dStore: 7 }, res: [0, 0, 0] }, tech: { astro: 1, spy: 4, impulse: 5, energy: 8, laser: 10, ion: 5, combustion: 6, armour: 4 } });
  const ids = E.plan(s, 40).map(x => x.id); assert(ids.includes('colonize') && ids.includes('plasma'), ids.join()); }
{ // prima di staccare: solo cose pagabili insieme, code occupate rispettate
  const s = S({ speed: 6, p: { main: true, temp: 40, l: { metal: 12, crystal: 10, deut: 6, solar: 14, robot: 3, shipyard: 3, lab: 3 }, res: [60000, 30000, 8000] }, tech: { energy: 2, combustion: 2 } });
  const pl = E.plan(s, 40), a = E.away(s, pl, 8), sum = [0, 0, 0]; for (const q of 'brs') if (a[q].cost) a[q].cost.forEach((c, i) => { sum[i] += c; });
  assert(a.b.id, 'edificio'); assert(sum.every((c, i) => c <= s.p.res[i])); assert.deepEqual(a.left, s.p.res.map((x, i) => x - sum[i]));
  assert(!pl.some(x => E.I[x.id]?.q === 'b' && x.n === E.lvl(s, x.id) + 1 && x.cost.every((c, i) => c <= s.p.res[i]) && Math.min(1, x.dur / 8) > Math.min(1, a.b.dur / 8) + .021 && !['metal', 'crystal', 'deut'].includes(x.id)));
  assert.equal(E.away(s, pl, 8, { b: 2 }).b.busy, 2);
  assert(!E.away(S({ p: { main: true, temp: 40, l: {}, res: [0, 0, 0] } }), E.plan(S(), 40), 8).b.id); }
{ // universo: bersagli, protezione, posti liberi, pianeti da tenere
  const u = { speed: 10, speedFleetWar: 3, systems: 499, galaxies: 7, donutSystem: 1, newbieProtectionLimit: 5e5, newbieProtectionHigh: 5e4 };
  const pl = [[1, 'io', '', 50, 1000, 800, 10, 5, 1], [2, 'ricco', 'i', 20, 9000, 8000, 0, 0, 1], [3, 'povero', 'I', 90, 50, 50, 0, 0, 1], [4, 'vacanza', 'vi', 10, 9000, 9000, 0, 0, 1], [5, 'attivo', '', 9, 4000, 2000, 2000, 90, 1], [6, 'gigante', '', 1, 9e6, 5e6, 4e6, 9000, 1], [7, 'forte', 'i', 5, 9000, 8000, 5e5, 900, 1]];
  const scan = { at: 1, me: { id: 1, rank: 50, pts: 1000, eco: 800, mil: 10 }, n: 90, dist: [[1, 9e6], [50, 1000], [90, 0]], pl, ps: [[1, 100, 8, 0], [1, 105, 4, 1], [1, 101, 5, 2], [1, 102, 5, 3], [1, 103, 6, 4], [1, 104, 6, 5], [2, 100, 1, 1], [1, 498, 3, 1], [1, 106, 2, 6]] };
  const s = S({ speed: 10, tech: { combustion: 2 }, p: { main: true, temp: 40, coord: '1:100:8', l: {}, res: [0, 0, 0] } });
  const t = E.targets(s, scan, u); assert.equal(t[0].at, '1:105:4'); assert(!t.some(x => /102:5|103:6|104:6|^2:/.test(x.at)), 'solo inattivi attaccabili'); assert.equal(t.at(-1).at === '1:106:2' || t.find(x => x.at === '1:106:2').risk === 2, true);
  assert(!E.targets(s, scan, u, new Set(['1:105:4'])).some(x => x.at === '1:105:4'));
  assert.deepEqual(E.dangers(s, scan, u).map(x => x.name), ['attivo'], 'il gigante è fermato dalla protezione');
  assert.deepEqual([1000, 1e5, 1e6].map(x => E.protection(x, u)), [5, 10, 0]);
  const c = E.colonySpots(scan, ['1:100:8'], '1:100:8', 2, u); assert.equal(c.length, 3); for (const x of c) assert(!scan.ps.some(q => q.slice(0, 3).join(':') === x.at) && x.d <= 60 && x.pos >= 7 && x.pos <= 9);
  const pv = (max, l, coord, m) => E.planetView({ coord, fields: { used: 5, max }, l }, m).v; assert.equal(pv(95, {}, '1:1:8'), 'drop'); assert.equal(pv(95, { metal: 25, crystal: 20 }, '1:1:8'), 'small'); assert.equal(pv(95, {}, '1:1:8', true), 'keep'); assert.equal(pv(110, {}, '1:1:15'), 'keep'); assert.equal(pv(240, {}, '1:1:8'), 'keep');
  { // tempi: si accorciano solo quando a frenare è la coda, non le risorse; nessuna attesa della colonia a cantieri liberi
    const big = (o = {}, l = {}) => S({ speed: 8, rspeed: 8, nPlanets: 6, tech: { computer: 10, energy: 8 }, ...o, p: { main: true, temp: 40, l: { metal: 30, crystal: 27, deut: 25, solar: 28, robot: 10, shipyard: 8, lab: 8, ...l }, k: [4, 4, 4], res: [5e6, 3e6, 1e6] } });
    assert.equal(E.quicker(big(), { id: 'metal', n: 31 }).id, 'nanite'); assert.equal(E.quicker(big({ tech: { computer: 9 } }), { id: 'metal', n: 31 }).id, 'computer');
    const poor = big(); poor.p.k = [.01, .01, .01]; assert.equal(E.quicker(poor, { id: 'metal', n: 31 }), null, 'senza risorse la velocità non serve');
    assert.equal(E.quicker(big({}, { lab: 3 }), { id: 'astro', n: 13 }).id, 'lab'); assert(!E.quicker(big({ skip: new Set(['b']) }), { id: 'metal', n: 31 }));
    const far = big({ tech: { computer: 9 } }); far.p.main = false; assert((E.quicker(far, { id: 'metal', n: 31 }) || { id: 'robot' }).id === 'robot', 'la colonia non chiede ricerche');
    const wait = E.plan(big({ nPlanets: 6, tech: { computer: 10, energy: 8, combustion: 6, impulse: 3, astro: 11 }, done: { astro: 400 }, free: { b: 0, r: 400, s: 0 } }, { colony: 1 }), 6); assert(wait[0].start < 100, 'non resta fermo ad aspettare la colonia');
  }
  { // Rete di ricerca: somma i laboratori migliori che da soli potrebbero fare quella ricerca
    const h = (tech, labs) => S({ speed: 4, rspeed: 4, nPlanets: 5, labs, tech: { computer: 8, hyper: 8, energy: 8, shield: 5, laser: 10, ion: 5, plasma: 9, astro: 13, spy: 4, impulse: 3, ...tech }, p: { main: true, temp: 40, k: [3, 3, 3], l: { metal: 28, crystal: 25, deut: 23, solar: 27, robot: 10, shipyard: 8, lab: 10 }, res: [1e6, 1e6, 1e6] } });
    const t = (n, labs, id = 'plasma') => E.duration(h({ network: n }, labs), id, 10); assert(Math.abs(t(0, [9, 8]) / t(1, [9, 8]) - 20 / 11) < 1e-9 && Math.abs(t(0, [9, 8]) / t(2, [9, 8]) - 28 / 11) < 1e-9 && t(1, [3, 0]) === t(0, [3, 0]), 'laboratorio 3 non basta per i plasma');
    assert(t(1, [3], 'astro') < t(0, [3], 'astro')); assert.equal(E.quicker(h({ astro: 17 }, [10, 10, 9, 0]), { id: 'astro', n: 18 }).id, 'network'); assert.notEqual(E.quicker(h({}, [9, 8]), { id: 'plasma', n: 6 })?.id, 'network'); assert.notEqual(E.quicker(h({}, [0, 0]), { id: 'plasma', n: 10 })?.id, 'network');
    const col = (at, lab) => ({ ...h({}, []), at, p: { main: false, temp: 30, l: { metal: 22, crystal: 19, deut: 16, solar: 22, robot: 8, lab }, res: [1e5, 1e5, 1e5] } });
    const slow = o => ({ ...h({ network: 1, astro: 16, plasma: 11 }, [0, 0]), ...o }), n = E.linkLab(slow(), col(0, 0)); assert(n >= 3 && n <= 12, 'conviene ' + n); assert.equal(E.linkLab(slow({ rspeed: 4000 }), col(0, 0)), 0, 'ricerche già veloci');
    const c = E.plan({ ...col(0, 0), link: n, goal: 'guided' }, 30); assert(c.some(x => x.id === 'lab')); assert(!E.plan({ ...col(0, 0), goal: 'guided' }, 20).some(x => x.id === 'lab')); console.log('laboratorio in colonia fino a', n);
  }
  { // ruoli dei pianeti, valore delle risorse, campi, Morte Nera
    assert.deepEqual([[], [8], [8, 1], [8, 8], [8, 3, 7, 2, 9, 1, 8, 1], [5]].map(x => E.nextRole(x)), ['metal', 'metal', 'metal', 'crystal', 'deut', 'metal']); const far = [[7, 100, 8, 1, 99999], [7, 101, 9, 1, 5], [2, 300, 8, 1, 10]], bk = E.colonySpots({ me: { id: 1, mil: 100 }, ps: [], pl: [], far }, ['1:10:6', '1:11:8', '1:12:8', '1:12:3', '1:13:2'].concat('1:14:1'), '1:10:6', 7, { systems: 499, galaxies: 7, donutGalaxy: 1 }, 5, 11);
    assert(bk.length && bk.every(x => x.bunker && /^[72]:/.test(x.at) && x.pos === 8 && x.crowd === 0), JSON.stringify(bk[0])); const cr = E.colonySpots({ me: { id: 1, mil: 100 }, ps: [], pl: [], far }, ['1:499:6', '1:1:8', '1:2:8'], '1:499:6', 4, { systems: 499, galaxies: 7 }, 1, 5); assert(cr[0].role === 'crystal' && cr[0].pos === 3 && cr[0].d <= 6, JSON.stringify(cr[0]));
    assert.equal(E.nextRole([8, 8], 3), 'metal', 'senza Astrofisica 4 niente posizione 3');
    const b = (l, x = {}) => S({ speed: 10, rspeed: 20, cls: 'collector', nPlanets: 5, tech: { energy: 12, computer: 10, astro: 9, plasma: 6 }, ...x, p: { main: true, temp: 60, l: { metal: 30, crystal: 27, deut: 25, solar: 31, robot: 10, shipyard: 12, lab: 12, nanite: 2, mStore: 14, cStore: 14, dStore: 14, ...l }, res: [1e7, 1e7, 1e7], ...x.p } });
    const pool = res => ({ prod: [4e6, 1e6, 5e5], res }), w = E.prices(b({}, { pool: pool([5e8, 0, 1e7]) })), z = E.prices(b({}, { pool: pool([0, 5e8, 1e7]) })); assert(w[1] / w[0] > 3 && z[1] / z[0] < 1.5, 'la risorsa che manca vale di più');
    const tight = b({}, { p: { main: true, temp: 60, fields: { used: 230, max: 232 }, l: b({}).p.l, res: [1e8, 1e8, 1e8] } }), p = E.plan(tight, 45); assert(p.some(x => x.id === 'terraformer'), 'campi quasi finiti'); let f = tight; for (const x of p) { f = E.apply(f, x); assert(f.p.fields.used <= f.p.fields.max, 'mai oltre i campi'); }
    const full = b({ nanite: 0, robot: 3 }, { tech: {}, p: { main: false, temp: 60, fields: { used: 232, max: 232 }, l: { ...b({}).p.l, nanite: 0, robot: 3 }, res: [1e8, 1e8, 1e8] } }); assert(E.plan(full, 1)[0].id !== 'metal' && E.I[E.plan(full, 1)[0].id].q === 's', 'senza campi niente edifici');
    const last = E.plan(b({}, { goal: { id: 'deathstar', n: 1 }, tech: { energy: 12, hyper: 8, hyperDrive: 7, shield: 6 } }), 60).map(x => x.id); assert(last.includes('sat') && last.includes('graviton') && last.indexOf('sat') < last.indexOf('graviton') && last.indexOf('graviton') < last.indexOf('deathstar'), last.join());
  }
  { // energia: satelliti di norma, altro se cadono spesso; fusione se il deuterio avanza
    const c = (lost, sol = 24) => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 5, lost, tech: { energy: 12 }, p: { main: false, temp: 50, l: { metal: 24, crystal: 21, deut: 22, solar: sol, robot: 10, shipyard: 6 }, res: [1e6, 1e6, 1e6] } });
    assert.equal(E.energyStep(c(0)).id, 'sat'); assert.equal(E.energyStep(c(4)).id, 'sat'); assert.notEqual(E.energyStep(c(30, 20)).id, 'sat'); assert.equal(E.energyStep(c(60, 32), x => x[0] + 1.5 * x[1] + .3 * x[2]).id, 'fusion');
    const z = c(60, 32); z.tech = {}; assert.notEqual(E.energyStep(z, x => x[0] + x[1]).id, 'fusion', 'requisiti');
    assert.equal(E.currentGoal({ ...c(0, 30), wreck: true }).t.dock, 1); assert(!E.currentGoal({ ...c(0, 30), wreck: false }).t.dock);
  }
  { // edifici dell'alleanza: solo con il tasto acceso
    const c = a => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 3, ally: a, tech: { energy: 8, astro: 5, laser: 6, computer: 8, spy: 6, combustion: 6, impulse: 5, armour: 3, weapon: 3, shield: 3 }, p: { main: true, temp: 50, fields: { used: 100, max: 230 }, l: { metal: 24, crystal: 21, deut: 18, solar: 25, robot: 10, shipyard: 6, lab: 8, mStore: 9, cStore: 9, dStore: 8 }, res: [2e6, 2e6, 1e6] } });
    const on = E.plan(c(true), 14), ids = on.map(x => x.id); assert(ids.includes('dock') && ids.includes('depot'), ids.join()); assert(!E.plan(c(false), 14).some(x => ['dock', 'depot'].includes(x.id)));
    let z = c(true), k = 0; for (const x of E.plan(z, 60)) { if (x.id === 'dock') { assert(E.energy(z).made - E.energy(z).used >= 50 * 2.5 ** (x.n - 1), 'energia per il Porto'); k = x.n; } z = E.apply(z, x); } assert((z.p.l.dock || 0) <= 4 && (z.p.l.depot || 0) <= 3 && k >= 2);
  }
  { // Scanner: un solo livello, solo dove il gioco lo mostra, solo con i requisiti
    const s = o => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 4, orion: true, tech: { energy: 4, laser: 5, astro: 6, computer: 9, spy: 6, combustion: 7, impulse: 5, armour: 5 }, p: { main: true, temp: 50, fields: { used: 100, max: 230 }, l: { metal: 20, crystal: 18, deut: 9, solar: 18, robot: 6, shipyard: 6, lab: 6, mStore: 7, cStore: 5, dStore: 3 }, res: [1e5, 1e5, 1e5] }, ...o }), n = x => E.plan(x, 30).filter(y => y.id === 'scanner').map(y => y.n);
    assert.deepEqual([n(s()), n(s({ orion: false }))], [[1], []]); const L = E.plan(s({ tech: { ...s().tech, astro: 4 } }), 30), k = L.findIndex(y => y.id === 'scanner'); assert(k < 0 || L.slice(0, k).some(y => y.id === 'astro' && y.n === 5));
  }
  { // missili e limiti delle posizioni imparati dal gioco
    const c = m => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 5, tech: { energy: 8, astro: 7, laser: 6 }, missiles: m, p: { main: false, temp: 50, l: { metal: 24, crystal: 21, deut: 18, solar: 27, robot: 10, shipyard: 6, rocket: 80, lightLaser: 60, smallDome: 1, mStore: 9, cStore: 9, dStore: 8 }, res: [2e6, 2e6, 1e6] } });
    const go = m => E.plan(c(m), 25), ids = go(2).map(x => x.id); assert(ids.includes('silo') && ids.includes('abm') && ids.indexOf('silo') < ids.indexOf('abm'), ids.join()); assert(!go(0).some(x => x.id === 'silo' || x.id === 'abm'));
    let z = c(2); for (const x of E.plan(z, 40)) { z = E.apply(z, x); assert((z.p.l.abm || 0) <= 10 * (z.p.l.silo || 0), 'mai più missili dei posti'); }
    assert.equal(E.nextRole([8, 8], 5), 'crystal'); assert.equal(E.nextRole([8, 8], 5, { 3: 5 }), 'metal'); assert.equal(E.nextRole([8, 8], 7, { 3: 5 }), 'crystal');
  }
  { // fasce orarie e crescita degli altri
    const band = (id, h) => h % 24 < 4 ? h : h + 24 - h % 24, C = S({ cls: 'collector', p: { main: true, temp: 67, l: {}, res: [500, 500, 0] } }), a = E.forecast(C, 0, [7, 30]), b = E.forecast(C, 0, [7, 30], band), n = E.forecast(C, 0, [7, 30], (id, h) => id === 'rocket' ? band(id, h) : h);
    assert(b.length === 2 && b[0].pts < a[0].pts * .9 && b[1].pts < a[1].pts * .9 && b[1].pts > 0 && n[1].pts > b[1].pts);
    const D = 864e5, now = { key: 'u', at: 40 * D, n: 900, dist: [[1, 10000], [100, 1000], [900, 0]] }, h = [{ k: 'altro', at: 30 * D, d: now.dist }, { k: 'u', at: 30 * D, d: [[1, 9000], [100, 900], [890, 0]] }], [x, y] = E.rivalsIn(now, h, 30);
    assert(x.dist[0][1] === 13000 && x.dist[1][1] === 1300 && y.dist[1][1] > 1300 && y.dist[1][1] < 1400 && x.dist[2][1] === 0);
    // confronto coi vicini: una foto al giorno, inattivi fuori, nessun numero prima di un giorno
    const sc = (d, me, a, b) => ({ key: 'u', at: d * D, me: { id: 1, rank: 9 - d, pts: me, eco: me, mil: 0 }, pl: [[1, 'io', '', 5, me], [2, 'su', '', 4, a], [3, 'giu', '', 6, b], [4, 'fermo', 'i', 7, 90]] }), L1 = E.raceLog([], sc(1, 100, 200, 80)), L2 = E.raceLog(L1, sc(1.5, 150, 210, 81)), R = E.race(L2, sc(3, 180, 220, 160));
    assert(L1.length === 1 && L2.length === 1 && !L1[0].p[4] && E.race(L1, sc(1.5, 150, 210, 81)) === null && E.race(undefined, sc(3, 1, 2, 3)) === null);
    assert(R.mine === 40 && R.of === 2 && R.faster === 0 && R.up === 2 && R.near[0].name === 'su' && R.near[0].day === 10 && Math.abs(R.near[0].meet - 40 / 30) < 1e-9 && !R.near[1].meet, JSON.stringify(R));
    assert(E.raceLog(L2, sc(2, 1, 2, 3)).length === 2 && E.raceLog(L2, { ...sc(2, 1, 2, 3), key: 'altro' }).length === 1);
    assert(E.rankAt(now, 1200) === 100 && E.rankAt(x, 1200) === 900 && E.rivalsIn(now, [{ k: 'u', at: 39.5 * D, d: now.dist }], 30) === null && E.rivalsIn(now, undefined, 7) === null);
  }
  const f = E.forecast(S(), 0, [7, 30]); assert(f.length === 2 && f[1].pts > f[0].pts && f[0].pts > 0);
  const col = E.plan(S({ nPlanets: 3, p: { main: false, temp: 20, l: {}, res: [500, 500, 0] } }), 60); assert(col.some(x => x.id === 'robot') && !col.some(x => x.id === 'colonize'));
  const w = S({ speed: 10, rspeed: 10, p: { main: true, temp: 40, l: { metal: 8, crystal: 6, deut: 3, solar: 9, robot: 2 }, res: [3000, 2000, 500] } }), pl2 = E.plan(w, 60), t0 = pl2.find(x => x.id === 'probe').start; assert(pl2.some(x => /^Fa arrivare prima|la risorsa che frena/.test(x.why)) && t0 < 12, 'non resta fermo ad aspettare il deuterio ' + t0); }
{ // piano dinamico: sotto minaccia arrivano le difese, poi si torna a crescere; nessun ciclo infinito con le code occupate
  const w = o => S({ speed: 10, rspeed: 10, p: { main: true, temp: 40, l: { metal: 12, crystal: 10, deut: 6, solar: 14, robot: 4, shipyard: 2 }, res: [30000, 20000, 5000] }, ...o });
  const calm = E.plan(w(), 6), hit = E.plan(w({ threat: true }), 30); assert(!calm.some(x => x.id === 'rocket') && hit.slice(0, 6).some(x => x.id === 'rocket')); assert(hit.some(x => ['metal', 'crystal', 'deut'].includes(x.id)));
  assert.equal(E.currentGoal(w({ threat: true, p: { ...w().p, l: { ...w().p.l, rocket: 1e5, lightLaser: 1e5, heavyLaser: 1e5, smallDome: 1, lab: 6 } }, tech: { energy: 6, laser: 6, shield: 6 } })).n !== 'Difesa urgente', true);
  const t = Date.now(), busy = E.plan(w({ free: { b: 0, r: 50, s: 50 } }), 25); assert(Date.now() - t < 1000); assert(busy[0].start < 1 && E.I[busy[0].id].q === 'b', 'la coda libera lavora mentre la ricerca è occupata');
  E.plan(w({ free: { b: 90, r: 90, s: 90 } }), 5); }
{ // difesa che cresce con la produzione: solo ciò che è sbloccato, mai prima della prima colonia, mai un ciclo senza fine
  const g = (l, o = {}) => S({ speed: 5, rspeed: 5, nPlanets: 2, tech: { energy: 6, laser: 6, spy: 6, computer: 4, astro: 3, hyper: 3, combustion: 6, impulse: 3, shield: 2, armour: 2, weapon: 3 }, ...o, p: { main: true, temp: 40, l: { metal: 24, crystal: 21, deut: 18, solar: 26, robot: 6, shipyard: 6, lab: 6, mStore: 12, cStore: 12, dStore: 12, smallCargo: 5, probe: 3, rocket: 15, lightLaser: 10, ...l }, res: [0, 0, 0], ...o.p } });
  const a = E.currentGoal(g({})), val = t => Object.entries(t).reduce((x, [id, n]) => x + E.cost(id, n).reduce((y, c, i) => y + c * [1, 1.5, 3][i], 0), 0), pr = E.production(g({})), hour = pr[0] + pr[1] * 1.5 + pr[2] * 3;
  assert.equal(a.n, 'Difesa in proporzione'); assert(a.t.gauss > 0 && !a.t.plasmaCannon && a.t.rocket > 15 && a.k >= 0); assert(val(a.t) < 6 * hour, 'spesa ' + val(a.t) / hour);
  assert(E.currentGoal(g({ metal: 28, crystal: 25, deut: 22, solar: 30, smallDome: 1, largeDome: 1 })).t.rocket > a.t.rocket); assert.notEqual(E.currentGoal(g(a.t)).n, a.n); // cresce con le miniere, e una volta fatta si passa oltre
  assert.equal(E.currentGoal(g({}, { nPlanets: 1 })).n, 'Prima colonia'); assert.notEqual(E.currentGoal(g({}, { goal: 'eco' })).n, a.n);
  assert.equal(E.currentGoal(g({ metal: 28, crystal: 25, deut: 22, solar: 30, robot: 10, rocket: 60, lightLaser: 40, smallDome: 1 }, { p: { main: false } })).n, 'Difese del pianeta'); // anche le colonie
  const p = E.plan(g({}), 40); assert(p.some(x => x.id === 'gauss') && p.filter(x => E.I[x.id]?.d).length < 10 && p.some(x => x.id === 'colonize')); assert(E.currentGoal(g({}, { threat: true })).k >= 0); }
{ // navi secondo lo scopo e difese secondo i vicini
  const b = o => S({ speed: 5, rspeed: 5, nPlanets: 4, ...o, tech: { energy: 8, laser: 10, ion: 5, hyper: 5, plasma: 5, spy: 8, computer: 8, astro: 7, combustion: 8, impulse: 6, shield: 6, armour: 6, weapon: 6, ...o?.tech }, p: { main: true, temp: 40, coord: '1:100:8', l: { metal: 22, crystal: 19, deut: 16, solar: 24, robot: 8, shipyard: 8, lab: 8, mStore: 9, cStore: 9, dStore: 9, smallCargo: 5, probe: 5, rocket: 20, lightLaser: 10, largeCargo: 10, recycler: 3, ...o?.l }, res: [0, 0, 0] } });
  const val = c => c[0] + 1.5 * c[1] + 3 * c[2]; // riciclatrici: al massimo due ore dell'impero, una sola all'inizio
  const no = E.fleetNeed(b(), {}), raid = E.fleetNeed(b(), { raids: [3e6, 3e6, 3e6] }), war = E.fleetNeed(b(), { war: { id: 'cruiser', n: 12, t: 'x' } });
  { const big = b(); big.p.k = [20, 20, 20]; const bare = E.fleetNeed(big, {}).t.recycler; big.p.l = { ...big.p.l, lightFighter: 2000, cruiser: 500, battleship: 250, battlecruiser: 150, bomber: 80, destroyer: 100 }; const r = E.fleetNeed(big, {}).t.recycler; console.log('riciclatrici senza e con flotta', bare, r); assert(bare <= 30 && r > 100 && r < 900, 'le Riciclatrici seguono la flotta'); }
  assert(raid.t.largeCargo > no.t.largeCargo && no.t.largeCargo >= 5 && no.t.recycler >= 1 && no.t.recycler <= 30 && no.t.recycler * val(E.cost('recycler', 1)) <= Math.max(val(E.cost('recycler', 1)), .08 * 24 * 2.2 * val(E.production(b()))) && E.fleetNeed(b({ l: { metal: 10, crystal: 8, deut: 5 } }), {}).t.recycler === 1 && !no.t.cruiser); assert(E.fleetNeed(b(), { raids: [1e12] }).t.largeCargo < 5000, 'tetto di spesa');
  assert(!E.phasesFor(b({ need: no })).some(f => !f.t.deathstar && (f.t.cruiser || f.t.battleship || f.t.destroyer)) && E.phasesFor(b({ need: war })).some(f => f.t.cruiser === 12)); assert.equal(E.phasesFor(b()), E.PHASES);
  assert.equal(E.currentGoal(b({ need: raid, l: { rocket: 1e5, lightLaser: 1e5, heavyLaser: 1e5, gauss: 1e4, ionCannon: 1, smallDome: 1, largeDome: 1 } })).n, 'Flotta in proporzione'); { const o = E.offers(b({ need: raid })); assert(o.some(x => x.n === 'Tecnologie da 4 pianeti') && o.every(x => x.pay > 0 && Number.isFinite(x.pay)), 'ogni reparto propone con lo stesso metro'); }
  { // navi e tecnologie collegate crescono insieme ai pianeti, senza rallentare le colonie
    const grown = P => { let x = S({ speed: 10, rspeed: 20, spyAim: 8 }), h = 0; while (x.nPlanets < P && h < 1500) { x.emp = 1 + .4 * (x.nPlanets - 1); x.p.k = [x.emp, x.emp, x.emp]; x.need = E.fleetNeed(x, { slots: 5, army: true, raids: [6e4, 5e4] }); const [y] = E.plan(x, 1), pr = E.production(x), r = x.p.res; h += y.start; x = E.apply(x, y); x.p = { ...x.p, res: r.map((v, i) => Math.max(0, v + pr[i] * y.start - y.cost[i])) }; } return { h, x }; };
    const A = grown(4), B = grown(6), C = grown(8), army = o => (o.x.p.l.lightFighter || 0) * 4 + (o.x.p.l.cruiser || 0) * 29 + (o.x.p.l.battleship || 0) * 60;
    assert(A.x.nPlanets === 4 && C.x.nPlanets === 8 && C.h < 24 * 24, 'colonie in tempo');
    for (const id of ['weapon', 'armour', 'combustion', 'impulse']) assert((A.x.tech[id] || 0) <= B.x.tech[id] && B.x.tech[id] < C.x.tech[id] && C.x.tech[id] >= 7, id);
    assert(army(A) < army(B) && army(B) < army(C), 'flotta che cresce'); }
  assert(E.currentGoal(b({ need: { ...raid, slots: 0 }, l: { largeCargo: 0 } })).t.largeCargo > 0, 'senza bisogno di posti i cargo vengono comunque prima');
  assert(E.plan(b({ need: raid }), 40).some(x => x.id === 'largeCargo') && !E.plan(b({ need: no }), 60).some(x => ['cruiser', 'battleship'].includes(x.id)));
  const k = (mil, p, u) => E.guardLevel(b(), mil ? [{ name: 'a', mil, p }] : [], u); assert.equal(k(0).k, .5); const mid = [300, 1000, 3000, 1e4].map(m => k(m, .5)); console.log('misura difese per forza del vicino', mid.map(x => x.k), k(1e7, .5));
  assert(mid.some(x => x.k > .5 && !x.foes.length), 'contro chi si può scoraggiare conviene difendersi'); const huge = k(1e7, .5); assert(huge.k === .5 && huge.foes.length === 1, 'contro chi vince comunque non si spreca'); }
{ // lune, forme di vita, alleanze
  assert.equal(E.moonNext({ l: {} }, {}, 1).id, 'lunarBase'); assert.equal(E.moonNext({ l: { lunarBase: 1 } }, {}, 1).id, 'phalanx');
  const l = {}; let steps = []; for (let k = 0; k < 40; k++) { const m = E.moonNext({ l }, { hyper: 7 }, 2); if (!m) break; assert(m.used < m.max, 'campi esauriti'); l[m.id] = m.n; steps.push(m.id); }
  assert(l.phalanx === 8 && l.jumpGate === 1 && steps.length < 40); assert.equal(E.moonNext({ l: { lunarBase: 3, phalanx: 3 } }, {}, 2).id, 'phalanx', 'senza Iperspazio 7 niente portale');
  assert.deepEqual([1, 2, 5].map(x => E.phalanxRange(x)), [1, 3, 24]); assert.equal(E.phalanxRange(5, 'explorer'), 29); assert.equal(E.moonShot({ debrisFactor: .3 }).n, 1667);
  assert.deepEqual(E.lfCost(11101, 1), [7, 2, 0]); assert.deepEqual(E.lfCost(11101, 2), [16, 4, 0]);
  const rich = S({ nPlanets: 6, emp: 6, speed: 10, p: { main: true, temp: 40, l: { metal: 24, crystal: 21, deut: 18, solar: 26, fusion: 6 }, res: [0, 0, 0] }, tech: { energy: 6 } }), poor = S({ nPlanets: 1 });
  const L = {}, list = () => Array.from({ length: 12 }, (_, i) => ({ t: 12101 + i, n: 'E' + (i + 1), v: L[12101 + i] || 0, on: true }));
  assert.equal(E.lfPlan(null, rich).v, 'open'); assert.equal(E.lfPlan(list(), poor).v, 'wait'); assert.equal(E.lfPlan([{ t: 12205, v: 1, on: true }], rich).v, 'open', 'solo ricerche: servono gli edifici');
  let seen = new Set(); for (let k = 0; k < 90; k++) { const x = E.lfPlan(list(), rich); if (x.v !== 'go') break; assert.equal(x.n, (L[x.id] || 0) + 1); for (const [r, n] of Object.entries(E.LFB[x.id][2])) assert(L[r] >= n, `requisito ${r} per ${x.id}`); L[x.id] = x.n; seen.add(x.id); }
  assert(L[12103] >= 1 && L[12101] >= 21 && L[12102] >= 22, 'apre le ricerche');
  const eco = E.lfPlan([...list(), { t: 12205, n: 'R', v: 0, on: true }], rich); assert(eco.payback > 0 && Number.isFinite(eco.payback));
  const pl = [[1, 'io', '', 50, 1000, 800, 10, 5, 1, 0], ...[2, 3, 4].map(id => [id, 'p' + id, id === 4 ? 'i' : '', 9, 3000, 9, 500, 9, 1, 7])], sc = { me: { id: 1, pts: 1000, al: 0 }, pl, ps: [[1, 100, 8, 0], [1, 105, 4, 1], [1, 103, 5, 2], [1, 102, 5, 3]], al: [[7, 'A', 'Aperta', 1, 9, 90000, 20, 3], [8, 'C', 'Chiusa', 0, 1, 9e6, 30, 0], [9, 'M', 'Morta', 1, 2, 9e5, 10, 8]] };
  const al = E.alliances(sc, '1:100:8', {}); assert.deepEqual(al.map(x => x.id), [7]); assert.equal(al[0].near, 2); assert.deepEqual(E.allies(sc, '1:100:8'), []);
  sc.me.al = 7; assert.deepEqual(E.allies(sc, '1:100:8').map(x => x.name), ['p3', 'p2']); assert.deepEqual(E.alliances({ me: {}, pl, ps: [] }, '1:100:8'), []);
  assert(!E.targets(S({ p: { main: true, temp: 40, coord: '1:100:8', l: {}, res: [0, 0, 0] } }), { ...sc, at: 1, n: 9, dist: [[1, 1]] }, {}).some(x => x.at === '1:102:5'), 'non si attacca la propria alleanza'); }
{ // ogni coda libera lavora, le mosse importanti tengono le loro risorse
  const w = S({ speed: 10, rspeed: 10, tech: { energy: 6, combustion: 7, impulse: 5, hyper: 3, spy: 6, astro: 3, computer: 6, shield: 3, laser: 5 }, p: { main: true, temp: 40, l: { metal: 20, crystal: 17, deut: 14, solar: 22, mStore: 6, cStore: 5, dStore: 4, robot: 8, shipyard: 7, lab: 7, smallCargo: 20, largeCargo: 60, probe: 10, recycler: 4, rocket: 50, lightLaser: 30 }, res: [4e5, 3e5, 9e4] } });
  const P = E.plan(w, 14), g = E.startable(w, P); assert(g.b && g.r && g.s, 'tre code al lavoro');
  const sum = [0, 1, 2].map(i => ['b', 'r', 's'].reduce((a, q) => a + g[q].cost[i], 0)); assert(sum.every((x, i) => x <= w.p.res[i]));
  assert(!E.startable(w, P, { b: 1 }).b && !E.startable(w, P, { lab: 1 }).r && !E.startable(w, P, { site: 1 }).s);
  assert.deepEqual(E.startable({ ...w, p: { ...w.p, res: [0, 0, 0] } }, P), {});
  // l'avanzo va in difese solo col permesso, a cantiere libero, senza toccare le risorse di piano e navi in attesa
  const rich = { ...w, p: { ...w.p, res: [2e6, 3e5, 9e4] } }, far = [{ id: 'computer', n: 7, cost: [0, 9e5, 9e5], start: 9 }], any = () => true, lot = E.startable(rich, far, {}, false, any).s;
  assert(E.I[lot.id].d && lot.cost.every((x, i) => x <= rich.p.res[i]) && lot.cost[1] === 0, 'il cristallo messo da parte non si tocca'); assert.deepEqual(E.startable(rich, far), {});
  assert(!E.startable(rich, far, { s: 1 }, false, any).s && !E.startable(rich, far, { site: 1 }, false, any).s && !E.startable(rich, far, {}, false, x => x.id !== 'rocket').s);
  assert(!E.startable(rich, [{ id: 'battleship', n: 50, cost: [2.25e6, 7.5e5, 0], start: 5 }], {}, false, any).s, 'il metallo aspetta le navi');
  // deposito quasi pieno e difese già a misura: il metallo in più non resta fermo, e il cristallo del piano quasi non si tocca
  const full = { ...w, p: { ...w.p, l: { ...w.p.l, rocket: 400, lightLaser: 300, heavyLaser: 90, gauss: 40, ionCannon: 40, plasmaCannon: 20, smallDome: 1, largeDome: 1 }, res: [.95 * E.capacity(6), 3e5, 0] }, need: { t: { lightFighter: 400 }, now: [], why: [], loads: [] } }, k = E.startable(full, far, {}, false, any).s;
  assert(k && k.cost[0] > 0 && k.cost[1] <= .3 * E.production(full)[1] + 1, 'metallo in eccesso'); assert(!E.startable({ ...full, p: { ...full.p, res: [.5 * E.capacity(6), 3e5, 0] } }, far, {}, false, any).s?.why.includes('riempiendo')); }
{ // i cargo per i raid non riempiono il piano: edifici e ricerche restano sempre in fila insieme a loro
  const need = (raids, x = {}) => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 1, tech: { energy: 3, combustion: 6, impulse: 3, computer: 6, spy: 4 }, p: { main: true, temp: 40, l: { metal: 13, crystal: 13, deut: 9, solar: 15, mStore: 5, cStore: 4, dStore: 4, robot: 4, shipyard: 4, lab: 4, smallCargo: 20, ...x }, res: [3000, 2500, 20000] } });
  for (const [x, raids] of [[{}, [45000, 40000, 40000, 30000, 30000]], [{ smallCargo: 40 }, [186000, 186000, 186000]]]) {
    const s = need(raids, x); s.need = E.fleetNeed(s, { slots: 8, army: true, raids, exp: 1, each: 5e6 }); const P = E.plan(s, 20);
    for (const q of ['b', 'r']) assert(P.some(y => E.I[y.id]?.q === q), `coda ${q} assente: ${P.map(y => y.id + y.n)}`);
  }
  const s = need(), a = E.fleetNeed(s, { raids: [4e4, 4e4], exp: 1, each: 5e6 }).t.largeCargo; s.p.l.smallCargo = 60; assert(E.fleetNeed(s, { raids: [4e4, 4e4], exp: 1, each: 5e6 }).t.largeCargo < a, 'i leggeri che ci sono già contano');
}
{ // vicino fortissimo ma poche difese: niente 300.000 risorse di antimissili per proteggerne 70.000
  const m = (rocket, missiles) => E.plan({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 3, missiles, tech: { energy: 2, laser: 3, combustion: 5, impulse: 3, spy: 5, computer: 6, armour: 4, astro: 5 }, p: { main: true, temp: 67, l: { metal: 16, crystal: 15, deut: 11, solar: 19, mStore: 6, cStore: 5, dStore: 3, robot: 5, shipyard: 5, lab: 4, smallCargo: 60, probe: 7, rocket, lightLaser: 10 }, res: [3e5, 2e5, 1e5] } }, 40).findIndex(x => x.id === 'silo');
  assert((m(35, 1) < 0 || m(35, 1) > 15) && m(35, 2) >= 0 && m(35, 2) < 5 && m(300, 1) >= 0 && m(300, 1) < 15, [m(35, 1), m(35, 2), m(300, 1)].join());
}
{ // dati veri: laboratorio vuoto e cristallo fermo, la ricerca della tappa costa 20 minuti di metallo e non deve restare dietro a cargo e miniere; se il cristallo manca aspetta
  const at = (crystal, r = 0) => E.plan({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 4, free: { b: 0, r, s: 0 }, need: { t: { smallCargo: 200 }, why: [], now: [], loads: [], one: 4e5, hunt: 0, slots: 10 }, tech: { energy: 4, laser: 5, ion: 2, combustion: 7, impulse: 5, spy: 6, computer: 9, armour: 4, weapon: 4, shield: 4, astro: 5 }, p: { main: true, temp: 67, l: { metal: 18, crystal: 17, deut: 9, solar: 20, mStore: 6, cStore: 6, dStore: 5, robot: 6, shipyard: 6, lab: 6, smallCargo: 60, largeCargo: 15, probe: 12, recycler: 3, rocket: 120, lightLaser: 80, lightFighter: 40 }, res: [2023, crystal, 191698] } }, 20).findIndex(x => x.id === 'spy');
  assert(at(230549) === 0 && at(5000) !== 0 && at(230549, 3) !== 0, [at(230549), at(5000), at(230549, 3)].join());
}
{ // sonde necessarie: regola del gioco, sonde - differenza²: 2 flotta, 3 difese
  assert.deepEqual([[3, 1, 1], [7, 1, 1], [12, 1, 1], [19, 1, 1], [1, 1, 1], [3, 0, 1], [6, 0, 1], [5, 0, 0]].map(x => E.probesFor(...x)), [7, 12, 19, 28, 3, 4, 7, 5]);
  for (let d = 0; d < 5; d++) for (let n = 1, k = 0; k < 9; k++) { const f = n - d * d; if (f >= 3) break; const m = E.probesFor(n, f < 2, f < 3); assert(m > n && m <= d * d + 3, `d${d} n${n} m${m}`); n = m; } // sale sempre e non supera mai il numero giusto
}
{ // dati veri: il cristallo frena, quindi la sua miniera e le sonde vengono prima dello Spionaggio 6
  const s = { speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 1, blind: 7, need: { t: { smallCargo: 60 }, why: [], now: [], loads: [], one: 4e5, hunt: 0, slots: 10 }, spyAim: 8, tech: { energy: 1, combustion: 5, impulse: 3, spy: 5, computer: 6, armour: 2, astro: 1 }, p: { main: true, temp: 67, l: { metal: 12, crystal: 13, deut: 8, solar: 15, mStore: 5, cStore: 4, dStore: 2, robot: 2, shipyard: 4, lab: 3, smallCargo: 60, probe: 3, rocket: 35, colony: 1 }, res: [52069, 8674, 69508] } };
  const P = E.plan(s, 20), at = (id, n) => { const k = P.findIndex(x => x.id === id && (!n || x.n === n)); return k < 0 ? 99 : k; };
  assert.equal(P[at('probe')].n, 4); assert(at('probe') < 4 && at('crystal', 14) < at('astro', 3) && at('spy', 6) > at('astro', 3), P.map(x => x.id + x.n).join());
}
{ // dati veri: il metallo prenotato per passi lontani intanto fa lavorare il laboratorio, ma niente ritarda chi viene prima
  const s = { speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 1, tech: { energy: 1, combustion: 5, impulse: 2, spy: 4, computer: 6, armour: 2 }, p: { main: true, temp: 67, l: { metal: 12, crystal: 13, deut: 8, solar: 14, mStore: 4, cStore: 4, dStore: 2, robot: 2, shipyard: 3, lab: 3 }, res: [69333, 8207, 52789] } };
  const step = (id, n, start, dur, cost) => ({ id, n, start, dur, cost }), first = [step('impulse', 3, .69, .3, [8000, 16000, 2400]), step('solar', 15, 4, .4, [60000, 8757, 0])], arm = (d, c = 4000) => step('armour', 3, 9, d, [c, 0, 0]);
  assert.equal(E.startable(s, [...first, arm(.05)]).r?.id, 'armour'); // finisce prima che tocchi al Propulsore
  assert.equal(E.startable(s, [...first, arm(2)]).r, undefined); // terrebbe occupato il laboratorio
  assert.equal(E.startable(s, [first[0], step('solar', 15, .5, .4, [68000, 8757, 0]), arm(.05, 69000)]).r, undefined); // ritarderebbe la Centrale
}
{ // ogni coda ha sempre un prossimo passo utile, anche se il piano ne guarda altri
  const s = { speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 1, tech: { energy: 3, computer: 6 }, p: { main: true, temp: 40, l: { metal: 13, crystal: 13, deut: 9, solar: 15, mStore: 5, cStore: 4, dStore: 4, robot: 4, shipyard: 4, lab: 4 }, res: [3e3, 2e3, 2e4] } };
  const P = E.allQueues(s, [{ id: 'smallCargo', n: 1, start: 0, dur: 0, cost: [2e3, 2e3, 0] }]); assert.deepEqual(P.map(x => E.I[x.id].q), ['s', 'b', 'r']); assert(P.every(x => x.start >= 0 && x.start < 1000 && x.cost.length === 3));
  assert.equal(E.allQueues(s, P).length, 3);
}
{ // le tecnologie che servono ai raid non rubano la precedenza alla prima colonia: il limite segue la velocità
  const s = (k, n = 1, x = {}) => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: n, spyAim: 8, need: { t: {}, why: [], now: [], one: 60000, slots: 11 }, tech: { energy: 1, combustion: 3, spy: 5, computer: k }, p: { main: true, temp: 40, l: { metal: 14, crystal: 12, deut: 10, solar: 16, mStore: 4, cStore: 3, dStore: 3, robot: 3, shipyard: 3, lab: 3, smallCargo: 40 }, res: [9e4, 5e4, 5e4] }, ...x });
  assert(E.offers(s(2)).some(x => x.t.computer === 3) && E.plan(s(2), 12).some(x => x.id === 'computer')); assert(!E.currentGoal(s(8)).t.computer && !E.currentGoal(s(8)).t.spy);
}
{ // simboli della Galassia: onorevole anche alla pari e al 75%, debole e forte mai, fuorilegge senza protezione; la ritirata toglie i detriti
  const me = [1, 'Io', '', 9, 1000, 900, 100], scan = { me: { id: 1, pts: 1000, eco: 900, mil: 100 }, al: [], pl: [me], ps: [] }, u = { newbieProtectionLimit: 5e5, newbieProtectionHigh: 5e4, systems: 499 }, x = (f, mil = 90, pts = 1000) => [2, 'X', f, 9, pts, 900, mil, 5, 1, 0], ok = (f, mil, pts, w) => E.prey(scan, x(f, mil, pts), u, w);
  assert(ok('h') && !ok('') && ok('', 40) && !ok('h', 120) && !ok('h', 90, 1000, { str: .25 })); assert(!ok('n', 40) && !ok('s', 40) && !ok('hs', 40)); assert(ok('o', 40, 9000) && !ok('', 40, 9000));
  const at = f => E.rivals({ speed: 10, tech: { combustion: 5 }, p: { coord: '1:1:1', l: { smallCargo: 5 }, res: [0, 0, 0] } }, { ...scan, pl: [me, x(f, 40)], ps: [[1, 5, 5, 1]] }, u)[0]; assert.equal(Math.round(at('h').loot[0] / at('').loot[0] * 2), 3);
  const s = { speed: 10, tech: { combustion: 8, impulse: 6, weapon: 5, shield: 5, armour: 5 }, p: { coord: '1:1:1', l: { cruiser: 60, recycler: 50 }, res: [0, 0, 9e5] } }, t = h => E.tryFleet(s, { at: '1:5:5', res: [0, 0, 0], pct: 50, fleet: { cruiser: 5 }, def: {}, tech: { spy: 1 }, pts: 1000, hon: h }, { cruiser: 60 }, u, 3);
  assert(t(false).flee && t(false).harvest[0] === 0 && !t(true).flee && t(true).harvest[0] > 0);
}
{ // riempito il primo raid i cargo si alternano alle miniere; prima vengono solo loro
  const s = k => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 1, need: { t: { smallCargo: 60 }, why: [['smallCargo', 60, 'per i raid']], now: ['smallCargo'], one: 60000 }, tech: { energy: 1, combustion: 3, spy: 2, computer: 3 }, p: { main: true, temp: 40, l: { metal: 9, crystal: 8, deut: 8, solar: 12, mStore: 3, cStore: 2, dStore: 2, robot: 2, shipyard: 3, lab: 2, smallCargo: k }, res: [9000, 5000, 9000] } });
  assert.equal(E.plan(s(2), 1)[0].id, 'smallCargo'); assert(['metal', 'crystal', 'deut', 'solar'].includes(E.plan(s(12), 6).find(x => x.id !== 'probe').id), 'riempito il primo raid tocca a una miniera'); assert(E.plan(s(12), 45).some(x => x.id === 'smallCargo'));
}
{ // dopo l'ultima tappa il piano continua: ricerche che salgono con la produzione, mai un punto finale
  const t = {}, l = {}; for (const f of E.PHASES) for (const [k, n] of Object.entries(f.t)) if (E.I[k]) (E.I[k].q === 'r' ? t : l)[k] = Math.max(n, (E.I[k].q === 'r' ? t : l)[k] || 0);
  Object.assign(t, { energy: 12, laser: 12, ion: 5, hyper: 8, astro: 23, graviton: 1 }); Object.assign(l, { metal: 38, crystal: 33, deut: 32, solar: 30, robot: 10, shipyard: 12, lab: 16, sat: 9000, rocket: 9000, lightLaser: 9000, heavyLaser: 900, gauss: 900, plasmaCannon: 200, smallDome: 1, largeDome: 1 });
  const s = { speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 12, tech: t, p: { main: true, temp: 40, l, res: [0, 0, 0] } }, seen = new Set(); let x = s;
  for (let i = 0; i < 12; i++) { const g = E.currentGoal(x); assert.equal(g.n, 'Crescita continua'); const [id] = Object.keys(g.t); if (!id) break; seen.add(id); x = { ...x, tech: { ...x.tech, [id]: g.t[id] } }; }
  assert(seen.size >= 3, [...seen].join()); assert.equal(E.beyond({ ...s, skip: new Set(['r']) }), null); assert.equal(E.beyond({ ...s, p: { ...s.p, main: false } }), null); assert(E.plan(s, 20).length === 20);
}
{ // laboratorio fermo: ricerca breve ed economica, mai se ferma quella del piano, mai prima del settimo pianeta, mai a coda occupata
  const s = { speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 8, pool: { prod: [3e6, 1e6, 5e5], res: [5e6, 5e6, 5e6] }, tech: { energy: 8, laser: 12, ion: 5, combustion: 6, impulse: 4, spy: 8, computer: 10, astro: 15, shield: 6, weapon: 6, armour: 6, hyper: 5, plasma: 9 }, p: { main: true, temp: 40, l: { metal: 30, crystal: 25, deut: 23, solar: 26, robot: 10, shipyard: 8, lab: 11, largeCargo: 50 }, res: [5e6, 5e6, 5e6] } };
  const far = [{ id: 'astro', n: 16, cost: [9e9, 9e9, 9e9], start: 40 }], f = E.filler(s, far); assert(f && E.I[f.id].q === 'r' && f.dur <= 12 && f.cost.reduce((a, b) => a + b) < 2e6);
  assert.equal(E.startable(s, far, {}, true).r.id, f.id); assert.equal(E.startable(s, far, {}).r, undefined); assert.equal(E.startable(s, far, { r: 2 }, true).r, undefined); assert.equal(E.startable(s, far, { lab: 2 }, true).r, undefined);
  assert.equal(E.filler(s, [{ ...far[0], start: 0 }]), null); assert.equal(E.filler({ ...s, nPlanets: 4 }, far), null); assert.equal(E.filler({ ...s, goal: 'eco' }, far), null); assert.equal(E.filler({ ...s, p: { ...s.p, main: false } }, far), null);
}
{ // missili: gli anti balistici assorbono, l'armatura conta, un bersaglio povero non vale i missili
  const d = { rocket: 100, gauss: 10, abm: 5 };
  assert.equal(E.blast(d, 5, 'rocket').rocket, 100); assert.equal(E.blast(d, 5, 'rocket').abm, undefined); assert.equal(E.blast(d, 6, 'rocket').rocket, 40); assert.equal(E.blast(d, 6, 'rocket', 0, 10).rocket, 70); assert.equal(E.blast(d, 6, 'gauss').gauss, 7); assert.equal(E.ipmRange(1), 4); assert.equal(E.ipmRange(0), 0);
  const s = { speed: 10, cls: 'none', tech: { weapon: 8, shield: 8, armour: 8, combustion: 8, impulse: 6 }, p: { coord: '1:10:5', l: { largeCargo: 300, cruiser: 5 }, res: [1e6, 1e6, 1e6] } }, r = { id: 'x', at: '1:12:5', time: Date.now(), res: [4e6, 2e6, 1e6], pct: 50, activity: -1, fleet: {}, def: { gauss: 20, rocket: 50 }, tech: { spy: 1 }, idle: true };
  const v = E.volley(s, r, {}, 60); assert(v && v.n > 0 && v.n <= 60 && v.net > 0 && v.prio === 'gauss'); assert.equal(E.volley(s, { ...r, res: [1e4, 0, 0] }, {}, 60), null); assert.equal(E.volley(s, { ...r, def: {} }, {}, 60), null); assert.equal(E.volley(s, r, {}, 0), null); assert.equal(E.volley(s, { ...r, hidDef: true }, {}, 60), null);
}
{ // il cervello: un solo metro per tutto l'impero
  const s = (l, x = {}) => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 3, hold: true, guard: { k: 1, foes: [] }, pool: { prod: [6e4, 3e4, 1e4], res: [1e5, 5e4, 5e4] }, tech: { energy: 3, combustion: 6, laser: 4, impulse: 3, armour: 3 }, ...x, p: { main: false, temp: 40, l: { metal: 14, crystal: 12, deut: 6, solar: 17, robot: 3, shipyard: 4, mStore: 3, cStore: 2, dStore: 2, ...l }, res: [1e4, 5e3, 1e3] } }), pay = (z, n) => E.offers(z).find(x => x.n === n)?.pay ?? 1e9;
  assert(pay(s({ rocket: 10 }), 'Difese del pianeta') < pay(s({ rocket: 18, lightLaser: 4 }), 'Difese del pianeta'), 'più manca, prima tocca');
  assert(pay(s({}, { guard: { k: 3, foes: [] }, crew: null }), 'Difese del pianeta') < 24, 'vicini pericolosi');
  assert(pay(s({}, { crew: { want: 1e5, lack: 1e5 } }), 'Cargo della colonia') < pay(s({}, { crew: { want: 1e5, lack: 2e4 } }), 'Cargo della colonia') && pay(s({}, { crew: { want: 1e5, lack: 0 } }), 'Cargo della colonia') === 1e9, 'stiva');
  { const P = E.plan(s({ rocket: 40, lightLaser: 20 }, { crew: { want: 1e5, lack: 1e5, hold: 0 } }), 40).filter(x => x.id === 'largeCargo'), n = P.reduce((a, x) => a + x.n, 0); assert(n >= 2 && n <= 4, 'solo i Cargo che mancano ' + n); }
  assert(E.wall(s({ metal: 22, crystal: 19 })).need > E.wall(s({})).need && E.wall(s({})).need >= E.wall(s({ metal: 8, crystal: 6 })).need, 'le difese crescono con il pianeta');
  assert(E.urge(s({ metal: 9, crystal: 7 })) < E.urge(s({ metal: 22, crystal: 19, deut: 15, solar: 25, robot: 6, rocket: 400, lightLaser: 300 })), 'le risorse vanno prima al pianeta giovane');
  { // il pianeta che aspetta non ferma il resto, e la flotta chiesta per ripartire è quella che il cervello costruisce davvero
    const z = s({ metal: 18, crystal: 16, deut: 12, solar: 21, lab: 6, shipyard: 6, robot: 6, rocket: 20, lightLaser: 10, smallCargo: 5, largeCargo: 12, recycler: 4, probe: 8, smallDome: 1, largeDome: 1 }, { tech: { energy: 6, laser: 6, ion: 2, spy: 8, computer: 9, combustion: 7, impulse: 4, weapon: 3, shield: 3, armour: 4, astro: 4 }, pool: { prod: [9e6, 5e6, 2e6], res: [1e5, 1e5, 1e5] } }); z.p.main = true; z.need = E.fleetNeed(z, { army: true });
    assert(E.offers(z).sort((a, b) => a.pay - b.pay)[0].t.planets && !E.currentGoal(z).t.planets && Object.keys(E.currentGoal(z).t).length, 'la tappa ferma lascia il posto alle altre');
    { // la coda delle costruzioni e' il freno quando a terra c'e' materiale o arriva bottino: prima la Fabbrica dei robot; a mani vuote no
      const q = o => { const y = s({ metal: 14, crystal: 17, deut: 9, solar: 17, robot: 2, mStore: 6, cStore: 5, dStore: 3 }, { goal: 'guided', nPlanets: 3, tech: { energy: 4, computer: 8, astro: 4 }, ...o }); y.p.main = true; y.p.res = o.res; return E.quicker(y, { id: 'metal', n: 15 }); };
      assert(q({ res: [2e5, 1e5, 1e5] })?.id === 'robot' && q({ res: [0, 0, 0], loot: [2e5, 6e4, 3e4] })?.id === 'robot' && !q({ res: [0, 0, 0] }));
    }
    for (const n of [2, 3, 5, 9]) assert(Math.abs(E.fleetShare({ nPlanets: n }) - Math.min(1, (n - 1) / 6)) < 1e-9);
  }
  const m = o => { const z = s({ metal: 18, crystal: 16, deut: 12, solar: 21, lab: 5, rocket: 60, lightLaser: 40, smallCargo: 5, probe: 3 }, { tech: { energy: 3, combustion: 6, laser: 4, impulse: 3, armour: 4, spy: 5, computer: 6, astro: 4 }, ...o }); z.p.main = true; return E.plan(z, 40).some(x => ['astro', 'colonize'].includes(x.id)); };
  assert(!m({ hold: true }) && m({ hold: false }), 'nuovi pianeti solo quando gli altri sono a posto');
}
{ // spedizioni: velocità dell'economia per ogni classe dalla 13.1, e una nave che permette di trovare il Pathfinder
  const s = me({ largeCargo: 20 }), u = v => ({ speed: 10, topScore: 97e6, ver: v }), f = (cls, v) => E.expedition({ ...s, cls }, u(v)).find;
  assert.deepEqual([f('collector', '13.2.2-r1'), f('general', '13.1.0'), f('collector', '13.0.4'), f('none', '13.2'), f('explorer', '13.0')], [42e6, 42e6, 42e5, 42e5, 63e6]);
  assert.equal(E.expFleet(me({ largeCargo: 20, cruiser: 3, battleship: 2 }), 'largeCargo', 20, u('13.2')).cruiser, 1);
  { const s = { ...me({ largeCargo: 20, cruiser: 3, battleship: 2, lightFighter: 200, heavyFighter: 80 }), cls: 'collector' }, v = { ...u('13.2'), speed: 10 }, no = E.expFleet(s, 'largeCargo', 12, v), si = E.expFleet(s, 'largeCargo', 12, v, { lightFighter: 50, heavyFighter: 20 }); assert(si.heavyFighter === 20 && si.lightFighter === 50 && !no.lightFighter && E.expGain(s, si, v) > E.expGain(s, no, v), JSON.stringify([no, si, E.expGain(s, no, v), E.expGain(s, si, v)]));
    assert(!E.expFleet(s, 'largeCargo', 12, { ...v, speed: 1 }, { lightFighter: 50 }).lightFighter);
    const p = E.expFleet(me({ largeCargo: 20, cruiser: 3, battleship: 2, pathfinder: 1 }), 'largeCargo', 12, v); assert(p.pathfinder === 1 && p.battleship === 1 && !p.cruiser); }
}
{ // fuoco rapido come nelle schede del gioco; i bonus per tipo si sommano alle ricerche
  assert.deepEqual([E.RF.bomber.gauss, E.RF.bomber.plasmaCannon, E.RF.deathstar.probe, E.RF.deathstar.crawler, E.RF.reaper.battlecruiser], [5, 5, 250, 250, undefined]);
  const f = { cruiser: 100 }, d = { cruiser: 100 }, up = E.simulate({ units: f, b: { cruiser: [.5, .5, .5] } }, { units: d }, 20), tech = E.simulate({ units: f, w: 5, s: 5, a: 5 }, { units: d }, 20); assert(up.win > .9 && Math.abs((up.lostA.cruiser || 0) - (tech.lostA.cruiser || 0)) < 12, 'bonus');
}
{ // deuterio oltre il deposito: le ricerche che lo usano costano meno, le altre restano uguali; col deposito mezzo vuoto non cambia niente
  const s = d => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 4, need: { t: {}, why: [], loads: [] }, pool: { prod: [1e5, 5e4, 1e4], res: [1e5, 1e5, 2e5] }, tech: { energy: 4, laser: 5, ion: 2, combustion: 6, impulse: 5, spy: 8, computer: 9, astro: 6, weapon: 3, shield: 3, armour: 3 }, p: { main: true, temp: 67, res: [3e3, 7e4, d], l: { metal: 20, crystal: 18, deut: 9, solar: 18, robot: 6, shipyard: 6, lab: 6, mStore: 7, cStore: 5, dStore: 3, smallCargo: 60, largeCargo: 60, probe: 30, recycler: 20, rocket: 600, lightLaser: 400, heavyLaser: 50, smallDome: 1, largeDome: 1 } } }), pay = (d, id) => E.offers(s(d)).find(x => x.t[id])?.pay;
  assert(pay(171464, 'combustion') < pay(74000, 'combustion') * .5, 'deuterio fermo'); assert.equal(pay(171464, 'weapon'), pay(74000, 'weapon')); assert.equal(pay(74000, 'combustion'), pay(1000, 'combustion'));
}
{ // le cupole hanno una voce loro: prima restavano sempre in coda a lanciamissili e laser
  const s = (sh, dome, l = {}) => ({ speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 4, need: { t: {}, why: [], loads: [] }, pool: { prod: [1e5, 5e4, 1e4], res: [1e5, 1e5, 2e5] }, tech: { energy: 6, laser: 6, ion: 2, combustion: 7, impulse: 5, spy: 8, computer: 9, astro: 7, weapon: 6, shield: sh, armour: 6 }, p: { main: true, temp: 67, res: [2e4, 8e4, 2e4], l: { metal: 20, crystal: 18, deut: 9, solar: 18, robot: 6, shipyard: 6, lab: 6, mStore: 7, cStore: 5, dStore: 3, smallCargo: 60, largeCargo: 60, probe: 30, recycler: 20, rocket: 600, lightLaser: 400, heavyLaser: 50, smallDome: dome, ...l } } }), pay = (x, id) => E.offers(x).filter(o => Object.keys(o.t).join() === id).map(o => o.pay)[0];
  assert(pay(s(5, 0), 'smallDome') < 10, 'cupola piccola ' + pay(s(5, 0), 'smallDome')); assert.equal(pay(s(5, 1), 'smallDome'), undefined); assert.equal(pay(s(1, 0), 'smallDome'), undefined, 'serve la ricerca');
}
{ // le navi ferme su un altro pianeta contano: non si ricomprano
  const s = away => ({ away, speed: 10, rspeed: 20, cls: 'collector', goal: 'guided', nPlanets: 4, need: { t: { heavyFighter: 28, cruiser: 20 }, now: ['heavyFighter'], why: [['heavyFighter', 28, 'raid']], loads: [] }, pool: { prod: [1e5, 5e4, 1e4], res: [1e5, 1e5, 2e5] }, tech: { energy: 8, laser: 7, ion: 2, combustion: 8, impulse: 5, spy: 8, computer: 9, astro: 6, weapon: 7, shield: 8, armour: 8 }, p: { main: true, temp: 67, res: [1e5, 1e5, 8e4], l: { metal: 20, crystal: 18, deut: 16, solar: 18, robot: 8, shipyard: 6, lab: 6, mStore: 7, cStore: 5, dStore: 4, sat: 50, rocket: 500, lightLaser: 290 } } }), buys = x => E.offers(x).some(o => o.t.heavyFighter || o.t.cruiser);
  assert(buys(s(null)) && !buys(s({ heavyFighter: 52, cruiser: 48 })), 'flotta che dorme altrove'); assert.equal(E.missing(s({ cruiser: 15 }), { cruiser: 20 })[0].n, 5);
}
console.log('OK');
