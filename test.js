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
console.log('OK');
