// Eseguito nella pagina di OGame: SOLO lettura, nessun clic e nessuna modifica alla pagina.
(() => {
  const meta = k => document.querySelector(`meta[name="ogame-${k}"]`)?.content;
  if (!meta('planet-id')) return null;
  const IDS = { 1: 'metal', 2: 'crystal', 3: 'deut', 4: 'solar', 12: 'fusion', 14: 'robot', 15: 'nanite', 21: 'shipyard', 22: 'mStore', 23: 'cStore', 24: 'dStore', 31: 'lab',
    106: 'spy', 108: 'computer', 109: 'weapon', 110: 'shield', 111: 'armour', 113: 'energy', 114: 'hyper', 115: 'combustion', 117: 'impulse', 118: 'hyperDrive', 120: 'laser', 121: 'ion', 122: 'plasma', 124: 'astro',
    202: 'smallCargo', 203: 'largeCargo', 204: 'lightFighter', 205: 'heavyFighter', 206: 'cruiser', 207: 'battleship', 208: 'colony', 209: 'recycler', 210: 'probe', 211: 'bomber', 212: 'sat', 213: 'destroyer', 215: 'battlecruiser',
    401: 'rocket', 402: 'lightLaser', 403: 'heavyLaser', 404: 'gauss', 405: 'ionCannon', 406: 'plasmaCannon', 407: 'smallDome', 408: 'largeDome' };
  const raw = id => { const e = document.getElementById(id); return e && e.dataset.raw !== undefined ? Number(e.dataset.raw) : null; };
  const out = { v: meta('version'), uni: meta('universe'), uniName: meta('universe-name'), speed: Number(meta('universe-speed')), pid: meta('planet-id'), moon: meta('planet-type') === 'moon',
    res: ['metal', 'crystal', 'deuterium'].map(x => raw('resources_' + x)), energy: raw('resources_energy'), levels: {}, queues: {}, planets: [] };
  const scripts = [...document.scripts].filter(s => !s.src).map(s => s.textContent);

  // produzione reale al secondo, com'era al caricamento della pagina
  const rr = scripts.find(t => t.includes('reloadResources({')) || '';
  const prod = ['metal', 'crystal', 'deuterium'].map(k => rr.match(new RegExp(`"${k}":\\{"amount":[^}]*?"production":(-?[\\d.eE-]+)`))?.[1]);
  if (prod.every(x => x !== undefined)) out.prod = prod.map(x => Number(x) * 3600);

  for (const li of document.querySelectorAll('li.technology[data-technology]')) {
    const id = IDS[li.dataset.technology], v = li.querySelector('.level[data-value], .amount[data-value]');
    if (id && v) out.levels[id] = Number(v.dataset.value);
  }

  const lf = [...document.querySelectorAll('li.technology[data-technology]')].filter(li => /^1[1-4]1\d\d$/.test(li.dataset.technology));
  if (lf.length) out.lf = lf.map(li => ({ t: Number(li.dataset.technology), n: li.getAttribute('aria-label') || '', v: Number(li.querySelector('.level[data-value]')?.dataset.value || 0), on: li.dataset.status === 'on' }));
  const dir = document.querySelector('.ipiHintCollect');
  out.directives = dir ? parseInt(dir.textContent, 10) || 0 : 0;

  const cc = document.querySelector('#characterclass .characterclass');
  if (cc) out.cls = cc.classList.contains('miner') ? 'collector' : cc.classList.contains('warrior') ? 'general' : cc.classList.contains('explorer') ? 'explorer' : 'none';

  for (const d of document.querySelectorAll('#planetList .smallplanet')) {
    const a = d.querySelector('a.planetlink') || d.querySelector('a'), txt = a ? [...a.attributes].map(x => x.value).join(' ') : '';
    const t = txt.match(/(-?\d+)\s*°\s*C[^\d°-]*(-?\d+)\s*°\s*C/);
    out.planets.push({ pid: d.id.replace('planet-', ''), name: d.querySelector('.planet-name')?.textContent.trim() || 'Pianeta', at: d.querySelector('.planet-koords')?.textContent.replace(/[^\d:]/g, '') || '', temp: t ? Number(t[2]) : null });
  }

  const sNow = (Date.now() + (window.timeDiff || 0) + (window.timeZoneDiffSeconds || 0) * 1000) / 1000;
  for (const [q, name] of [['b', 'building'], ['r', 'research']]) {
    const box = document.getElementById(`productionbox${name}component`);
    if (!box) continue; // questa pagina non mostra la coda: non so nulla
    const end = box.innerHTML.match(new RegExp(`var restTime${name} = (\\d+) -`)), id = box.innerHTML.match(new RegExp(`cancel${name}\\((\\d+),`));
    const n = box.querySelector('.level')?.textContent.match(/\d+/);
    out.queues[q] = end && id && n && IDS[id[1]] ? { id: IDS[id[1]], n: Number(n[0]), left: Number(end[1]) - sNow } : null;
  }

  // dati pubblici ufficiali dell'universo, una volta per sessione
  try {
    const c = sessionStorage.getItem('coachServer');
    if (c) out.server = JSON.parse(c);
    else if (!window.coachAsked && /^s\d+-[a-z]+\.ogame\.gameforge\.com$/.test(location.host)) {
      window.coachAsked = true;
      fetch('/api/serverData.xml').then(r => r.text()).then(t => {
        const x = new DOMParser().parseFromString(t, 'text/xml'), o = {};
        for (const k of ['speed', 'researchDurationDivisor', 'speedFleetWar', 'speedFleetPeaceful', 'galaxies', 'systems', 'debrisFactor', 'debrisFactorDef', 'defToTF', 'globalDeuteriumSaveFactor', 'bashlimit', 'topScore']) { const e = x.querySelector(k); if (e) o[k] = Number(e.textContent); }
        if (o.speed) sessionStorage.setItem('coachServer', JSON.stringify(o));
      }).catch(() => {});
    }
  } catch (e) { /* memoria di sessione non disponibile: si usano i dati della pagina */ }
  return JSON.stringify(out);
})()
