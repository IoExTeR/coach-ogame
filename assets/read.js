// Eseguito nella pagina di OGame: legge i dati, adatta l'aspetto al telefono e compila i moduli chiesti dal coach. Costruisce e invia voli solo se il giocatore ha acceso l'autopilota.
(() => {
  // Il pulsante del coach apre sempre la pagina Flotta. I valori in più viaggiano come "type" ripetuti prima di quello vero: il gioco guarda solo l'ultimo.
  const args = new URLSearchParams(location.search), extra = args.get('component') === 'fleetdispatch' ? args.getAll('type').slice(0, -1).map(Number) : [];
  if (extra[0] === 7) { // la mossa non è un volo: vado alla pagina giusta
    const page = ['', 'supplies', 'facilities', 'research', 'shipyard', 'defenses', 'lfbuildings', 'lfresearch', 'galaxy', 'characterclassselection', 'alliance', 'overview', 'messages', 'rewarding'][extra[1]] || 'overview', n = k => Number(args.get(k)) || 0;
    location.replace(`${location.pathname}?page=ingame&component=${page}${n('cp') ? `&cp=${n('cp')}` : ''}${extra[2] ? `&openTech=${extra[2]}` : ''}${page === 'galaxy' && n('galaxy') ? `&galaxy=${n('galaxy')}&system=${n('system')}` : ''}#coach=${[extra[2], extra[3], extra[4]].map(x => x || 0).join('.')}`);
    return null;
  }
  const TEXTS = { 1: 'Ciao, sono online e ho visto il tuo attacco.', 2: 'Attacco visto: flotta e risorse partono prima che arrivi, non troverai niente.', 3: 'Ciao! Ti ho visto arrivare. Ti conviene richiamare la flotta.', 4: 'Mi attaccano su [{at}], impatto alle {h}. Se puoi, manda una difesa che arrivi 3-5 secondi prima: i detriti li dividiamo.' }; // stesso elenco in app.js
  // Perché il gioco ha detto no: lo racconta la pagina successiva, così il registro dell'autopilota è leggibile.
  const why = t => { try { sessionStorage.coachWhy = String(t).replace(/\s+/g, ' ').trim().slice(0, 160); } catch (e) { /* senza memoria di sessione resta solo il rifiuto */ } };
  let heard = ''; // l'avviso del gioco dura pochi secondi: si ascolta la sua risposta all'invio
  const answer = () => setTimeout(() => why(heard || [...document.querySelectorAll('#errorBoxNotifyContent, #errorBoxDecisionContent, #fadeBoxContent, .ui-dialog-content')].filter(x => x.offsetParent && x.textContent.trim()).map(x => x.textContent)[0] || 'nessuna risposta dal gioco'), 6000); // se l'ordine passa, la pagina cambia prima
  // Struttura della pagina da mandare a chi sviluppa il coach: via script, codici, nomi, coordinate e numeri di giocatori e pianeti.
  const outline = (from, tag = args.get('component')) => {
    const root = (from || document.querySelector('#middle') || document.querySelector('#pageContent') || document.body).cloneNode(true), meta = k => document.querySelector(`meta[name="ogame-${k}"]`)?.content;
    const names = [...['player-name', 'planet-name', 'alliance-name', 'alliance-tag', 'player-id', 'planet-id', 'alliance-id'].map(meta), ...[...document.querySelectorAll('.planet-name')].map(x => x.textContent.trim())].filter(x => x && x.length > 1).sort((a, b) => b.length - a.length);
    const clean = t => names.reduce((x, n) => x.split(n).join('•'), t).replace(/\d+:\d+:\d+/g, 'x:x:x').replace(/[0-9a-f]{16,}/gi, 'X').replace(/(cp|token|planetId|playerId|player|session)=[^&"'\s]+/gi, '$1=0').replace(/\s+/g, ' ');
    root.querySelectorAll('script, style, svg, iframe, noscript, #coachTop, #coachSub, #coachMenu, #planetList, #links, #chatBar, #mmonetbar, #mmoNetbarSubmenu, #headerbarcomponent, #bannerSkyscrapercomponent, footer, .planetlink, .playername, .coachAd').forEach(x => x.remove());
    for (const x of [root, ...root.querySelectorAll('*')]) for (const a of [...x.attributes]) if (!/^(id|class|type|name|href|onclick|title|disabled|rel|value|data-.+)$/.test(a.name) || /player|planet|alliance|token/i.test(a.name) || /token|player|planet/i.test(x.getAttribute('name') || '') && a.name === 'value') x.removeAttribute(a.name); else a.value = clean(a.value).slice(0, 200);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT), dead = []; while (w.nextNode()) if (w.currentNode.nodeType === 8) dead.push(w.currentNode); else w.currentNode.data = clean(w.currentNode.data);
    dead.forEach(x => x.remove()); return `[${tag}] ` + root.outerHTML.replace(/>\s+</g, '><').slice(0, 25000);
  };
  if (extra[0] === 8 && window.coachSend) { // messaggio a chi attacca: testo scelto da un elenco fisso, un invio solo, dalla stessa chat del gioco
    window.coachSend = false; const key = String(extra[3]), two = x => String(x).padStart(2, '0'), day = new Date((extra[7] || 0) * 1000), text = (TEXTS[extra[1]] || '').replace('{at}', extra.slice(4, 7).map(x => x || 0).join(':')).replace('{h}', [day.getHours(), day.getMinutes(), day.getSeconds()].map(two).join(':')); let sent = null; try { sent = sessionStorage.coachMsg; sessionStorage.coachMsg = key; } catch (e) { return 'no'; }
    if (!text || !(extra[2] > 0) || sent === key) { why('messaggio non valido o già mandato'); return 'no'; }
    const token = window.ajaxChatToken || [...document.scripts].map(x => x.textContent.match(/ajaxChatToken\s*=\s*["'](\w+)["']/)?.[1]).find(Boolean); if (!token) { why('chat non trovata nella pagina'); return 'no'; }
    fetch(`${location.pathname}?page=ajaxChat`, { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' }, body: new URLSearchParams({ playerId: extra[2], text, mode: 1, ajax: 1, token }) })
      .then(x => x.json()).then(d => { if (d.status === 'OK' || d.id > 0) location.replace(`${location.pathname}?page=ingame&component=overview`); else why(`messaggio non accettato: ${d.status || d.error || 'nessun motivo'}`); }).catch(() => why('la chat non ha risposto'));
    return 'via';
  }
  if (extra[0] === 9 && window.coachSend) { // ordini senza volo: Mercante, missili, falange, portale, gruppi. Una volta sola per chiave.
    window.coachSend = false; const key = String(extra[2]); try { if (sessionStorage.coachOrder === key) { why('ordine già eseguito'); return 'no'; } sessionStorage.coachOrder = key; } catch (e) { return 'no'; }
    const run = { 1: merchant, 2: missiles, 3: phalanx, 4: jump, 5: groups, 6: union, 7: species, 8: discover, 9: slotPick, 10: arena, 11: gifts, 12: hunt, 13: news, 14: anomalies, 15: duties }[extra[1]]; if (!run) { why('ordine sconosciuto'); return 'no'; }
    let left = false; const finish = o => { if (left) return; left = true; try { sessionStorage.coachSpecial = JSON.stringify(o); } catch (e) { /* resta senza esito */ } location.replace(`${location.pathname}?page=ingame&component=overview`); };
    const res = {}; setTimeout(() => finish({ ...res, no: res.no || 'il gioco risponde troppo lentamente' }), 14000); // l'app aspetta 20 secondi
    run(extra.slice(3), res, () => left).then(() => finish(res)).catch(e => finish({ ...res, no: String(e?.message || 'il gioco non ha risposto').slice(0, 120) })); return 'via';
  }
  // Porto Spaziale (36) e Deposito dell'alleanza (34): il dettaglio arriva poco dopo la pagina. Un ordine solo, poi la Panoramica; se qualcosa non torna non si manda niente.
  function dockWork(t, need) {
    const box = () => document.querySelector(`#technologydetails[data-technology-id="${t}"]`) || document.getElementById('technologydetails'), html = { 'X-Requested-With': 'XMLHttpRequest' };
    const home = note => { if (note) why(note); location.replace(`${location.pathname}?page=ingame&component=overview`); }, safe = u => { const x = new URL(u, location.href); return x.origin === location.origin && x.pathname === location.pathname ? x : null; };
    const odd = (el, tag) => { try { sessionStorage.coachOutline = outline(el, tag); } catch (e) { /* resta senza pagina */ } why('finestra del gioco diversa dal previsto: non ho mandato niente. In Automatico puoi mandarmi la struttura della pagina'); };
    const dock = b => {
      const q = (id, act) => fetch(`${location.pathname}?page=ajax&component=repairlayer&wreckfieldId=${id}&action=${act}&asJson=1`, { credentials: 'same-origin', headers: html }).then(x => x.json());
      if (!b.querySelector('#wreckfield-btns')) return why('nessun relitto da riparare');
      if (b.querySelector('.recomission')?.disabled) return why('riparazione ancora in corso');
      if (b.querySelector('.wreckfield_norepairorder')) {
        const id = b.querySelector('#wreckfield_information [data-overlay-class="repairlayer"]')?.getAttribute('href')?.match(/wreckfieldId=(\d+)/)?.[1]; if (!id) return odd(b, 'bacino');
        const m = b.querySelector('.repair_order time')?.getAttribute('datetime')?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/), sec = m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
        return q(id, 'startRepairs').then(r => r.success ? home(`RIPARA ${Math.max(1800, sec)}`) : why(r.reason || 'riparazione non accettata'));
      }
      if (b.querySelector('.nowreckfield_repairorder, .wreckfield_repairorder')) return q(0, 'reCommission').then(r => r.success ? home('RIPARA 0') : why(r.reason || 'le navi non sono ancora pronte'));
      return odd(b, 'bacino');
    };
    const depot = b => {
      const a = [...b.querySelectorAll('a[href]')].find(x => /depot/i.test(x.getAttribute('href'))), u = a && safe(a.getAttribute('href')); if (!u) return why('nessuna flotta alleata da rifornire');
      if (!u.searchParams.has('ajax')) u.searchParams.set('ajax', '1');
      return fetch(u, { credentials: 'same-origin', headers: html }).then(x => x.text()).then(txt => {
        const d = new DOMParser().parseFromString(txt, 'text/html'), inp = d.querySelector('#supplyTimeInput'), form = inp?.closest('form'), sel = form?.querySelector('select');
        const time = Object.fromEntries([...txt.matchAll(/supplyTimes\[["']?(\d+)["']?\]\s*=\s*(\d+)/g)].map(m => [m[1], +m[2]])), costs = Object.fromEntries([...txt.matchAll(/updateSupplyDetails\((\d+),\s*(\d+),\s*["']?(\d+)/g)].map(m => [m[3], +m[2]]));
        const to = (txt.match(/ajaxFormSubmit\(\s*["'][\w-]+["']\s*,\s*["']([^"']+)["']\s*,\s*supplyFleet/)?.[1] || form?.getAttribute('action') || '').replace(/&amp;/g, '&'), post = /depot/i.test(to) && safe(to);
        if (!Object.keys(time).length && !form) return why('nessuna flotta alleata da rifornire');
        if (!inp?.name || !post) return odd(d.body, 'deposito');
        // solo chi andrebbe via prima dell'attacco, per le ore che mancano, spendendo al massimo metà del deuterio
        const late = Object.keys(time).filter(id => time[id] < need * 60); if (!late.length) return why('gli alleati restano già abbastanza');
        const id = late.find(x => costs[x] > 0 && (!sel ? late.length === 1 : [...sel.options].some(o => o.value === x))); if (!id) return odd(d.body, 'deposito');
        const h = Math.ceil((need * 60 - time[id]) / 3600), have = Number(document.getElementById('resources_deuterium')?.dataset.raw) || 0; if (h * costs[id] > have / 2) return why('deuterio insufficiente per rifornire gli alleati');
        const body = new URLSearchParams(new FormData(form)); body.set(inp.name, h); if (sel?.name) body.set(sel.name, id);
        return fetch(post, { method: 'POST', credentials: 'same-origin', headers: html, body }).then(x => x.json()).then(r => accepted(r) ? home() : why(denied(r, 'rifornimento non accettato').message));
      });
    };
    let tries = 0; const wait = setInterval(() => {
      const b = box(), ready = b && (t === 36 ? b.querySelector('#wreckfield-btns, .costs, .information') : b.querySelector('.costs, .information')); if (!ready && ++tries < 20) return; clearInterval(wait);
      if (!ready) return why('dettaglio dell\'edificio non caricato'); Promise.resolve().then(() => (t === 36 ? dock : depot)(b)).catch(() => why('il gioco non ha risposto'));
    }, 400);
  }
  // Premi delle Direttive: stesse richieste dei pulsanti "Ritira". Un capitolo completo si ritira intero, altrimenti missione per missione.
  async function prizes() {
    const start = Date.now(), ask = q => fetch(`${location.pathname}?page=ajax&component=ipioverview&ajax=1&${q}`, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then(x => x.text());
    let won = 0, token = '', no = '';
    const layer = async id => { const txt = await ask(`action=overviewLayer${id ? `&chapterId=${id}` : ''}`); token = txt.match(/\btoken\s*=\s*["'](\w+)["']/)?.[1] || token; return new DOMParser().parseFromString(txt, 'text/html'); };
    const take = async q => { const x = JSON.parse(await ask(`${q}&asJson=1&token=${token}`)); token = x.newAjaxToken || token; if (x.success !== true) no = String(x.error || 'premio non accettato'); return x.success === true; };
    const first = await layer(), items = [...first.querySelectorAll('.ipiChapterItem')];
    if (!items.length || !token) { try { sessionStorage.coachOutline = outline(first.body, 'direttive'); } catch (e) { /* resta senza pagina */ } return why('Direttive diverse dal previsto: non ho ritirato niente. In Automatico puoi mandarmi la struttura della pagina'); }
    const ids = items.filter(x => x.querySelector('.ipiHintCollect') || x.classList.contains('completed') && !x.classList.contains('claimed')).map(x => Number(x.querySelector('a[href]')?.getAttribute('href').match(/chapterId=(\d+)/)?.[1])).filter(Boolean);
    for (const id of ids) {
      if (Date.now() - start > 12000) break; // l'app aspetta 20 secondi: il resto al prossimo giro
      const d = await layer(id), all = d.querySelector('a.claimRewards'), tasks = [...d.querySelectorAll('.ipiTaskItem[data-state="completed"]')].map(x => Number(x.dataset.taskid)).filter(Boolean);
      if (all && !all.classList.contains('disabled') && Number(all.dataset.target) === id && await take(`action=collectChapter&chapterId=${id}`)) { won += tasks.length + 1; continue; }
      for (const t of tasks) { if (Date.now() - start > 12000) break; if (await take(`action=collectTask&taskId=${t}`)) won++; }
    }
    if (!won && no) return why(no);
    why(`PREMI ${won}`); location.replace(`${location.pathname}?page=ingame&component=overview`);
  }
  // Nome del pianeta: la stessa finestra "Abbandona/Rinomina" del gioco. Parte solo il modulo del nome, mai quello che abbandona.
  async function rename(k, pid) {
    const HEROES = ['Meliodas', 'Diane', 'Ban', 'Hawk', 'Gilthunder', 'Howzer', 'Escanor', 'Merlin', 'Gowther', 'Elizabeth', 'Arthur', 'King', 'Jericho', 'Elaine', 'Boar Hat', 'Tristan', 'Lancelot', 'Percival', 'Zeldris'], name = HEROES[k], id = () => Number(document.querySelector('meta[name="ogame-planet-id"]')?.content); if (!name || !(pid > 0) || id() !== pid) throw new Error('non è il pianeta da rinominare');
    // Il gioco non dice sempre lo stesso sì o lo stesso no: conta il nome che il pianeta ha davvero dopo l'invio. Se resta quello di prima si riporta la sua risposta, senza codici.
    const back = () => location.replace(`${location.pathname}?page=ingame&component=overview&cp=${pid}`);
    const renamed = async () => { try { return dom(await web(`page=ingame&component=overview&cp=${pid}`)).querySelector(`#planet-${pid} .planet-name`)?.textContent.trim() === name; } catch (e) { return false; } };
    const said = x => { const t = x && (x.errorbox?.text || x.errors?.[0]?.message || (typeof x.errors?.[0] === 'string' && x.errors[0]) || (typeof x.errors === 'string' && x.errors) || x.error?.message || x.error || x.message); return (typeof t === 'string' && t.replace(/<[^>]+>/g, ' ').trim()) || `nome non accettato, risposta ${JSON.stringify(x ?? 'vuota').replace(/<[^>]+>/g, ' ').replace(/[0-9a-f]{16,}/gi, '#')}`.slice(0, 150); };
    // Prima la strada del dito: si apre la finestra del gioco, si scrive il nome e si invia il suo modulo. Indirizzo e codice li mette il gioco, quindi vale per ogni versione.
    if (typeof window.openPlanetRenameGiveupBox === 'function') {
      try { window.openPlanetRenameGiveupBox(); } catch (e) { /* si passa all'altra strada */ }
      let form = null; for (let i = 0; i < 24 && !form; i++) { await new Promise(ok => setTimeout(ok, 250)); const f = document.querySelector('form#planetMaintenance'); if (f && f.querySelector('input[name="newPlanetName"]') && !f.querySelector('[name="abandon"], [name="password"]')) form = f; }
      if (form) {
        const before = window.planetRenamed; let told = false;
        window.planetRenamed = data => { // il gioco ricarica la pagina anche dopo un rifiuto: qui si legge prima la risposta
          told = true; let x = data; try { if (typeof x === 'string') x = JSON.parse(x); } catch (e) { x = String(data).slice(0, 80); }
          const no = !x || typeof x !== 'object' || x.status === false || x.status === 'failure' || x.status === 'error' || x.errorbox?.failed || x.errors?.length;
          if (!no) return back(); renamed().then(ok => ok ? back() : why(said(x)));
        };
        for (const f of form.querySelectorAll('#planetName, input[name="newPlanetName"]')) f.value = name;
        if (typeof form.onsubmit === 'function' || window.jQuery) { form.addEventListener('submit', e => e.preventDefault()); form.requestSubmit(); await new Promise(ok => setTimeout(ok, 6000)); if (told) return; window.planetRenamed = before; }
      }
    }
    const here = u => { try { const x = new URL(u.replace(/\\\//g, '/').replace(/&amp;/g, '&'), location.href); return x.origin === location.origin && x.pathname === location.pathname ? x.search.slice(1) : ''; } catch (e) { return ''; } };
    const box = [...document.scripts].map(x => x.textContent.match(/openPlanetRenameGiveupBox\s*\(\)\s*\{\s*openOverlay\(\s*["']([^"']+)["']/)?.[1]).find(Boolean), layer = (box && here(box)) || 'page=planetlayer'; // l'indirizzo della finestra lo dice la pagina stessa
    const send = async to => { // ogni invio consuma il codice della finestra: si rilegge ogni volta
      let txt = '', d, inp, token; for (const more of ['', '&overlay=1&ajax=1']) { txt = await web(`${layer}&cp=${pid}${more}`); d = dom(txt); inp = d.querySelector('input[name="newPlanetName"]'); token = inp && (inp.closest('form')?.querySelector('input[name="token"]') || d.querySelector('input[name="token"]'))?.value; if (token) break; }
      if (!token) strange(d, 'nome');
      const u = txt.match(/["']([^"']*[?&](?:page|action)=(?:planetRename|spaceObjectRename)[^"']*)["']/)?.[1], q = to || (u && here(u)); if (!q) return null;
      try { return JSON.parse(await web(q, { newPlanetName: name, token })); } catch (e) { return null; }
    };
    // prima l'indirizzo scritto nella finestra, poi quello storico, poi quello nuovo: un rifiuto dell'uno non ferma gli altri
    const good = x => !!x && (x.status === true || x.status === 1 || x.status === 'success' || x.success === true || x.newName === name); let x = null, no = '';
    for (const to of ['', 'page=planetRename', 'page=ingame&component=overview&action=spaceObjectRename&asJson=1']) { x = await send(to); if (good(x)) break; no ||= x && said(x); }
    if (!good(x) && !await renamed()) throw new Error(no || 'il gioco non ha risposto al cambio di nome');
    back();
  }
  function web(q, body) { return fetch(`${location.pathname}?${q}`, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' }, ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}) }).then(x => x.text()); }
  function dom(t) { return new DOMParser().parseFromString(t, 'text/html'); }
  function digits(e) { return Number(String(e?.textContent ?? e ?? '').replace(/\D/g, '')) || 0; }
  // t: testo intero della pagina. Dagli script si tengono solo i nomi delle variabili e gli indirizzi, senza codici né numeri: servono a capire cosa è cambiato.
  function strange(d, tag, step, t) {
    const vars = t ? [...t.matchAll(/\b(?:var|let|const)\s+(\w+)\s*=\s*([^;\n]{0,300})/g)].slice(0, 60).map(x => /url/i.test(x[1]) ? `${x[1]}=${x[2].replace(/\\\//g, '/').replace(/https?:\/\/[^/"']+/g, '').replace(/[0-9a-f]{16,}/gi, 'X').replace(/\d{3,}/g, '0')}` : x[1]).join(' | ') : '';
    try { sessionStorage.coachOutline = outline(d.body, tag) + (vars ? `\nVARIABILI ${vars.slice(0, 4000)}` : ''); } catch (e) { /* resta senza pagina */ } throw new Error(`finestra del gioco diversa dal previsto${step ? ` (${step})` : ''}${/^esito/.test(tag) ? '' : ': non ho mandato niente'}`);
  }
  // Valore di una variabile scritta negli script della pagina: oggetto diretto o testo dentro JSON.parse / parseJSON.
  function packed(t, name) {
    try {
      const m = t.match(new RegExp(`\\b${name}\\s*=\\s*(?:(?:JSON\\.parse|(?:jQuery|\\$)\\.parseJSON)\\(\\s*(["'\`]))?`)); if (!m) return null; const from = m.index + m[0].length;
      if (m[1]) { let i = from, o = ''; for (; i < t.length && t[i] !== m[1]; i++) o += t[i] === '\\' && /["'`\\/]/.test(t[i + 1]) ? t[++i] : t[i]; return JSON.parse(o); }
      if (!/[{[]/.test(t[from])) return null; let deep = 0, text = false; for (let i = from; i < t.length; i++) { const c = t[i]; if (text) { if (c === '\\') i++; else if (c === '"') text = false; } else if (c === '"') text = true; else if (c === '{' || c === '[') deep++; else if ((c === '}' || c === ']') && !--deep) return JSON.parse(t.slice(from, i + 1)); }
    } catch (e) { /* formato diverso: si riporta la pagina */ } return null;
  }
  // esito di un ordine: il gioco ha cambiato più volte il nome del campo, quindi si accettano tutti; il motivo del rifiuto sta in posti diversi
  function accepted(x) { return !!x && x.success !== false && x.status !== 'failure' && !x.errorbox?.failed && !x.errors?.length && (x.success === true || x.status === true || x.status === 'success' || x.fleetSupplyStatus === true || !!x.unionId || !!x.unionID); }
  function denied(x, t) { return new Error(String(x?.errors?.[0]?.message || x?.errorbox?.text || x?.error?.message || x?.error || x?.message || t).replace(/<[^>]+>/g, ' ').slice(0, 120)); }
  function local(u) { try { const x = new URL(String(u || '').replace(/&amp;/g, '&'), location.href); return x.origin === location.origin && x.pathname === location.pathname ? x.search.slice(1) : ''; } catch (e) { return ''; } } // solo indirizzi del gioco
  function plain(q) { return fetch(`${location.pathname}?${q}`, { credentials: 'same-origin' }).then(x => x.text()); } // come aprire la pagina a mano
  // Paga con metà delle scorte al massimo, prima il cristallo che di solito avanza. Mai Onore, mai Materia Oscura.
  function payment(price, planets, mult, keep) { // keep = quanto deve restare su ogni pianeta; un pianeta che manca non paga
    const body = { 'bid[honor]': 0 }; let left = price;
    for (const id of Object.keys(planets)) for (const k of ['metal', 'crystal', 'deuterium']) body[`bid[planets][${id}][${k}]`] = 0;
    const free = (id, k) => { const n = Number(planets[id].input?.[k]) || 0; return Math.max(0, Math.floor(Math.min(n / 2, keep ? n - (keep[id]?.[k] ?? Infinity) : n))); };
    const ids = Object.keys(planets), all = k => ids.reduce((a, id) => a + free(id, k) * mult[k], 0); // si paga con ciò che abbonda
    for (const k of ['metal', 'crystal', 'deuterium'].sort((a, b) => all(b) - all(a))) for (const id of ids.sort((a, b) => free(b, k) - free(a, k))) {
      if (left <= 0) break; const n = Math.min(Math.ceil(left / mult[k]), free(id, k)); if (n > 0) { body[`bid[planets][${id}][${k}]`] = n; left -= n * mult[k]; }
    }
    return left > 0 ? null : body;
  }
  // Mercante. what: 1 contenitore del giorno, 2 asta, 4 oggetti. hour = produzione oraria dell'impero e boost = quella della miniera più ricca, in metallo.
  async function merchant([what, hour, boost, ...at], res, over) {
    // Gli oggetti del gioco: genere, quantità, giorni : immagini. Chi ne possiede uno riceve una copia con un codice suo, quindi a dire che cos'è resta l'immagine.
    // 0-2 miniere, 3 edifici, 4 ricerca, 5 cantiere, 6 tutte le risorse, 7 energia, 8 posti flotta, 9 posti spedizione, 10 ore di produzione, 11 manufatti, 12 esperienza, 13 campi, 14 campi luna, 15 spedizioni, 17-18 forme di vita, 19 un livello in regalo
    const KINDS = '8,2,90:a61bbfc5 8,6,90:fa17391a 5,360,0:55d4b175.bc0bee27 5,1440,0:5fe7fc5e.52827d51 3,360,0:40a1644e 17,360,0:a766686d.6ae1d01f 4,360,0:d949732b 18,360,0:e5926870.e0d82b16 18,1440,0:66525990.81d0b592 11,12000,0:d8090221 11,8000,0:e9d3b4b8 11,4000,0:f6b4a819 11,3000,0:d61c0701 11,2000,0:e265b982 11,1000,0:b544e784 1,20,7:6e1d20e7 1,30,30:5b845053 1,40,7:9952055c 2,20,7:7d306441 2,30,30:b5d2db0f 2,40,7:2d1d4247 2,40,30:8245a9d2 7,80,7:a09b4c48 7,80,30:9d13f9cd 15,10,7:bab4a9da.766dd092.55d80c28.b43ab2c6 15,40,7:52145206.a7a1d7ad.133642df 15,35,7:932a6270.889e0b52 15,30,7:1b28f4d9.112566d2.c37555bb 15,25,7:5b5bd79f.a172cec8 15,20,7:94d8eadb.8b8a96b4 15,15,7:9c1e3929.bc5b6df9 12,320000,0:04d6ded0 12,160000,0:1514fe0c 12,80000,0:63f3ac8c 12,40000,0:f0b82a92 12,20000,0:02a3e823 0,20,7:db8f26a2 0,30,30:eacc8d23 0,40,7:34752e40 15,100,7:9302e9f2.7521572d 15,75,7:5472fad3.8f55ba11 15,50,7:d7a6da51.f385e33b 6,40,7:57d30500.111b3702 6,30,7:59b7560b.1cd4e25e 6,25,7:d65647bc.b805ca0c 6,20,7:beab646a.751e29bc 6,15,7:90dff727.182d69c2 14,8,0:d25f5ba5 14,6,0:5dbf1cc4 14,4,0:f3c070b6 14,2,0:fc59d4cb 13,20,0:9771e15c 13,15,0:ddc59021 13,9,0:67c8a380 13,4,0:34b21de1 10,24,0:18145145.c48c8ca2.c7e79db8.0bd67f2e 10,18,0:4231c78c.94497707.231f981e.c07a82a3 10,23,0:8ae680e4.c5caeec4.cf36eb6d.cfd0b975 10,15,0:3ce08111.4b9f08a7.120f3464.a8ca6412 9,3,90:aede2285 9,3,30:1ba0e843 9,3,7:ea4ec766 9,2,90:4d512320 9,2,30:2f3ee731 9,2,7:dbaa1373 9,1,90:dcd22251 9,1,30:a5968285 9,1,7:40224d1f 8,2,7:446d0d01 8,6,30:2fa215f7 0,30,7:3d0e872a 0,10,7:7f833a07 1,30,7:bdb45086 1,10,7:ddedd2f4 2,30,7:d52a66ed 2,10,7:c7c2837a 0,10,1:61b6be10.ab688739 1,10,1:c6772214.d034d672 2,10,1:5f7a90f4.51b9a14e 3,1440,0:59d0d098 3,120,0:1ee55efe 5,120,0:d0b8fb3d.74e19bd6 4,1440,0:c533ada7 4,120,0:a9273402 3,30,0:98629d11 5,30,0:56724c3a.4edfa5d1.2c8febad 4,30,0:4bc4327a 1,40,90:5a16b583 1,30,90:efdf5966 1,20,90:23f7d50e 1,10,90:75980ec2 1,40,30:d4e20351 1,20,30:4cb96289 1,10,30:60f69fe1 2,40,90:55a877e9 2,30,90:b4abecdd 2,20,90:c7850b98 2,10,90:a6d31df2 2,20,30:7c481951 2,10,30:1c18520a 0,40,90:ff96652e 0,30,90:b5ed0c10 0,20,90:6b4ea2ce 0,10,90:8e79c707 0,40,30:ff1ad1a6 0,20,30:2bd0b5df 0,10,30:faeec30b 7,20,7:daba686a 7,20,30:a41a624d 7,20,90:3ce03a77 7,40,7:78277dab 7,40,30:009ba047 7,40,90:0b9e7bcf 7,60,7:8c59dc40 7,60,30:76bc563f 7,60,90:e7153f5d 7,80,90:b1013d0e 8,2,30:8ab6d921 8,4,7:d38f4e83 8,4,30:8a133b93 8,4,90:f7fc4e56 8,6,7:4db56657 17,1440,0:ccd098c4.9afb5250 17,30,0:b841e4fe.5d235732 17,120,0:ee4dc8df.a87208b5 18,30,0:764d70a9.55b9f0d8 18,120,0:ed1e3b82.d86dfd07 19,96,0:fc39bb87.57e0a18d.6591cfee 13,96,0:ad7f3f39 10,1,0:e836b0ea.03166a8b.9b585706.00577455 10,2,0:837831f2.b3bdced2.e7a58000.ee85b9dc 10,3,0:bd4613ca.92282d15.58e971c9.2cf3f90d 10,4,0:5514a611.a60bfbfc.d1a25ffe.9b59acc4 10,5,0:f98c24be.6b34517d.e9972b17.1417693e 10,6,0:4a42a08c.13ad625a.27664bfb.92bd4565 10,7,0:a8a9ed68.0d9f1b30.4dd61411.8200f476 10,8,0:06217c20.e3067b4a.8b2d3b7b.4069e3de 10,9,0:bc58bb51.b6251c76.8f3130aa.336b72db 10,10,0:7746315e.1b3217cd.7f3c714d.df74b50b 10,11,0:a8610e20.f1cd9594.708ff787.d8ef8c0d 10,12,0:e38039bd.d512c9e3.e80f26fc.2e019eb9 10,13,0:1d0a7737.214ead20.0be96a24.a248bc3b 10,14,0:3059b07c.188244e3.8cac8ff1.3c95bff8 10,16,0:38c9864d.2e11e6c8.7f551fbd.a66c48c8 10,17,0:f61287e4.244c2127.df413c5b.b22c63f5 10,19,0:d384b5cc.6c24ac0f.6e695c92.d50f2598 10,20,0:3e813366.93ee4142.36858c5c.1cd51916 10,21,0:4dde0c0a.40254de6.ba7475a9.db670bd0 10,22,0:8c0885a2.75eda584.ff928458.d154e6a9 15,100,30:6b89c8fc 15,100,90:a5b48f8d 15,50,30:6c53c9a4 15,50,90:9f210677 15,75,30:c988ec7b 15,75,90:f0e38bcf 15,10,30:b9430dca.ba4b9d7f 15,10,90:81758204.6f72d2dc 15,15,30:830dcc46 15,15,90:3bb48a09 15,20,30:04afd028 15,20,90:cc88dd76 15,25,30:af805cbd 15,25,90:70e6803a 15,30,30:2dcd0ed5 15,30,90:e3e80c8c 15,35,30:03e6aa41 15,35,90:66cdcb6c 15,40,30:c9047df6 15,40,90:a0ec3a3d 6,15,30:b85bd743 6,15,90:35378779 6,20,30:79e4e2a9 6,20,90:fb23cc9d 6,25,30:dbd066e2 6,25,90:ec039cbe 6,30,30:16905797 6,30,90:5450b8ae 6,40,30:d430856a 6,40,90:19aa1099 1,50,3:44b9402b 1,50,7:c2715eea 1,60,3:470a1d51 1,60,7:7f1f4294 2,50,3:c72b0ffe 2,50,7:7e7f678e 2,60,3:996927a1 2,60,7:7e297fe8 0,50,3:868739d6 0,50,7:399ff18c 0,60,3:600fcc58 0,60,7:c6a6167e 15,100,3:4f07ae03.2eca998f 15,50,3:6e811e8d.891b38b5 15,75,3:2a5636d5.ea64813f 6,10,3:5c053316 6,10,7:753db637 15,10,3:30f286bc 15,30,3:d66aa9a2.a92de2c6.f2969c8e 6,20,3:a4abe6da.6bc9cae7 9,4,7:629006aa 9,4,30:c98a90db 9,4,90:e4d79b28 9,5,7:532c53d2 9,5,30:03e4cebe 9,5,90:2e479d01 9,6,7:57336284 9,6,30:7731c4ef 9,6,90:9bfac87e 1,10,3:e44cb748 1,20,1:adabc26c 1,20,3:f1f3f3ef 1,30,1:98aba69a 1,30,3:b37f2261 1,40,1:63466bc1 1,40,3:8549c08d 2,10,3:5f6cd06c 2,20,1:cd1220f4 2,20,3:80282235 2,30,1:48604f8d 2,30,3:0e780884 2,40,1:d8e3011a 2,40,3:4cc0e703 7,20,3:881729a6 7,40,3:7268d593 7,60,3:e0ce5e45 7,80,3:ce8570c0 15,25,3:75f5bfa5 0,10,3:8158b6e6 0,20,1:68e3ff5b 0,20,3:8654efab 0,30,1:a04750cc 0,30,3:e2587ad0 0,40,1:658ac498 0,40,3:2ab704fd 15,40,3:00b6bc3c 6,15,3:4216c170 6,25,3:64c3131b 6,30,3:510136cb 6,40,3:917c3cf6 9,1,1:d5df9b67 9,1,3:fcc42e6a 9,2,1:9d0422e0 9,2,3:e9cc1e46 9,3,1:19b1afe3 9,3,3:e1dcbea4 8,2,1:30999af4 8,2,3:a0bab4b0 8,4,1:0ddd565e 8,4,3:797f5666 8,6,1:b5e94d96 8,6,3:bc962131', GOODS = {}; for (const x of KINDS.split(' ')) { const [v, l] = x.split(':'); for (const h of l.split('.')) GOODS[h] = v.split(',').map(Number); }
    const good = u => GOODS[String(u || '').match(/[0-9a-f]{40}/)?.[0].slice(0, 8)], TIMED = [0, 1, 2, 6, 7, 8, 9, 15];
    // shortcut: quanto vale un oggetto all'asta è una stima prudente in ore di produzione; il tetto è comunque due ore di tutto l'impero
    const B = k => at[17 + k] || boost, ALL = B(0) + B(1) + B(2);
    // un acceleratore che adesso non serve vale la metà, da tenere di scorta: più avanti i lavori durano giorni
    const fast = (i, n, per) => n / per * hour * (at[i] >= n ? 1 : .5);
    const price0 = ([k, n, d]) => k < 3 ? n / 100 * 24 * d * B(k) : k === 6 ? n / 100 * 24 * d * ALL : k === 7 ? n / 100 * 5 * d * boost : k === 3 ? fast(4, n, 200) : k === 4 ? fast(6, n, 200) : k === 5 ? fast(8, n, 300) : k === 17 ? fast(13, n, 600) : k === 18 ? fast(15, n, 600) : k === 8 ? d * hour / 2 : k === 9 ? d * hour : k === 10 ? n * hour / 3 : k === 11 ? n / 2000 * hour : k === 13 || k === 19 ? 24 * hour : k === 14 ? n * hour / (at[10] ? 2 : 4) : k === 15 ? n / 100 * d * hour / 2 : 0;
    // un potenziamento non deve costare più di una miniera che rende altrettanto: resa oraria per le ore in cui la prossima miniera si ripaga (at[16])
    const mine0 = ([k, n]) => at[16] > 0 && (k < 3 || k === 6) ? n / 100 * (k === 6 ? ALL : B(k)) * at[16] : Infinity;
    const pick = (t, n) => t.match(new RegExp(`\\b${n}\\s*=\\s*("[^"]*"|\\{[^;\\n]*\\}|[^;\\n]+);`))?.[1], json = (t, n) => { try { return JSON.parse(pick(t, n) || 'null') ?? packed(t, n); } catch (e) { return packed(t, n); } }; // nelle descrizioni ci sono punti e virgola: li regge solo packed
    // come fa il gioco: si apre la pagina del Mercante, poi ogni reparto con il codice monouso, che cambia a ogni risposta
    const door = 'page=ingame&component=trader'; let token = '', shop = '';
    const room = async a => { if (!token) { shop = await plain(door); token = ticket(shop) || ''; } const where = packed(shop, 'traderActions')?.[a], u = where && new URL(where, location.href); if (!token || !u || u.origin !== location.origin || u.pathname !== location.pathname) strange(dom(shop), 'mercante', `reparti${shop.length < 5000 ? `: ${dom(shop).body.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) || 'pagina vuota'}` : ''}`, shop); const x = JSON.parse(await web(u.search.slice(1), { action: a, token, ajax: 1 })); token = x.newAjaxToken || token; return x.content?.trader || ''; };
    const act = async (a, b = {}) => { const x = JSON.parse(await web(`${door}&asJson=1`, { ...b, action: a, token })); token = x.newAjaxToken || token; if (!x.success) throw new Error(String(x.errors?.[0]?.message || x.message || 'offerta non accettata')); return x; };
    const SHOP = 'page=ingame&component=shop', stock = async () => json(JSON.parse(await web(`${SHOP}&ajax=1&action=inventoryGet`, {})).html || '', 'items_inventory');
    if (what & 1) try {
      const t = await room('importexport'), d = dom(t), price = digits(d.querySelector('.js_import_price')), planets = json(t, 'planetResources'), mult = json(t, 'multiplier'), took = d.querySelector('.bargain_overlay'), open = took && !/display:\s*none/.test(took.getAttribute('style') || '');
      if (open && took.querySelector('.take.hidden')) res.done = 1; // preso oggi, il prossimo è domani
      else if (open && took.querySelector('.take')) { await act('importExportTakeItem'); res.imp = 1; } // già pagato, mai ritirato
      else if (price && planets && mult) {
        res.price = price; const body = price <= hour ? payment(price, planets, mult) : null;
        if (body && !over()) { await act('importExportTrade', body); const x = await act('importExportTakeItem'); res.imp = 1; res.item = String(x.item?.name || x.item?.title?.split('|')[0] || '').replace(/<[^>]*>/g, '').slice(0, 60); }
      } else if (!open) strange(d, 'mercante', [!price && 'prezzo', !planets && 'risorse', !mult && 'cambio'].filter(Boolean).join(', '), t);
    } catch (e) { res.no = `contenitore: ${String(e.message).slice(0, 110)}`; }
    if (what & 2 && !over()) try {
      const bag = await stock().catch(() => null); token = ''; // il magazzino prima: ogni risposta del gioco può annullare il codice monouso dell'asta
      const t = await room('auctioneer'), d = dom(t), next = d.querySelector('#nextAuction'), b = good(d.querySelector('.image_140px img[src*="item-images"]')?.getAttribute('src')), full = b ? price0(b) : 0;
      const me = Number(document.querySelector('meta[name="ogame-player-id"]')?.content), first = me > 0 && Number(d.querySelector('.currentPlayer')?.dataset.playerId) === me; if (next) { res.next = digits(next); res.won = first ? 1 : 0; } else {
        const num0 = n => Math.floor(Number(String(pick(t, n) || '').replace(/"/g, ''))) || 0, min = Number(d.querySelector('.auction_info')?.textContent.match(/(\d+)\s*m/)?.[1]) || 0, mine = num0('auctionId') > 0 && num0('auctionId') === num0('AuctionIdOflastPlayerBid') ? num0('playerBid') : 0; // un'offerta di un'asta passata non conta
        const cur = digits(d.querySelector('.currentSum')), ask = Math.max(1000, digits(d.querySelector('.js_price')), cur + 1000), planets = json(t, 'planetResources'), mult = json(t, 'multiplier'); let value = full;
        if (value) { const n = (Array.isArray(bag) ? bag : Object.values(bag || {})).reduce((a, x) => a + (good(x.imageLarge)?.[0] === b[0] ? Number(x.amount) || 0 : 0), 0); value *= [1, 1, .5, .25][n] || 0; } // le copie già in magazzino abbassano il tetto
        const keep = at.length > 21 ? {} : null; for (let i = 21; i + 1 < at.length; i += 2) { const c = String(at[i + 1]).padStart(9, '0'); keep[at[i]] = Object.fromEntries(['metal', 'crystal', 'deuterium'].map((k, j) => [k, Number(c.slice(j * 3, j * 3 + 2)) * 10 ** Number(c[j * 3 + 2])])); }
        const top = Math.floor(Math.min(value * .4, hour, b ? mine0(b) : 0, mine + (at[20] ?? Infinity))); // al massimo il 40% di quello che rende, un'ora di produzione e quello che resta della spesa del giorno
        res.left = min || 1; res.good = value > 0 ? 1 : 0; res.mine = mine; res.top = top; res.lead = first ? 1 : 0; if (value && ask > top && !first) res.out = 1;
        // si offre solo nel finale: prima si alza il prezzo e basta, e chi perde non riavrà niente; chi ha già offerto paga solo la differenza
        if (value && !first && min <= 5 && !(what & 8 && !mine) && planets && mult && ask <= top) { let total = Math.min(top, ask + Math.floor(Math.min(ask * 2, (top - ask) * .15))), body = payment(total - mine, planets, mult, keep); if (!body) { total = ask; body = payment(total - mine, planets, mult, keep); } if (body && !over()) { await act('auctioneerSubmitBid', body); res.bid = total; res.paid = total - mine; res.mine = total; res.lead = 1; } else if (!body) res.poor = ask; }
      }
    } catch (e) { res.no = [res.no, `asta: ${String(e.message).slice(0, 110)}`].filter(Boolean).join('; '); }
    if (what & 4 && !over()) { // potenziamenti sulla miniera più ricca, acceleratori sul lavoro più lungo
      const bag = await stock(), now = Date.now() / 1000; if (!bag) res.inv = 0;
      const own = (Array.isArray(bag) ? bag : Object.values(bag || {})).filter(x => x.amount > 0 && /^[0-9a-f]{40}$/.test(x.ref) && good(x.imageLarge)).map(x => ({ x, k: good(x.imageLarge)[0], n: good(x.imageLarge)[1], soon: x.expiryDate > 0 && x.expiryDate - now < 129600 })); res.own = own.length;
      // dove serve adesso, o 0 se conviene aspettare: gli acceleratori quando il lavoro in corso li sfrutta tutti, i posti flotta quando mancano; chi sta per scadere si usa comunque
      const where = ({ k, n, soon }) => { const job = i => at[i + 1] >= n || (soon && at[i + 1] > 0) ? at[i] : 0; return k < 3 ? at[k] : k === 3 ? job(3) : k === 4 ? job(5) : k === 5 ? job(7) : k === 8 ? (at[11] || soon ? at[0] : 0) : k === 13 ? at[9] : k === 14 ? at[10] : k === 17 ? job(12) : k === 18 ? job(14) : at[0]; };
      const jobs = own.map(o => ({ ...o, pid: where(o) })).filter(o => o.pid > 0).sort((a, b) => a.pid - b.pid || b.n - a.n), used = new Set(); let live = null, on = 0;
      for (const o of jobs) {
        if (over()) return; const once = `${o.pid}.${o.k}`; if (used.has(once) && o.k < 10) continue;
        if (TIMED.includes(o.k)) { if (on !== o.pid) { const t = await web(`page=ajax&component=buffactivation&ajax=1&type=1&cp=${o.pid}`), inv = json(t, 'items_inventory'), d = dom(t); on = o.pid; live = inv && new Set(Object.entries(inv).filter(([u, x]) => x.timeLeft > 0 || d.querySelector(`[data-uuid="${u}"]`)).map(([, x]) => good(x.imageLarge)?.[0])); } if (!live) { res.inv = 0; continue; } if (live.has(o.k)) continue; }
        const y = JSON.parse(await web(`${SHOP}&action=getDetails&ajax=1&cp=${o.pid}`, { type: o.x.ref })), rel = dom(y.html || '').querySelector('a.activateItem.build-it')?.getAttribute('rel'), go = rel && new URL(rel, location.href); if (!go || go.origin !== location.origin || go.searchParams.get('action') !== 'activate' || go.searchParams.get('itemUuid') !== o.x.ref) continue; // solo "Attiva", mai "Compra e attiva"
        const z = JSON.parse(await web(`${go.search.slice(1)}&cp=${o.pid}`, { token: y.newAjaxToken, referrerPage: 'ingame' })); if (z.status === 'success') { used.add(once); (res.used ||= []).push(String(o.x.name || 'oggetto').slice(0, 40)); } else res.no = [res.no, `${String(o.x.name).slice(0, 40)}: ${String(z.message || 'non attivato').slice(0, 80)}`].filter(Boolean).join('; ');
      }
    }
  }
  function paid(t) { return /materia oscura|dark matter/i.test(t); }
  function link(t, n) { const x = t.match(new RegExp(`${n}\\s*=\\s*("[^"]+"|'[^']+')`))?.[1], u = x && new URL(x.slice(1, -1).replace(/\\\//g, '/').replace(/&amp;/g, '&'), location.href); return u && u.origin === location.origin && u.pathname === location.pathname ? u.search.slice(1) : ''; }
  function ticket(t) { return t.match(/["']?token["']?\s*[:=]\s*["'](\w{20,})["']/)?.[1]; }
  // Specie di un pianeta. change 0: sceglie solo se non ne ha una (quella voluta, poi la stessa del principale, poi la prima). change 1: passa a quella voluta se è già scoperta. Riporta sempre le specie disponibili; si ferma se si parla di Materia Oscura.
  async function species([pid, want, change, race], res) {
    const t = await web(`page=ingame&component=lfsettings&cp=${pid}`), d = dom(t), all = [...d.querySelectorAll('.selectLifeform')], id = e => Number(e.dataset.lifeformid), mine = all.filter(e => Number(e.dataset.planetid) === pid && id(e) > 0 && !e.classList.contains('disabled')); if (!all.length && !d.querySelector('#lfsettings')) strange(d, 'specie');
    res.can = [...new Set(mine.map(id))]; const gone = d.querySelector('#removeLifeform'); res.has = gone && !gone.classList.contains('disabled') ? 1 : 0;
    if (res.has && !change) throw new Error('il pianeta ha già una forma di vita'); const e = mine.find(e => id(e) === want) || (change ? null : mine.find(e => id(e) === race) || mine[0]); if (!e) { if (!change) strange(d, 'specie'); return; } // non ancora scoperta
    const url = link(t, 'urlSelectLifeform'), token = ticket(t); if (!token || !url || paid(e.textContent + (e.getAttribute('title') || '') + (t.match(/LOCA_LIFEFORM_SELECT_QUESTION["']?\s*:\s*"([^"]*)"/)?.[1] || ''))) strange(d, 'specie');
    const x = JSON.parse(await web(url, { lifeformId: id(e), planetId: pid, token })); if (x.status !== 'success') throw new Error(String(x.errors?.[0]?.message || x.message || 'scelta non accettata')); res.race = id(e);
  }
  // Missioni di scoperta: nessuna nave, un posto flotta l'una. Parte solo verso le posizioni che il gioco dichiara libere.
  async function discover([g, y, n], res, over) {
    const j = JSON.parse(await web('page=ingame&component=galaxy&action=fetchSolarSystemData&asJson=1', { galaxy: g, system: y })), L = Object.values(j.system?.galaxyContent || {}).map(r => [r.position, (r.availableMissions || []).find(m => Number(m.missionType) === 18)]).filter(x => x[1]); let token = j.newAjaxToken || j.token; res.sent = [];
    const ok = L.filter(x => x[1].canSend === true); res.free = ok.length; res.count = String(L[0]?.[1].discoveryCount || '').replace(/[^\d/]/g, ''); if (!ok.length) { res.why = String(L[0]?.[1].canSend || 'nessuna posizione').replace(/<[^>]+>/g, ' ').slice(0, 100); return; } if (!token) throw new Error('chiave della Galassia assente');
    for (const [p] of ok.slice(0, n)) { if (over()) return; const x = JSON.parse(await web('page=ingame&component=fleetdispatch&action=sendDiscoveryFleet&ajax=1&asJson=1', { galaxy: g, system: y, position: p, token })); token = x.newAjaxToken || token; if (!x.response?.success) { res.why = String(x.response?.message || 'non accettata').replace(/<[^>]+>/g, ' ').slice(0, 100); return; } res.sent.push(p); if (x.response.discovery?.canSendDiscovery !== undefined && x.response.discovery.canSendDiscovery !== true) { res.why = String(x.response.discovery.canSendDiscovery).slice(0, 100); return; } }
  }
  // Simulatore di combattimento del gioco: prepara una battaglia finta, la avvia, legge l'esito e la cancella. Nessuna nave si muove.
  // argomenti: simulazione già salvata (0 = nuova), ricerche mie e sue, quante mie navi, poi coppie codice e quantità
  async function arena([old, pid, h1, h2, h3, h4, h5, h6, w, s, a, dw, ds, da, n, ...l], res, over) {
    const Q = 'page=standalone&component=combatsim'; let get0 = plain, t = await plain(Q); if (!/simBackendUrl/.test(t)) { get0 = web; t = await web(Q); } const back = link(t, 'simBackendUrl'); let token = ticket(t), id = old, d = dom(t); if (!back || !token) strange(d, 'simulatore', !/simBackendUrl/.test(t) ? 'pagina senza simulatore' : !back ? 'indirizzo' : 'chiave', t);
    const go = d.querySelector('#simulateCombatPlanning'); if (paid(go ? (go.closest('gradient-button') || go).outerHTML : d.body.innerHTML)) strange(d, 'simulatore', 'nomina la Materia Oscura', t);
    const act = async (k, body, again) => { const j = JSON.parse(await web(`${back}&action=${k}`, { token, ...body })); const was = token; token = j.newAjaxToken || token; if (j.status === 'failure' && !again && token !== was) return act(k, body, 1); if (j.status === 'failure') throw new Error(String(j.errors?.[0]?.message || 'simulazione non accettata')); return j; };
    const row = x => x.querySelector(`single-simulation[data-simulation-id="${id}"]`); let one = row(d);
    if (old && !one) throw new Error('la simulazione non è più nel tuo elenco');
    if (!old) {
      const army = (from, to, W, S, A) => { const o = { resources: { metal: 0, crystal: 0, deuterium: 0 }, researches: { 109: W, 110: S, 111: A, 114: 0, 115: 0, 117: 0, 118: 0 }, buildings: { 36: 0 }, ships: {}, defenses: {}, missiles: {}, bonuses: { denCapacity: { metal: 0, crystal: 0, deuterium: 0 }, lifeformProtection: 0, moonChanceIncrease: 0, recycleAttackerFleet: 0, spaceDockExtender: 0, characterClassBooster: { 1: 0, 2: 0, 3: 0 } }, fleetspeed: 10, allianceClassId: 0, characterClassId: 0, coords: { galaxy: 1, system: 1, position: to ? 9 : 8 } }; for (let i = from; i < l.length && (to || i < n * 2); i += 2) o[l[i] < 400 ? 'ships' : 'defenses'][l[i]] = { amount: l[i + 1], weapon: 0, shield: 0, armor: 0, ...(l[i] < 400 ? { cargo: 0, speed: 0, fuel: 0 } : {}) }; return o; };
      // con una spiata il gioco importa da solo i dati miei e del nemico: ricerche, classi, bonus delle forme di vita, risorse
      let A = army(0, 0, w, s, a), D = { ...army(n * 2, 1, dw, ds, da), resources: { metal: 1000, crystal: 1000, deuterium: 1000, population: 0, food: 0 }, engineerActive: false, lootFood: false, lootModifier: .5 };
      if (pid) {
        const hex = [h1, h2, h3, h4, h5, h6].map((x, i) => Number(x).toString(16).padStart(i < 5 ? 7 : 5, '0')).join(''), at = c => { const [galaxy, system, position] = String(c).split(':').map(Number); return { galaxy, system, position }; };
        const [lang, srv] = [t.match(/js_serverlang\s*=\s*'(\w+)'/)?.[1], t.match(/js_serverid\s*=\s*'(\d+)'/)?.[1]], R = (await act('loadReport', { reportHash: `sr-${lang}-${srv}-${hex}` })).planetData?.apiDataJson, M = (await act('loadPlanet', { planetId: pid })).planetData?.apiDataJson; if (!R?.coords || !M?.coords) throw new Error('il simulatore non ha letto la spiata');
        const perk = o => Object.entries({ ...(o.ships || {}), ...(o.defenses || {}) }).filter(([, x]) => x.weapon || x.shield || x.armor).map(([k, x]) => [Number(k), x.weapon || 0, x.shield || 0, x.armor || 0]); res.mine = perk(M); res.foe = perk(R);
        const mineOf = Object.fromEntries(Object.entries(A.ships).map(([k, x]) => [k, { ...x, ...(M.ships?.[k] || {}), amount: x.amount }]));
        A = { ...M, coords: at(M.coords), ships: mineOf, defenses: {}, missiles: {}, resources: { metal: 0, crystal: 0, deuterium: 0 }, allianceClassId: M.allianceClassId || 0 };
        D = { ...R, coords: at(R.coords), ships: Object.fromEntries(Object.entries(R.ships || {}).filter(([k]) => k !== '212' && k !== '217')), defenses: { ...R.defenses }, missiles: { ...R.missiles }, fleetspeed: 10, allianceClassId: R.allianceClassId || 0, engineerActive: false, lootFood: false, lootModifier: [.5, .75, 1].find(x => Math.abs(x - dw / 100) < .01) || .5 };
      }
      const j = await act('saveSim', { simId: 0, participants: JSON.stringify({ attacker: { 0: A }, defender: { 0: D } }) }); id = Number(j.simData?.simId); if (!id) throw new Error('il gioco non ha salvato la simulazione');
      res.id = id; one = row(dom(j.simData.singleSimTemplate || '')); await act('startSim', { simId: id }).catch(async e => { await act('deleteSim', { simId: id }).catch(() => { res.kept = 1; }); res.id = 0; throw e; });
    }
    let gone = false; const drop = async () => { if (gone) return; gone = true; await act('deleteSim', { simId: id }).catch(() => { res.kept = 1; }); res.id = 0; }; // la prova non deve riempire il tuo elenco
    try {
    let done = false; for (let i = 0; i < 5 && !done && !over(); i++) { await new Promise(r => setTimeout(r, 1500)); t = await get0(Q); d = dom(t); one = row(d) || one; done = !!row(d)?.querySelector('.status.done'); } if (over()) return;
    token = ticket(t) || token; res.id = id; if (!done) { res.wait = 1; return; }
    const U = [...new Set(['sim-actions button.overlay[data-target]', 'sim-actions [data-target], button.overlay[data-target], sim-actions a[href]'].flatMap(k => [...(one?.querySelectorAll(k) || [])]).map(e => e.dataset.target || e.getAttribute('href')))].filter(u => u && !/delete|remove|share|invite/i.test(u)).map(u => new URL(u, location.href)).filter(x => x.origin === location.origin && x.pathname === location.pathname).slice(0, 3); if (!U.length) strange(d, 'esitosimulatore', 'indirizzo dell\'esito', t);
    // l'esito può arrivare un attimo dopo lo stato "finita", e per intero solo aprendo la pagina come a mano
    let page, body = '', last, data, get; for (let k = 0; k < 3 && !last && !data && !over(); k++) { if (k) await new Promise(r => setTimeout(r, 1200)); for (const x of U) for (const open of [web, plain]) {
      if (last || data || over()) break; const y = await open(x.search.slice(1)); if (y.length > body.length || !page) { body = y; page = dom(y); } const D = dom(y), raw = D.querySelector('[data-raw-combatrounds]'); get = k => { try { return JSON.parse(raw?.getAttribute(`data-raw-${k}`) || 'null'); } catch (e) { return null; } };
      const F = get('combatrounds')?.at?.(-1)?.fleets; last = Array.isArray(F) ? F : null; const c = last ? null : packed(y, 'combatData'); data = Array.isArray(c?.combatRounds) && c.combatRounds.length ? c : null;
    } }
    await drop(); if (!last && !data && /^\s*<h2>\s*not_set_yet\s*<\/h2>\s*$/.test(body)) throw new Error('il gioco non ha prodotto l\'esito di questa battaglia'); if (!last && !data) { if (!page) throw new Error('l\'esito non è arrivato in tempo'); page.body.prepend(...(one ? [one.cloneNode(true)] : [])); strange(page, 'esitosimulatore', 'esito', body); }
    if (data) { // la pagina del simulatore tiene la battaglia in una variabile; le perdite, malgrado il nome, sono già il totale fino a quel giro
      const R = data.combatRounds, sum = side => { const o = {}; for (const r of R) for (const [id, v] of Object.entries(r[`${side}LossesInThisRoundTotal`] || {})) o[id] = Math.max(o[id] || 0, Number(v) || 0); return o; }, left = side => Object.values(R.at(-1)[`${side}ShipsTotal`] || {}).reduce((a, v) => a + (Number(v) || 0), 0), a = left('attacker'), z = left('defender');
      if (!R.some(r => r.attackerShipsTotal || r.attackerLossesInThisRoundTotal)) strange(page, 'esitosimulatore', 'perdite', body);
      const pairs = o => Object.entries(o).map(([id, v]) => [Number(id), v]).filter(x => x[0] > 0 && x[1] > 0); res.A = pairs(sum('attacker')); res.D = pairs(sum('defender')); res.win = a > 0 && !z ? 'attacker' : z > 0 && !a ? 'defender' : 'draw'; if (data.loot && pid) res.loot = ['metal', 'crystal', 'deuterium'].map(k => Number(data.loot[k]) || 0); if (data.debris) res.debris = ['metal', 'crystal', 'deuterium'].map(k => Number(data.debris[k]) || 0); return;
    }
    const lost = side => last.filter(f => f.side === side).flatMap(f => f.technologies || []).map(y => [Number(y.technologyId), Number(y.destroyedTotal) || 0]); res.A = lost('attacker'); res.D = lost('defender'); res.win = get('result')?.winner || '';
    } catch (e) { await drop(); throw e; }
  }
  // Ricerca per un posto libero: quella voluta se i manufatti bastano, altrimenti quella della specie del pianeta. Mai a caso.
  // Evento Ricompense: un premio gratuito per ogni grado sbloccato con il Tritium. Si sceglie solo dove il gioco mostra il pulsante; i premi in più dello Staff di comando non si toccano.
  // shortcut: i premi si pesano dal nome, tra due sconosciuti vince il primo; con una pagina vera davanti si può usare la stessa tabella dell'asta
  async function gifts(_, res, over) {
    const LIKE = [/spazi pianeta/i, /amplificatore di risorse/i, /amplificatore di (metallo|cristallo|deuterio)/i, /materia oscura/i, /pacchetto|metallo|cristallo|deuterio|risorse/i, /slot|posti/i, /kraken|newtron|detroid/i], rank = n => (LIKE.findIndex(r => r.test(n)) + 1) || 99;
    const t = await plain('page=ingame&component=rewarding&tab=rewards&tier=1'), d = dom(t), link = (x, n) => { const m = x.match(new RegExp(`${n}["']?\\s*[:=]\\s*["']([^"']+)["']`))?.[1], u = m && new URL(m.replace(/\\\//g, '/').replace(/&amp;/g, '&'), location.href); return u && u.origin === location.origin && u.pathname === location.pathname ? u : null; };
    let token = ticket(t); const load = link(t, 'urlFetchRewards'), tiers = [...d.querySelectorAll('#rewardings .tierlist [data-tier]')].map(x => Number(x.dataset.tier)).filter(x => x > 0); if (!load || !token || !tiers.length) strange(d, 'ricompense', 'pagina', t); let last = '';
    // i compiti del giorno: si leggono per mostrarli, il coach fa già da sé quelli che coincidono con il suo lavoro
    const job = link(t, 'urlFetchTasks'), look = async () => { const j = JSON.parse(await web(`${job.search.slice(1)}&token=${token}`)); token = j.newAjaxToken || token; const p = dom(String(j.content?.[j.target] || '')); res.tasks = [...p.querySelectorAll('.rewardlist-item')].map(x => [x.querySelector('h3'), ...x.querySelectorAll('p')].map(y => y?.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join('. ').slice(0, 160)).filter(Boolean).slice(0, 12); res.trit = digits(p.querySelector('.tritiumamount')); let v = 0;
      res.jobs = [...p.querySelectorAll('.tritiumvalue, .rewardlist-item')].flatMap(x => { if (x.matches('.tritiumvalue')) { v = digits(x); return []; } const s = x.textContent.replace(/\s+/g, ' '), m = s.match(/(\d[\d.]*)\s*\/\s*(\d[\d.]*)/); return m ? [{ t: [...x.querySelectorAll('h3, p')].map(y => y.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join('. ').slice(0, 160), a: digits(m[1]), b: digits(m[2]), v }] : []; }).slice(0, 20); };
    // alcuni compiti chiedono solo di aprire una pagina: la si apre, poi si rilegge
    if (job) { await look(); let n = 0; for (const [re, q] of [[/visita.*inventario|inventario.*visit/i, 'page=ingame&component=shop'], [/visita.*galassia|apri.*galassia/i, 'page=ingame&component=galaxy'], [/(visita|apri|leggi|consulta).*(tecnologi|informazioni)/i, 'page=ajax&component=technologytree&ajax=1&technologyId=1&tab=technologyinformation']]) if (!over() && res.jobs.some(x => x.a < x.b && re.test(x.t))) { await plain(q); n++; } if (n && !over()) await look(); }
    for (const tier of tiers) {
      if (over()) return; const j = JSON.parse(await web(`${load.search.slice(1)}&tier=${tier}&token=${token}`)); token = j.newAjaxToken || token; const h = last = String(j.content?.[j.target] || ''), p = dom(h), send = link(h, 'urlSubmitReward') || link(t, 'urlSubmitReward');
      const all = [...p.querySelectorAll('.normalRewards .singleReward')].map(x => ({ id: x.dataset.id, n: (x.querySelector('h3, .name, img[alt]')?.textContent.trim() || x.querySelector('img[alt]')?.alt || x.textContent).replace(/\s+/g, ' ').trim().slice(0, 60), open: !x.hasAttribute('disabled') && !!x.querySelector('.select-button') })); (res.tiers ||= []).push([tier, all.length, all.filter(x => x.open).length]);
      const best = all.filter(x => x.open && /^\d+$/.test(x.id)).sort((a, b) => rank(a.n) - rank(b.n))[0]; if (!best || !send || over()) continue; res.seen = all.map(x => x.n);
      const y = JSON.parse(await web(send.search.slice(1), { selectedReward: best.id, selectedTier: tier, token })); token = y.newAjaxToken || token; if (y.status === 'success') (res.got ||= []).push(best.n || 'premio'); else res.no = `grado ${tier}: ${String(y.errors?.[0]?.message || y.message || 'non accettato').slice(0, 90)}`;
    }
    if (!(res.tiers || []).some(x => x[1])) { try { strange(dom(last), 'ricompense', 'premi', last); } catch (e) { res.no = res.no || 'non riconosco ancora i premi in questa pagina'; } }
  }
  // Pianeti evento: stanno alla posizione 17 e il gioco dice se si possono attaccare.
  async function hunt([g, y, n, max], res, over) {
    res.odd = []; for (let k = 0; k < n && !over(); k++) { const at = (y - 1 + k) % max + 1, j = JSON.parse(await web('page=ingame&component=galaxy&action=fetchSolarSystemData&asJson=1', { galaxy: g, system: at })); if (!j.system) throw new Error('Galassia non letta'); res.n = k + 1;
      const r = Object.values(j.system.galaxyContent || {}).find(r => Number(r.position) === 17), p = [].concat(r?.planets || []).find(p => Number(p.planetType) === 1); if (p) res.odd.push([g, at, (p.availableMissions || []).some(m => Number(m.missionType) === 1) ? 1 : 0, String(p.planetName || '').slice(0, 40)]); }
  }
  // Direttive ancora da completare: che cosa chiedono e che cosa danno. Solo lettura.
  async function duties(_, res, over) {
    const ask = id => web(`page=ajax&component=ipioverview&ajax=1&action=overviewLayer${id ? `&chapterId=${id}` : ''}`).then(dom), first = await ask(), all = [...first.querySelectorAll('.ipiChapterItem')]; if (!all.length) strange(first, 'direttive', 'elenco');
    const say = x => (x?.textContent || '').replace(/\s+/g, ' ').trim(), ids = all.filter(x => !x.classList.contains('claimed')).map(x => Number(x.querySelector('a[href]')?.getAttribute('href').match(/chapterId=(\d+)/)?.[1])).filter(Boolean); res.dir = []; res.whole = 0;
    for (const id of ids) { if (over()) return; const d = await ask(id);
      for (const x of d.querySelectorAll('.ipiTaskItem')) { if (/^(completed|collected)$/.test(x.dataset.state || '')) continue; const p = x.querySelector('.ipiTaskItemProgress');
        res.dir.push({ id: Number(x.dataset.taskid) || 0, c: id, t: (say(x.querySelector('.ipiTaskItemTitle')) || 'Compito').slice(0, 80), p: say(p).slice(0, 20), a: [...x.querySelectorAll('.ipiActionItem')].filter(y => !y.querySelector('.ipiActionCompletedMark')).map(y => say(y).slice(0, 160)).slice(0, 6), r: [0, 1, 2, 4].map(k => digits([...x.querySelectorAll('.ipiTaskItemRewards .resourceReward')].find(y => y.classList.contains(`resource-${k}`)))) }); } }
    res.whole = 1;
  }
  // Scanner di anomalie: ritira i premi, tiene acceso il litio, fa la scansione. Stesse richieste dei pulsanti del gioco; darkMatterPrice non parte mai, quindi non spende Materia Oscura.
  // shortcut: le missioni trovate si leggono soltanto; si accettano quando la struttura vera delle schede è nota
  // Le missioni trovate, senza il luogo: genere, livello, durata, ondate, litio da pagare e premi.
  function cards(d) { return [...d.querySelectorAll('.scannerResultCard')].slice(0, 6).map(x => { const c = [...(x.querySelector('.scannerResultRow:not(.header)')?.querySelectorAll(':scope > .cell') || [])].map(y => y.textContent.replace(/\s+/g, ' ').trim()), w = k => digits(x.querySelector(`.rewardLine .${k}`)?.closest('.rewardLine')?.querySelector('.rewardAmount')), h = (c[2] || '').match(/(\d+)h\s*(\d+)?/);
    return { t: (x.querySelector('.scannerResultName')?.textContent || '').trim().slice(0, 50), pvp: x.querySelector('.scannerResultTitle .pvp') ? 1 : 0, give: x.querySelector('.titleTypeIcon.delivery') ? 1 : 0, l: digits(c[0]), h: h ? +h[1] + (+h[2] || 0) / 60 : 0, w: digits(c[3]), li: digits(c[6]), r: [w('metal'), w('crystal'), w('deuterium')] }; }); }
  async function anomalies([fuel, scan], res, over) {
    const t = await plain('page=ingame&component=orion&tab=missions'), C = 'page=ingame&component=orion'; let token = ticket(t); if (!token || !/\borionActionUrl\b/.test(t)) strange(dom(t), 'orion', 'pagina', t); if (/orionHasLocalScanner\s*=\s*false/.test(t)) throw new Error('su questo pianeta manca lo Scanner');
    const tab = async (k, action) => { const x = await web(`${C}&ajax=1&action=${action}`, { tab: k, token }), j = JSON.parse(x); token = j.newAjaxToken || token; const h = String(j.content?.orion || ''), d = dom(h); if (!h) throw new Error(`scheda ${k} vuota`); (res.pages ||= []).push(outline(d.body, `orion ${k}`).slice(0, 12000)); return { h, d }; };
    const act = async (action, body = {}) => { const j = JSON.parse(await web(`${C}&asJson=1&action=${action}`, { ...body, token })); token = j.newAjaxToken || token; return j; }, said = j => String(j.errors?.[0]?.message || j.message || 'non accettato').slice(0, 90);
    const M = await tab('missions', 'fetchMissions'); res.open = M.d.querySelectorAll('.anomalyMission').length;
    const ids = [...new Set([...M.d.querySelectorAll('.directCollect, [data-overlay-class*="ollectRewards"], [href*="ollectRewards"]')].filter(e => !e.disabled && !/disabled/.test(e.className) && !/dark.?matter/i.test(e.outerHTML)).map(e => Number(e.dataset.spaceObjectId || e.closest('[data-space-object-id]')?.dataset.spaceObjectId)).filter(x => x > 0))];
    for (const id of ids) { if (over()) return; const j = await act('collectRewards', { spaceObjectId: id }); if (j.status === 'success') res.won = (res.won || 0) + 1; else res.no = `premio: ${said(j)}`; }
    if (over()) return; const L = await tab('lithiumproduction', 'fetchLithiumProduction'), at = L.h.search(/optionsAvailableForLithiumConversion\s*=\s*\[/), raw = at < 0 ? '' : L.h.slice(L.h.indexOf('[', at)); let list = null;
    for (let i = raw.indexOf(']'); i > 0 && !list; i = raw.indexOf(']', i + 1)) try { list = JSON.parse(raw.slice(0, i + 1)); } catch (e) { /* la parentesi era interna */ }
    const live = /lithiumConversionActive\s*=\s*(true|1)\b/.test(L.h), d = list?.find(x => /deut/i.test(`${x.id} ${x.name || ''}`)), top = d && Math.max(0, ...Object.keys(d.valuesPerWorkload || {}).map(Number).filter(x => x > 0)), to = /startLithiumConversionURL/.test(L.h) && !/lithiumConversionLocked\s*=\s*true/.test(L.h), u = to && new URL(`${location.pathname}?${C}&asJson=1&action=startLithiumConversion`, location.href); res.conv = list ? list.map(x => [String(x.id).slice(0, 20), x.selected ? 1 : 0, x.workload || 0, x.disabled ? 1 : 0, Object.entries(x.valuesPerWorkload || {}).slice(-1)[0]]) : null;
    if (fuel && d && top && !d.disabled && u && u.origin === location.origin && u.pathname === location.pathname && !(live && (!d.selected || d.workload === top)) && !over()) { // una conversione scelta da te non si cambia
      const j = JSON.parse(await web(u.search.slice(1), { lithiumConvertingResource: d.id, lithiumConvertingWorkload: top, token })); token = j.newAjaxToken || token; if (j.status === 'success') res.lit = d.valuesPerWorkload[top]?.production || 1; else res.no = `litio: ${said(j)}`; }
    if (over()) return; const S = await tab('scanner', 'fetchScanner'), lv = Number(S.d.querySelector('#anomalyLevelInput')?.dataset.max) || 1, range = Number(S.d.querySelector('.scannerRangeSelected')?.dataset.value) || 0, c = await act('fetchScanCost', { anomalyQuantity: lv, scannerRange: range }); res.li = Math.floor(c.currentLithium || 0); res.cost = c.scanCost || 0; res.hour = c.lithiumPerHour || 0; res.level = lv; res.found = S.d.querySelectorAll('.scannerResultCard').length; res.cards = cards(S.d);
    if (scan && (!res.found || scan === 2) && range && res.cost > 0 && res.li >= 3 * res.cost && !over()) { const j = await act('performScan', { anomalyQuantity: lv, range, force: 0 }); if (j.status === 'success') { const r = dom(String(j.returnAjaxList || '')); res.found = r.querySelectorAll('.scannerResultCard').length; res.scanned = 1; res.cards = cards(r); res.pages.push(outline(r.body, 'orion risultati').slice(0, 14000)); } else res.no = `scansione: ${said(j)}`; }
    if (!over()) await tab('controlcenter', 'fetchControlCenter').catch(() => {});
    if (!over()) { const w = dom(await web('page=ajax&component=ipioverview&ajax=1&action=overviewLayer')); res.pages.push(outline(w.body, 'direttive elenco').slice(0, 12000)); }
  }
  // Novità del gioco: avvisi pubblicati e voci di menu mai viste. Legge e basta; di una pagina nuova raccoglie la struttura.
  async function news([, ...ids], res, over) {
    const MENU = ['overview', 'supplies', 'lfbuildings', 'lfresearch', 'lfsettings', 'facilities', 'trader', 'research', 'shipyard', 'defenses', 'fleetdispatch', 'movement', 'galaxy', 'empire', 'alliance', 'combatsim', 'officersmess', 'shop', 'rewarding', 'resourcesettings', 'technologytree', 'characterclassselection', 'highscore', 'messages', 'notices', 'preferences', 'payment', 'buddies', 'search', 'support', 'logout', 'productionqueue', 'playerprofile', 'eventlist', 'ipioverview', 'ruleslayer', 'serversettings', 'jumpgate', 'phalanx', 'changenick', 'chat'];
    const d = dom(await plain('page=ingame&component=overview')), L = [...d.querySelectorAll('#links a[href*="component="], #menuTable a[href*="component="]')].map(a => { const u = new URL(a.getAttribute('href'), location.href); return [u.searchParams.get('component'), a.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), u]; }); if (!L.length) throw new Error('menu non letto');
    res.menu = [...new Map(L.filter(x => !MENU.includes(x[0])).map(x => [x[0], x[1] || x[0]]).reverse())]; const t = await web('page=ajax&component=announcement&ajax=1').catch(() => ''); let a = t; try { const j = JSON.parse(t); a = j.html || j.content || ''; } catch (e) { /* è già una pagina */ } if (typeof a === 'object') a = Object.values(a).join(' ');
    const b = dom(a); b.querySelectorAll('script, style').forEach(x => x.remove()); res.say = b.body.textContent.replace(/\s+/g, ' ').trim().slice(0, 1200); if (/^(<!|<html)/i.test(a.trim()) && b.querySelector('#links, #menuTable')) res.say = ''; // ha risposto con la pagina intera: nessun avviso
    const x = L.find(x => !MENU.includes(x[0]) && x[2].origin === location.origin && x[2].pathname === location.pathname && /^(ingame|standalone)$/.test(x[2].searchParams.get('page')) && !x[2].searchParams.has('action')); if (x && !over()) { const p = dom(await plain(x[2].search.slice(1))); try { sessionStorage.coachOutline = outline(p.querySelector('#middle') || p.body, x[0]); } catch (e) { /* resta senza pagina */ } }
    if (!over()) await season(res).catch(() => {});
    if (!over()) await friends(res).catch(() => {});
    if (!over()) await panel(res).catch(() => {});
    res.cards = []; for (const id of ids) { if (over()) break; const t = card(await web(`page=ajax&component=technologytree&ajax=1&technologyId=${id}&tab=technologyinformation`).catch(() => '')); if (t) res.cards.push([id, t]); }
  }
  // Lista amici: solo i nomi, per non spiarli né attaccarli mai. La tabella delle richieste in attesa resta fuori.
  // shortcut: si prendono tutti i testi delle celle, e l'app tiene quelli che sono nomi di giocatori; con una pagina vera davanti si legge la colonna giusta
  async function friends(res) {
    const d = dom(await plain('page=ingame&component=buddies')), t = d.querySelector('table#buddylist, #buddylist table') || [...d.querySelectorAll('table')].find(x => !x.closest('.js_accordion, .js_tabs') && /\[\d+:\d+:\d+\]/.test(x.textContent)); if (!t) { const b = d.querySelector('#buddiescomponent, #middle'); if (b) try { sessionStorage.coachOutline ||= outline(b, 'amici'); } catch (e) { /* resta senza pagina */ } return; }
    res.pals = [...new Set([...t.querySelectorAll('td')].flatMap(x => [x, ...x.querySelectorAll('span, a')]).map(x => x.textContent.replace(/\s+/g, ' ').trim()).filter(x => x && x.length <= 30))].slice(0, 300);
  }
  // Scheda ufficiale (il punto interrogativo) di un edificio, una ricerca o una nave: testo e tabella dei livelli.
  function card(t) {
    try { t = Object.values(JSON.parse(t).content || {}).join(' '); } catch (e) { /* è già HTML */ }
    const b = dom(t).querySelector('.technologyinformation .information, .technologyinformation'); if (!b) return ''; b.querySelectorAll('script, style').forEach(x => x.remove()); b.querySelectorAll('tr').forEach(x => x.append(' ; ')); b.querySelectorAll('td, th, li, p, br').forEach(x => x.after(' '));
    return b.textContent.replace(/\s+/g, ' ').trim().slice(0, 1500);
  }
  // Pannello delle anomalie: solo lettura. Il collegamento compare nel dettaglio dello Scanner quando è almeno al livello 1.
  async function panel(res) {
    const t = await web('page=ingame&component=facilities&ajax=1&action=getDetails&technology=45'), h = JSON.parse(t)?.content?.technologydetails; if (typeof h !== 'string') return; const d = dom(h);
    if (d.querySelector('.level')?.dataset.value) res.scan = d.querySelector('#technologydetails')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 500);
    const u = [...d.querySelectorAll('[href], [data-target], [data-url]')].map(x => { try { return new URL(x.getAttribute('data-target') || x.getAttribute('data-url') || x.getAttribute('href'), location.href); } catch (e) { return null; } }).find(u => u && u.origin === location.origin && u.pathname === location.pathname && u.searchParams.get('component') && !/^(technologytree|facilities|shop|premium|payment|officersmess|buffactivation)$/.test(u.searchParams.get('component')) && !u.searchParams.has('action'));
    if (u) { const p = dom(await plain(u.search.slice(1))); try { sessionStorage.coachOutline = outline(p.querySelector('#middle') || p.body, 'anomalie'); } catch (e) { /* resta senza pagina */ } }
  }
  // Obiettivi di stagione: la scheda del profilo li carica a parte. Solo lettura; la struttura si raccoglie una volta, per leggere anche il resto.
  // shortcut: nomi e avanzamento si prendono dal testo di ogni riquadro; con una pagina vera davanti si leggono i campi giusti
  async function season(res) {
    const u = link(await plain('page=ingame&component=playerprofile'), 'achievementsFetchUrl'); if (!u) return; const j = JSON.parse(await web(u)), h = j?.content?.playerprofile; if (typeof h !== 'string') return;
    const d = dom(h), box = d.querySelector('[id^="achievementContentList_season"]'), on = !!(box || d.querySelector('[data-achievement-category-id^="season"]')), end = Number(box?.dataset.expiryTimestamp) || 0; d.querySelectorAll('script, style').forEach(x => x.remove());
    res.goals = { on, end: end > 1e12 ? end : end > 1e9 ? end * 1000 : end ? Date.now() + end * 1000 : 0, L: [...(box || d).querySelectorAll('[id^="achievementOverviewAchievementHolder_"]')].slice(0, 30).map(x => ({ id: x.id.split('_').pop().slice(0, 30), t: x.textContent.replace(/\s+/g, ' ').trim().slice(0, 220) })) };
    if (on) try { sessionStorage.coachOutline ||= outline(box || d.body, 'stagione'); } catch (e) { /* resta senza pagina */ }
  }
  async function slotPick([pid, slot, want], res) {
    const t = await web(`page=ajax&component=lfresearchlayer&overlay=1&slotNumber=${slot}&planetId=${pid}`), d = dom(t), fit = e => e && Number(e.dataset.slotNumber) === slot && Number(e.dataset.planetId ?? e.dataset.planetid) === pid && !paid(e.outerHTML), a = want && [...d.querySelectorAll('.selectArtifacts')].find(e => Number(e.dataset.technologyId) === want && e.dataset.enabled === 'true' && fit(e)), own = d.querySelector('#selectTechnology'), e = a || own, url = link(t, a ? 'urlSelectArtifacts' : 'urlSelect100'), token = ticket(t);
    if (!fit(e) || !url || !token) strange(d, 'ricercaspecie');
    const x = JSON.parse(await web(url, { token, slotNumber: slot, planetId: pid, ...(a ? { technologyId: want } : {}) })); if (x.status !== 'success') throw new Error(String(x.errors?.[0]?.message || x.message || 'scelta non accettata')); res.name = String(e.dataset.name || '').slice(0, 60); res.art = a ? digits(e.dataset.artifactsCost) : 0;
  }
  async function missiles([g, y, z, type, n, prio], res) {
    const d = dom(await web(`page=ajax&component=missileattacklayer&galaxy=${g}&system=${y}&position=${z}&planetType=${type}`)), inp = d.querySelector('input[name="missileCount"]'), token = d.querySelector('input[name="token"]')?.value, max = Number(inp?.dataset.max) || 0;
    if (!inp || !token) { if (d.querySelector('#rocketattack')) strange(d, 'missili'); throw new Error('il gioco non apre la finestra dei missili per questo bersaglio'); } if (max < n) throw new Error(`missili disponibili ${max}, ne servono ${n}`);
    const x = JSON.parse(await web(local(d.querySelector('#rocketForm')?.getAttribute('action')) || 'page=componentOnly&component=fleetdispatch&action=sendMissiles&asJson=1', { galaxy: g, system: y, position: z, type, token, missileCount: n, missilePrimaryTarget: prio }));
    if (!accepted(x)) throw denied(x, 'lancio non accettato'); res.sent = n; res.sec = Number(d.querySelector('#timer')?.dataset.duration) || 0;
  }
  async function phalanx([g, y, z], res) {
    const token = window.token || [...document.scripts].map(x => x.textContent.match(/\btoken\s*=\s*["'](\w{20,})["']/)?.[1]).find(Boolean) || '', raw = await web(`page=ajax&component=phalanx&galaxy=${g}&system=${y}&position=${z}&ajax=1&token=${token}`), d = dom(raw), box = d.querySelector('#phalanxEventContent'), at = (r, c) => r.querySelector(c)?.textContent.match(/\d+:\d+:\d+/)?.[0] || '';
    if (!box) { if (d.querySelector('#phalanxWrap')) strange(d, 'falange'); const said = raw.match(/showNotification\(\s*("(?:[^"\\]|\\.)*")/)?.[1]; throw new Error((said ? JSON.parse(said) : d.body.textContent.replace(/\s+/g, ' ').trim()).slice(0, 100) || 'la falange non risponde'); }
    const L = [...d.querySelectorAll('.eventFleet[data-arrival-time]')]; if (!L.length && /deut/i.test(box.textContent)) throw new Error('deuterio insufficiente sulla luna');
    res.fleets = L.slice(0, 25).map(r => ({ m: Number(r.dataset.missionType), back: /^(1|true)$/.test(r.dataset.returnFlight || ''), at: Number(r.dataset.arrivalTime) * 1000, from: at(r, '.coordsOrigin'), to: at(r, '.destCoords'), n: digits(r.querySelector('.detailsFleet')) }));
  }
  async function jump([to], res) {
    const t = await web('page=ajax&component=jumpgate&overlay=1&ajax=1'), d = dom(t), wait = t.match(/#cooldown["']\),\s*(\d+)/)?.[1]; if (wait) { res.wait = Number(wait); throw new Error(`portale in ricarica per ${Math.ceil(wait / 60)} minuti`); }
    const token = d.querySelector('input[name="token"]')?.value, ok = [...d.querySelectorAll('select[name="targetSpaceObjectId"] option')].some(o => Number(o.value) === to); if (!token || !d.querySelector('#jumpgateForm')) { if (d.querySelector('#jumpgate')) strange(d, 'portale'); throw new Error('portale non trovato'); } if (!ok) throw new Error('la luna di arrivo non è tra quelle del portale');
    const body = { token, targetSpaceObjectId: to }; let n = 0; for (const i of d.querySelectorAll('input[name^="ship_"][rel]')) { const x = digits(i.getAttribute('rel')); if (x) { body[i.name] = x; n += x; } } if (!n) throw new Error('nessuna nave sulla luna');
    const x = JSON.parse(await web(local(d.querySelector('.js_executeJumpButton')?.dataset.url) || 'page=componentOnly&component=jumpgate&action=executeJump&asJson=1', body)); if (!accepted(x)) throw denied(x, 'salto non accettato'); res.ships = n;
  }
  function acs() { return [...document.querySelectorAll('select[name="acsValues"] option')].map(o => [o.value.split('#'), Number(o.dataset.arrivalTime) * 1000, o.textContent.trim().slice(0, 30)]).filter(x => x[0].length >= 6).map(([v, at, n]) => ({ to: v.slice(0, 3).join(':'), type: Number(v[3]), id: Number(v[5]), at, n })); }
  async function groups(a, res) { res.groups = acs(); }
  // Crea un gruppo con un attacco già in volo e invita i giocatori indicati con il loro numero.
  async function union([g, y, z, ...who], res) {
    const to = [g, y, z].join(':'), d = dom(await web('page=ingame&component=movement')), f = [...d.querySelectorAll('.fleetDetails[id^="fleet"]')].find(x => [1, 2].includes(Number(x.dataset.missionType)) && !/^(1|true)$/.test(x.dataset.returnFlight || '') && x.querySelector('.destinationCoords')?.textContent.includes(to)); if (!f) throw new Error('attacco in volo non trovato nei Movimenti');
    const href = f.querySelector('a[href*="unionOverlay"], a[href*="federationlayer"]')?.getAttribute('href'); if (!href) { try { sessionStorage.coachOutline = outline(f, 'gruppo'); } catch (e) { /* resta senza pagina */ } throw new Error('per questo volo il gioco non offre il gruppo'); }
    const names = new Map([...new DOMParser().parseFromString(await fetch('/api/players.xml').then(x => x.text()), 'text/xml').querySelectorAll('player')].map(x => [Number(x.getAttribute('id')), x.getAttribute('name')])), add = who.map(x => names.get(x)).filter(Boolean); if (!add.length) throw new Error('nessun giocatore da invitare');
    const q = new URL(href, location.href), p = dom(await web(q.search.slice(1))), form = p.querySelector('#unionform'), inp = form?.querySelector('[name="unionUsers"]'); if (!inp) strange(p, 'gruppo');
    const body = Object.fromEntries(new FormData(form)); body.unionUsers = [...new Set([...String(inp.value).split(';'), ...[...p.querySelectorAll('#participantselect li')].map(x => x.getAttribute('ref')), ...add])].filter(Boolean).slice(0, 6).join(';');
    const to2 = local(form.getAttribute('action')), x = JSON.parse(await web(to2 ? `${to2}${/action=unionChange/.test(to2) ? '' : '&action=unionChange'}` : 'page=ingame&component=movement&action=unionChange&asJson=1', body)); if (!accepted(x)) throw denied(x, 'gruppo non accettato'); res.union = Number(x.unionId || x.unionID) || 1; res.who = add;
  }
  // Ora del server, letta dall'intestazione della pagina: serve per richiami al secondo.
  const serverNow = () => { const ts = Number(document.querySelector('meta[name="ogame-timestamp"]')?.content) * 1000, nav = performance.getEntriesByType?.('navigation')[0]; return ts > 0 ? ts + 500 + Date.now() - (performance.timeOrigin + (nav?.responseStart || 0)) : Date.now(); };
  if (window.coachDo) { // autopilota acceso dal giocatore: avvia una voce sola, e solo se la pagina conferma che si può
    const { t, n, l } = window.coachDo; window.coachDo = null;
    if (t === 0 && n === -9) { try { localStorage.coachPace = Math.min(30, Math.max(0, l)); } catch (e) { /* senza memoria: nessuna pausa */ } return 'ok'; } // pausa scelta dal giocatore per seguire le azioni
    rest();
    if (n === 0) { // richiamo di una flotta: solo dalla pagina Movimenti e solo all'andata
      const f = document.getElementById('fleet' + t), a = f && !/^(1|true)$/.test(f.dataset.returnFlight || '') && f.querySelector('.reversal a'); if (args.get('component') !== 'movement' || !a) { why('volo non trovato o non richiamabile'); return 'no'; }
      const w = l > 0 ? l * 1000 - serverNow() : 0; if (w > 15000 || (l > 0 && w < -1500)) { why(w > 0 ? 'troppo presto per il richiamo' : 'secondo del richiamo passato'); return 'no'; } // imboscata: il secondo esatto decide quando la flotta torna a terra
      // dopo un richiamo riuscito il gioco ridisegna solo un pezzo di pagina: il coach non se ne accorgeva e lo dava per fallito. Qui si legge la risposta; col codice scaduto si riprova una volta con quello nuovo
      const u = a.dataset.recallAction && new URL(a.dataset.recallAction, location.href), ask = async () => {
        if (!u || u.origin !== location.origin || u.searchParams.get('action') !== 'recallFleet' || Number(u.searchParams.get('fleetId')) !== t) return a.click();
        let k = typeof token === 'string' ? token : ''; for (let i = 0; i < 2; i++) { const x = JSON.parse(await web(u.search.slice(1), { token: k })); if (x.status === 'success') return location.reload(); if (i || !x.newAjaxToken) throw denied(x, 'richiamo non accettato'); k = x.newAjaxToken; }
      }, go = () => ask().catch(e => why(`richiamo: ${e.message}`));
      if (w > 300) setTimeout(go, w - 300); else go(); return 'via';
    }
    if (n === -1 && (t === 36 || t === 34)) { dockWork(t, l); return 'via'; }
    if (n === -3) { rename(t, l).catch(e => why(String(e.message || 'il nome non è stato cambiato'))); return 'via'; }
    if (n === -2) { prizes().catch(() => why('Direttive: il gioco non ha risposto')); return 'via'; }
    const li = document.querySelector(`li.technology[data-technology="${t}"]`), lv = Number(li?.querySelector('.level[data-value]')?.dataset.value);
    if (!li || li.dataset.status !== 'on' || window.planetMoveInProgress || (l > 0 && lv !== l - 1)) { why(!li ? `voce ${t} assente dalla pagina` : li.dataset.status !== 'on' ? `voce ${t} non avviabile (stato ${li.dataset.status})` : window.planetMoveInProgress ? 'spostamento del pianeta in corso' : `livello in pagina ${lv}, atteso ${l - 1}`); return 'no'; }
    if (typeof buildListActionBuild === 'function' && typeof scheduleBuildListEntryUrl !== 'undefined') { answer(); buildListActionBuild(t, n, 1); return 'via'; } // la stessa funzione del pulsante Migliora
    const b = n === 1 && li.querySelector('button.upgrade'); if (!b || b.disabled) { why('pulsante Migliora assente'); return 'no'; }
    answer(); b.click(); return 'via';
  }
  const meta = k => document.querySelector(`meta[name="ogame-${k}"]`)?.content;
  phone(); ads();
  if (!meta('planet-id')) return null;
  // La pagina si aggiorna da sola quando il giocatore torna nell'app (la lettura, ogni 3 s, si era fermata) o quando finisce una coda. Mai a tempo.
  const seen = window.coachSeen, away = seen ? Date.now() - seen : 0;
  window.coachSeen = Date.now();
  const reload = why => {
    const a = document.activeElement, u = new URL(location.href), flt = u.searchParams.get('component') === 'fleetdispatch';
    if (u.searchParams.has('action') || u.searchParams.has('token')) return false;
    if (flt && away < 600000) return false; // invio in preparazione
    if (a && a.matches('input:not([type=checkbox]):not([type=button]), textarea') && a.value && away < 600000) return false;
    try { if (sessionStorage.coachReload === why) return false; sessionStorage.coachReload = why; } catch (e) { return false; } // una volta sola per motivo
    u.hash = ''; location.replace(u.href);
    return true;
  };
  // Unirsi a un gruppo: il pacchetto installato non conosce questa missione, quindi la pagina si riapre con quella giusta e l'invio prosegue da sola.
  if (extra[0] === 5 && extra[7] === 2 && args.get('mission') === '1' && window.coachSend) { window.coachSend = false; try { sessionStorage.coachJoin = String(extra[6]); } catch (e) { return 'no'; } location.replace(location.href.replace('&mission=1', '&mission=2')); return 'via'; }
  if (extra[0] === 5) loadFleet(extra);
  if (window.coachPilot && args.get('mission') === '2' && extra[0] === 5) { let k = ''; try { k = sessionStorage.coachJoin || ''; } catch (e) { /* senza memoria non si parte */ } if (k && k === String(extra[6])) { try { sessionStorage.coachJoin = ''; } catch (e) { return 'no'; } window.coachJoining = Date.now(); sendFleet(); } if (window.coachJoining && Date.now() - window.coachJoining < 17000) return 'wait'; }
  if (window.coachSend) { window.coachSend = false; sendFleet(); }
  const goal = location.hash.match(/^#coach=(\d+)\.(\d+)\.(\d+)$/);
  if (goal && +goal[1]) showTech(...goal.slice(1).map(Number));
  if (away > 15000 && reload('back' + seen)) return null;
  const IDS = { 1: 'metal', 2: 'crystal', 3: 'deut', 4: 'solar', 12: 'fusion', 14: 'robot', 15: 'nanite', 21: 'shipyard', 22: 'mStore', 23: 'cStore', 24: 'dStore', 31: 'lab', 33: 'terraformer', 44: 'silo', 34: 'depot', 36: 'dock', 45: 'scanner', 41: 'lunarBase', 42: 'phalanx', 43: 'jumpGate',
    106: 'spy', 108: 'computer', 109: 'weapon', 110: 'shield', 111: 'armour', 113: 'energy', 114: 'hyper', 115: 'combustion', 117: 'impulse', 118: 'hyperDrive', 120: 'laser', 121: 'ion', 122: 'plasma', 123: 'network', 124: 'astro', 199: 'graviton',
    202: 'smallCargo', 203: 'largeCargo', 204: 'lightFighter', 205: 'heavyFighter', 206: 'cruiser', 207: 'battleship', 208: 'colony', 209: 'recycler', 210: 'probe', 211: 'bomber', 212: 'sat', 213: 'destroyer', 214: 'deathstar', 215: 'battlecruiser', 217: 'crawler', 218: 'reaper', 219: 'pathfinder',
    401: 'rocket', 402: 'lightLaser', 403: 'heavyLaser', 404: 'gauss', 405: 'ionCannon', 406: 'plasmaCannon', 407: 'smallDome', 408: 'largeDome', 502: 'abm', 503: 'ipm' };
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
  out.made = Math.round(performance.timeOrigin);
  // senza navi la pagina Flotta mostra solo un avviso e nessun elenco: sono zero, non "non lo so"
  if (args.get('component') === 'fleetdispatch' && !document.querySelector('li.technology[data-technology]') && /non ci sono navi su quest/i.test(document.querySelector('#warning')?.textContent || '')) for (const [t, id] of Object.entries(IDS)) if (t > 201 && t < 220 && t !== '212' && t !== '217') out.levels[id] = 0;

  const lf = [...document.querySelectorAll('li[data-technology]')].filter(li => /^1[1-4][12]\d\d$/.test(li.dataset.technology));
  const slots = [1, 2, 3].flatMap(t => [...document.querySelectorAll(`div.tier${t}Container li`)].map((li, i) => ({ n: (t - 1) * 6 + i + 1, free: !Number(li.dataset.technology) && !!li.querySelector('.research-allowed') })));
  if (slots.length) out.slot = slots.find(x => x.free)?.n || 0; // posto di ricerca aperto e ancora da scegliere
  if (lf.length) out.lf = lf.map(li => ({ t: Number(li.dataset.technology), n: li.getAttribute('aria-label') || '', v: Number(li.querySelector('.level[data-value]')?.dataset.value || 0), on: li.dataset.status !== 'off' }));
  const dir = document.querySelector('.ipiHintCollect');
  out.directives = dir ? parseInt(dir.textContent, 10) || 0 : 0;
  out.prize = !!document.querySelector('a[href*="component=rewarding"]'); // evento con ricompense aperto

  const cc = document.querySelector('#characterclass .characterclass');
  if (cc) out.cls = cc.classList.contains('miner') ? 'collector' : cc.classList.contains('warrior') ? 'general' : cc.classList.contains('explorer') ? 'explorer' : 'none';

  for (const d of document.querySelectorAll('#planetList .smallplanet')) {
    const a = d.querySelector('a.planetlink') || d.querySelector('a'), txt = a ? [...a.attributes].map(x => x.value).join(' ') : '';
    const t = txt.match(/(-?\d+)\s*°\s*C[^\d°-]*(-?\d+)\s*°\s*C/);
    out.planets.push({ pid: d.id.replace('planet-', ''), name: d.querySelector('.planet-name')?.textContent.trim() || 'Pianeta', at: d.querySelector('.planet-koords')?.textContent.replace(/[^\d:]/g, '') || '', temp: t ? Number(t[2]) : null, wreck: !!d.querySelector('.wreckFieldIcon'), fields: (f => f && { used: Number(f[1]), max: Number(f[2]) })(txt.match(/\((\d+)\s*\/\s*(\d+)\)/)) || null,
      moon: (m => { if (!m) return null; const x = [...m.attributes].map(y => y.value).join(' '), id = x.match(/cp=(\d+)/), f = x.match(/\((\d+)\s*\/\s*(\d+)\)/); return id && { id: id[1], fields: f && { used: Number(f[1]), max: Number(f[2]) } }; })(d.querySelector('a.moonlink')) });
  }

  const sNow = (Date.now() + (window.timeDiff || 0) + (window.timeZoneDiffSeconds || 0) * 1000) / 1000;
  for (const [q, name] of [['b', 'building'], ['r', 'research']]) {
    const box = document.getElementById(`productionbox${name}component`);
    if (!box) continue; // questa pagina non mostra la coda: non so nulla
    const end = box.innerHTML.match(new RegExp(`var restTime${name} = (\\d+) -`)) || box.innerHTML.match(/data-end="(\d+)"/), id = box.innerHTML.match(new RegExp(`cancel${name}\\((\\d+),`));
    const n = box.querySelector('.level')?.textContent.match(/\d+/);
    if (end && Number(end[1]) + 2 < sNow && reload(q + end[1])) return null;
    if (!(end && id && n) && box.querySelector('time, .countdown, [onclick*="cancel"]')) continue; // lavoro in corso ma scritto in un modo che non conosco
    out.queues[q] = end && id && n && IDS[id[1]] ? { id: IDS[id[1]], n: Number(n[0]), left: Number(end[1]) - sNow, span: Number(end[1]) - Number(box.innerHTML.match(/data-start="(\d+)"/)?.[1]) || 0 } : null;
  }

  // fine dei lavori delle forme di vita, edifici e ricerca: serve per gli acceleratori
  const lfEnd = ['lfbuilding', 'lfresearch'].map(k => { const e = [...document.querySelectorAll(`.${k}Countdown[data-end]`)].map(x => Number(x.dataset.end) - sNow).filter(x => x > 0); return e.length ? Math.max(...e) : document.getElementById(`productionbox${k}component`) || new URLSearchParams(location.search).get('component') === `${k}s`.replace('researchs', 'research') ? 0 : null; }); if (lfEnd.some(x => x !== null)) out.lfEnd = lfEnd;
  for (const li of lf) if (li.dataset.status === 'active' && Number(li.dataset.end) > sNow) out.lf.find(x => x.t === Number(li.dataset.technology)).up = Math.round(Number(li.dataset.end) - sNow); // secondi alla fine del livello in costruzione

  // la voce in costruzione nella griglia della pagina: vale anche quando il riquadro della coda manca o è scritto diversamente
  const comp = new URLSearchParams(location.search).get('component');
  if (comp === 'shipyard' || comp === 'defenses') out.queues.s = null;
  for (const li of document.querySelectorAll('li.technology[data-technology]')) {
    if (li.dataset.status !== 'active' && !li.querySelector('.targetlevel, .targetamount')) continue;
    const t = Number(li.dataset.technology), id = IDS[t], q = t < 100 ? 'b' : t < 200 ? 'r' : 's', num = k => Number(li.querySelector(k)?.dataset.value);
    if (!id || out.queues[q]) continue;
    const e = Number(li.dataset.end || li.querySelector('[data-end]')?.dataset.end), span = e - Number(li.dataset.start || li.querySelector('[data-start]')?.dataset.start), left = e - sNow;
    const n = q === 's' ? num('.targetamount') - num('.amount') : num('.targetlevel') || num('.level') + 1;
    if (n > 0) out.queues[q] = { id, n, left: left > 0 && left <= (span || 0) + 60 ? left : 60, span: span || 0 }; // orologio non credibile: resta in corso finché la pagina lo mostra
  }

  // autopilota: rapporti e Galassia arrivano dopo la pagina, si aspetta che ci siano
  if (window.coachPilot && !window.coachSend) { try { if (Date.now() < Number(sessionStorage.coachRest)) return 'wait'; sessionStorage.removeItem('coachRest'); } catch (e) { /* senza memoria: nessuna pausa */ } }
  if (window.coachPilot && (comp === 'messages' || comp === 'galaxy') && (window.coachWait = (window.coachWait || 0) + 1) < 9) {
    if (comp === 'messages') {
      const tab = goal && [21, 22].includes(Number(goal[2])) ? Number(goal[2]) : 20, t = document.querySelector(`.innerTabItem[data-subtab-id="${tab}"]`); // 20 Spionaggio, 21 Battaglie, 22 Spedizioni
      if (t && !t.classList.contains('active')) { if (!window.coachTab && typeof ogame !== 'undefined') { window.coachTab = true; ogame.messages.loadSubTab(tab); } return 'wait'; }
      // l'ordine scelto per le spiate resta salvato nel gioco: se non è per data, la prima pagina non mostra più i rapporti nuovi. Si rimette per data e si aspetta l'elenco nuovo
      if (tab === 20 && !window.coachSorted && typeof submitMessagesFiltersSortByAndOrderBackend === 'function' && document.querySelector('#filteredHeadersContainer .sortBy, #messagesFiltersSortOrder.ascending')) {
        window.coachSorted = 1; for (const e of document.querySelectorAll('#filteredHeadersContainer .sortBy')) e.classList.remove('sortBy'); document.getElementById('messagesFiltersSortOrder')?.classList.replace('ascending', 'descending');
        for (const e of document.querySelectorAll('.messagesHolder .msg')) e.dataset.coachOld = 1; submitMessagesFiltersSortByAndOrderBackend('', 'descending'); return 'wait';
      }
      if (tab === 20 && window.coachWait < 8 && document.querySelector('.msg[data-coach-old]')) return 'wait';
      // l'elenco arriva dopo la pagina, e la scheda può cambiare prima dei messaggi: si aspetta quelli giusti, e a metà attesa si richiedono
      const mine = { 20: '[data-raw-targetplanetid]', 21: '[data-raw-combatrounds]', 22: '[data-raw-expeditionresult], [data-raw-resourcesgained]' }[tab];
      if (!document.querySelector(mine) && window.coachWait < 8) { if (window.coachWait === 4 && typeof ogame !== 'undefined') ogame.messages?.loadSubTab?.(tab); return 'wait'; }
    } else if (Number(document.getElementById('system_input')?.value) !== Number(args.get('system')) || ![...document.querySelectorAll('[id^="galaxyRow"] .cellPlanet')].some(r => r.childElementCount)) return 'wait';
  }

  // Pagine che chi sviluppa il coach non ha ancora: si raccolgono da sole quando si aprono, una volta per caricamento.
  const box = [...document.querySelectorAll('.ui-dialog, .overlayDiv')].find(x => x.offsetParent && x.querySelector('[id*="missile" i], [class*="missile" i], [id*="rocket" i], [id*="phalanx" i], [class*="phalanx" i]')), tag = box ? /phalanx/i.test(box.innerHTML) ? 'falange' : 'missili' : ['characterclassselection', 'lfresearch', 'movement', 'rewarding'].includes(comp) && comp;
  if (tag && !(window.coachTaken ||= {})[tag] && document.readyState === 'complete') { window.coachTaken[tag] = 1; try { (out.outline ||= []).push(outline(box, tag)); } catch (e) { /* pagina inattesa: si riprova al prossimo caricamento */ } }
  if (window.coachPilot) {
    try { if (sessionStorage.coachWhy) { out.why = sessionStorage.coachWhy; sessionStorage.removeItem('coachWhy'); } if (sessionStorage.coachOutline) { (out.outline ||= []).push(sessionStorage.coachOutline); sessionStorage.removeItem('coachOutline'); } if (sessionStorage.coachSpecial) { out.special = JSON.parse(sessionStorage.coachSpecial); sessionStorage.removeItem('coachSpecial'); } } catch (e) { /* vedi sopra */ }
    out.page = { comp, tech: document.querySelectorAll('li.technology[data-technology][data-status]').length, build: (typeof buildListActionBuild === 'function' && typeof scheduleBuildListEntryUrl !== 'undefined') || !!document.querySelector('li.technology button.upgrade'), spy: !!document.querySelector('[data-subtab-id="20"]') };
    if (comp === 'messages') { const l = [...document.querySelectorAll('.rawMessageData')], spy = l.filter(e => e.hasAttribute('data-raw-targetplanetid')); out.page.msgs = [Number(document.querySelector('.innerTabItem.active')?.dataset.subtabId) || 0, window.coachWait || 0, l.length, spy.length, Math.max(0, ...spy.map(e => Number(e.getAttribute('data-raw-timestamp')) || 0)) * 1000, window.coachSorted || 0, spy.every((e, i) => !i || Number(e.getAttribute('data-raw-timestamp')) <= Number(spy[i - 1].getAttribute('data-raw-timestamp'))) ? 1 : 0, (document.querySelector('.messagePaginator .currentPage')?.textContent || '').replace(/\s/g, '').slice(0, 12)]; }
  }

  // rapporti di spionaggio aperti nei messaggi
  const parse = x => { try { return JSON.parse(x || '{}'); } catch (e) { return {}; } };
  const pick = x => Object.fromEntries(Object.entries(parse(x)).filter(([k, n]) => IDS[k] && Number(n) > 0).map(([k, n]) => [IDS[k], Number(n)]));
  out.reports = [...document.querySelectorAll('.rawMessageData[data-raw-targetplanetid][data-raw-coordinates]:not([data-raw-sourceplayerid])')].slice(0, 30).map(e => {
    const g = k => e.getAttribute('data-raw-' + k), box = e.closest('[data-msg-id]') || e.parentElement, flag = v => !!v && v !== '0' && v !== 'false';
    const icon = parse(g('characterclass')).icon, st = box.querySelector('[class*="status_abbr_"]')?.className || '';
    // la data: a seconda della versione del gioco sta in timestamp o in datetime; altrimenti quella scritta nel messaggio, in ora del server
    const sec = Number(g('timestamp')) || Number(g('datetime')) || 0, w = box.querySelector('.msgDate, .msg_date')?.textContent.match(/(\d+)\.(\d+)\.(\d{4})\D+(\d+):(\d+):(\d+)/), time = sec ? sec * 1000 : w ? new Date(+w[3], w[2] - 1, +w[1], +w[4], +w[5], +w[6]).getTime() - (window.timeZoneDiffSeconds || 0) * 1000 : 0;
    return { id: g('hashcode') || g('coordinates') + (g('timestamp') || g('datetime') || box.dataset.msgId), at: g('coordinates'), moon: g('targetplanettype') === '3', name: g('playername') || '', time, res: ['metal', 'crystal', 'deuterium'].map(k => Number(g(k)) || 0),
      pct: Number(g('loot')) || 50, activity: Number(g('activity') ?? -1), fleet: pick(g('fleet')), def: pick(g('defense')), tech: pick(g('research')), hidFleet: flag(g('hiddenships')), hidDef: flag(g('hiddendef')), hidTech: flag(g('hiddenresearch')),
      cls: { miner: 'collector', warrior: 'general', explorer: 'explorer' }[icon] || 'none', vac: /vacation/.test(st), idle: /inactive/.test(st), hon: /honorable/.test(st) };
  });

  // rapporti di battaglia: navi prima e perse di ogni parte, ricerche, bottino, detriti e luna. Le quantità vengono dai round, gli altri campi non le riportano giuste.
  const total = o => Object.values(o).reduce((a, b) => a + b, 0);
  // spedizioni: risorse e navi trovate. Anche chi torna a mani vuote conta nella media
  if (document.querySelector('.innerTabItem.active')?.dataset.subtabId === '22' || document.querySelector('.rawMessageData[data-raw-expeditionresult]')) out.finds = [...document.querySelectorAll('.rawMessageData[data-raw-expeditionresult], .rawMessageData[data-raw-resourcesgained]')].slice(0, 40).map(e => {
    const g = k => e.getAttribute('data-raw-' + k), r = parse(g('resourcesgained')), v = k => Math.max(0, Number(r?.[k]) || 0), t = Number(g('timestamp')) * 1000, sh = parse(g('technologiesgained'));
    return { id: e.closest('[data-msg-id]')?.dataset.msgId || '', t, res: [v('metal'), v('crystal'), v('deuterium')], dm: v('darkMatter'), ships: Object.fromEntries(Object.entries(sh || {}).filter(([k, x]) => IDS[k] && Number(x?.amount ?? x) > 0).map(([k, x]) => [IDS[k], Number(x?.amount ?? x)])) };
  }).filter(x => x.id && x.t > 0);
  out.fights = [...document.querySelectorAll('.rawMessageData[data-raw-combatrounds]')].slice(0, 15).map(e => {
    const g = k => e.getAttribute('data-raw-' + k), res = parse(g('result')), fl = parse(g('fleets')), rounds = parse(g('combatrounds')), place = parse(g('defenderspaceobject')), me = Number(meta('player-id')), at = g('coords') || ''; if (!g('hashcode') || !Array.isArray(fl) || !/^\d+:\d+:\d+$/.test(at)) return null;
    const last = (Array.isArray(rounds) && rounds.at(-1)?.fleets) || [], side = s => { const F = fl.filter(x => x.side === s), had = {}, lost = {}, t = F[0]?.combatResearchPercentage || [], lv = id => Math.round((Number(t.find(x => x.id === id)?.percentage) || 0) / 10);
      for (const x of last.filter(x => x.side === s)) for (const y of x.technologies || []) { const id = IDS[y.technologyId], d = Number(y.destroyedTotal) || 0, n = d + (Number(y.remaining) || 0); if (!id || !n) continue; had[id] = (had[id] || 0) + n; if (d) lost[id] = (lost[id] || 0) + d; }
      if (!total(had)) for (const x of F) for (const y of x.combatTechnologies || []) { const id = IDS[y.technologyId]; if (id && y.amount > 0) had[id] = (had[id] || 0) + Number(y.amount); } // nessun combattimento: il bersaglio era vuoto
      return { had, lost, w: lv(109), s: lv(110), a: lv(111), n: F.length, mine: F.some(x => Number(x.player?.id) === me), who: F.map(x => [Number(x.player?.id) || 0, x.player?.name || ''])[0] || [0, ''], val: Number((res.totalValueOfUnitsLost || []).find(x => x.side === s)?.value) || 0 }; };
    const amount = (l, k) => ['metal', 'crystal', 'deuterium'].map(n => Number((l || []).find(x => x.resource === n)?.[k]) || 0), A = side('attacker'), D = side('defender'); if (!A.mine && !D.mine) return null;
    return { id: g('hashcode'), at, moon: place.type === 'moon', time: Number(g('timestamp')) * 1000, win: res.winner === 'attacker' ? 1 : res.winner === 'defender' ? -1 : 0, pct: Number(res.loot?.percentage) || 0, loot: amount(res.loot?.resources, 'amount'), deb: amount(res.debris?.resources, 'total'), A, D, rounds: rounds.length || 0,
      steps: (Array.isArray(rounds) ? rounds : []).slice(0, 6).map(r => { const left = s => { const o = {}; for (const x of (r.fleets || []).filter(x => x.side === s)) for (const y of x.technologies || []) { const id = IDS[y.technologyId]; if (id && y.remaining > 0) o[id] = (o[id] || 0) + Number(y.remaining); } return o; }, n = (s, k) => Number((r.statistics || []).find(x => x.side === s)?.[k]) || 0; return [left('attacker'), left('defender'), n('attacker', 'hits'), n('defender', 'hits'), n('attacker', 'strength'), n('defender', 'strength')]; }), // round per round, per rivederla in 3D
       rep: Object.fromEntries((res.repairedTechnologies || []).filter(x => IDS[x.technologyId]).map(x => [IDS[x.technologyId], Number(x.amount) || 0])), luna: res.moonCreation || null };
  }).filter(Boolean);

  // eventi: attacchi in arrivo e flotte proprie. Esistono solo se l'elenco Eventi è caricato nella pagina.
  out.skew = Math.round(serverNow() - Date.now());
  if (document.getElementById('eventListWrap')) out.events = [...document.querySelectorAll('#eventListWrap tr.eventFleet, #eventListWrap tr.allianceAttack')].map(r => {
    const xy = c => r.querySelector(c)?.textContent.match(/\d+:\d+:\d+/)?.[0] || '', ships = {}; let n = parseInt((r.querySelector('.detailsFleet')?.textContent || '').replace(/\D/g, ''), 10) || 0;
    const tip = [...(r.querySelector('.icon_movement span, .icon_movement_reserve span')?.attributes || [])].map(a => a.value).find(v => v.includes('fleetinfo'));
    if (tip) for (const t of new DOMParser().parseFromString(tip, 'text/html').querySelectorAll('tr')) { const c = t.querySelectorAll('td'); if (c.length === 2) ships[c[0].textContent.replace(':', '').trim()] = /\d/.test(c[1].textContent) ? parseInt(c[1].textContent.replace(/\D/g, ''), 10) : null; }
    return { id: r.id, m: Number(r.dataset.missionType), back: r.dataset.returnFlight === 'true', at: Number(r.dataset.arrivalTime) * 1000, foe: r.dataset.returnFlight !== 'true' && !!r.querySelector('.countDown.hostile, .countDown .hostile'), from: xy('.coordsOrigin'), to: xy('.destCoords'), n, ships };
  }).filter(x => x.at > 0);
  if (comp === 'fleetdispatch') out.groups = acs();
  if (comp === 'movement') out.fleets = [...document.querySelectorAll('.fleetDetails[id^="fleet"]')].map(f => ({ id: Number(f.id.slice(5)), m: Number(f.dataset.missionType), back: /^(1|true)$/.test(f.dataset.returnFlight || ''), at: Number(f.dataset.arrivalTime) * 1000, to: f.querySelector('.destinationCoords')?.textContent.match(/\d+:\d+:\d+/)?.[0] || '', rec: !!f.querySelector('.reversal a'), ret: (x => x ? x[1] * 60 + +x[2] : null)([...(f.querySelector('.reversal a')?.attributes || []), ...(f.querySelector('.reversal')?.attributes || [])].map(a => a.value.match(/\d{1,2}:(\d\d):(\d\d)/)).find(Boolean)), t0: Number(meta('timestamp')) * 1000 || 0 })).filter(f => f.id > 0);
  const count = k => { const m = scripts.map(t => t.match(new RegExp(`var ${k} = (\\d+)`))).find(Boolean); return m ? Number(m[1]) : null; };
  if (count('maxFleetCount') !== null) out.slots = { used: count('fleetCount'), max: count('maxFleetCount'), exp: count('expeditionCount'), maxExp: count('maxExpeditionCount') };
  // sistema aperto in Galassia: detriti e posti occupati
  const gx = Number(document.getElementById('galaxy_input')?.value), sx = Number(document.getElementById('system_input')?.value), rows = document.querySelectorAll('[id^="galaxyRow"] .cellPlanet');
  if (gx && sx && rows.length && [...rows].some(r => r.childElementCount)) {
    const deb = {}, amount = t => parseInt((t.split(':').pop() || '').replace(/\D/g, ''), 10) || 0;
    for (const t of document.querySelectorAll('.galaxyTooltip')) {
      const l = [...t.querySelectorAll('.debris-content')].map(x => amount(x.textContent)), at = t.querySelector('#pos-debris')?.textContent.match(/\d+:\d+:\d+/)?.[0];
      if (l.length > 1 && at && at.startsWith(`${gx}:${sx}:`)) deb[at] = l.slice(0, 3);
    }
    const act = {}; // minuti dall'ultima attività su pianeta o luna: 10 = meno di un quarto d'ora fa
    for (const a of document.querySelectorAll('[id^="galaxyRow"] .activity')) { const k = Number(a.closest('[id^="galaxyRow"]').id.replace('galaxyRow', '')), m = a.classList.contains('minute15') ? 10 : parseInt(a.textContent.replace(/\D/g, ''), 10); if (k > 0 && k < 16 && m >= 0 && m < 61) act[k] = Math.min(act[k] ?? 99, m); }
    // simboli accanto ai nomi, dalle classi del gioco (uguali in tutte le lingue): i I v b a o come nei dati pubblici, h onorevole (po), n debole, s forte
    const SIGN = { inactive: 'i', longinactive: 'I', vacation: 'v', banned: 'b', admin: 'a', outlaw: 'o', honorableTarget: 'h', noob: 'n', strong: 's' }, sign = {};
    for (const e of document.querySelectorAll('[id^="galaxyRow"] [class*="status_abbr_"]')) { const k = Number(e.closest('[id^="galaxyRow"]').id.replace('galaxyRow', '')), c = SIGN[e.className.match(/status_abbr_(\w+)/)[1]] || ''; if (k > 0 && k < 16 && !(sign[k] ??= '').includes(c)) sign[k] += c; }
    out.gal = { odd: document.getElementById('galaxyRow17planet') ? 1 : 0, g: gx, s: sx, act, deb, sign, busy: [...rows].filter(r => r.childElementCount).map(r => Number(r.closest('[id^="galaxyRow"]').id.replace('galaxyRow', ''))).filter(x => x > 0 && x < 16) };
  }
  const alarm = document.getElementById('attack_alert');
  if (alarm) out.alert = !alarm.classList.contains('noAttack');

  // dati pubblici ufficiali dell'universo, una volta per sessione
  try {
    const c = sessionStorage.getItem('coachServer');
    if (c) out.server = JSON.parse(c);
    else if (!window.coachAsked && /^s\d+-[a-z]+\.ogame\.gameforge\.com$/.test(location.host)) {
      window.coachAsked = true;
      fetch('/api/serverData.xml').then(r => r.text()).then(t => {
        const x = new DOMParser().parseFromString(t, 'text/xml'), o = {};
        for (const k of ['speed', 'researchDurationDivisor', 'speedFleetWar', 'speedFleetPeaceful', 'galaxies', 'systems', 'debrisFactor', 'debrisFactorDef', 'deuteriumInDebris', 'defToTF', 'globalDeuteriumSaveFactor', 'bashlimit', 'topScore', 'donutGalaxy', 'donutSystem', 'newbieProtectionLimit', 'newbieProtectionHigh', 'bonusFields']) { const e = x.querySelector(k); if (e) o[k] = Number(e.textContent); }
        if (o.speed) sessionStorage.setItem('coachServer', JSON.stringify(o));
      }).catch(() => {});
    }
  } catch (e) { /* memoria di sessione non disponibile: si usano i dati della pagina */ }
  if (chat() && window.coachPilot && (window.coachChatWait = (window.coachChatWait || 0) + 1) < 7) return 'wait';
  scan();
  return JSON.stringify(out);

  // Messaggi di altri giocatori non ancora letti: le stesse richieste della barra della chat, con updateUnread a 0 così per il gioco restano da leggere. true = sto aspettando la risposta.
  // Chi scrive: punti, forza militare, alleanza e pianeti, dai dati pubblici ufficiali.
  async function about(id) {
    const r = await fetch(`/api/playerData.xml?id=${id}`); if (!r.ok) return null; const d = new DOMParser().parseFromString(await r.text(), 'text/xml'), s = t => Number(d.querySelector(`positions > position[type="${t}"]`)?.getAttribute('score')) || 0;
    return { pts: s(0), mil: s(3), rank: Number(d.querySelector('positions > position[type="0"]')?.textContent) || 0, al: (d.querySelector('alliance > name')?.textContent || '').slice(0, 40), at: [...d.querySelectorAll('planets > planet')].map(p => p.getAttribute('coords')).slice(0, 20) };
  }
  function chat() {
    if (window.coachChat) out.chat = window.coachChat;
    if (window.coachChatAsked !== undefined) return window.coachChatAsked;
    const num = e => Number(e?.dataset.newMessages) || 0, bar = document.querySelector('.chatIndicator'), count = bar || document.querySelector('.new_msg_count.totalChatMessages');
    const total = num(bar) || Number(count?.textContent.replace(/\D/g, '')) || 0; window.coachChatAsked = false; if (!total) return false;
    const ask = o => fetch(`${location.pathname}?page=ajaxChat`, { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' }, body: new URLSearchParams(o) }).then(x => x.json()), text = h => new DOMParser().parseFromString(String(h ?? ''), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
    const mine = meta('player-name'), got = []; window.coachChatAsked = true;
    (async () => {
      const d = new DOMParser().parseFromString((await ask({ action: 'showPlayerList' })).content || '', 'text/html'), seen = new Set();
      for (const e of d.querySelectorAll('.new_msg_count')) {
        const box = e.closest('[data-playerid], [data-associationid]'), n = num(e), id = Number(box?.dataset.playerid) || 0, al = id ? 0 : Number(box?.dataset.associationid) || 0;
        if (!n || !(id || al) || seen.has(id || -al) || seen.size > 3) continue; seen.add(id || -al);
        const h = await ask({ ...(id ? { playerId: id, mode: 2 } : { associationId: al, mode: 4 }), ajax: 1, updateUnread: 0 });
        const list = (h.chatItemsByDateAsc || []).map(k => [k, h.chatItems?.[k]]).filter(x => x[1] && x[1].playerName !== mine).slice(-Math.min(n, 5));
        for (const [k, m] of list) got.push({ id: `${id || 'a' + al}.${k}`, who: text(m.playerName || h.playerName).slice(0, 40), al: al ? 1 : 0, t: text(m.chatContent).slice(0, 300) });
        if (id && list.length) got.at(-1).inf = await about(id).catch(() => null);
      }
    })().catch(() => {}).then(() => { window.coachChat = got.length ? got : [{ id: 'n' + total, who: '', al: 0, t: '' }]; window.coachChatAsked = false; }); // elenco non leggibile: almeno si sa che c'è posta
    return true;
  }

  const pal = document.querySelector('#bar a[href*="component=buddies"], a[href*="component=buddies"]'); if (pal) out.pals = Number(pal.closest('li')?.textContent.match(/\((\d+)\)/)?.[1]) || 0; // il numero accanto ad Amici: richieste in attesa
  // Dopo un'azione la lettura successiva aspetta, così chi guarda la Diretta vede cosa è successo.
  function rest() { try { const s = Number(localStorage.coachPace); if (s > 0) sessionStorage.coachRest = Date.now() + Math.min(30, s) * 1000; } catch (e) { /* nessuna pausa */ } }

  // Una volta per ogni pulsante premuto: se il giocatore corregge, non riscrivo sopra.
  function once(key) { try { if (sessionStorage.coachFill === String(key)) return false; sessionStorage.coachFill = key; return true; } catch (e) { return false; } }
  function mark() { if (document.getElementById('coachMark')) return; const c = document.createElement('style'); c.id = 'coachMark'; c.textContent = '.coachHere { outline: 4px solid #ffb74d !important; outline-offset: 2px; }'; document.head.append(c); }

  // Evidenzia la voce da avviare e scrive la quantità. "Migliora" o "Costruisci" lo preme il giocatore.
  function showTech(tech, n, key) {
    if (window.coachShow || !document.body) return;
    window.coachShow = true; mark();
    let seen = false, k = 0;
    const t = setInterval(() => {
      if (++k > 300) return clearInterval(t);
      const li = document.querySelector(`li[data-technology="${tech}"]`), box = document.getElementById('technologydetails'), up = box?.querySelector(`button.upgrade[data-technology="${tech}"]`), q = box?.querySelector('#build_amount');
      if (li && !seen) { seen = true; li.classList.add('coachHere'); li.scrollIntoView({ block: 'center' }); }
      if (!up || up.classList.contains('coachHere')) return;
      up.classList.add('coachHere');
      if (q && n > 1 && once(key)) q.value = Math.min(n, Number(q.getAttribute('max')) || n);
    }, 400);
  }

  // Velocità e carico, scritti nel modulo della pagina Flotta come farebbe il giocatore. L'invio resta a lui.
  function loadFleet([, speed, mode, m, c, d, key]) {
    if (window.coachLoad || !document.body) return;
    window.coachLoad = true; mark();
    let k = 0; const m0 = Number(args.get('mission'));
    const t = setInterval(() => {
      try {
        const f = typeof fleetDispatcher === 'undefined' ? null : fleetDispatcher;
        if (++k > 400) return clearInterval(t);
        if (!f || !f.shipsToSend.length || f.fetchTargetPlayerDataTimeout || !(f.getCargoCapacity() > 0) || !Number.isFinite(f.getConsumption())) return; // aspetto bersaglio e missione
        clearInterval(t);
        if (!once(key)) return;
        if (m0 === 2) { const box = document.querySelector('select[name="acsValues"]'), o = [...(box?.options || [])].find(x => x.value.startsWith(['galaxy', 'system', 'position'].map(k => args.get(k)).join('#') + '#')); if (o) { box.value = o.value; f.selectCombatUnion(jQuery(box)); } }
        if (speed >= 1 && speed <= 10) { const bar = window.jQuery && jQuery('#speedPercentage').data('percentageBarInstance'); if (bar) bar.setValue(speed); f.setFleetPercent(speed); }
        if (mode === 1) f.selectMaxAll();
        if (mode === 2) { let free = f.getCargoCapacity(); const put = (want, have) => { const x = Math.max(0, Math.floor(Math.min(want || 0, have, free))); free -= x; return x; }; f.cargoDeuterium = put(d, f.getDeuteriumOnPlanetWithoutConsumption()); f.cargoCrystal = put(c, f.crystalOnPlanet); f.cargoMetal = put(m, f.metalOnPlanet); }
        f.refresh(); window.coachLoaded = true;
        for (const id of ['continueToFleet2', 'sendFleet']) document.getElementById(id)?.classList.add('coachHere');
      } catch (e) { clearInterval(t); } // il modulo del gioco è cambiato: velocità e carico si scrivono a mano, come dice la striscia
    }, 300);
  }

  // Autopilota: preme Avanti e Invia come farebbe il giocatore, solo se la pagina mostra proprio il volo chiesto. Agli avvisi del gioco (bersaglio forte, troppi attacchi) non risponde: il volo resta fermo.
  function sendFleet() {
    const want = { m: Number(args.get('mission')), at: ['galaxy', 'system', 'position'].map(k => Number(args.get(k))).join(':') }; let step = 0; const start = Date.now(), land = extra[0] === 5 && extra[7] > 1e9 ? extra[7] : 0;
    if (![1, 2, 3, 4, 6, 7, 8, 15].includes(want.m)) return;
    const type = Number(args.getAll('type').at(-1));
    const t = setInterval(() => {
      try {
        const f = typeof fleetDispatcher === 'undefined' ? null : fleetDispatcher, b = id => document.getElementById(id);
        if (!args.toString().includes('am2')) { clearInterval(t); const ok = f && b('continueToFleet2') && b('sendFleet'); if (!ok) try { sessionStorage.coachOutline = outline(); } catch (e) { /* resta senza pagina */ } return why(ok ? 'PROVA ok' : `PROVA ${f ? 'pulsanti' : 'modulo'} assenti`); } // controllo generale: nessuna nave, nessun invio
        if (Date.now() - start > (land ? 18000 : 15000)) { clearInterval(t); return why(!f ? 'modulo Flotta non riconosciuto' : want.m === 2 && !(Number(f.union) > 0) ? 'il gruppo non è tra quelli a cui puoi unirti' : `invio fermo: passo ${f.currentPage}, navi ${f.shipsToSend.length}, missione ${f.mission} invece di ${want.m}, bersaglio ${[f.targetPlanet.galaxy, f.targetPlanet.system, f.targetPlanet.position].join(':')}`); }
        if (!f || !f.shipsToSend.length || f.fetchTargetPlayerDataTimeout || (extra[0] === 5 && !window.coachLoaded)) return;
        const at = [f.targetPlanet.galaxy, f.targetPlanet.system, f.targetPlanet.position].join(':');
        if (step === 0 && f.currentPage === 'fleet1' && !b('continueToFleet2').classList.contains('off')) { step = 1; b('continueToFleet2').click(); return; }
        if (want.m === 2 && !(Number(f.union) > 0)) return; // senza il gruppo scelto non si parte: diventerebbe un attacco da soli
        if (step !== 1 || f.currentPage !== 'fleet2' || Number(f.mission) !== want.m || at !== want.at || (want.m !== 15 && Number(f.targetPlanet.type) !== type) || b('sendFleet').classList.contains('off')) return;
        if (f.targetIsStrong && !f.targetIsOutlaw && !f.playerIsOutlaw && f.fleetHelper.isAggressiveMission(want.m)) { /* il gioco avvisa solo se gli avvisi sono accesi nelle impostazioni */ clearInterval(t); return why('bersaglio troppo forte: attaccarlo o spiarlo toglie la protezione per 7 giorni'); }
        if (land) { // rinforzo o riciclatrici: contano i secondi dell'arrivo, non quelli della partenza
          const w = land * 1000 - f.getDuration() * 1000 - serverNow(); if (!(w > -1500 && w < 16000)) { clearInterval(t); return why(w > 0 ? 'troppo presto per arrivare al secondo giusto' : 'troppo tardi per arrivare in tempo'); }
          if (w > 300) return;
        }
        if (want.m === 15 && !(f.expeditionTime > 0)) { f.selectMission(15); if (!(f.expeditionTime > 0)) f.expeditionTime = 1; if (Number(f.mission) !== 15) return; } // con la missione già nell'indirizzo il gioco può lasciare a zero le ore di sosta e rifiutare
        try { jQuery(document).ajaxComplete((e, x, o) => { if (!/action=sendFleet/.test(o?.url || '')) return; try { const y = JSON.parse(x.responseText); if (y.success !== true) heard = [y.errors?.[0]?.message || y.message || y.error || 'rifiutato senza motivo', y.errors?.[0]?.error].filter(Boolean).join(', codice '); } catch (z) { heard = `risposta non leggibile (${x.status})`; } }); } catch (e) { /* resta l'avviso a schermo */ }
        clearInterval(t); answer(); if (!land) rest(); b('sendFleet').click();
      } catch (e) { clearInterval(t); why('modulo Flotta: ' + e.message); }
    }, 300);
  }

  // Pianeti, giocatori e classifica: file pubblici che OGame offre ai siti di statistiche. Una lettura ogni 12 ore con un pianeta, ogni 6 con due o tre, ogni 3 da quattro in su: la classifica pubblica cambia una volta all'ora.
  function scan() {
    try {
      const own = out.planets.map(x => x.at).filter(Boolean), key = own.join() + '|6', me = Number(meta('player-id'));
      if (!own.length || !me || !/^s\d+-[a-z]+\.ogame\.gameforge\.com$/.test(location.host)) return;
      const old = JSON.parse(localStorage.getItem('coachScan') || 'null');
      if (old && old.key === key && Date.now() - old.at < (own.length > 3 ? 3 : own.length > 1 ? 6 : 12) * 3600000) { if (!window.coachScanSent) { window.coachScanSent = true; out.scan = old; } return; }
      if (window.coachScanAsked) return;
      window.coachScanAsked = true;
      const get = (f, tag) => fetch('/api/' + f).then(r => { if (!r.ok) throw f; return r.text(); }).then(t => [...new DOMParser().parseFromString(t, 'text/xml').querySelectorAll(tag)].map(e => k => k === '+moon' ? (e.querySelector('moon') ? 1 : 0) : e.getAttribute(k)));
      const hs = n => get(`highscore.xml?category=1&type=${n}`, 'player');
      Promise.all([get('players.xml', 'player'), get('universe.xml', 'planet'), hs(0), hs(1), hs(3), get('alliances.xml', 'alliance'), get('highscore.xml?category=2&type=0', 'alliance'), hs(2).catch(() => null), hs(6).catch(() => null)]).then(([players, planets, tot, eco, mil, allis, allRank, lab, kills]) => { // lab = punti ricerca, kills = punti distrutti in battaglia
        const by = l => new Map(l.map(x => [Number(x('id')), x])), P = by(players), T = by(tot), E = by(eco), M = by(mil), L = lab && by(lab), K = kills && by(kills), cnt = {}, idx = {}, pl = [], ps = [];
        const n = (m, id, k) => Number(m.get(id)?.(k) || 0), homes = own.map(x => x.split(':').map(Number)), size = out.server?.systems || 499;
        for (const x of planets) cnt[x('player')] = (cnt[x('player')] || 0) + 1;
        for (const x of planets) {
          const [g, s, p] = x('coords').split(':').map(Number), id = Number(x('player'));
          if (!homes.some(h => h[0] === g && Math.min(Math.abs(h[1] - s), size - Math.abs(h[1] - s)) <= 110)) continue;
          if (idx[id] === undefined) idx[id] = pl.push([id, P.get(id)?.('name') || '', P.get(id)?.('status') || '', n(T, id, 'position'), n(T, id, 'score'), n(E, id, 'score'), n(M, id, 'score'), n(M, id, 'ships'), cnt[id], n(P, id, 'alliance'), L ? n(L, id, 'score') : null, K ? n(K, id, 'score') : null]) - 1;
          ps.push([g, s, p, idx[id], x('+moon')]);
        }
        // galassie confinanti in forma ridotta, solo per scegliere il posto del bunker: [galassia, sistema, posizione, attivo, punti militari]
        const G = out.server?.galaxies || 9, wrap = out.server?.donutGalaxy !== 0, sides = new Set(homes.flatMap(h => [h[0] - 1, h[0] + 1]).map(g => wrap ? (g - 1 + G) % G + 1 : g)), far = [];
        for (const x of planets) { const [g, s, p] = x('coords').split(':').map(Number), id = Number(x('player')); if (sides.has(g)) far.push([g, s, p, /[ivab]/i.test(P.get(id)?.('status') || '') ? 0 : 1, id === me ? 0 : Math.round(n(M, id, 'score'))]); }
        const size2 = {}, idle = {}, AR = by(allRank); // membri e inattivi di ogni alleanza
        for (const x of players) { const a = x('alliance'); if (a) { size2[a] = (size2[a] || 0) + 1; if (/i/i.test(x('status') || '')) idle[a] = (idle[a] || 0) + 1; } }
        const mineAl = n(P, me, 'alliance'), al = allis.map(x => [Number(x('id')), x('tag') || '', x('name') || '', x('open') === '1' ? 1 : 0, n(AR, Number(x('id')), 'position'), n(AR, Number(x('id')), 'score'), size2[x('id')] || 0, idle[x('id')] || 0]).filter(x => x[6]).sort((a, b) => a[4] - b[4]).filter((x, i) => i < 150 || x[0] === mineAl);
        const pts = tot.map(x => Number(x('score'))), dist = [...new Set([1, 2, 3, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, pts.length])].filter(r => r <= pts.length).map(r => [r, pts[r - 1]]);
        localStorage.setItem('coachScan', JSON.stringify({ mates: mineAl ? players.filter(x => n(P, Number(x('id')), 'alliance') === mineAl && Number(x('id')) !== me && !/[ivb]/i.test(x('status') || '')).map(x => [Number(x('id')), x('name') || '']).slice(0, 80) : [], key, at: Date.now(), me: { id: me, rank: n(T, me, 'position'), pts: n(T, me, 'score'), eco: n(E, me, 'score'), mil: n(M, me, 'score'), al: mineAl }, n: pts.length, dist, pl, ps, al, far }));
      }).catch(() => {});
    } catch (e) { /* senza questi dati il resto del coach funziona lo stesso */ }
  }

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
  // Tutti i tasti del gioco, col loro nome: ogni pulsante qui preme quello vero, quindi fa esattamente la stessa cosa.
  function keys(sw) {
    const el = (t, id, up) => { const e = document.createElement(t); if (id) e.id = id; up?.append(e); return e; };
    const text = e => (e?.textContent || '').replace(/\s+/g, ' ').trim(), tip = e => { const d = dom(e.dataset.tooltipTitle || e.getAttribute('title') || ''); return text(d.body).split('|')[0].trim(); };
    const comp = a => { try { const u = new URL(a.href); return (u.searchParams.get('component') || '') + (u.searchParams.get('action') || ''); } catch (e) { return ''; } }, here = new URLSearchParams(location.search), now = (here.get('component') || '') + (here.get('action') || '');
    // fermo il tocco: per il gioco un tocco "fuori" chiude la finestra appena aperta
    // Il gioco ricrea alcuni pezzi dopo il caricamento (Direttive, messaggi): premo sempre il tasto che c'è adesso, mai una copia staccata.
    const current = src => src.isConnected ? src : (src.id && document.getElementById(src.id)) || [...document.querySelectorAll(src.tagName + '[href]')].find(a => a.href === src.href) || (src.classList[0] && document.querySelector('.' + CSS.escape(src.classList[0]))) || src;
    const press = src => {
      const a = current(src); if (!a.matches('a.overlay, button.overlay')) { a.click(); return; }
      // una finestra non deve mai diventare una pagina bianca: blocco il collegamento e, se il gioco non l'ha presa in carico, la apro io con la sua stessa funzione
      const real = window.openOverlay, stop = e => e.preventDefault(); let done = false; if (typeof real !== 'function') return;
      window.openOverlay = function (...x) { done = true; return real.apply(this, x); }; a.addEventListener('click', stop);
      try { a.click(); } finally { window.openOverlay = real; a.removeEventListener('click', stop); }
      if (!done) real(a.getAttribute('href') || a.dataset.target, { title: a.dataset.overlayTitle || tip(a) || text(a), zIndex: 4000 });
    };
    const key = (up, src, name, on) => { const b = el('button', '', up); b.type = 'button'; b.textContent = name; if (on) b.className = 'on'; b.onclick = e => { e.stopPropagation(); menu.hidden = true; press(src); }; b.src = src; return b; };
    const page = document.getElementById('pageContent'), top = el('nav', 'coachTop'), sub = el('nav', 'coachSub'), menu = el('div', 'coachMenu', document.body); menu.hidden = true;
    const open = el('button', '', top); open.type = 'button'; open.textContent = '☰ Menu'; open.onclick = () => { menu.hidden = false; menu.scrollTop = 0; };
    const strip = el('div', '', top), head = el('header', '', menu); head.append('Tutti i tasti del gioco'); const shut = el('button', '', head); shut.type = 'button'; shut.textContent = '✕ Chiudi'; shut.onclick = () => { menu.hidden = true; };
    const part = (name, cls) => { el('h4', '', menu).textContent = name; const d = el('div', '', menu); d.className = cls; return d; }, grid = part('Pagine, e sotto la loro seconda schermata', 'two');
    // la seconda schermata può essere una scheda della stessa pagina (litio, inventario, grado): conta la parte dell'indirizzo che le distingue, che cambia anche senza ricaricare
    const there = (c, a) => { if (comp(c) !== now) return false; if (comp(a) !== now) return true; const u = new URL(c.href), tab = u.searchParams.get('tab'), inv = /page=(\w+)/; return tab ? tab === new URLSearchParams(location.search).get('tab') : (u.hash.match(inv) || [])[1] === (location.hash.match(inv) || [])[1]; };
    const count = [], known = [...document.querySelectorAll('#links a[href]')].some(a => comp(a) === now);
    for (const li of document.querySelectorAll('#links li')) {
      const a = li.querySelector('a.menubutton'), c = li.querySelector('.menu_icon a'); if (!a) continue;
      const name = text(a).replace(/^Scanner IA$/, 'Scanner anomalie'), extra = c && (comp(c) !== comp(a) || c.href !== a.href), on = comp(a) === now || (extra && comp(c) === now) || (!known && a.classList.contains('selected')), cell = el('div', '', grid);
      key(cell, a, name, on); key(strip, a, name, on); if (!extra) continue;
      const two = tip(c) || name + ', seconda schermata'; key(cell, c, two);
      if (on) { const x = key(sub, a, name), y = key(sub, c, two), light = () => { const second = there(c, a); x.classList.toggle('on', !second); y.classList.toggle('on', second); }; count.push(light); }
    }
    const live = (up, src, name, n) => { if (!src) return; const b = key(up, src, name), k = el('b', '', b); count.push(() => { const v = String(n() || ''); if (k.textContent !== v) k.textContent = v; k.hidden = !Number(v); k.style.display = Number(v) ? '' : 'none'; }); };
    const other = part('Messaggi e profilo', 'many'), fresh = q => () => document.querySelector(q)?.dataset.newMessages, ipi = document.querySelector('#ipiInnerMenuContentHolder');
    for (const up of [sub, other]) { live(up, document.querySelector('.messagesIndicator'), 'Messaggi', fresh('.messagesIndicator')); live(up, document.querySelector('.chatIndicator'), 'Chat', fresh('.chatIndicator')); live(up, ipi, 'Direttive', () => text(document.querySelector('#ipimenucomponent .ipiHintCollect')).replace(/\D/g, '')); }
    for (const a of document.querySelectorAll('#headerBarLinks a')) key(other, a, text(a));
    const crew = [...document.querySelectorAll('#characterclass a, #officers a')]; if (crew.length) { const d = part('Classe e ufficiali', 'many'); for (const a of crew) key(d, a, tip(a) || 'Ufficiali'); }
    const last = part('Aspetto', 'many'); key(last, sw, 'Vista desktop');
    page.append(top, sub);
    if (typeof orionHasLocalScanner !== 'undefined' && orionHasLocalScanner === false) { // regola del gioco: senza Scanner sul pianeta la voce apre soltanto il litio
      const n = el('p', 'coachNote'); n.textContent = `Qui vedi solo il litio perché ${meta('planet-name') || 'questo pianeta'} non ha ancora lo Scanner di anomalie. Costruiscilo in Strutture, oppure tocca in alto un pianeta che ce l'ha: si aprono anche Scanner, Missioni e Centro di controllo.`; document.getElementById('middle').prepend(n);
    }
    const on = strip.querySelector('.on'); if (on) strip.scrollLeft = on.offsetLeft - strip.offsetLeft - 220;
    const work = () => { try { for (const f of count) f(); sheets(); readable(document.getElementById('middle')); } catch (e) { /* solo aspetto: la pagina resta usabile */ } }; work();
    if (window.coachPilot) return;
    let wait = 0; new MutationObserver(() => { if (!wait) wait = setTimeout(() => { wait = 0; work(); }, 250); }).observe(document.body, { childList: true, subtree: true }); addEventListener('hashchange', work);
  }

  // Le finestre del gioco (alberi, schede, note, cerca…) a tutta larghezza: più grandi possibile senza tagliare niente.
  function sheets() {
    for (const c of document.querySelectorAll('.ui-dialog:not(.errorBox) .ui-dialog-content')) {
      const n = c.getElementsByTagName('*').length; if (!c.offsetWidth || c.coachN === n) continue; c.coachN = n;
      for (const w of c.querySelector('#ipioverviewlayer') ? [656] : [420, 470, 540, 656]) {
        c.style.setProperty('width', w + 'px', 'important'); c.style.zoom = 656 / w;
        if (c.scrollWidth <= c.clientWidth + 2) break;
        if (w === 656 && c.scrollWidth < 1000) { const k = c.scrollWidth + 4; c.style.setProperty('width', k + 'px', 'important'); c.style.zoom = 656 / k; }
      }
      readable(c);
    }
  }

  // Scritte sotto la misura leggibile: le ingrandisco e lascio crescere le caselle; se qualcosa esce dal bordo torna com'era.
  function readable(root) {
    if (!root || !root.offsetWidth) return;
    const skip = '#galaxycomponent, #technologies .icon, .sprite, .planetPic, script, style, svg, [id^=coach]', put = (e, k, v) => { undo.push([e, k, e.style.getPropertyValue(k), e.style.getPropertyPriority(k)]); e.style.setProperty(k, v, 'important'); };
    let undo = []; const zoom = e => { let z = 1; for (let a = e; a && a !== document.body; a = a.parentElement) z *= Number(getComputedStyle(a).zoom) || 1; return z; };
    const text = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found = new Set(); while (text.nextNode()) { const e = text.currentNode.parentElement; if (e && !e.coachRead && text.currentNode.data.trim().length > 1) found.add(e); }
    const grew = new Map();
    for (const e of found) {
      if (!e.offsetWidth && !e.getClientRects().length) continue; e.coachRead = 1; if (e.closest(skip)) continue;
      const s = getComputedStyle(e), z = zoom(e), f = parseFloat(s.fontSize) * z; if (f >= 15 || f < 5) continue;
      const box = e.closest('tr, li, .ui-dialog-content > *') || e.parentElement, wide = box.closest('tr')?.cells.length > 5 ? 15 : 17;
      if (!grew.has(box)) grew.set(box, []); grew.get(box).push([e, wide / z, s]);
    }
    for (const [box, L] of grew) for (const size of [1, .88]) {
      const edge = root.scrollWidth; undo = [];
      for (const [e, px, s] of L) {
        put(e, 'font-size', px * size + 'px'); if (!e.closest('a, button') && parseFloat(s.lineHeight) < px * size * 1.25) put(e, 'line-height', '1.35');
        for (let a = e, k = 0; a && a !== root && k < 7; a = a.parentElement, k++) if (a.scrollHeight > a.clientHeight + 2 && a.clientHeight && !a.matches('a, button, input, gradient-button') && getComputedStyle(a).display !== 'inline' && !/auto|scroll/.test(getComputedStyle(a).overflowY)) { put(a, 'min-height', a.offsetHeight + 'px'); put(a, 'height', 'auto'); }
      }
      if (root.scrollWidth <= edge + 1 && !L.some(([e]) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)) break;
      for (const [e, k, v, p] of undo.reverse()) e.style.setProperty(k, v, p);
    }
  }

  // Impero e simulatore si aprono da soli in un'altra finestra: larghezza leggibile, si scorre col dito, e un tasto per tornare.
  function lone() {
    const css = document.createElement('style'); css.id = 'coachCss'; css.textContent = '#coachBack { position: fixed; left: 8px; bottom: 8px; z-index: 9000; padding: 0 18px; min-height: 50px; border: 0; border-radius: 10px; background: #ff9600; color: #14202e; font: 700 19px sans-serif; }'; document.head.append(css);
    let vp = document.querySelector('meta[name=viewport]'); if (!vp) { vp = document.createElement('meta'); vp.name = 'viewport'; document.head.append(vp); } const k = (screen.width / 670).toFixed(3); vp.content = `width=670, initial-scale=${k}, minimum-scale=${k}`; // senza il minimo il tasto finirebbe in fondo alla pagina larga, fuori vista
    const b = document.createElement('button'); b.id = 'coachBack'; b.type = 'button'; b.textContent = '← Torna al gioco'; b.onclick = () => { if (window.opener || history.length < 2) window.close(); else history.back(); }; document.body.append(b);
  }

  function phone() {
    if (!document.head || !document.body || document.getElementById('coachCss')) return;
    if (!document.getElementById('pageContent') || !document.getElementById('middle')) { if (/^(standalone|ajax|componentOnly)$/.test(new URLSearchParams(location.search).get('page')) && !window.coachPilot) lone(); return; }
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
#left { display: contents !important; } #toolbarcomponent, #newmessagesindicatorcomponent, #ipimenucomponent { display: none !important; } #coachTop { order: 1; } #right { order: 2 !important; } #coachSub { order: 3; } #notificationbarcomponent { order: 4 !important; } #middle { order: 5 !important; } #commandercomponent { order: 6 !important; } #headerbarcomponent { order: 7 !important; }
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
#coachTop { position: sticky; top: 0; z-index: 90; display: flex; width: 670px; background: #0b1622; box-shadow: 0 2px 8px #000a; }
#coachTop > div { display: flex; flex: 1; min-width: 0; overflow-x: auto; gap: 6px; padding: 6px 8px 6px 0; }
#coachTop button, #coachSub button, #coachMenu button { flex: none; margin: 0; border: 0; border-radius: 9px; padding: 0 11px; min-height: 46px; background: #1b2c40; color: #dce8f5; font: 600 19px/1.2 sans-serif; cursor: pointer; }
#coachTop > button { margin: 6px 8px; background: #ff9600; color: #14202e; font-weight: 700; }
#coachTop .on, #coachSub .on { background: #31547a; color: #fff; }
#coachSub { display: flex; gap: 6px; width: 670px; box-sizing: border-box; padding: 0 8px 6px; background: #0b1622; overflow-x: auto; } #coachSub button { flex: 1 0 auto; min-height: 44px; font-size: 17px; }
#coachSub b, #coachMenu b { display: inline-block; margin-left: 7px; padding: 1px 8px; border-radius: 12px; background: #ffb454; color: #14202e; font-size: 16px; }
#coachMenu { position: fixed; inset: 0; z-index: 9000; overflow: auto; padding: 0 12px 30px; box-sizing: border-box; background: #0b1622; color: #dce8f5; font: 18px/1.35 sans-serif; } #coachMenu[hidden] { display: none; }
#coachMenu header { position: sticky; top: 0; display: flex; justify-content: space-between; align-items: center; padding: 10px 0; background: #0b1622; font-size: 24px; font-weight: 700; } #coachMenu h4 { margin: 16px 0 8px; font: 600 17px sans-serif; color: #8fa6bd; }
#coachMenu .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } #coachMenu .two > div { display: flex; flex-direction: column; border-radius: 10px; overflow: hidden; background: #1b2c40; } #coachMenu .two button { flex: 1 1 auto; border-radius: 0; text-align: left; background: none; font-size: 20px; } #coachMenu .two button + button { flex: none; min-height: 42px; border-top: 1px solid #31445a; background: #14202e; color: #9cc9f2; font-size: 17px; font-weight: 400; } #coachMenu .two .on { background: #31547a; }
#coachMenu .many { display: flex; flex-wrap: wrap; gap: 8px; } #coachMenu .many button { font-size: 18px; }
#technologies .level, #technologies .amount, #technologies .level span, #technologies .amount span { font-size: 17px !important; }
#rechts { position: static !important; float: none !important; width: 670px !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
#rechts > div, #myWorlds, #myPlanets { position: static !important; width: 670px !important; height: auto !important; background: none !important; margin: 0 !important; padding: 0 !important; float: none !important; }
#countColonies { display: none !important; }
#planetList { display: flex !important; overflow-x: auto; gap: 8px; width: 670px !important; box-sizing: border-box; padding: 8px !important; margin: 0 !important; background: #0b1622 !important; }
#planetList .smallplanet { flex: 1 0 156px; position: relative !important; float: none !important; width: 156px !important; height: 58px !important; margin: 0 !important; background: #14202e !important; border-radius: 10px; }
#planetList .smallplanet:has(.planetlink.active), #planetList .hightlightPlanet { background: #31547a !important; }
#planetList .planetlink, #planetList .smallplanet > a:first-child { position: absolute !important; inset: 0; display: block !important; width: auto !important; height: auto !important; background: none !important; }
#planetList .planetPic { position: absolute !important; left: 6px !important; top: 11px !important; width: 36px !important; height: 36px !important; margin: 0 !important; }
#planetList .planet-name, #planetList .planet-koords { position: absolute !important; left: 48px !important; right: 4px; width: auto !important; margin: 0 !important; text-align: left !important; font-size: 17px !important; line-height: 24px !important; white-space: nowrap; overflow: hidden; }
#planetList .planet-name { top: 5px !important; } #planetList .planet-koords { top: 29px !important; }
#planetList .planetBarSpaceObjectContainer { position: static !important; height: 0 !important; } #planetList .planetBarSpaceObjectHighlightContainer { display: none !important; }
#planetList .moonlink { position: absolute !important; left: auto !important; right: 4px !important; top: 4px !important; }
#siteFooter, #siteFooter .content { width: 670px !important; min-width: 0 !important; position: static !important; }
.ui-dialog:not(.errorBox):not([style*='display: none']) { position: fixed !important; display: flex !important; flex-direction: column; box-sizing: border-box; left: 6px !important; top: 6px !important; right: auto !important; width: 658px !important; height: auto !important; max-width: none !important; max-height: calc(100vh - 12px) !important; margin: 0 !important; padding: 0 !important; background: #0d1621 !important; border: 1px solid #ff9600 !important; border-radius: 12px !important; overflow: hidden !important; box-shadow: 0 0 0 100vmax #000a; }
.ui-dialog:not(.errorBox) .ui-dialog-titlebar { position: relative !important; flex: none; box-sizing: border-box; width: auto !important; height: auto !important; min-height: 54px; margin: 0 !important; padding: 12px 70px 8px 16px !important; background: #14202e !important; } .ui-dialog:not(.errorBox) .ui-dialog-title { float: none !important; width: auto !important; margin: 0 !important; font: 700 21px/30px sans-serif !important; white-space: normal !important; }
.ui-dialog:not(.errorBox) .ui-dialog-titlebar-close { position: absolute !important; right: 6px !important; top: 5px !important; width: 54px !important; height: 44px !important; margin: 0 !important; border-radius: 9px !important; background: #31547a !important; } .ui-dialog:not(.errorBox) .ui-dialog-titlebar-close > * { display: none !important; } .ui-dialog:not(.errorBox) .ui-dialog-titlebar-close::after { content: '✕'; font: 700 24px/44px sans-serif; color: #fff; text-indent: 0; }
.ui-dialog:not(.errorBox) .ui-dialog-content { flex: 1 1 auto; box-sizing: border-box; height: auto !important; min-height: 0 !important; max-height: none !important; margin: 0 !important; overflow: auto !important; }
.errorBox { position: fixed !important; left: 95px !important; top: 25vh !important; zoom: 1.4; } #fadeBox { position: fixed !important; left: 90px !important; top: 25vh !important; zoom: 1.4; }
.t_Tooltip .t_Content, .t_Tooltip .t_Content * { font-size: 17px !important; line-height: 25px !important; } .t_Tooltip .t_Content a { line-height: 40px !important; }
:is(#messagecontainercomponent, #messagescomponent) .mainTabs { display: flex !important; justify-content: space-between; width: 640px !important; margin-left: 0 !important; margin-right: 0 !important; padding: 0 !important; } :is(#messagecontainercomponent, #messagescomponent) .mainTabs .singleTab { flex: 1 1 0; min-width: 0; width: auto !important; margin: 0 !important; display: flex !important; flex-direction: column; align-items: center; } :is(#messagecontainercomponent, #messagescomponent) .mainTabs .tabLabel { width: 100% !important; height: 40px !important; font-size: 15px !important; line-height: 18px !important; text-align: center; white-space: normal !important; overflow: visible !important; text-overflow: clip !important; } :is(#messagecontainercomponent, #messagescomponent) .mainTabs .newMessagesCount { font-size: 15px !important; }
:is(#messagecontainercomponent, #messagescomponent) .tabsWrapper { display: flex !important; flex-wrap: wrap; gap: 6px; height: auto !important; padding: 6px 0 !important; background: none !important; } :is(#messagecontainercomponent, #messagescomponent) .tabsWrapper .innerTabItem { position: static !important; flex: 1 1 auto; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 10px !important; font-size: 17px !important; line-height: 44px !important; text-align: center; color: #dce8f5 !important; background: #1b2c40 !important; border-radius: 9px; } :is(#messagecontainercomponent, #messagescomponent) .tabsWrapper .innerTabItem.active { background: #31547a !important; } :is(#messagecontainercomponent, #messagescomponent) .tabsWrapper .innerTabItem::before { display: none !important; }
:is(#messagecontainercomponent, #messagescomponent) .tabsWrapperSubMenu gradient-button { width: auto !important; height: auto !important; } :is(#messagecontainercomponent, #messagescomponent) .tabsWrapperSubMenu .custom_btn { width: auto !important; min-height: 42px; padding: 0 16px !important; } :is(#messagecontainercomponent, #messagescomponent) .messagePaginator { height: 52px !important; align-items: center; gap: 14px; } :is(#messagecontainercomponent, #messagescomponent) .messagePaginator > div { width: auto !important; height: auto !important; } :is(#messagecontainercomponent, #messagescomponent) .messagePaginator gradient-button { zoom: 2.5; } :is(#messagecontainercomponent, #messagescomponent) .messagePaginator .currentPage span { font-size: 18px !important; line-height: 26px !important; }
#filteredHeadersRow { display: flex !important; align-items: center; width: auto !important; height: auto !important; margin: 0 0 8px !important; padding: 0 !important; background: none !important; } #filteredHeadersRow > #messagesFiltersSortOrder { flex: none; zoom: 1.6; } #filteredHeadersContainer { display: flex !important; flex: 1; flex-wrap: wrap; gap: 5px; width: auto !important; height: auto !important; } #filteredHeadersRow .filteredHeaderCell { flex: 1 1 auto !important; width: auto !important; max-width: none !important; height: auto !important; padding: 0 8px !important; border: 0 !important; border-radius: 8px; background: #14202e !important; font-size: 15px !important; line-height: 38px !important; text-align: center; } :is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderRow { height: auto !important; padding: 8px 10px !important; background: none !important; align-items: center; }
:is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderContainer { display: grid !important; grid-template-columns: 1.5fr 1fr 1fr; gap: 2px 10px; flex: 1; width: auto !important; height: auto !important; } :is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderCell { width: auto !important; max-width: none !important; height: auto !important; min-width: 0; flex: none !important; text-align: left !important; justify-content: flex-start !important; font-size: 18px !important; line-height: 28px !important; white-space: nowrap; }
:is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderCell_playerName { font-weight: 700; } :is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderCell_resources::before { content: 'Risorse'; margin-right: 6px; color: #8fa6bd; } :is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderCell_activity::before { content: 'Attivo'; margin-right: 6px; color: #8fa6bd; } :is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderCell_reportAge::before { content: 'Età'; margin-right: 6px; color: #8fa6bd; }
:is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderCell_actions { grid-column: 1 / -1; display: flex !important; flex-wrap: wrap; gap: 6px !important; padding-top: 4px; } :is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderCell_actions gradient-button { zoom: 2.3; } :is(#messagecontainercomponent, #messagescomponent) .msgFilteredHeaderDeleteAction gradient-button { zoom: 1.8; }
#fadeBox, .errorBox { margin: 0 !important; }
.ipiMainContent, #ipiOverviewContent, #ipiOverviewTasklist { width: auto !important; height: auto !important; max-height: none !important; box-sizing: border-box; } .ipiMainContent { padding: 0 !important; background: none !important; } #ipiOverviewContent { padding: 0 8px !important; margin: 0 !important; background: none !important; } #ipiOverviewHeadbar, #ipiOverviewFooter { display: none !important; }
#ipiOverviewChapters { display: grid !important; grid-template-columns: repeat(8, 1fr); gap: 5px; width: auto !important; margin: 8px 0 !important; padding: 0 !important; } #ipiOverviewChapters .ipiChapterItem { position: relative; float: none !important; width: auto !important; height: 48px !important; margin: 0 !important; padding: 0 !important; } #ipiOverviewChapters .ipiChapterItem a { display: block !important; width: auto !important; height: 48px !important; padding: 0 !important; font-size: 19px !important; line-height: 48px !important; }
#ipiOverviewChapterTitle { width: auto !important; font-size: 20px !important; line-height: 30px !important; } .ipiTaskItem { width: auto !important; margin: 0 0 6px !important; } .ipiTaskItem .ipiTaskItemHeader { display: grid !important; grid-template-columns: 1fr 64px 150px; align-items: center; width: auto !important; height: auto !important; min-height: 46px; } .ipiTaskItem .ipiTaskItemHeader div { float: none !important; box-sizing: border-box; width: auto !important; height: auto !important; font-size: 16px !important; line-height: 21px !important; white-space: normal !important; } .ipiTaskItem .ipiTaskItemTitle { padding: 5px 6px 5px 34px !important; text-align: left !important; }
.ipiTaskItem :is(.ipiTaskItemContent, .ipiTaskItemContentInner, .ipiTaskItemDescriptionInner) { width: auto !important; height: auto !important; box-sizing: border-box; } .ipiTaskItem .ipiTaskItemContentSplit { width: auto !important; } #ipiOverviewChapterRewards { display: flex !important; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; box-sizing: border-box; width: auto !important; height: auto !important; margin: 10px 0 !important; padding: 10px !important; } #ipiOverviewChapterRewards > div { width: auto !important; float: none !important; } .ipiOverviewCollectRewards { font-size: 17px !important; }
.fleetDetails > :is(.sendMail, .fedAttack) { order: 11; } .fleetDetails > .sendMail, .fleetDetails > .fedAttack > a { position: static !important; display: flex !important; align-items: center; justify-content: center; gap: 8px; width: auto !important; height: 44px !important; margin: 4px 0 0 !important; background: #1b2c40 !important; border-radius: 9px; color: #dce8f5 !important; text-decoration: none !important; } .fleetDetails > .sendMail::after { content: 'Scrivi'; } .fleetDetails > .fedAttack > a::after { content: 'Federazione'; font: 600 18px sans-serif; } .fleetDetails > .fedAttack:empty { display: none !important; }
#galaxyContent .ctContentRow:not(:has(.microplanet)) .cellPlanetName { grid-area: 1 / 2; } #galaxyContent .ctContentRow:not(:has(.microplanet)) .cellAction { grid-area: 1 / 3; margin: 0 !important; padding: 0 !important; border: 0 !important; } #galaxyContent .ctContentRow:not(:has(.microplanet)) .cellDebris { grid-area: 1 / 4; } #galaxyContent .ctContentRow .cellAnomaly:not(:has(*)) { display: none !important; } #galaxyContent .ctContentRow:not(:has(.microplanet)) .cellAnomaly { grid-area: 2 / 1 / 3 / -1; }
.ipiTaskItem .ipiTaskItemHeader { position: relative; background-image: none !important; } .ipiTaskItem .ipiTaskItemHeader::before { content: '▾'; position: absolute; left: 10px; top: 10px; color: #4af74d; font-size: 22px; line-height: 26px; } .ipiTaskItem.active .ipiTaskItemHeader::before { content: '▴'; }
.ipiTaskItem .ipiTaskItemTitle { max-width: none !important; } #ipiOverviewChapterRewards { position: static !important; left: 0 !important; transform: none !important; } #ipiOverviewChapterRewards .ipiOverviewCollectRewards { width: auto !important; padding: 0 14px !important; white-space: nowrap; }
#bar, #playerName { display: flex !important; flex-wrap: wrap; gap: 4px 14px; float: none !important; position: static !important; width: auto !important; height: auto !important; }
#right > :not(:has(#planetList)) { display: none !important; }
#chatBar, #chatbarcomponent { position: static !important; width: 670px !important; }
::-webkit-scrollbar { display: none !important; }
body { overflow-x: clip !important; }
#message-wrapper, #message-wrapper * { font-size: 16px !important; }
#galaxyHeader { height: auto !important; overflow: hidden; zoom: 2.3; padding: 5px 3px !important; margin: 0 !important; border: 0 !important; background: #14202e !important; }
#galaxyHeader .systembuttons { zoom: .76; float: none !important; clear: both; display: flex !important; flex-wrap: wrap; gap: 5px 4px; padding: 8px 0 0 !important; } #galaxyHeader .systembuttons .btn_blue { float: none !important; flex: 1 1 auto; margin: 0 !important; height: 24px !important; line-height: 24px !important; text-align: center; }
#galaxyContent .galaxyTable { width: 662px !important; border: 0 !important; gap: 8px !important; background: none !important; }
#galaxyContent .headBold:not(.span11) { display: none !important; } #galaxyContent :is(.ctGalaxyHead, .ctGalaxyFleetInfo, .ctGalaxyFooter) { height: auto !important; min-height: 0 !important; background: none !important; }
#galaxyContent .span11 { font-size: 17px !important; line-height: 24px !important; color: #a6b6ca !important; flex-wrap: wrap; gap: 4px 12px !important; padding: 6px 4px !important; } #galaxyContent .filterCell { zoom: 2.4; } #galaxyContent .ctGalaxyFooter #colonized { font-size: 18px !important; line-height: 40px !important; }
#galaxyContent .ctContentRow { display: grid !important; grid-template-columns: 44px 1fr auto; align-items: center; gap: 0 10px !important; min-height: 0 !important; padding: 6px 12px !important; background: #111c29; border: 1px solid #223247; border-radius: 12px; }
#galaxyContent .ctContentRow .galaxyCell { width: auto !important; min-width: 0; background: none !important; justify-content: flex-start !important; font-size: 20px !important; line-height: 27px !important; }
#galaxyContent .ctContentRow .cellPosition { color: #a6b6ca !important; font-weight: 700; } #galaxyContent .ctContentRow:not(:has(.microplanet)):has(.cellAction > *) .cellPlanetName:empty::before { content: 'Libero'; color: #7f91a6; }
#galaxyContent .ctContentRow:not(:has(.microplanet)) :is(.cellPlanet, .cellMoon, .cellPlayerName, .cellAlliance) { display: none !important; } #galaxyContent .ctContentRow .cellDebris:empty { display: none !important; }
#galaxyContent .ctContentRow:not(:has(.microplanet)):has(.microdebris) { grid-template-columns: 44px 1fr auto auto; }
#galaxyContent .ctContentRow:has(.microplanet) { grid-template-columns: 44px 76px 1fr auto auto auto; grid-template-areas: 'n p t a m d' 'n p g a m d' 'x x x x x x'; padding: 12px !important; background: #182840; border-color: #31547a; }
#galaxyContent .ctContentRow:has(.microplanet) .cellPosition { grid-area: n; } #galaxyContent .ctContentRow:has(.microplanet) .cellPlanet { grid-area: p; } #galaxyContent .ctContentRow:has(.microplanet) .cellPlanetName { grid-area: t; } #galaxyContent .ctContentRow:has(.microplanet) .cellPlayerName { grid-area: g; flex-wrap: wrap; font-weight: 700; } #galaxyContent .ctContentRow:has(.microplanet) .cellAlliance { grid-area: a; padding: 0 8px !important; } #galaxyContent .ctContentRow:has(.microplanet) .cellMoon { grid-area: m; } #galaxyContent .ctContentRow:has(.microplanet) .cellDebris { grid-area: d; }
#galaxyContent .ctContentRow:has(.microplanet) .cellAction { grid-area: x; margin-top: 10px !important; padding-top: 10px !important; border-top: 1px solid #2b3f58 !important; justify-content: space-around !important; }
#galaxyContent .ctContentRow .cellPlayerName pre { font: inherit !important; margin: 0 !important; } #galaxyContent .ctContentRow .cellPlanet > a { zoom: 1.95; } #galaxyContent .ctContentRow :is(.cellMoon, .cellDebris) > a { zoom: 1.7; }
#galaxyContent .ctContentRow .cellAction { gap: 14px !important; } #galaxyContent .ctContentRow .cellAction > .emptyAction { display: none !important; } #galaxyContent .ctContentRow .cellAction > * { zoom: 3; position: relative !important; flex: none; overflow: visible !important; margin: 0 7px 9px !important; }
#galaxyContent .ctContentRow .cellAction > *::after { zoom: .3333; position: absolute; left: -24px; right: -24px; top: 100%; font: 15px/24px sans-serif; color: #c3d0de; text-align: center; white-space: nowrap; } #galaxyContent .ctContentRow .cellAction .planetDiscover { position: absolute !important; inset: 0 -7px -9px !important; width: auto !important; height: auto !important; }
#galaxyContent .ctContentRow .espionage::after { content: 'Spia'; } #galaxyContent .ctContentRow .cellAction > a:has(.icon_chat, .icon_mail)::after { content: 'Scrivi'; } #galaxyContent .ctContentRow .buddyrequest::after { content: 'Amico'; } #galaxyContent .ctContentRow .missleattack::after { content: 'Missili'; } #galaxyContent .ctContentRow .cellAction > .planetDiscoverIcons::after { content: 'Scopri'; } #galaxyContent .ctContentRow .cellAction > :is(.colonize-active, .colonize-inactive)::after { content: 'Colonizza'; } #galaxyContent .ctContentRow .cellAction > :is(.planetMoveDefault, .planetMoveInactive)::after { content: 'Trasloca'; }
#galaxyContent .ctContentRow .cellAction > a { display: block !important; width: 17px !important; height: 17px !important; } #galaxyContent .ctContentRow .cellAction > a > .icon { position: absolute !important; inset: 0 !important; margin: 0 !important; float: none !important; }
#galaxyContent .ctContentRow .cellPlayerName span.playerName { height: auto !important; } #galaxyContent .ctContentRow div.activity.showMinutes { font-size: 8px !important; line-height: 13px !important; }
#galaxyContent .ctContentRow .cellAction > :is(.colonize-inactive, .planetMoveInactive, .planetDiscoverUnavailable, :has(.grayscale)) { opacity: .5; }
#galaxyContent .expeditionDebrisSlotBoxRow { align-items: stretch !important; } #galaxyContent .expeditionDebrisSlotBox { flex-wrap: wrap; width: 100% !important; margin: 0 !important; padding: 10px !important; border-radius: 12px !important; background: #182840 !important; border: 1px solid #31547a !important; } #galaxyContent .expeditionDebrisSlotBoxCell { height: auto !important; width: 44px !important; font-size: 20px !important; background: none !important; }
#galaxyContent .expeditionDebrisSlotBox .title { font-size: 20px !important; line-height: 28px !important; } #galaxyContent .expeditionDebrisSlotBox > div { width: auto !important; } #galaxyContent .expeditionDebrisSlotBox > div#expeditionDebrisSlotActions { width: 100% !important; zoom: 1.75; justify-content: space-between !important; }
#fleetdispatchcomponent .fleetStatus { height: auto !important; min-height: 0 !important; overflow: hidden; margin: 0 6px !important; background: #14202e !important; border-bottom: 1px solid #2b3b50; padding: 6px 12px !important; box-sizing: border-box; } #fleetdispatchcomponent .fleetStatus, #fleetdispatchcomponent .fleetStatus * { font-size: 18px !important; line-height: 30px !important; }
#fleetdispatchcomponent #planet h2 { font-size: 24px !important; line-height: 32px !important; left: 14px !important; top: 10px !important; text-align: left !important; text-shadow: 0 1px 4px #000; }
#fleetdispatchcomponent #planet { height: 92px !important; background-size: cover !important; background-position: center 40% !important; }
#fleetdispatchcomponent #battleships, #fleetdispatchcomponent #civilships { float: none !important; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 10px !important; }
#fleetdispatchcomponent :is(#battleships, #civilships) .header { width: auto !important; background: none !important; height: auto !important; } #fleetdispatchcomponent :is(#battleships, #civilships) h2 { font-size: 19px !important; line-height: 40px !important; text-align: left !important; width: auto !important; }
#fleetdispatchcomponent :is(#technologies, #buttonz, #buttonz > .content, #shipsChosen) { height: auto !important; float: none !important; display: block !important; } #fleetdispatchcomponent :is(#battleships, #civilships) { position: static !important; } #fleetdispatchcomponent li.technology > * { position: relative !important; float: none !important; inset: auto !important; } #fleetdispatchcomponent :is(#military, #civil) { display: grid !important; grid-template-columns: repeat(4, 1fr); gap: 12px 8px !important; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 0 10px !important; }
#fleetdispatchcomponent :is(#military, #civil) li.technology { display: flex !important; flex-direction: column; align-items: center; float: none !important; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
#fleetdispatchcomponent :is(#military, #civil) li.technology[data-status=off] { display: none !important; }
#fleetdispatchcomponent :is(#military, #civil) li.technology::before { content: attr(aria-label) !important; position: static !important; display: block !important; width: 100% !important; height: 42px !important; background: none !important; font: 17px/21px sans-serif !important; color: #dce8f5 !important; text-align: center; order: 1; margin-top: 4px; }
#fleetdispatchcomponent :is(#military, #civil) li.technology .icon { zoom: 1.6; } #fleetdispatchcomponent :is(#military, #civil) .amount, #fleetdispatchcomponent :is(#military, #civil) .amount span { font-size: 13px !important; }
#fleetdispatchcomponent :is(#military, #civil) li.technology input { order: 2; width: 100% !important; height: 60px !important; box-sizing: border-box; margin: 0 !important; font-size: 22px !important; text-align: center !important; border-radius: 10px; }
#fleetdispatchcomponent :is(#allornone, .allornonewrap) { height: auto !important; } #fleetdispatchcomponent #continueToFleet2 { zoom: 1.6; } #fleetdispatchcomponent #allornone .info { font-size: 17px !important; line-height: 24px !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) > header { height: 92px !important; background-size: cover !important; background-position: center 40% !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) > header::after { display: none !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) > header h2 { left: 14px !important; top: 10px !important; font-size: 24px !important; line-height: 32px !important; height: auto !important; margin: 0 !important; padding: 0 !important; width: 620px !important; background: none !important; text-shadow: 0 1px 4px #000, 0 0 8px #000; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies { display: block !important; width: 662px !important; margin: 6px auto !important; padding: 0 6px 6px !important; border: 0 !important; border-radius: 12px; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies::before, :is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies::after, :is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies h3::before, :is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies h3::after { display: none !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies > div { width: 100% !important; margin: 0 !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies h3 { background: none !important; font-size: 19px !important; line-height: 40px !important; margin: 0 !important; text-align: left !important; padding: 0 6px !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies .icons { display: grid !important; grid-template-columns: repeat(4, 1fr); gap: 10px 8px !important; padding: 0 !important; margin: 0 0 8px !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies .icons::after { display: none !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies li.technology { display: flex !important; flex-direction: column; align-items: center; order: 0 !important; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; background: none !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies li.technology::before { display: none !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies li.technology::after { position: static !important; display: block !important; content: attr(aria-label) !important; width: 100% !important; height: auto !important; min-height: 42px; margin: 5px 0 0 !important; background: none !important; border: 0 !important; box-shadow: none !important; animation: none !important; opacity: 1 !important; font: 17px/21px sans-serif !important; color: #dce8f5 !important; text-align: center; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies li.technology[data-status=off]::after { color: #8293a6 !important; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies .icon.medium { zoom: 1.5; } :is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies .icon.small { zoom: 1.87; }
#technologydetails_wrapper { position: sticky !important; top: 0 !important; left: 0 !important; width: 662px !important; height: auto !important; margin: 0 auto !important; z-index: 60 !important; overflow: visible !important; }
#technologydetails_content { position: static !important; width: 662px !important; height: auto !important; animation: none !important; background: #111c29 !important; border: 1px solid #ff9600; border-radius: 12px; overflow: hidden; box-shadow: 0 6px 20px #000; }
#technologydetails { position: relative !important; width: 660px !important; height: auto !important; min-height: 210px; border: 0 !important; font-size: 18px !important; line-height: 25px !important; color: #c3d0de !important; }
#technologydetails .content { position: relative !important; left: 0 !important; margin-left: 208px; height: auto !important; overflow: visible !important; padding-bottom: 8px; }
#technologydetails h3 { font-size: 23px !important; line-height: 32px !important; height: auto !important; padding: 8px 60px 0 8px !important; margin: 0 !important; position: static !important; }
#technologydetails .information { margin: 0 !important; padding: 4px 8px !important; line-height: 25px !important; height: auto !important; }
#technologydetails .information ul, #technologydetails .information li { line-height: 25px !important; } #technologydetails .narrow { width: auto !important; }
#technologydetails .costs { position: static !important; margin-top: 6px; } #technologydetails .costs ul { zoom: 1.35; }
#technologydetails .close { width: 48px !important; height: 48px !important; font-size: 26px !important; line-height: 44px !important; border-radius: 8px; }
#technologydetails > .description { position: static !important; display: block !important; clear: both; width: auto !important; height: auto !important; margin: 0 !important; padding: 8px 12px 10px !important; background: #0d1621 !important; border-top: 1px solid #2b3b50; }
#technologydetails > .description .txt_box { position: static !important; display: flex; gap: 12px; align-items: flex-start; width: auto !important; height: auto !important; padding: 0 !important; background: none !important; } #technologydetails > .description .text { position: static !important; width: auto !important; height: auto !important; max-height: 72px; overflow: auto; font-size: 16px !important; line-height: 23px !important; }
#technologydetails > .description .details { position: static !important; flex: none; width: 104px !important; height: 44px !important; margin: 0 !important; border: 0; border-radius: 10px; background: #31547a !important; color: #fff !important; font: 700 0/44px sans-serif !important; text-indent: 0 !important; } #technologydetails > .description .details::after { content: '? Info'; font-size: 19px; }
#technologydetails .build-it_wrap { position: static !important; width: auto !important; margin: 8px !important; float: none !important; }
#technologydetails .build-it_wrap button, #technologydetails .build-it_wrap a { font-size: 20px !important; }
#technologydetails input { font-size: 24px !important; height: 48px !important; width: 130px !important; }
#productionboxBottom { float: none !important; display: block !important; width: 662px !important; margin: 0 4px !important; }
#productionboxBottom .boxColumn { display: block !important; float: none !important; width: auto !important; height: auto !important; margin: 0 !important; }
#middle #overviewcomponent #productionboxBottom { display: grid !important; grid-template-columns: 1fr 1fr; gap: 6px; margin: 6px 4px !important; } #overviewcomponent .boxColumn { display: contents !important; } #middle #overviewcomponent [id^=productionbox][id$=component] { width: auto !important; min-width: 0; } #middle #overviewcomponent .content-box-s { width: auto !important; height: 100% !important; margin: 0 !important; } #middle #overviewcomponent .content-box-s .content { width: auto !important; } #middle #overviewcomponent .content-box-s table.construction { width: 100% !important; margin: 0 !important; } #middle #overviewcomponent .content-box-s :is(td, a, span, p) { font-size: 16px !important; line-height: 23px !important; } [id^=productionbox][id$=component] { float: none !important; clear: both; width: 662px !important; margin: 0 !important; }
#middle .content-box-s { float: none !important; clear: both; box-sizing: border-box; width: 654px !important; margin: 0 auto 6px !important; background: #111c29 !important; border-radius: 12px; padding-bottom: 8px; }
#middle .content-box-s .header, #middle .content-box-s .content { background: none !important; height: auto !important; } #middle .content-box-s .footer { display: none !important; }
#middle .content-box-s .header h3 { width: auto !important; font-size: 18px !important; line-height: 24px !important; padding: 8px 12px 0 !important; text-align: left !important; }
#middle .content-box-s, #middle .content-box-s td, #middle .content-box-s th, #middle .content-box-s a, #middle .content-box-s span, #middle .content-box-s p { font-size: 18px !important; line-height: 25px !important; }
#middle .content-box-s table.construction { width: 620px !important; table-layout: auto !important; } #middle .content-box-s table.construction td.desc { width: auto !important; text-align: left !important; }
#technologydetails .information > .level { position: static !important; display: block; font-size: 19px !important; line-height: 26px !important; }
#technologydetails .costs li { height: auto !important; min-height: 58px; overflow: visible !important; }
#technologydetails .upgrade { zoom: 1.35; }
#movementcomponent #planet, #movementcomponent .c-left, #movementcomponent .c-right, #movementcomponent .closeAll, .fleetDetails :is(.marker01, .marker02, .openDetails, .fleetDetailButton), .fleetDetails .starStreak .fixed:is(.origin, .destination), .fleetDetails .starStreak .route > a, #movementcomponent .placeholder { display: none !important; }
#movementcomponent, #movementcomponent #inhalt { width: 670px !important; height: auto !important; }
#movementcomponent .fleetStatus { display: flex !important; flex-wrap: wrap; align-items: center; gap: 6px 22px; width: auto !important; height: auto !important; margin: 0 6px 8px !important; padding: 10px 14px !important; background: #111c29 !important; border-radius: 12px; }
#movementcomponent .fleetStatus, #movementcomponent .fleetStatus span, #movementcomponent .fleetStatus a { position: static !important; float: none !important; margin-left: 0 !important; font-size: 20px !important; line-height: 32px !important; }
.fleetDetails { display: grid !important; grid-template-columns: 1fr 1fr; gap: 4px 14px; position: relative !important; box-sizing: border-box; width: 658px !important; height: auto !important; margin: 0 6px 12px !important; padding: 12px 14px !important; background: #14202e !important; border: 1px solid #2b415a !important; border-left: 7px solid #fcce00 !important; border-radius: 12px; overflow: visible !important; color: #dce8f5 !important; }
.fleetDetails:has(> .mission.hostile) { border-left-color: #ff7b7b !important; } .fleetDetails:has(> .mission.friendly) { border-left-color: #4af74d !important; }
.fleetDetails > span { position: static !important; float: none !important; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; text-align: left !important; font: 20px/28px sans-serif !important; overflow: visible !important; background: none; white-space: normal !important; }
.fleetDetails a { font-size: 20px !important; line-height: 28px !important; } .fleetDetails .planetIcon { vertical-align: middle; }
.fleetDetails > .mission { order: 1; font-size: 24px !important; font-weight: 700 !important; line-height: 34px !important; } .fleetDetails > .timer { order: 2; text-align: right !important; font-size: 26px !important; font-weight: 700 !important; line-height: 34px !important; color: #fff !important; }
.fleetDetails > .allianceName { order: 3; } .fleetDetails > .allianceName:empty { display: none !important; } .fleetDetails > .absTime { order: 3; grid-column: 1 / -1; text-align: right !important; color: #a9bccf !important; } .fleetDetails > .absTime::before { content: 'Arrivo '; }
.fleetDetails > .originData { order: 4; } .fleetDetails > .destinationData { order: 5; } .fleetDetails > :is(.originData, .destinationData) { background: #0d1621 !important; border-radius: 10px; padding: 6px 10px !important; }
.fleetDetails > .originData::before { content: 'Da'; } .fleetDetails > .destinationData::before { content: 'A'; } .fleetDetails > :is(.originData, .destinationData)::before { display: block; font-size: 17px; line-height: 22px; color: #8fa6bd; }
.fleetDetails :is(.originData, .destinationData) span { position: static !important; float: none !important; display: inline !important; width: auto !important; margin: 0 6px 0 0 !important; font-size: 20px !important; line-height: 28px !important; }
.fleetDetails > .starStreak { order: 6; grid-column: 1 / -1; } .fleetDetails .starStreak > div, .fleetDetails .starStreak .route { position: static !important; width: auto !important; height: auto !important; background: none !important; }
.fleetDetails .starStreak .route > div { display: block !important; } .fleetDetails .starStreak :is(h1, .splitLine) { display: none !important; } .fleetDetails .starStreak .htmlTooltip { max-width: none !important; width: auto !important; padding: 0 !important; background: none !important; }
.fleetDetails .fleetinfo, .fleetDetails .fleetinfo tbody { display: flex !important; flex-wrap: wrap; gap: 2px 18px; width: auto !important; } .fleetDetails .fleetinfo tr { display: block !important; } .fleetDetails .fleetinfo tr:has(th), .fleetDetails .fleetinfo tr:not(:has(.value)), .fleetDetails .fleetinfo tr.zero { display: none !important; }
.fleetDetails .fleetinfo td { display: inline !important; padding: 0 4px 0 0 !important; font: 19px/28px sans-serif !important; color: #dce8f5 !important; } .fleetDetails .fleetinfo td.value { font-weight: 700 !important; }
.fleetDetails > :is(.nextMission, .nextTimer) { order: 7; font-size: 19px !important; } .fleetDetails > .nextTimer { order: 8; text-align: right !important; } .fleetDetails > .nextabsTime { order: 9; grid-column: 1 / -1; text-align: right !important; color: #a9bccf !important; }
.fleetDetails > .reversal { order: 10; grid-column: 1 / -1; } .fleetDetails > .reversal a { display: flex !important; align-items: center; justify-content: center; gap: 10px; width: auto !important; height: 56px !important; background: #31547a !important; border-radius: 10px; color: #fff !important; text-decoration: none !important; } .fleetDetails > .reversal a::after { content: 'Fai tornare la flotta'; font: 700 21px sans-serif; }
#eventboxContent { width: 670px !important; height: auto !important; } #eventContent { display: block !important; width: 658px !important; margin: 0 6px !important; background: none !important; } #eventContent tbody { display: block !important; }
#eventContent tr.eventFleet, #eventContent tr.allianceAttack { display: grid !important; grid-template-columns: auto 1fr auto; gap: 2px 12px; align-items: center; margin: 0 0 8px !important; padding: 10px 12px !important; background: #14202e !important; border: 1px solid #2b415a; border-radius: 12px; }
#eventHeader { width: auto !important; height: auto !important; background: none !important; } #eventHeader h2 { font-size: 20px !important; line-height: 40px !important; }
#eventContent tr[style*='display: none'], #eventContent tr[style*='display:none'] { display: none !important; }
#eventContent td { display: block !important; width: auto !important; height: auto !important; padding: 0 !important; text-align: left !important; font: 19px/28px sans-serif !important; color: #dce8f5; } #eventContent td :is(a, span) { font-size: 19px !important; line-height: 28px !important; } #eventContent :is(.originFleet, .destFleet) span { width: auto !important; max-width: 260px; }
#eventContent td.missionFleet { grid-area: 1 / 1; } #eventContent td.missionFleet img { zoom: 1.6; } #eventContent td.countDown { grid-area: 1 / 2; } #eventContent td.countDown span { font-size: 24px !important; font-weight: 700; } #eventContent td.arrivalTime { grid-area: 1 / 3; }
#eventContent td.originFleet { grid-area: 2 / 1 / 2 / 3; } #eventContent td.coordsOrigin { grid-area: 2 / 3; } #eventContent td.destFleet { grid-area: 3 / 1 / 3 / 3; } #eventContent td.destCoords { grid-area: 3 / 3; } #eventContent td.originFleet::before { content: 'Da '; color: #8fa6bd; } #eventContent td.destFleet::before { content: 'A '; color: #8fa6bd; }
#eventContent td.detailsFleet { grid-area: 4 / 1 / 4 / 3; } #eventContent td.detailsFleet::before { content: 'Navi '; color: #8fa6bd; }
#messages #planet, :is(#messagecontainercomponent, #messagescomponent) #planet, #messagewrapper #planet { display: none !important; } #messagewrapper, :is(#messagecontainercomponent, #messagescomponent), :is(#messagecontainercomponent, #messagescomponent) .messageContent, :is(#messagecontainercomponent, #messagescomponent) .messagesHolder { width: 670px !important; height: auto !important; box-sizing: border-box; }
:is(#messagecontainercomponent, #messagescomponent) .messageContent, :is(#messagecontainercomponent, #messagescomponent) .messagesHolder { background: none !important; padding: 0 6px !important; } :is(#messagecontainercomponent, #messagescomponent) .messageContent .messagesHolder { width: 100% !important; padding: 0 !important; } :is(#messagecontainercomponent, #messagescomponent) .messagesHolder::before { display: none !important; }
#messagewrapper .tabsWrapper { flex-wrap: wrap; gap: 8px; padding: 6px !important; box-sizing: border-box; background: none !important; } #messagewrapper .tabsWrapper .innerTabItem { position: static !important; flex: 1 1 auto; height: auto !important; padding: 0 12px !important; font-size: 19px !important; line-height: 50px !important; color: #dce8f5 !important; background: #1b2c40 !important; border-radius: 10px; } #messagewrapper .tabsWrapper .innerTabItem.active { background: #31547a !important; color: #fff !important; } #messagewrapper .tabsWrapper .innerTabItem::before { display: none !important; }
:is(#messagecontainercomponent, #messagescomponent) .tabsWrapperSubMenu, :is(#messagecontainercomponent, #messagescomponent) .tabsWrapperSubMenu * { font-size: 18px !important; line-height: 30px !important; } :is(#messagecontainercomponent, #messagescomponent) :is(#messagesTrashcanBtns, #messagesFilterBtn) { width: auto !important; height: auto !important; }
#messagewrapper .messagePaginator { height: auto !important; gap: 20px; padding: 8px 0 !important; } #messagewrapper .messagePaginator * { font-size: 22px !important; line-height: 40px !important; }
.messagesHolder .msg { width: auto !important; height: auto !important; margin: 0 0 12px !important; padding: 0 0 8px !important; background: #14202e !important; border: 1px solid #2b415a !important; border-radius: 12px; overflow: hidden; } .messagesHolder .msg.msg_new { border-left: 7px solid #ffb454 !important; }
:is(#messagecontainercomponent, #messagescomponent) .msgHead { padding: 10px 14px 4px !important; } :is(#messagecontainercomponent, #messagescomponent) .msgHead .msgTitle, :is(#messagecontainercomponent, #messagescomponent) .msgHead .msgTitle * { display: inline !important; font-size: 21px !important; line-height: 28px !important; color: #9cc9f2 !important; } :is(#messagecontainercomponent, #messagescomponent) .msgHead .underTitle { flex-wrap: wrap; gap: 0 14px; } :is(#messagecontainercomponent, #messagescomponent) .msgHead :is(.msgDate, .msgSender, .msgSenderLabel, .underTitle), :is(#messagecontainercomponent, #messagescomponent) .msgHead .underTitle * { font-size: 17px !important; line-height: 24px !important; color: #a9bccf !important; }
:is(#messagecontainercomponent, #messagescomponent) .messagesHolder .msgContent { box-sizing: border-box; width: auto !important; margin: 0 !important; padding: 4px 14px 8px !important; } :is(#messagecontainercomponent, #messagescomponent) .messagesHolder .msgContent, :is(#messagecontainercomponent, #messagescomponent) .messagesHolder .msgContent :is(div, span, a, p, td, th, li, b) { font-size: 19px !important; line-height: 28px !important; } :is(#messagecontainercomponent, #messagescomponent) .messagesHolder .msgContent { color: #dce8f5 !important; } :is(#messagecontainercomponent, #messagescomponent) .messagesHolder .msgContent :is([class*='inactive'], .status_abbr_vacation) { color: #a9bccf !important; }
.messagesHolder .msgContent .espionageInfo :is(.miscInfo, .basicInfo) { flex-wrap: wrap; gap: 0 18px; } .messagesHolder .msgContent .espionageInfo :is(.lootInfo, .playerInfo, .fleetInfo) div { height: auto !important; flex-wrap: wrap; } .messagesHolder .msgContent .espionageInfo :is(.counterInfo, .activityInfo, .defenseInfo) { text-align: left !important; }
.messagesHolder message-footer { flex-wrap: wrap; gap: 8px; box-sizing: border-box; padding: 4px 14px !important; } .messagesHolder message-footer-actions { flex-wrap: wrap; gap: 10px !important; } .messagesHolder :is(message-footer-actions, message-footer-delete) gradient-button { zoom: 1.6; } .messagesHolder message-footer-details { margin: 0 !important; } .messagesHolder .msg_action_link { font-size: 20px !important; line-height: 44px !important; }
.detail_msg, .detail_msg :is(div, span, a, p, td, li, group-title-label) { font-size: 17px !important; line-height: 24px !important; }
#planetdata, #planetdata td, #planetdata span, #planetdata a { font-size: 15px !important; }
#headerBarLinks { display: none !important; }
.singleQueueWithTitle, .singleQueueWithTitle .singleQueue { height: auto !important; } .singleQueueWithTitle .boxTitle { position: static !important; margin: 0 !important; padding: 2px 6px !important; background: none !important; color: #6f9fc8 !important; }
#orioncomponent #orionTabs #tabs { padding: 6px 4px 0 !important; } #orioncomponent #orionTabs #tabs #tab-orion:last-child { margin-right: 0 !important; } #orioncomponent #orionTabs .tabsbelow li, #orioncomponent #orionTabs .tabsbelow li a { max-width: none !important; min-width: 0 !important; } #orioncomponent #orionTabs .tabsbelow li a, #orioncomponent #orionTabs .orionTab { padding-left: 3px !important; padding-right: 3px !important; font-size: 15.5px !important; }
#orionMissionMenuTitle { height: auto !important; } #orionMissionMenuTitle .missionLimit { position: static !important; transform: none !important; display: block !important; text-align: center; font-size: 15px !important; }
#scannerConfigPanel .scannerConfigTile:first-child { flex: 0 0 136px !important; width: 136px !important; } #scannerConfigPanel .scannerConfigSection.title { font-size: 15px !important; line-height: 18px !important; height: auto !important; min-height: 40px !important; }
#startConversionBtn, #startConversionBtn button { height: auto !important; min-height: 34px; } #startConversionBtn button span { white-space: normal !important; font-size: 15px !important; line-height: 17px !important; } #orioncomponent .spaceObjectConversionTableBody .cell { height: 42px !important; } #orioncomponent .spaceObjectConversionTable .cell.action { flex: 0 0 118px !important; }
#categoryButtons { height: 44px !important; } #categoryButtons .textlabel { font-size: 17px !important; width: auto !important; max-width: none !important; overflow: visible !important; text-overflow: clip !important; }
#typeButtons { height: 88px !important; display: flex; gap: 0; } #typeButtons .navButton { position: relative !important; overflow: visible !important; margin: 0 20px !important; } #typeButtons .textlabel { position: absolute !important; left: -20px !important; right: -20px !important; top: 58px !important; width: auto !important; max-width: none !important; text-align: center; font-size: 15px !important; line-height: 20px !important; white-space: nowrap; overflow: visible !important; text-overflow: clip !important; }
#rewardings .titlebar { display: flex !important; width: auto !important; } #rewardings #buttonTasks { flex: none; } #rewardings .tierlist { display: flex !important; flex: 1; min-width: 0; width: auto !important; overflow-x: auto; } #rewardings .tierlist .btn_blue { flex: none; }
#bar { display: flex !important; flex-wrap: wrap; } #bar .OGameClock { width: auto !important; flex: 1; white-space: nowrap; font-size: 17px !important; padding: 8px; } #bar .OGameClock span { font-size: 17px !important; line-height: inherit !important; }
notification-container { width: 640px; } notification-container > notification { max-width: 620px !important; width: auto !important; } notification-content notification-message { max-width: 540px !important; padding-right: 40px; } notification-content notification-message span { font-size: 18px !important; line-height: 24px !important; } notification-content notification-message span.headline { font-size: 19px !important; height: auto !important; } notification notification-close { font-size: 24px; padding: 8px 12px !important; }
.mainTabs .singleTab.marker { background: #31547a !important; border-radius: 9px; }
#coachNote { margin: 6px; padding: 10px 14px; border-left: 5px solid #ff9600; border-radius: 8px; background: #14202e; color: #dce8f5; font: 18px/1.4 sans-serif; }
:is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies li.technology .icon { order: 0 !important; margin: 0 !important; } :is(#supplies, #facilities, #research, #shipyard, #defense, #lfbuildings, #lfresearch) #technologies li.technology::after { order: 1 !important; }
#coachView { clear: both; display: block; width: 650px; margin: 10px; min-height: 48px; font: 18px sans-serif; color: #cfe0f2; background: #1b2c40; border: 1px solid #3a5674; border-radius: 10px; }`;
    }
    if (!off) for (const e of document.querySelectorAll('.fleetDetails .fleetinfo td.value')) if (e.textContent.trim() === '0') e.parentElement.classList.add('zero');
    document.head.append(css);
    const sw = document.createElement('button'); // solo aspetto: passa dalla vista telefono a quella originale
    sw.id = 'coachView'; sw.type = 'button'; sw.textContent = off ? 'Vista telefono' : 'Torna alla vista desktop';
    if (off) sw.style.cssText = 'clear:both;display:block;width:660px;margin:20px auto;min-height:90px;font:34px sans-serif';
    sw.onclick = () => { try { localStorage.setItem('coachDesktop', off ? '0' : '1'); } catch (e) { return; } location.reload(); };
    document.getElementById('middle').append(sw);
    if (!off) keys(sw);
  }
})()
