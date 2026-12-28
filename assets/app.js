const $ = q => document.querySelector(q), H = 3600e3;
const esc = x => String(x).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = x => Math.floor(x).toLocaleString('it-IT');
const dur = h => { const m = Math.max(1, Math.round(h * 60)); return m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} g ${Math.floor(m % 1440 / 60)} h`; };
const when = t => new Date(t).toLocaleString('it-IT', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const label = st => st.id === 'colonize' ? `Fonda il pianeta ${st.n}` : I[st.id].q === 's' ? `${num(st.n)} × ${I[st.id].n}` : `${I[st.id].n} livello ${st.n}`;
const costText = c => ['metallo', 'cristallo', 'deuterio'].map((n, i) => c[i] ? `${num(c[i])} ${n}` : '').filter(Boolean).join(', ');
const newPlanet = (name, temp) => ({ name, temp, l: {}, res: [500, 500, 0], at: Date.now() });

const native = window.Coach; // ponte Android, assente nel browser
const lite = !!native?.lite && native.lite(); // APK leggero: senza accessibilità e lettura notifiche
let st = null, tab = 'plan', pi = 0;
try { st = JSON.parse(native ? native.load() : localStorage.coach || 'null'); } catch (e) { st = null; }

// il pianeta madre ha l'id più basso, l'ordine dell'elenco dipende dalle preferenze del giocatore
const home = () => st.auto ? st.planets.reduce((m, p, i) => +p.pid < +st.planets[m].pid ? i : m, 0) : 0;
const sim = (i, extra) => ({ speed: st.speed, rspeed: st.rspeed, cls: st.cls, goal: st.goal, nPlanets: st.planets.length, tech: st.tech, p: { ...st.planets[i], main: i === home() }, ...extra });
function accrue(i) { // aggiorna le risorse stimate con la produzione
  const p = st.planets[i], now = Date.now(), h = Math.max(0, now - p.at) / H, pr = production(sim(i)), cap = STORES.map(x => capacity(p.l[x]));
  p.res = p.res.map((x, k) => Math.max(0, x >= cap[k] ? x : Math.min(cap[k], x + pr[k] * h))); p.at = now;
}
function finish(j) { accrue(j.pi); const o = I[j.id].q === 'r' ? st.tech : st.planets[j.pi].l; o[j.id] = I[j.id].q === 's' ? (o[j.id] || 0) + j.n : Math.max(o[j.id] || 0, j.n); st.jobs = st.jobs.filter(x => x !== j); }
function tick() { let c = 0; for (const j of [...st.jobs].sort((a, b) => a.end - b.end)) if (j.end <= Date.now()) { finish(j); c++; } st.planets.forEach((_, i) => accrue(i)); return c; }
function planFor(i, count) {
  let s = sim(i); const free = { b: 0, r: 0, s: 0 }, done = {};
  for (const j of [...st.jobs].sort((a, b) => a.end - b.end)) {
    if (j.q !== 'r' && j.pi !== i) continue;
    const h = Math.max(0, j.end - Date.now()) / H; free[j.q] = Math.max(free[j.q], h); done[j.id] = h; s = apply(s, j);
  }
  return plan({ ...s, free, done }, count);
}
function save() {
  if (!native) { localStorage.coach = JSON.stringify(st); return; }
  native.save(JSON.stringify(st));
  const now = Date.now(), a = st.jobs.map(j => { const n = planFor(j.pi, 1)[0]; return { at: j.end, title: `${label(j)}: finito`, text: `${st.planets[j.pi].name}. Prossima mossa: ${label(n)}.` }; });
  st.planets.forEach((p, i) => { if (st.auto && !p.seen?.metal) return; const n = planFor(i, 1)[0], at = now + n.start * H; if (n.start > 1 / 60 && Number.isFinite(at) && !st.jobs.some(j => j.pi === i && Math.abs(j.end - at) < 60000)) a.push({ at: now + n.start * H, title: `Puoi avviare: ${label(n)}`, text: `${p.name}. ${n.why}.` }); });
  if (st.sleep) { const d = new Date(), [h, m] = st.sleep.split(':'); d.setHours(h, m, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); a.push({ at: +d, daily: true, title: 'Metti al sicuro la flotta', text: 'Spendi le risorse e manda via la flotta con il resto prima di dormire.' }); }
  if (st.daily) { const d = new Date(), [h, m] = st.daily.split(':'); d.setHours(h, m, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); a.push({ at: +d, daily: true, title: 'Cose gratis di oggi', text: 'Direttive, spedizioni, premi e inattivi: apri la scheda Gratis.' }); }
  native.alarms(JSON.stringify(a));
}
const commit = () => { save(); draw(); bar(); };

// ---- dati letti dal gioco ----
const NEED = [['metal', 'Risorse'], ['robot', 'Strutture'], ['energy', 'Ricerca'], ['smallCargo', 'Cantiere'], ['rocket', 'Difesa']];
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
    else { (p.seen ||= {})[id] = 1; p.l[id] = q === 's' && !I[id].d && id !== 'sat' ? Math.max(p.l[id] || 0, v) : v; }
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
  if (!st.auto || st.uni !== d.uni) st = { ...st, auto: true, uni: d.uni, uniName: d.uniName, tech: {}, seenTech: false, jobs: [], planets: [], server: null };
  if (d.server) st.server = d.server;
  st.speed = d.server?.speed || d.speed || st.speed;
  st.rspeed = st.speed * (d.server?.researchDurationDivisor || 1);
  if (d.cls) st.cls = d.cls;
  st.directives = d.directives || 0;
  const old = st.planets, owner = st.jobs.map(j => old[j.pi]?.pid);
  st.planets = d.planets.map(x => { const p = old.find(o => o.pid === x.pid) || { ...newPlanet(x.name, 40), pid: x.pid, res: [0, 0, 0] }; return Object.assign(p, { name: x.name, coord: x.at, temp: x.temp ?? p.temp }); });
  if (old.length && st.planets.length > old.length) for (const p of st.planets) if (p.l.colony) { p.l.colony--; break; }
  st.jobs = st.jobs.map((j, i) => ({ ...j, pi: st.planets.findIndex(p => p.pid === owner[i]) })).filter(j => j.pi >= 0);
  tick();
  const i = st.planets.findIndex(p => p.pid === d.pid), p = st.planets[i];
  for (const [id, v] of Object.entries(d.levels)) {
    if (!I[id] || !(v >= 0) || (d.moon && I[id].q !== 'r')) continue;
    if (I[id].q === 'r') { st.tech[id] = v; st.seenTech = true; continue; }
    (p.seen ||= {})[id] = 1;
    // le navi in volo non compaiono in Cantiere: il numero letto può solo aumentare quello noto
    p.l[id] = I[id].q === 's' && !I[id].d && id !== 'sat' ? Math.max(p.l[id] || 0, v) : v;
  }
  if (d.lf && i >= 0) p.lf = d.lf;
  if (i >= 0 && !d.moon) {
    if (d.res.every(x => x !== null)) { p.res = d.res; p.at = now; }
    if (d.prod && p.seen?.metal) {
      const f = production({ ...sim(i), p: { ...p, k: null } });
      p.k = f.map((x, n) => x > 0 && d.prod[n] > 0 ? Math.min(5, Math.max(0.2, d.prod[n] / x)) : 1);
    }
  }
  for (const [q, j] of Object.entries(d.queues)) {
    if (i < 0 || (d.moon && q === 'b')) continue;
    st.jobs = st.jobs.filter(x => x.q !== q || (q === 'b' && x.pi !== i));
    if (j && j.left > 0) st.jobs.push({ k: q + i, id: j.id, n: j.n, q, pi: i, cost: [0, 0, 0], end: Math.round((now + j.left * 1000) / 5000) * 5000 });
  }
  if (i >= 0 && i !== pi) pi = i;
  if (pi >= st.planets.length) pi = 0;
  const sig = JSON.stringify([d.levels, d.queues.b?.id, d.queues.b?.n, d.queues.r?.id, d.queues.r?.n, d.pid, d.planets, d.server, d.cls, d.lf, d.directives]);
  const changed = sig !== lastSig;
  if (changed || now - lastSave > 60000) { lastSig = sig; lastSave = now; save(); }
  if (changed && tab !== 'levels' && tab !== 'fleet' && !$('#dlg').open) draw();
  bar();
}
function bar() { // striscia sempre visibile sotto il gioco
  if (!native) return;
  if (!st.auto && !st.screen) { native.bar('Entra nel tuo universo', 'Appena apri OGame leggo i tuoi dati da solo', ''); return; }
  const miss = unread(pi), p = st.planets[pi];
  if (miss.includes('Risorse') || miss.includes('Strutture') || miss.includes('Ricerca')) { native.bar(`Apri una volta: ${miss.join(', ')}`, `Così leggo i livelli di ${p.name}`, ''); return; }
  const n = planFor(pi, 1)[0], ready = n.start < 1 / 60;
  if (!ready && st.directives) { native.bar(`Ritira ${st.directives} ${st.directives > 1 ? 'premi' : 'premio'} nelle Direttive`, `Poi: ${label(n)}, tra ${dur(n.start)}`, label(n)); return; }
  native.bar(label(n), n.id === 'colonize' ? 'Tocca per sapere dove' : `${ready ? 'Fallo ora' : `Tra ${dur(n.start)}`}, pagina ${PAGE(n.id)}. ${n.why}`, `${label(n)}${ready ? ', puoi farlo adesso' : `, dalle ${when(Date.now() + n.start * H)}`}`);
}

const planetPick = () => st.planets.length < 2 ? '' : `<label>Pianeta<select data-ch="planet">${st.planets.map((p, i) => `<option value="${i}" ${i === pi ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`;
const today = () => st.free?.day === new Date().toDateString() ? st.free.ids : [];
let steps = [];
function alertCard() {
  let e = null; try { e = JSON.parse(native?.event() || 'null'); } catch (x) { return ''; }
  if (!e || Date.now() - e.at > 6 * H) return '';
  return `<section class="card" style="border:2px solid ${e.attack ? '#ff7b7b' : 'var(--line)'}"><b>${esc(e.title)}</b><p>${esc(e.text)}</p><p class="mut">Notifica di OGame, ${when(e.at)}</p>${e.attack ? '<ul><li>Guarda in Eventi da dove arriva e a che ora.</li><li>Fai partire flotta e risorse prima dell\'impatto: Schieramento verso un altro tuo pianeta, o un trasporto lungo.</li><li>Spendi quello che resta in costruzioni o difese.</li><li>Se a terra resta poco, lascialo arrivare: non perdi quasi nulla.</li></ul>' : ''}</section>`;
}
const V = {
  plan() {
    steps = planFor(pi, 12); const g = currentGoal(sim(pi)), n = steps[0], p = st.planets[pi], pr = production(sim(pi)), e = energy(sim(pi));
    const jobs = st.jobs.filter(j => j.pi === pi || j.q === 'r'), seen = {};
    const btn = (x, i) => { if (st.auto) return ''; const q = x.id === 'colonize' ? 'c' : I[x.id].q, first = !seen[q]; seen[q] = 1; return first ? `<button data-do="${q === 'c' ? 'colonize' : 'start'}" data-i="${i}" ${i ? '' : 'class="p"'}>${q === 'c' ? 'Fondato' : 'Avviato'}</button>` : ''; };
    return `<h1>${esc(g.n)}</h1><p class="mut">${g.k !== undefined ? `Fase ${g.k + 1} di ${PHASES.length}. ` : ''}${esc(g.why)}</p>${planetPick()}
    <section class="card next"><span class="mut">Prossima mossa</span><b class="t">${label(n)}</b><p>${n.id === 'colonize' ? colonyTip(n.n, st.planets[home()].coord) : `${esc(n.why)}. Pagina ${PAGE(n.id)}.`}</p>
    <p class="mut">${costText(n.cost)}${n.dur ? `<br>Durata stimata: ${dur(n.dur)}` : ''}</p><p>${n.start < 1 / 60 ? '<span class="ok">Puoi farlo adesso.</span>' : `Tra ${dur(n.start)} (${when(Date.now() + n.start * H)})`}</p>
    <div class="btns">${btn(n, 0)}<button data-do="ogame" ${st.auto ? 'class="p"' : ''}>Vai al gioco</button></div></section>
    ${st.auto && unread(pi).length ? `<p class="card">Apri una volta nel gioco: <b>${unread(pi).join(', ')}</b>. Leggo i livelli da lì.</p>` : ''}
    ${alertCard()}
    ${jobs.length ? `<h2>In corso</h2><section class="card">${jobs.map(j => `<div class="row"><div>${label(j)}<div class="mut">Finisce ${when(j.end)}</div></div>${st.auto ? '' : `<button data-do="cancel" data-k="${j.k}">Annulla</button>`}</div>`).join('')}</section>` : ''}
    <h2>Risorse stimate</h2><section class="card"><div class="three">${['Metallo', 'Cristallo', 'Deuterio'].map((x, i) => `<div><span class="mut">${x}</span><br>${num(p.res[i])}<br><span class="mut">${num(pr[i])}/h</span></div>`).join('')}</div>
    <p class="mut">Energia: ${num(e.made - e.used)}</p>${st.auto ? `<p class="mut">Lette dal gioco ${when(p.at)}</p>` : '<button data-do="res">Correggi risorse</button>'}</section>
    <h2>Poi</h2><section class="card">${steps.slice(1).map((x, i) => `<div class="row"><div>${label(x)}<div class="mut">${esc(x.why)}<br>${when(Date.now() + x.start * H)}</div></div>${btn(x, i + 1)}</div>`).join('')}</section>`;
  },
  levels() {
    const grp = (t, f, open) => `<details class="card" ${open ? 'open' : ''}><summary>${t}</summary>${Object.keys(I).filter(k => f(I[k])).map(k => `<label class="row" style="margin:0"><div>${I[k].n}</div><input inputmode="numeric" data-ch="lvl" data-id="${k}" value="${lvl(sim(pi), k)}"></label>`).join('')}</details>`;
    return `<h1>Livelli attuali</h1><p class="mut">${st.auto ? 'Letti dal gioco quando apri le sue pagine. Correggi qui solo le navi, se ne hai perse.' : 'Copia qui i valori che vedi in OGame. Si salvano da soli.'}</p>${planetPick()}
    ${grp('Edifici', x => x.q === 'b', 1)}${grp('Ricerche (tutti i pianeti)', x => x.q === 'r')}${grp('Navi', x => x.q === 's' && !x.d)}${grp('Difese', x => x.d)}`;
  },
  fleet() {
    const d = defence(sim(pi));
    return `<h1>Flotta e difesa</h1>${planetPick()}
    <h2>Difesa consigliata</h2><section class="card"><p class="mut">Stima: basta a rendere poco conveniente rubarti una notte di produzione. Non ferma un giocatore molto più forte.</p>${d.list.length ? d.list.map(x => `<div class="row"><div>${I[x.id].n}</div><div class="${x.have >= x.n ? 'ok' : ''}">${num(x.have)} su ${num(x.n)}</div></div>`).join('') : '<p>Ti serve prima il Cantiere spaziale.</p>'}</section>
    <h2>Quanti cargo mandare</h2><section class="card"><div class="three">${['Metallo', 'Cristallo', 'Deuterio'].map((x, i) => `<label>${x}<input inputmode="numeric" id="c${i}"></label>`).join('')}</div>
    <label>Bottino<select id="pct"><option value=".5">50% (normale)</option><option value=".75">75% (Esploratore su inattivi)</option></select></label><button class="p" data-do="cargo">Calcola</button><p id="cout" aria-live="polite"></p></section>
    <h2>Guida</h2>
    <details class="card" open><summary>Come evitare di essere attaccato</summary><ul><li>Prima di staccare spendi tutto: risorse a zero, nessun motivo per attaccarti.</li><li>Manda via la flotta con le risorse rimaste (fleetsave), con rientro quando sarai online. Tra due tuoi pianeti usa Schieramento, che puoi richiamare.</li><li>Una flotta ferma di notte è il bersaglio più ricercato: i suoi detriti valgono più delle risorse.</li><li>I satelliti solari si perdono negli attacchi: non affidare tutta l'energia a loro.</li></ul></details>
    <details class="card"><summary>Come fare raid senza perdite</summary><ul><li>Inizia dagli inattivi, segnati con (i) e (I): non reagiscono.</li><li>Spia sempre prima. Se il rapporto non mostra flotta e difese, manda più sonde.</li><li>Attacca con soli cargo se difese e flotta sono a zero. Altrimenti prova lo scontro in un simulatore.</li><li>Colpisci bersagli vicini: meno deuterio e meno tempo in volo.</li><li>Non più di 6 attacchi in 24 ore allo stesso pianeta: controlla la regola del tuo universo.</li></ul></details>
    <details class="card"><summary>Quale nave serve e quando</summary><ul>${[['smallCargo', 'le prime: raccolta dagli inattivi e trasporti.'], ['probe', 'sempre, per spiare prima di ogni attacco.'], ['largeCargo', 'raid più grandi, spedizioni e fleetsave.'], ['recycler', 'raccoglie i detriti e serve anche per il fleetsave.'], ['lightFighter', 'economico, assorbe i colpi al posto delle navi costose.'], ['cruiser', 'forte contro caccia leggeri e lanciamissili.'], ['battleship', 'la base della flotta media.'], ['battlecruiser', 'veloce, forte contro altre flotte.'], ['bomber', 'contro difese pesanti.'], ['destroyer', 'a livelli alti, contro incrociatori da battaglia.']].map(([k, t]) => `<li><b>${I[k].n}</b>: ${t}<br><span class="mut">Richiede ${Object.entries(I[k].p).map(([a, b]) => `${I[a].n} ${b}`).join(', ')}</span></li>`).join('')}</ul></details>`;
  },
  free() {
    const s = sim(pi), t = today(), lf = st.planets.map((p, i) => [p, lifeform(p.lf)]).filter(x => x[0].lf), ex = expeditions(s);
    const extra = { dir: st.directives ? `<span class="ok">${st.directives} da ritirare adesso.</span>` : '', exp: ex ? `Puoi averne ${ex} insieme.` : 'Serve Astrofisica 1.' };
    return `<h1>Gratis oggi</h1><p class="mut">Tutto senza pagare. L'elenco riparte ogni giorno.</p>
    <section class="card">${DAILY.map(x => `<label class="row" style="margin:0;color:inherit;font-size:16px"><div>${x.n}<div class="mut">${extra[x.id] || ''} ${x.d}</div></div><input type="checkbox" style="width:28px;flex:none" data-ch="free" data-id="${x.id}" ${t.includes(x.id) ? 'checked' : ''}></label>`).join('')}</section>
    <h2>Forme di vita</h2><section class="card">${lf.length ? lf.map(([p, x]) => `<div class="row"><div>${esc(p.name)}<div class="mut">${x ? `Migliora ${esc(x.n)} al livello ${x.v + 1}` : 'Niente di disponibile ora: aspetta risorse o fine lavori.'}</div></div></div>`).join('') : '<p>Apri una volta la pagina Forme di vita nel gioco: leggo cosa puoi costruire.</p>'}<p class="mut">Fai crescere insieme alloggi e cibo, poi il centro di ricerca. Hanno una coda separata, quindi non rallentano le miniere.</p></section>
    <h2>Da fare una volta</h2><section class="card"><ul>${st.auto && st.cls === 'none' ? '<li><b>Scegli la classe</b>: per puntare sulle miniere prendi Collezionista. Controlla il costo prima di confermare.</li>' : ''}<li>Entra in un\'alleanza attiva: protezione, consigli e scambi.</li><li>In Impostazioni risorse tieni le miniere al 100% finché l\'energia basta.</li><li>La Materia Oscura trovata non sprecarla per dimezzare i tempi: tienila per scelte che durano.</li></ul></section>`;
  },
  setup() {
    const sel = (k, o) => `<select data-ch="set" data-k="${k}">${o.map(([v, t]) => `<option value="${v}" ${String(st[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const sp = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(x => [x, `x${x}`]), mode = typeof st.goal === 'string' ? st.goal : 'item';
    return `<h1>Obiettivo e universo</h1><section class="card"><label>Obiettivo<select data-ch="goal">${[['guided', 'Percorso guidato (consigliato)'], ['eco', 'Solo economia'], ['item', 'Lo scelgo io']].map(([v, t]) => `<option value="${v}" ${mode === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    ${mode === 'item' ? `<label>Voglio ottenere<select data-ch="gid"><option value="planets">Pianeti</option>${Object.keys(I).map(k => `<option value="${k}" ${st.goal.id === k ? 'selected' : ''}>${I[k].n}</option>`).join('')}</select></label><label>Livello o quantità<input inputmode="numeric" data-ch="gn" value="${st.goal.n}"></label>` : ''}</section>
    ${st.auto ? `<h2>Universo ${esc(st.uniName || '')}</h2><section class="card"><p class="mut">Economia x${st.speed}, ricerca x${st.rspeed}</p>${st.server ? `<ul>${universeTips(st.server).map(x => `<li>${x}</li>`).join('')}</ul>` : ''}</section>` : ''}
    ${native?.canSee && !lite ? `<h2>Se giochi nell'app ufficiale o nel browser</h2><section class="card"><p>${native.canSee() ? '<span class="ok">Attivo.</span> Sopra OGame vedi il riquadro del coach. Trascinalo per spostarlo.' : 'Il coach può riconoscere OGame nell\'app ufficiale, in Chrome, Firefox e Samsung Internet, e mostrarti la mossa sopra il gioco. Legge soltanto, non tocca.'}</p><p class="mut">Sperimentale. La lettura completa e sicura è quella dentro Coach OGame.</p>${native.canSee() ? '' : '<div class="btns"><button class="p" data-do="see">Attiva</button></div>'}</section>` : ''}
    ${lite ? '<section class="card"><button data-do="diag">Invia diagnostica</button></section>' : native ? `<h2>Notifiche di OGame</h2><section class="card"><p>${native.canListen() ? '<span class="ok">Attive.</span> Se OGame segnala un attacco ti dico cosa fare.' : 'Il coach può leggere le notifiche della sola app ufficiale OGame, per dirti cosa fare se ti attaccano.'}</p><div class="btns">${native.canListen() ? '' : '<button class="p" data-do="listen">Attiva</button>'}<button data-do="diag">Invia diagnostica</button></div></section>` : ''}
    <section class="card"><div ${st.auto ? 'hidden' : ''}><label>Velocità economia${sel('speed', sp)}</label><label>Velocità ricerca${sel('rspeed', [...sp, [12, 'x12'], [14, 'x14'], [16, 'x16'], [18, 'x18'], [20, 'x20']])}</label><label>Classe${sel('cls', [['none', 'Nessuna'], ['collector', 'Collezionista'], ['general', 'Generale'], ['explorer', 'Esploratore']])}</label></div>
    <label>Promemoria flotta ogni sera<input type="time" data-ch="set" data-k="sleep" value="${st.sleep}"></label><label>Promemoria cose gratis<input type="time" data-ch="set" data-k="daily" value="${st.daily ?? ''}"></label></section>
    <h2>Pianeti</h2><section class="card">${st.planets.map((p, i) => `<div class="row"><div>${esc(p.name)}<div class="mut">${esc(p.coord || '')} Massima ${p.temp} °C${i === home() ? ', principale' : ''}</div></div>${st.auto ? '' : `<button data-do="editp" data-i="${i}">Modifica</button>`}</div>`).join('')}${st.auto ? '' : '<button data-do="addp">Aggiungi pianeta</button>'}</section>
    ${native?.update ? '<button data-do="update">Cerca aggiornamenti</button>' : ''}<p class="mut">Versione ${VERSION}. App non ufficiale. Legge le pagine di OGame che apri tu, non preme nulla e non invia dati ad altri. Le forme di vita non sono comprese nel piano.</p>`;
  },
};
function draw() {
  $('#app').innerHTML = V[tab]();
  $('#nav').innerHTML = [['plan', 'Piano'], ['levels', 'Livelli'], ['fleet', 'Flotta'], ['free', 'Gratis'], ['setup', 'Obiettivo']].map(([k, t]) => `<button data-do="tab" data-t="${k}" ${k === tab ? 'aria-current="page"' : ''}>${t}</button>`).join('');
}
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
  tab(d) { tab = d.t; draw(); scrollTo(0, 0); },
  update() { native.update(); },
  see() { native.askSee(); },
  listen() { native.askListen(); },
  diag() { native.share(JSON.stringify({ ...st, planets: st.planets.map(p => ({ ...p, name: '', coord: '' })) })); },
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
  colonize() { planetForm(); }, addp() { planetForm(); }, editp(d) { planetForm(+d.i); },
};
const CH = {
  free(e) { const t = today().filter(x => x !== e.dataset.id); if (e.checked) t.push(e.dataset.id); st.free = { day: new Date().toDateString(), ids: t }; save(); },
  planet(e) { pi = +e.value; draw(); },
  lvl(e) { const k = e.dataset.id, v = Math.min(int(e.value), I[k].q === 's' ? 1e9 : 60); accrue(pi); (I[k].q === 'r' ? st.tech : st.planets[pi].l)[k] = v; e.value = v; save(); },
  set(e) { const k = e.dataset.k; st.planets.forEach((_, i) => accrue(i)); st[k] = /speed/.test(k) ? +e.value : e.value; save(); },
  goal(e) { st.goal = e.value === 'item' ? { id: 'cruiser', n: 10 } : e.value; commit(); },
  gid(e) { st.goal = { id: e.value, n: e.value !== 'planets' && I[e.value].q === 's' && !I[e.value].max ? 10 : 1 }; if (e.value === 'planets') st.goal.n = st.planets.length + 1; commit(); },
  gn(e) { const k = st.goal.id, max = k === 'planets' ? 15 : I[k].max || (I[k].q === 's' ? 1e6 : 40); st.goal.n = Math.min(max, Math.max(1, int(e.value))); commit(); },
};
addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](b.dataset); });
addEventListener('change', e => { const f = CH[e.target.dataset.ch]; if (f) f(e.target); });
const refresh = () => { if (st && !$('#dlg').open && !document.hidden) { if (tick()) save(); if (tab === 'plan') draw(); } };
setInterval(refresh, 30000); document.addEventListener('visibilitychange', refresh);

if (!st) { st = { speed: 1, rspeed: 1, cls: 'none', goal: 'guided', sleep: '23:00', daily: '18:07', tech: {}, planets: [newPlanet('Pianeta madre', 40)], jobs: [] }; tab = 'setup'; }
st.daily ??= '18:07';
tick(); save(); draw();
bar();
if (!native && tab === 'setup') ask('Benvenuto', '<p>Imposta l\'universo, copia i livelli, poi segui il Piano.</p>', 'Inizia', () => {});
