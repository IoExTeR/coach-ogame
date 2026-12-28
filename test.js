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
      assert(st.cost.every((c, i) => c <= cap[i]), 'deposito ' + st.id);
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
const T0 = 1e12, rep = o => ({ at: '1:73:8', res: [200000, 100000, 50000], pct: 50, fleet: {}, def: {}, tech: {}, activity: -1, time: T0, ...o });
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
console.log('OK');
