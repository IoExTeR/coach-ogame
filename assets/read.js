// Eseguito nella pagina di OGame: legge i dati e adatta l'aspetto allo schermo del telefono. Nessun clic, nessun comando al gioco.
(() => {
  phone(); ads();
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

  // Le pubblicità sono colonne strette e alte, caricate anche in ritardo: le riconosco dalla forma, ovunque siano.
  function ads() {
    if (!document.getElementById('coachCss')?.textContent) return;
    const keep = '#planetList, #links, #resources, #inhalt, .technology, table, form', root = ['right', 'left', 'middle', 'pageContent', 'top'];
    for (const x of document.querySelectorAll('#pageContent *')) {
      const w = x.offsetWidth, h = x.offsetHeight;
      if (h < 380 || w < 90 || w > 320 || x.matches(keep) || x.querySelector(keep) || x.closest('#inhalt, #planetList, #links, .ui-dialog')) continue;
      let e = x; // nascondo anche i contenitori che servono solo alla pubblicità, altrimenti resta il vuoto
      while (e.parentElement && !root.includes(e.parentElement.id) && e.parentElement.children.length === 1) e = e.parentElement;
      e.classList.add('coachAd');
    }
  }

  // ---- vista telefono: una colonna larga quanto il contenuto (670), menu e pianeti in strisce da scorrere col dito ----
  function phone() {
    if (!document.head || !document.body || document.getElementById('coachCss') || !document.getElementById('pageContent') || !document.getElementById('middle')) return;
    let off = false; try { off = localStorage.getItem('coachDesktop') === '1'; } catch (e) { /* senza memoria: vista telefono */ }
    const css = document.createElement('style'); css.id = 'coachCss';
    if (!off) {
      let vp = document.querySelector('meta[name=viewport]');
      if (!vp) { vp = document.createElement('meta'); vp.name = 'viewport'; document.head.append(vp); }
      vp.content = 'width=670';
      css.textContent = `
html, body { min-width: 0 !important; width: 670px !important; overflow-x: hidden !important; }
#mmonetbar, #mmoNetbarSubmenu, #pagefoldtarget, #siteHeader, [id*='banner' i], [class*='skyscraper' i], .coachAd, #advicebarcomponent, #officers { display: none !important; }
#ingamepage { padding: 0 !important; background-position: top center !important; }
#pageContent { position: relative !important; width: 670px !important; height: auto !important; margin: 0 !important; left: 0 !important; top: 0 !important; display: flex !important; flex-direction: column; }
#top { display: contents !important; }
#left, #right, #middle { float: none !important; position: static !important; width: 670px !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
#pageReloader { order: 0; } #left { order: 1; } #right { order: 2; } #middle { order: 3; }
#resourcesbarcomponent, #newmessagesindicatorcomponent, #notificationbarcomponent { order: 0; background: #0d1014 !important; } #headerbarcomponent { order: 5; } #commandercomponent { order: 4; } #commandercomponent, #notificationbarcomponent, #resourcesbarcomponent, #headerbarcomponent, #newmessagesindicatorcomponent { position: static !important; width: 670px !important; height: auto !important; margin: 0 !important; }
#bar { position: static !important; width: 670px !important; height: auto !important; background: none !important; }
#bar ul { position: static !important; float: none !important; width: auto !important; display: flex !important; flex-wrap: wrap; gap: 4px 18px; padding: 8px 12px !important; margin: 0 !important; }
#bar li, #bar a, #bar span { position: static !important; float: none !important; font-size: 20px !important; line-height: 34px !important; }
#resources { position: static !important; width: 670px !important; height: auto !important; display: flex !important; justify-content: space-between; padding: 8px 10px !important; box-sizing: border-box; background: none !important; }
#resources .resource_tile { float: none !important; position: static !important; width: auto !important; flex: 1 1 0; text-align: center; }
#resources .resource_tile > div { float: none !important; width: auto !important; margin: 0 auto !important; }
#resources .resourceIcon { float: none !important; margin: 0 auto !important; }
#resources .value, #resources .value span { font-size: 17px !important; line-height: 26px !important; }
#commandercomponent { display: flex !important; gap: 10px; }
#commandercomponent > div { position: static !important; float: none !important; }
#message-wrapper { position: relative !important; left: 0 !important; top: 0 !important; margin: 0 !important; }
#ipimenucomponent, #toolbarcomponent { width: 670px !important; margin: 0 !important; }
#ipiMenuWrapper { position: static !important; width: 670px !important; margin: 0 !important; height: auto !important; background: #14202e !important; text-align: center; }
#ipiMenuWrapper .ipiMenuHead { font-size: 22px !important; line-height: 52px !important; height: auto !important; }
#links { position: static !important; float: none !important; width: 670px !important; margin: 0 !important; }
#links ul { display: flex !important; overflow-x: auto; width: 670px !important; gap: 8px; padding: 8px !important; margin: 0 !important; box-sizing: border-box; background: #0b1622 !important; }
#links li { flex: none; display: flex !important; align-items: center; float: none !important; width: auto !important; height: 66px !important; margin: 0 !important; padding: 0 12px !important; background: #1b2c40 !important; border-radius: 10px; }
#links li:has(.selected) { background: #31547a !important; }
#links .menu_icon { position: static !important; float: none !important; margin: 0 8px 0 0 !important; flex: none; zoom: 1.35; }
#links .menubutton { position: static !important; float: none !important; background: none !important; width: auto !important; height: 66px !important; margin: 0 !important; padding: 0 !important; display: flex !important; align-items: center; }
#links .textlabel { position: static !important; width: auto !important; height: auto !important; font-size: 23px !important; line-height: 66px !important; padding: 0 !important; margin: 0 !important; white-space: nowrap; overflow: visible !important; color: #dce8f5 !important; }
#technologies .level, #technologies .amount, #technologies .level span, #technologies .amount span { font-size: 17px !important; }
#rechts { position: static !important; float: none !important; width: 670px !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
#rechts > div, #myWorlds, #myPlanets { position: static !important; width: 670px !important; height: auto !important; background: none !important; margin: 0 !important; padding: 0 !important; float: none !important; }
#countColonies { display: none !important; }
#planetList { display: flex !important; overflow-x: auto; gap: 8px; width: 670px !important; box-sizing: border-box; padding: 8px !important; margin: 0 !important; background: #0b1622 !important; }
#planetList .smallplanet { flex: none; position: relative !important; float: none !important; width: 200px !important; height: 70px !important; margin: 0 !important; background: #14202e !important; border-radius: 10px; }
#planetList .smallplanet:has(.planetlink.active), #planetList .hightlightPlanet { background: #31547a !important; }
#planetList .planetlink, #planetList .smallplanet > a:first-child { position: absolute !important; inset: 0; display: block !important; width: auto !important; height: auto !important; background: none !important; }
#planetList .planetPic { position: absolute !important; left: 8px !important; top: 14px !important; width: 42px !important; height: 42px !important; margin: 0 !important; }
#planetList .planet-name, #planetList .planet-koords { position: absolute !important; left: 58px !important; right: 6px; width: auto !important; margin: 0 !important; text-align: left !important; font-size: 19px !important; line-height: 26px !important; white-space: nowrap; overflow: hidden; }
#planetList .planet-name { top: 9px !important; } #planetList .planet-koords { top: 35px !important; }
#planetList .planetBarSpaceObjectContainer { position: static !important; height: 0 !important; } #planetList .planetBarSpaceObjectHighlightContainer { display: none !important; }
#planetList .moonlink { position: absolute !important; left: auto !important; right: 4px !important; top: 4px !important; }
#siteFooter, #siteFooter .content { width: 670px !important; min-width: 0 !important; position: static !important; }
.ui-dialog { max-width: 670px !important; left: 0 !important; }
#bar, #headerBarLinks, #playerName { display: flex !important; flex-wrap: wrap; gap: 4px 14px; float: none !important; position: static !important; width: auto !important; height: auto !important; }
#right > :not(:has(#planetList)) { display: none !important; }
#chatBar, #chatbarcomponent { position: static !important; width: 670px !important; }
::-webkit-scrollbar { display: none !important; }
#coachView { clear: both; display: block; width: 650px; margin: 14px 10px; min-height: 60px; font: 21px sans-serif; color: #cfe0f2; background: #1b2c40; border: 1px solid #3a5674; border-radius: 10px; }`;
    }
    document.head.append(css);
    const sw = document.createElement('button'); // solo aspetto: passa dalla vista telefono a quella originale
    sw.id = 'coachView'; sw.type = 'button'; sw.textContent = off ? 'Vista telefono' : 'Torna alla vista desktop';
    if (off) sw.style.cssText = 'clear:both;display:block;width:660px;margin:20px auto;min-height:90px;font:34px sans-serif';
    sw.onclick = () => { try { localStorage.setItem('coachDesktop', off ? '0' : '1'); } catch (e) { return; } location.reload(); };
    document.getElementById('middle').append(sw);
    if (!off) document.querySelector('#links .selected')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
})()
