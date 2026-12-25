/* Alfil — núcleo, inicio, revisión y resumen.
 * Los demás módulos (jugar, aperturas, entrenar, estadísticas) se registran con RV.register. */
(function () {
  const { Chess } = window.ChessLib;
  const C = window.Classifier;
  const $ = id => document.getElementById(id);
  const app = $('app');
  const hydrate = (root = document) => root.querySelectorAll('i[data-icon]').forEach(e => { e.outerHTML = ICON(e.dataset.icon); });
  hydrate();

  /* ================= ajustes y almacenamiento ================= */
  const DEF = { profile: 'chesscom', eloMode: 'game', elo: 1200, depth: 12, board: 'sage', pieces: 'default', speed: 160, volume: 70, doubleCheck:true, continuation: false, arrow: true, live: true, autoToday: true, src: 'chesscom', user: '', skin: 'club' };
  let SAVED = {};
  try { SAVED = JSON.parse(localStorage.getItem('alfil.settings')) || {}; } catch {}
  const S = Object.assign({}, DEF, SAVED);
  S.profile = 'chesscom';
  // Versiones anteriores guardaban false incluso si nunca se eligió.
  if (!S.dailyChoice) S.autoToday = true;
  if (S.depth === 16) S.depth = 18;
  if (!S.user) S.user = DEF.user;
  if (SAVED.sound === false && SAVED.volume == null) S.volume = 0;
  const save = () => localStorage.setItem('alfil.settings', JSON.stringify(S));
  const store = {
    get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('alfil.' + k)); return v ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('alfil.' + k, JSON.stringify(v)); return true; } catch (e) { console.warn('almacenamiento lleno', e); return false; } },
    del: k => localStorage.removeItem('alfil.' + k),
  };
  function applyLook() {
    if (!['default','merida'].includes(S.pieces)) S.pieces='default';
    document.documentElement.classList.toggle('still', S.speed === 0);
    document.documentElement.dataset.board = S.board;
    app.classList.remove(...[...app.classList].filter(c => c.startsWith('ps-') || c === 'pset'));
    app.classList.add('pset', 'ps-' + S.pieces);
    document.documentElement.style.setProperty('--dur', S.speed + 'ms');
  }
  applyLook();

  /* ================= iconos y textos ================= */
  // Cada signo ocupa una celda de 10 × 16. La misma geometría se exporta al PNG.
  const bang = 'M3 2Q3 1 4 1H6Q7 1 7 2L6.4 10H3.6ZM3 13.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0';
  const question = 'M.3 5C.3-.8 9.7-.8 9.7 4.6C9.7 8 6.5 8 6.5 10H3.4C3.4 6.4 6.4 6.6 6.4 4.6C6.4 3 3.6 3 3.6 5ZM3.1 13.5a1.9 1.9 0 1 0 3.8 0 1.9 1.9 0 1 0-3.8 0';
  const sign = (d, x, scale = 1) => `<path transform="translate(${x} 16) scale(${scale}) translate(-5 -8)" d="${d}"/>`;
  const glyph = {
    brilliant: sign(bang,12,1.25) + sign(bang,20,1.25),
    great: sign(bang,16,1.35), mistake: sign(question,16,1.3),
    complicated: sign(bang,10,1.16) + sign(question,19,1.16),
    inaccuracy: sign(question,13,1.16) + sign(bang,22,1.16),
    blunder: sign(question,10.5,1.06) + sign(question,21.5,1.06),
    book: '<path d="M5 8Q10 7 15 10V25Q10 22 5 23ZM27 8Q22 7 17 10V25Q22 22 27 23Z"/>',
    best: '<path d="M16 4.1 19.4 11.6 27.6 12.6 21.5 18.2 23.1 26.2 16 22.1 8.9 26.2 10.5 18.2 4.4 12.6 12.6 11.6Z"/>',
    excellent: '<path d="M5 14H9V25H5ZM11 14C15 10 15 8 16 5Q21 5 18.5 13H24Q27 13 26 16L24 23Q23.5 25 21 25H11Z"/>',
    good: '<path d="M7 16 13 22 25 10" fill="none" stroke="white" stroke-width="4.3" stroke-linecap="round" stroke-linejoin="round"/>',
    miss: '<path d="M9.5 9.5 22.5 22.5M22.5 9.5 9.5 22.5" stroke="white" stroke-width="4.5" stroke-linecap="round"/>',
    forced: '<path d="M5 14H17L12 9 15 6 25 16 15 26 12 23 17 18H5Z"/>',
  };
  const icon = cls => `<svg viewBox="0 0 32 32" class="ic" aria-hidden="true" fill="white"><circle cx="16" cy="16" r="16" fill="var(--c-${cls})"/>${glyph[cls] || ''}</svg>`;
  window.UI_ICON = icon;
  const label = cls => cls === 'forced' ? 'Forzada' : C.PROFILES[S.profile].labels[cls] || cls;
  const ES = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };
  const es = san => (san || '').replace(/[NBRQK]/g, m => ES[m]);
  const habla = es;
  const gradeOf = p => p.complicated && ['good','best','excellent'].includes(p.cls) ? 'complicated' : p.cls;
  const summaryGrade = p => p.cls==='forced'?'best':gradeOf(p);
  const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
  const NOUN = { 'imprecisión': 'una', 'payasada': 'una', 'error': 'un', 'error grave': 'un', 'omisión': 'una', 'fallo': 'un' };
  function headline(san, cls) {
    const lab = label(cls).toLowerCase();
    if (cls === 'complicated') return san+' es una jugada complicada';
    if (cls === 'best') return `${san} es la mejor jugada`;
    if (cls === 'book') return `${san} es teoría`;
    if (cls === 'forced') return `${san} es forzada`;
    const phrase = NOUN[lab] ? `${NOUN[lab]} ${lab}` : (cls === 'good' && ['buena', 'bueno'].includes(lab) ? 'una buena jugada' : `una jugada ${lab}`);
    return cls === 'brilliant' || cls === 'great' ? `¡${san} es ${phrase}!` : `${san} es ${phrase}`;
  }
  const GOOD = ['brilliant', 'great', 'best', 'excellent', 'book', 'forced'];
  const BAD = ['inaccuracy', 'mistake', 'blunder', 'miss'];

  /* ================= sonido =================
   * Golpes de madera por síntesis modal: un impulso muy corto excita las resonancias del tablero y de la pieza.
   * Se pre-renderizan una vez (OfflineAudioContext) en varias variantes, así suenan iguales en todos los equipos. */
  let actx, master, SFX = null, sfxLoading = null;
  const SR = 44100;
  function hit(oc, out, t, { pitch = 1, gain = 1, bright = 1, body = 1 }) {
    const n = Math.floor(SR * 0.0035), b = oc.createBuffer(1, n, SR), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
    const src = oc.createBufferSource(); src.buffer = b;
    // [frecuencia Hz, amplitud, decaimiento s]: tablero hueco + pieza de boj
    const modes = [[172, 1.0 * body, 0.07], [338, 0.75, 0.05], [655, 0.55, 0.035], [1190, 0.42, 0.022], [2050, 0.3 * bright, 0.013], [3400, 0.16 * bright, 0.008]];
    for (const [f, a, tau] of modes) {
      const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * pitch; bp.Q.value = Math.PI * f * pitch * tau;
      const g = oc.createGain(); g.gain.value = a * gain * Math.sqrt(bp.Q.value);
      src.connect(bp).connect(g).connect(out);
    }
    // golpe sordo del tablero
    const o = oc.createOscillator(), og = oc.createGain();
    o.frequency.setValueAtTime(110 * pitch, t); o.frequency.exponentialRampToValueAtTime(70 * pitch, t + 0.06);
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.5 * gain * body, t + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(og).connect(out); o.start(t); o.stop(t + 0.08);
    src.start(t);
  }
  function mallet(oc, out, t, f, gain = 0.5, dur = 0.6) {
    // nota de marimba: fundamental + parcial 4x que muere rápido
    for (const [m, a, tau] of [[1, 1, dur], [3.98, 0.35, dur / 6], [9.2, 0.08, dur / 14]]) {
      const o = oc.createOscillator(), g = oc.createGain();
      o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * gain, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + tau * 3); o.connect(g).connect(out); o.start(t); o.stop(t + tau * 3 + 0.02);
    }
  }
  async function renderSfx(fn, dur) {
    const oc = new OfflineAudioContext(1, Math.ceil(SR * dur), SR);
    const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000; lp.connect(oc.destination);
    fn(oc, lp);
    const buf = await oc.startRendering(), d = buf.getChannelData(0);
    let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    const k = peak ? 0.9 / peak : 1; for (let i = 0; i < d.length; i++) d[i] *= k;
    return buf;
  }
  function loadSfx() {
    if (sfxLoading) return sfxLoading;
    const v = (fn, dur, n = 1) => Promise.all(Array.from({ length: n }, (_, i) => renderSfx((oc, out) => fn(oc, out, i), dur)));
    const jit = i => 1 + (i - 1) * 0.035;
    sfxLoading = Promise.all([
      v((oc, o, i) => hit(oc, o, 0.001, { pitch: jit(i) }), 0.25, 3),
      v((oc, o, i) => { hit(oc, o, 0.001, { pitch: 1.7 * jit(i), gain: 0.55, bright: 1.6, body: 0.3 }); hit(oc, o, 0.032, { pitch: 0.95 * jit(i), gain: 1 }); }, 0.3, 3),
      v((oc, o) => { hit(oc, o, 0.001, { pitch: 1.05, gain: 0.8 }); hit(oc, o, 0.085, { pitch: 0.97, gain: 0.9 }); }, 0.35),
      v((oc, o) => { hit(oc, o, 0.001, { pitch: 1 }); mallet(oc, o, 0.03, 1318.5, 0.18, 0.25); mallet(oc, o, 0.03, 1975.5, 0.08, 0.2); }, 0.6),
      v((oc, o) => { [1046.5, 1318.5, 1568, 2093].forEach((f, i) => mallet(oc, o, i * 0.075, f, 0.42, 0.55)); }, 1.4),
      v((oc, o) => { [784, 1046.5, 1318.5].forEach((f, i) => mallet(oc, o, i * 0.07, f, 0.4, 0.45)); }, 1.1),
      v((oc, o) => { mallet(oc, o, 0, 392, 0.5, 0.45); mallet(oc, o, 0.12, 311.1, 0.5, 0.6); }, 1.2),
      v((oc, o) => { mallet(oc, o, 0, 659.3, 0.45, 0.4); mallet(oc, o, 0.1, 523.3, 0.4, 0.45); }, 1),
      v((oc, o) => { [523.3, 784].forEach((f, i) => mallet(oc, o, i * 0.09, f, 0.4, 0.5)); }, 1),
    ]).then(([move, capture, castle, check, brilliant, success, blunder, fail, done]) => { SFX = { move, capture, castle, check, brilliant, success, blunder, fail, done }; return SFX; }).catch(e => { console.warn('sin sonido', e); });
    return sfxLoading;
  }
  const VOL = { move: 0.75, capture: 0.85, castle: 0.75, check: 0.8, brilliant: 0.5, success: 0.45, blunder: 0.45, fail: 0.4, done: 0.4 };
  function sound(kind) {
    if (!S.volume) return;
    try {
      if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.connect(actx.destination); }
      if (actx.state === 'suspended') actx.resume();
      if (!SFX) { loadSfx().then(() => SFX && sound(kind)); return; }
      const set = SFX[kind]; if (!set) return;
      const src = actx.createBufferSource(), g = actx.createGain();
      src.buffer = set[Math.floor(Math.random() * set.length)];
      if (kind === 'move' || kind === 'capture') src.playbackRate.value = 0.98 + Math.random() * 0.04;
      g.gain.value = VOL[kind] * (S.volume / 100);
      src.connect(g).connect(master); src.start();
    } catch { /* sin audio */ }
  }
  if (window.OfflineAudioContext) setTimeout(loadSfx, 600);
  const moveSound = m => sound(m.san.includes('+') || m.san.includes('#') ? 'check' : m.captured ? 'capture' : (m.flags || '').match(/[kq]/) ? 'castle' : 'move');

  /* ================= utilidades ================= */
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2800); }
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  function evalText(ev) {
    if (!ev) return '';
    if (ev.type === 'mate') return ev.value === 0 ? '#' : (ev.value > 0 ? '+M' : '−M') + Math.abs(ev.value);
    const v = ev.value / 100;
    return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : 1);
  }
  const tauri = window.__TAURI__ && window.__TAURI__.core;
  /* ================= fotos de perfil (Chess.com) ================= */
  const AV = new Map(); // nombre -> Promise<url|null>
  function avatarOf(name) {
    const k = (name || '').toLowerCase(); if (S.src === 'lichess' || !k || k === 'anónimo' || k === '?') return Promise.resolve(null);
    if (AV.has(k)) return AV.get(k);
    const saved = store.get('av.' + k);
    let pr;
    if (saved?.u && Date.now() - saved.t < 864e5) pr = Promise.resolve(saved.u);
    else pr = publicData('chesscom', k).then(data => data.avatar || null).catch(() => { setTimeout(() => AV.delete(k), 10 * 60e3); return null; });
    AV.set(k, pr); return pr;
  }
  let avChain = Promise.resolve();
  function avQueue(fn) {
    const p = avChain.then(fn);
    avChain = p.catch(() => {}).then(() => new Promise(r => setTimeout(r, 400)));
    return p;
  }
  // Compartir la ficha con el avatar evita dos peticiones al abrir el perfil.
  const profileRequests = new Map();
  function publicData(src, user, stats = false) {
    const key = 'public.' + src + '.' + user + (stats ? '.stats' : '.info');
    const cached = store.get(key);
    if (cached && Date.now() < cached.until) {
      return cached.error ? Promise.reject(new Error(cached.error)) : Promise.resolve(cached.data);
    }
    if (profileRequests.has(key)) return profileRequests.get(key);
    const id = encodeURIComponent(user);
    const url = src === 'lichess' ? 'https://lichess.org/api/user/' + id
      : 'https://api.chess.com/pub/player/' + id + (stats ? '/stats' : '');
    const task = avQueue(async () => {
      try {
        const data = JSON.parse(await fetchText(url));
        if (stats || src === 'lichess' || user === (S.user || '').toLowerCase()) store.set(key, { data, until: Date.now() + 4 * 3600e3 });
        if (src === 'chesscom' && !stats) store.set('av.' + user, { u: data.avatar || null, t: Date.now() });
        return data;
      } catch (e) {
        store.set(key, { error: e.message, until: Date.now() + 600e3 });
        throw e;
      }
    }).finally(() => profileRequests.delete(key));
    profileRequests.set(key, task);
    return task;
  }
  function hydrateAvatars(root) {
    (root || document).querySelectorAll('[data-av]:not([data-av-done])').forEach(el => {
      const name = el.dataset.av;
      const valid = () => el.isConnected && el.dataset.av === name && S.src === 'chesscom';
      el.setAttribute('data-av-done', '');
      avatarOf(name).then(u => {
        if (!valid() || !u || !/^https:\/\//i.test(u)) return;
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
          if (!valid()) return;
          AV.delete(name.toLowerCase());
          store.set('av.' + name.toLowerCase(), null);
          store.set('public.chesscom.' + name.toLowerCase() + '.info', null);
        };
        img.onload = () => { if (valid()) { el.style.backgroundImage = 'url(' + JSON.stringify(u) + ')'; el.classList.add('has-av'); } };
        img.src = u;
        if(img.complete && img.naturalWidth)img.onload();
      });
    });
  }
  function setMeAv() { const el = $('meAv'); if (!el) return; el.removeAttribute('data-av-done'); el.classList.remove('has-av'); el.style.backgroundImage = ''; el.dataset.av = S.user || ''; el.textContent = (S.user || '?')[0].toUpperCase(); el.title = S.user ? 'Mi perfil · ' + S.user : 'Configurar mi perfil'; }
  setMeAv();
  hydrateAvatars();
  new MutationObserver(() => hydrateAvatars()).observe(document.body, { childList: true, subtree: true });
  const requests = new Map();
  function fetchText(url, accept) {
    const key = url + '|' + (accept || '');
    if (!requests.has(key)) requests.set(key, requestText(url, accept).finally(() => requests.delete(key)));
    return requests.get(key);
  }
  async function requestText(url, accept) {
    const service = url.includes('lichess.org') ? 'Lichess' : 'Chess.com';
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      let timer;
      try {
        const timeout = new Promise((_, reject) => {
          timer = setTimeout(() => { reject(new Error('timeout')); controller.abort(); }, 9000);
        });
        const task = tauri ? tauri.invoke('fetch_text', { url, accept: accept || null })
          : fetch(url, { signal: controller.signal, headers: accept ? { Accept: accept } : {} })
            .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.text(); });
        const text = await Promise.race([task, timeout]);
        if (/^\s*</.test(text)) throw new Error('403');
        return text;
      } catch (err) {
        const msg = String(err.message || err);
        if (/404/.test(msg)) throw new Error('Usuario no encontrado');
        if (/403/.test(msg)) throw new Error(service + ' bloqueó el acceso (403). Prueba más tarde');
        if (/429/.test(msg)) throw new Error(service + ' limitó las solicitudes. Espera unos minutos');
        if (attempt) throw new Error(/timeout|timed out|abort/i.test(msg)
          ? service + ' tardó demasiado en responder tras dos intentos'
          : 'No se pudo conectar con ' + service + '. Comprueba la conexión o el bloqueo del navegador (CORS)');
      } finally { clearTimeout(timer); }
      await new Promise(resolve => setTimeout(resolve, 650));
    }
  }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('Guardado en Descargas: ' + name);
  }
  const BOOK = {};
  for (const [k, v] of Object.entries(window.BOOK || {})) BOOK[k.split(' ').slice(0, 3).join(' ')] = v;
  const bookOf = fen => BOOK[fen.split(' ').slice(0, 3).join(' ')];
  const fmtClock = s => { if (s == null) return ''; s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + (s < 20 && !h ? sec.toFixed(1).padStart(4, '0') : String(Math.floor(sec)).padStart(2, '0')); };
  function timeClass(tc) {
    if (!tc || tc === '-') return null;
    if (tc.includes('/')) return 'Diaria';
    const [b, i] = tc.split('+').map(Number);
    const est = (b || 0) + 40 * (i || 0);
    return est < 180 ? 'Bala' : est < 480 ? 'Relámpago' : est < 1500 ? 'Rápida' : 'Clásica';
  }
  const kingSquare = (g, color) => { for (const row of g.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square; return null; };

  /* ================= vistas y modos ================= */
  const MODES = {};
  let current = null;
  const NAV_OF = { home: 'home', find: 'review', review: 'review', summary: 'review', play: 'play', train: 'train', challenge: 'train', openings: 'train', stats: 'stats' };
  let lastReview = 'summary';
  function setView(v, { search = true } = {}) {
    $('meAv').classList.toggle('on', v === 'profile');
    clearPreview();
    const next = MODES[v] || null;
    const prevView = app.dataset.view;
    window.ReviewTools?.hide();
    if (prevView === 'review' && v !== prevView) { stopPlay(); quick = retry = null; }
    if (current && current !== next && current.leave) current.leave();
    app.dataset.view = v;
    app.dataset.layout = ['home', 'find', 'stats', 'profile'].includes(v) ? v : 'board';
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.nav === NAV_OF[v]));
    const panes = { review: 'paneReview', summary: 'paneSummary', play: 'panePlay', openings: 'paneOpen', train: 'paneTrain', challenge: 'paneChallenge' };
    Object.entries(panes).forEach(([k, id]) => { $(id).hidden = k !== v; });
    $('controls').hidden = v === 'challenge' || v === 'summary' || (v === 'train' && !(next && next.wantsNav && next.wantsNav())) || (v === 'play' && !(next && next.wantsNav && next.wantsNav()));
    if (v === 'review' || v === 'summary') lastReview = v;
    current = next;
    RV.mode = next;
    showEval(true);
    if ((v === 'review' || v === 'summary') && !['review', 'summary'].includes(prevView)) restoreReview();
    if (next && next.enter) next.enter();
    if(v==='review'&&prevView==='summary'&&G.analysed)renderCoach();
    if (v === 'summary') { renderSummary(); if(G.analysed)go(cur().idx,false); }
    if (v === 'find') {
      if(!search||!['review','summary'].includes(prevView))archiveTab('online');
      renderHistory();
      if(listing.games.length)renderList($('gamesTitle').textContent);
      if (search && S.user && !listing.games.length && !listing.busy) {
        $('user').value = S.user;
        $('searchForm').requestSubmit();
      }
    }
    $('toolStrip').hidden = v!=='review'||!G.analysed;
    $('panelHead').hidden = !(v === 'review' || v === 'summary');
    document.querySelectorAll('#panelHead [data-pv]').forEach(b => {
      b.classList.toggle('on', b.dataset.pv === v);
      b.setAttribute('aria-pressed', String(b.dataset.pv === v));
    });
    const view = document.querySelector(`.view-${app.dataset.layout}`); if (view && prevView !== v && app.dataset.layout !== 'board') view.scrollTop = 0;
  }
  const refreshNav = () => { const n = current && current.wantsNav ? current.wantsNav() : true; if (['play', 'train'].includes(app.dataset.view)) $('controls').hidden = !n; };
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => {
    const n = b.dataset.nav;
    if (n === 'review') return setView('find');
    if (n === 'train' && app.dataset.view === 'train' && MODES.train.home) return MODES.train.home();
    setView(n);
  });
  $('meAv').onclick = () => setView('profile');
  $('openPgn').onclick = () => $('pgnFile').click();
  $('brand').onclick = () => setView('home');
  $('backList').onclick = () => { stopPlay(); setView('find'); };
  document.querySelectorAll('#panelHead [data-pv]').forEach(b => b.onclick = () => { if (b.dataset.pv === 'summary' && !G.analysed) return toast('El resumen aparece al terminar el análisis.'); setView(b.dataset.pv); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('livePop').hidden) { $('livePop').hidden = true; return; } if (e.key === 'Escape' && ['review', 'summary'].includes(app.dataset.view) && !document.querySelector('dialog[open]')) { stopPlay(); setView('find'); } });
  const showEval = on => $('evalbar').classList.toggle('off', !on);

  /* ================= tablero y jugadores ================= */
  const pool = new EnginePool();
  const board = new Board($('board'), { onMove: (f, t) => (current && current.onMove ? current.onMove(f, t) : userMove(f, t)) });
  function setFlip(v) { board.setFlipped(v); $('viewBoard').classList.toggle('flipped', v); }

  /** Barras de jugadores: info = { w: {name, elo, clock, tag}, b: {...} } */
  function setPlayers(fen, info) {
    const g = new Chess(fen);
    const count = { w: {}, b: {} };
    for (const row of g.board()) for (const p of row) if (p) count[p.color][p.type] = (count[p.color][p.type] || 0) + 1;
    const FULL = { p: 8, n: 2, b: 2, r: 2, q: 1 }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    const material = c => Object.entries(count[c]).reduce((s, [t, n]) => s + (VAL[t] || 0) * n, 0);
    const diff = material('w') - material('b');
    const capt = c => { const o = c === 'w' ? 'b' : 'w'; return ['q', 'r', 'b', 'n', 'p'].map(t => ('<i class="pc ' + o + t + '"></i>').repeat(Math.max(0, FULL[t] - (count[o][t] || 0)))).join(''); };
    const html = c => {
      const p = info[c] || {};
      const adv = c === 'w' ? diff : -diff;
      const turn = g.turn() === c;
      return `<span class="av ${c}" ${p.photo || ''}>${esc((p.name || (c === 'w' ? 'Blancas' : 'Negras'))[0].toUpperCase())}</span><span class="nm">${esc(p.name || (c === 'w' ? 'Blancas' : 'Negras'))}</span>${p.elo && p.elo !== '?' ? `<span class="el">${esc(p.elo)}</span>` : ''}${p.tag ? `<span class="tag">${esc(p.tag)}</span>` : ''}<span class="captured">${capt(c)}${adv > 0 ? `<em>+${adv}</em>` : ''}</span>${p.clock != null ? `<span class="clock ${turn ? 'on' : ''}">${fmtClock(p.clock)}</span>` : ''}`;
    };
    $('pTop').innerHTML = html(board.flipped ? 'w' : 'b');
    $('pBot').innerHTML = html(board.flipped ? 'b' : 'w');
  }
  function setEval(ev) {
    const fill = $('evalFill'), num = $('evalNum');
    if (!ev) { fill.style.height = '50%'; num.textContent = ''; return; }
    const w = C.winPct(ev, 'w');
    fill.style.height = Math.max(3, Math.min(97, w)) + '%';
    num.textContent = ev.type === 'mate' ? (ev.value === 0 ? (ev.mated === 'w' ? '0-1' : '1-0') : 'M' + Math.abs(ev.value)) : Math.abs(ev.value / 100).toFixed(1);
    const whiteAhead = ev.type === 'mate' ? (ev.value > 0 || (ev.value === 0 && ev.mated === 'b')) : ev.value >= 0;
    num.className = 'num ' + (whiteAhead ? 'wtop' : 'btop');
  }
  function checkSquare(g) { return g.inCheck() ? kingSquare(g, g.turn()) : null; }

  /* ================= estado de la partida ================= */
  const G = { headers: {}, moves: [], fens: [], results: [], plies: [], idx: 0, pgn: '', key: '', analysed: false, clocks: [], spent: [] };
  let V = null;      // variante explorada
  let quick = null;
  let retry = null;  // reintentar una jugada mala

  function parsePgn(pgn) {
    const g = new Chess();
    g.loadPgn(pgn.trim());
    const headers = g.getHeaders();
    const moves = g.history({ verbose: true });
    const start = headers.FEN || new Chess().fen();
    const r = new Chess(start);
    const fens = [r.fen()];
    for (const m of moves) { r.move(m.san); fens.push(r.fen()); }
    const com = new Map(g.getComments().map(c => [c.fen, c.comment]));
    const clocks = fens.slice(1).map(f => { const m = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(com.get(f) || ''); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null; });
    const tc = headers.TimeControl || '';
    const [base, inc] = tc.includes('/') || !tc ? [null, 0] : tc.split('+').map(Number);
    const spent = clocks.map((c, i) => {
      if (c == null) return null;
      const prev = i >= 2 ? clocks[i - 2] : (base || null);
      return prev == null ? null : Math.max(0, prev - c + (inc || 0));
    });
    const hasClock = clocks.some(c => c != null);
    return { headers, moves, fens, clocks: hasClock ? clocks : [], spent: hasClock ? spent : [], base: base || null };
  }

  let reviewId = 0;
  async function openGame(pgn, { reanalyse = false } = {}) {
    let parsed;
    try { parsed = parsePgn(pgn); } catch (e) { throw new Error('No pude leer el PGN.'); }
    if (!parsed.moves.length) throw new Error('La partida no tiene jugadas.');
    reviewId++; pool.cancel();ReviewTools.reset();
    stopPlay(); V = null; quick = retry = null;
    Object.assign(G, parsed, { depth:S.depth,pgn, key: hash(gameId(pgn) + '@' + S.depth), results: [], plies: [], idx: 0, analysed: false, closed: null });
    const me = (S.user || '').toLowerCase();
    setFlip(!!me && (G.headers.Black || '').toLowerCase() === me);
    setView('review');
    renderMoves();
    drawGraph();
    go(0, false);
    if (!reanalyse) {
      // Una partida ya revisada se abre tal como quedó, aunque hayan cambiado los ajustes o la versión.
      const seen = getHist().find(h => gameId(h.pgn) === gameId(pgn));
      G.closed = closedOf(pgn, G);
      for (const key of new Set([G.closed?.key, seen?.key, G.key])) {
        const cached = key && store.get('c.' + key);
        if (cached?.length !== G.fens.length || !cached.every((r, i) => r.fen === G.fens[i])) continue;
        G.key = key; G.results = cached;
        if (!G.closed) {
          const raw = classifyRaw(G);
          if (seen) raw.acc = { w: seen.accW ?? raw.acc.w, b: seen.accB ?? raw.acc.b };
          G.closed = closeResult(pgn, key, G, raw);
        }
        finishAnalysis(false);
        return;
      }
      if (G.closed) G.key = G.closed.key;
    }
    await analyse();
  }
  async function start(pgn, opts) {
    try { await openGame(pgn, opts); }
    catch (e) { setView('find'); archiveTab('import'); $('pgnErr').textContent = e.message; $('pgnBox').hidden = false; toast(e.message); }
  }

  async function analyse() {
    const id = reviewId;
    const ov = $('analysing'); ov.hidden = false;
    $('progText').textContent = 'Cargando Stockfish…'; setRing(0);
    let shown = 0, nextPaint = 0;
    const t0 = Date.now();
    try {
      await pool.analyseAll(G.fens, {
        depth: S.depth,
        onProgress: (done, total, i, res) => {
          if (id !== reviewId) return;
          G.results[i] = res;
          const now = performance.now();
          if (now < nextPaint && done < total) return;
          nextPaint = now + 100;
          setRing(done / total);
          const left = Math.round((Date.now() - t0) / done * (total - done) / 1000);
          $('progText').textContent = `Analizando ${done} de ${total} posiciones · ${pool.size} ${pool.size > 1 ? 'motores' : 'motor'}${done > 4 ? ` · quedan ~${left} s` : ''}`;
          while (G.results[shown + 1] && shown < G.fens.length - 1) shown++;
          if (shown !== G.idx && app.dataset.view === 'review') go(shown, false, true);
        },
      });
    } catch (e) {
      if (id !== reviewId) return;
      ov.hidden = true;
      if (e.message !== 'cancelado') toast('El motor falló: ' + e.message);
      return;
    }
    if (id !== reviewId) return;
    try {
      G.results = await secondPass(G, G.results, S.depth, 'review', (done, total) => {
        if (id !== reviewId) return;
        setRing(done / total);
        $('progText').textContent = `Comprobando las jugadas clave · ${done} de ${total}`;
      });
    } catch (e) { if (id === reviewId) ov.hidden = true; return; }
    if (id !== reviewId) return;
    if (G.closed?.evals?.length === G.results.length) G.results = G.results.map((r, i) => ({ ...r, eval: G.closed.evals[i] }));
    saveCache(G.key, G.results);
    // Si solo faltaba el análisis guardado, los valores ya cerrados se conservan.
    if (!G.closed) G.closed = closeResult(G.pgn, G.key, G, classifyRaw(G));
    const before = getHist().find(h => gameId(h.pgn) === gameId(G.pgn));
    if (before && before.key !== G.key) store.del('c.' + before.key);
    finishAnalysis(true);
  }
  function setRing(p) { $('ringVal').style.strokeDashoffset = 119.4 * (1 - p); $('progPct').textContent = Math.round(p * 100) + '%'; }
  $('cancelBtn').onclick = () => { pool.cancel(); $('analysing').hidden = true; toast('Análisis cancelado'); };

  function finishAnalysis(fresh) {
    $('analysing').hidden = true;
    G.analysed = true;
    classifyAll();
    renderMoves();
    drawGraph(true);
    if (app.dataset.view === 'review' || app.dataset.view === 'summary') go(fresh ? 0 : G.idx, false);
    saveHistory();
    if (fresh) { sound('done'); if (app.dataset.view === 'review') setView('summary'); }
    else if (app.dataset.view === 'review') setView('summary');
    ReviewTools.ready(G);
  }

  /* ================= clasificación ================= */
  const eloOf = (color, headers = G.headers) => {
    if (S.eloMode === 'manual') return S.elo;
    const v = +(color === 'w' ? headers.WhiteElo : headers.BlackElo);
    return v > 0 ? v : 1500;
  };
  const classifyRaw = game => C.classifyGame(game,S.profile,eloOf,bookOf);
  /* Resultado cerrado: etiquetas y precisión tal como se mostraron al terminar la revisión.
     Solo se sustituye al volver a analizar la partida. */
  const closedKey = pgn => 'r.' + hash(gameId(pgn));
  function closedOf(pgn, game) {
    const saved = store.get(closedKey(pgn));
    return saved?.plies?.length === game.moves.length ? saved : null;
  }
  function closeResult(pgn, key, game, raw) {
    const h = game.headers;
    const rate = c => C.estimateRating(raw.acc[c], +(c === 'w' ? h.BlackElo : h.WhiteElo) || 0, scoreOf(h.Result, c), raw.ratingAcc?.[c], +(c === 'w' ? h.WhiteElo : h.BlackElo) || 0);
    const saved = { ...raw, key, evals: game.results.map(r => r.eval), rating: { w: rate('w'), b: rate('b') } };
    if (!store.set(closedKey(pgn), saved)) { freeSpace(); if (!store.set(closedKey(pgn), saved)) toast('No hay espacio para conservar esta revisión.'); }
    return saved;
  }
  /** Segunda pasada, más profunda, sobre un máximo de cinco momentos críticos. */
  async function secondPass(game, results, depth, owner, onProgress) {
    if (!S.doubleCheck) return results;
    const deeper = depth + 3, { plies } = classifyRaw({ ...game, results });
    const critical = plies.map((p, i) => ({ i, p })).filter(({ p }) => p.complicated || ['great', 'brilliant', 'blunder', 'miss', 'mistake'].includes(p.cls))
      .sort((a, b) => Number(b.p.cls === 'brilliant') - Number(a.p.cls === 'brilliant') || b.p.loss - a.p.loss).slice(0, 5);
    const indexes = [...new Set(critical.flatMap(x => [x.i, x.i + 1]))];
    const out = results.slice();
    if (indexes.length) {
      try {
        const rows = await pool.analyseAll(indexes.map(i => game.fens[i]), { depth: deeper, owner, onProgress });
        rows.forEach((r, i) => { out[indexes[i]] = { ...r, verified: deeper }; });
      } catch (e) { if (e.message === 'cancelado') throw e; console.warn(e); return results; }
    }
    out[0] = { ...out[0], verifiedPass: deeper };
    return out;
  }
  function classifyGame(game) {
    const raw = game.closed || classifyRaw(game);
    const local = window.Calibration?.apply(game,raw) || raw;
    return { official: 0, ...(window.Official?.apply(game,local) || local) };
  }
  function classifyAll() { Object.assign(G, classifyGame(G)); }

  /* ================= navegación ================= */
  const cur = () => (V ? { fens: V.fens, moves: V.moves, results: V.results, plies: V.plies, idx: V.idx } : G);
  function restoreReview() {
    if (!G.fens.length) { board.setPosition(new Chess().fen(), { animate: false }); board.setOverlays({}); board.legal = null; setPlayers(new Chess().fen(), {}); setEval(null); return; }
    const me = (S.user || '').toLowerCase();
    setFlip(!!me && (G.headers.Black || '').toLowerCase() === me);
    go(cur().idx, false);
  }
  function go(idx, animate = true, quiet = false) {
    const L = cur();
    if (!L.fens.length) return;
    ReviewTools.hide();
    idx = Math.max(0, Math.min(L.fens.length - 1, idx));
    if (quick && !V && idx !== quick.i + 1 && !quick.preparing) quick = null;
    const step = idx - L.idx;
    if (V) V.idx = idx; else G.idx = idx;
    retry = null;
    const move = idx > 0 ? L.moves[idx - 1] : null;
    const back = step === -1 && L.moves[idx] ? { from: L.moves[idx].to, to: L.moves[idx].from, rook: rookOf(L.moves[idx], true) } : null;
    board.setPosition(L.fens[idx], { move: step === 1 && move ? { from: move.from, to: move.to, rook: rookOf(move) } : back, animate: animate && Math.abs(step) <= 1 && S.speed > 0 });
    const rawPly = idx > 0 ? L.plies[idx - 1] : null;
    const ply = rawPly ? {...rawPly,cls:gradeOf(rawPly)} : null;
    const prevRes = idx > 0 ? L.results[idx - 1] : null;
    const arrows = [];
    const g = new Chess(L.fens[idx]);
    board.setOverlays({ last: move, check: checkSquare(g), arrows, badge: move && (ply || V) ? { sq: move.to, cls: ply?.cls || "pending" } : null, sacrifice: ply && ply.cls === 'brilliant' ? ply.sacrifice || [] : [] });
    board.legal = sq => g.moves({ square: sq, verbose: true }).map(m => ({ sq: m.to, capture: !!m.captured }));
    if (animate && step === 1 && move && !quiet) {
      moveSound(move);
      if (ply && ply.cls === 'brilliant') setTimeout(() => sound('brilliant'), 160);
      if (ply && ply.cls === 'blunder') setTimeout(() => sound('blunder'), 160);
    }
    if(V && idx && !ply) {
      showEval(true);
      setEval(L.results[idx]?.eval || prevRes?.eval || G.results[V.base]?.eval);
      analyseBranch(V,idx);
    } else setEval(L.results[idx]?.eval || null);
    if (!$('analysing').hidden) return;
    renderCoach();
    highlightMove();
    drawCursor();
    renderPlayers();
  }
  function rookOf(m, back) {
    if (!m || !m.flags) return null;
    const r = m.color === 'w' ? '1' : '8';
    let path = null;
    if (m.flags.includes('k')) path = ['h' + r, 'f' + r];
    if (m.flags.includes('q')) path = ['a' + r, 'd' + r];
    return path && back ? [path[1], path[0]] : path;
  }
  function clockAt(color, idx) {
    if (!G.clocks.length) return null;
    for (let i = Math.min(idx, G.clocks.length) - 1; i >= 0; i--) if (G.moves[i].color === color && G.clocks[i] != null) return G.clocks[i];
    return G.base;
  }
  function renderPlayers() {
    const h = G.headers, idx = V ? V.base : G.idx;
    setPlayers(cur().fens[cur().idx] || new Chess().fen(), {
      w: { name: h.White, photo: photoAttr(h,h.White), elo: h.WhiteElo, clock: clockAt('w', idx) },
      b: { name: h.Black, photo: photoAttr(h,h.Black), elo: h.BlackElo, clock: clockAt('b', idx) },
    });
  }

  /* ================= lista de jugadas ================= */
  function renderMoves() {
    const el = $('moves');
    let h = '';
    if (!G.fens.length) { el.innerHTML = ''; return; }
    const startBlack = G.fens[0].split(' ')[1] === 'b';
    const startNo = +G.fens[0].split(' ')[5] || 1;
    if (startBlack) h += `<span class="no">${startNo}.</span><span></span>`;
    G.moves.forEach((m, i) => {
      const k = i + (startBlack ? 1 : 0);
      if (k % 2 === 0) h += `<span class="no">${startNo + Math.floor(k / 2)}.</span>`;
      const p = G.plies[i];
      const t = G.spent[i];
      h += `<button class="mv ${p ? 'c-' + gradeOf(p) : 'pending'}" data-i="${i + 1}" type="button" title="${p ? esc(label(gradeOf(p))) : ''}">${p ? icon(gradeOf(p)) : ''}<span class="san">${esc(es(m.san))}</span>${t != null ? `<span class="tm">${t < 10 ? t.toFixed(1) : Math.round(t)}s</span>` : ''}</button>`;
    });
    el.innerHTML = h;
    el.querySelectorAll('.mv').forEach(b => b.onclick = () => { V = null; go(+b.dataset.i, Math.abs(+b.dataset.i - G.idx) === 1); });
    highlightMove();
  }
  function highlightMove() {
    const idx = V ? V.base : G.idx;
    document.querySelectorAll('#moves .mv').forEach(b => b.classList.toggle('cur', +b.dataset.i === idx));
    const c = document.querySelector('#moves .mv.cur');
    if (c && app.dataset.view === 'review') c.scrollIntoView({ block: 'nearest', behavior: !S.speed || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    $('variationHint').textContent = V ? 'Variante' : retry ? 'Reintento' : '';
  }

  /* ================= entrenador ================= */
  function explain(i, L) {
    const m = L.moves[i], p = L.plies[i], prev = L.results[i], after = L.results[i + 1];
    if (!p || !prev || !after) return [];
    const out = [];
    if (p.cls === 'book') out.push((p.opening || 'Teoría de aperturas') + (p.eco ? ` (${p.eco})` : '') + '.');
    else if (p.cls === 'forced') out.push('Era la única jugada legal.');
    else out.push(...window.Tactics.explain(L.fens[i], m, L.fens[i + 1], { cls: p.cls, before: prev, after, lastMove: L.moves[i - 1], sacrifice: p.sacrifice }));
    if (BAD.includes(p.cls) && !quick) {
      const w = r => Math.round(C.winPct(r.eval, m.color));
      if (w(prev) > w(after)) out.push(`La probabilidad estimada de ganar con ${m.color === 'w' ? 'blancas' : 'negras'} baja del ${w(prev)} % al ${w(after)} %.`);
    }
    return out;
  }
  function clearPreview(){
    $('previewPieces')?.remove();
    $('board').classList.remove('preview-move');
    $('coachPreview')?.remove();
    document.getElementById('board')?.classList.remove('previewing');
  }
  function previewSquares(points){
    clearPreview();
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.id='coachPreview';svg.setAttribute('viewBox','0 0 100 100');
    const [a,b]=points, [x,y]=board.xy(a),[u,v]=board.xy(b||a);
    const dx=u-x,dy=v-y;
    const steps=dx===0||dy===0||Math.abs(dx)===Math.abs(dy)?Math.max(Math.abs(dx),Math.abs(dy)):1;
    for(let i=0;i<=steps;i++){
      const rect=document.createElementNS(svg.namespaceURI,'rect');
      const edge=i===0||i===steps;
      for(const [k,n] of Object.entries({x:(x+i*dx/(steps||1))*12.5+.3,y:(y+i*dy/(steps||1))*12.5+.3,width:11.9,height:11.9,rx:.65,fill:'#ffd65c','fill-opacity':edge?.32:.19,stroke:'#ffd65c','stroke-width':edge?.48:.14}))rect.setAttribute(k,n);
      svg.appendChild(rect);
    }
    if(steps)svg.innerHTML+=`<defs><marker id="refTip" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#ffba25"/></marker></defs><path d="${board.arrowPath(a,b,4.8)}" fill="none" stroke="#ffba25" stroke-width="1.6" opacity=".88" marker-end="url(#refTip)"/>`;
    board.el.appendChild(svg);board.el.classList.add('previewing');
  }
  // La vista previa usa una capa independiente. El tablero jugable conserva su FEN y sus marcas.
  function previewMove(move){
    if(!move||board.cancelDrag)return;
    previewSquares([move.from,move.to]);
    if(!S.arrow)$('coachPreview').querySelector('path[marker-end]')?.remove();
    const layer=document.createElement('div');
    layer.id='previewPieces';layer.className='pc-layer instant';layer.dataset.fen=move.before;
    for(const piece of new Chess(move.before).board().flat().filter(Boolean)){
      const el=document.createElement('i');
      el.className='pc '+piece.color+piece.type;el.dataset.square=piece.square;
      board.place(el,piece.square);layer.appendChild(el);
    }
    board.el.classList.add('preview-move');board.el.appendChild(layer);
  }
  function bindPreview(ref,move,points){
    const show=()=>move?previewMove(move):previewSquares(points);
    ref.onmouseenter=ref.onfocus=show;
    ref.onmouseleave=ref.onblur=clearPreview;
    ref.onclick=show;
    ref.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();clearPreview();ref.blur();}};
  }
  window.addEventListener('blur',clearPreview);
  board.el.addEventListener('pointerdown',clearPreview,true);
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.coach-ref,.coach-step'))clearPreview();},true);
  function alternative(el,L,idx){
    const m=L.moves[idx-1],p=L.plies[idx-1],prev=L.results[idx-1];
    if(!prev?.lines[0]||GOOD.includes(p.cls)||prev.lines[0].pv[0]===m.lan)return;
    const moves=Tactics.variation(m.before,prev).slice(0,3);
    if(!moves.length)return;
    const first=moves[0],section=document.createElement('section');
    section.className='better-plan';
    const label=(name,items)=>{
      const row=document.createElement('div');row.className='coach-steps';
      const title=document.createElement('strong');title.textContent=name;row.append(title);
      for(const move of items){
        const button=document.createElement('button');
        button.type='button';button.className='coach-step';button.textContent=es(move.san);
        button.title='Vista previa · '+move.from+' → '+move.to;
        bindPreview(button,move);row.append(button);
      }
      section.append(row);
    };
    label('Era mejor',[first]);
    const plan=Tactics.plan(moves),cut=plan.indexOf('. Si el rival');
    const sentence=(text,path)=>{
      const line=document.createElement('p');line.textContent=text;line.previewPath=path;
      line.onmouseenter=()=>previewMove(path[0]);line.onmouseleave=clearPreview;section.append(line);
    };
    sentence((cut<0?plan:plan.slice(0,cut+1)).replace(/^Era mejor /,'').replace(/^./,c=>c.toUpperCase()),[first]);
    if(cut>=0){
      label('Posible continuación',moves.slice(1));
      sentence(plan.slice(cut+2),moves.slice(1));
    }
    const actual=el.querySelector('.head');
    const heading=document.createElement('strong');heading.className='played-title';heading.textContent='Lo que jugaste';
    actual.before(heading);
    const [x,y]=board.xy(first.from),[u,v]=board.xy(first.to),[i,j]=board.xy(m.to);
    if(['b','r','q'].includes(first.piece)&&first.from!==m.from&&(i-x)*(v-y)===(j-y)*(u-x)&&
       (i-x)*(i-u)+(j-y)*(j-v)<0){
      const msg=document.createElement('p');
      msg.textContent='Al mover '+Tactics.art(m.piece)+' a '+m.to+', bloqueaste el paso de '+Tactics.art(first.piece)+' de '+first.from+' a '+first.to+'.';
      actual.after(msg);
    }
    el.querySelector('.actions').before(section);
  }
  function linkCoach(root,L,idx,extra=[]){
    const current=L.moves[idx-1];
    const replies=extra.length?extra:Tactics.variation(current.after,L.results[idx]);
    const pattern=/(?:línea de |de )([a-h][1-8]) a ([a-h][1-8])|\b(?:O-O(?:-O)?|[CATDR]?[a-h]?[1-8]?x?[a-h][1-8](?:=[CATD])?)[+#]?(?!\w)/g;
    for(const el of root.querySelectorAll('p,.cls')){
      if(el.querySelector('button,.coach-ref'))continue;
      const path=el.previewPath||(el.classList.contains('cls')?[current]:replies);
      let cursor=0;
      for(const node of [...el.childNodes]){
        if(node.nodeType!==3)continue;
        const frag=document.createDocumentFragment(),text=node.data;
        let end=0;
        for(const match of text.matchAll(pattern)){
          const token=match[0];
          const squareOnly=/^[a-h][1-8]$/.test(token)&&/(?:en|de|desde|contra|sobre|hacia) $/i.test(text.slice(0,match.index));
          const described=/(peón|caballo|alfil|torre|dama|rey)(?: de [a-h][1-8])? (?:a|en) $/.exec(text.slice(0,match.index));
          const directed=path.slice(cursor).find(m=>es(m.san)===token||m.to===token&&(el.previewPath||described&&Tactics.NAME[m.piece]===described[1]||/ a $/.test(text.slice(0,match.index))));
          if(directed)cursor=path.indexOf(directed)+1;
          const attack=token.match(/^[a-h][1-8]$/)&&el.textContent.includes('Amenazas mate')&&new Chess(current.after).attackers(token,current.color).includes(current.to);
          const points=attack?[current.to,token]:directed?[directed.from,directed.to]:match[1]?[match[1],match[2]]:squareOnly?[token]:[token.match(/[a-h][1-8]/)?.[0]];
          if(!points[0])continue;
          frag.append(text.slice(end,match.index));
          const ref=document.createElement('span');
          ref.tabIndex=0;ref.className='coach-ref';ref.textContent=token;
          bindPreview(ref,attack?null:directed,points);
          if(el.previewPath)ref.onmouseleave=()=>previewMove(el.previewPath[0]);
          frag.append(ref);end=match.index+token.length;
        }
        if(end){frag.append(text.slice(end));node.replaceWith(frag);}
      }
    }
  }
  const responseCache=new Map();
  function studyMove(L,idx){
    const p=L.plies[idx-1],m=L.moves[idx-1],before=L.results[idx-1],after=L.results[idx];
    const actions=$('coach').querySelector('.actions');
    const button=(id,text,run)=>{
      const b=document.createElement('button'); b.type='button';b.className='chip';b.id=id;b.textContent=text;
      b.onclick=run;actions.appendChild(b);return b;
    };
    button('rematch','Jugar desde antes de esta jugada',()=>RV.resume(m.before,m.color));
    if(!p.tactic&&!p.complicated&&!['brilliant','great','miss','complicated'].includes(p.cls))return;
    const data=Tactics.insight(m,p,before,after);
    const box=document.createElement('div');box.className='idea-box';box.hidden=!data.notes.length;
    for(const text of data.notes){const row=document.createElement('p');row.textContent=text;box.appendChild(row);}
    const detail=document.createElement('p');detail.setAttribute('aria-live','polite');box.appendChild(detail);
    const firstText=[...actions.parentElement.querySelectorAll('p:not(.line)')].pop();
    if(data.offer&&firstText)firstText.after(box);
    else (actions.parentElement.querySelector('p.line')||actions).before(box);
    const base=V?V.base:idx;
    // Cada grupo de respuestas (una pieza entregada) recibe su propia frase.
    function branch(id,title,groups){
      groups=groups.filter(x=>x.length);
      if(!groups.length)return;
      const btn=button(id,title,async()=>{
        box.hidden=false;
        const replay=$('runIdea');if(replay)replay.hidden=true;
        let engine,first;
        const buttons=actions.querySelectorAll('[data-branch]');
        buttons.forEach(b=>b.disabled=true);
        try{
          box.querySelectorAll('.more-detail').forEach(x=>x.remove());
          for(const group of groups){
            const choices=group.map(r=>r.lan),cacheKey=m.after+'|'+choices.join(',');
            let line=responseCache.get(cacheKey)||after.lines.find(l=>choices.includes(l.pv[0]));
            if(!line){
              if(!first)detail.textContent='Calculando la respuesta…';
              await new Promise(r=>setTimeout(r,180));
              if(!btn.isConnected||app.dataset.view!=='review')return;
              if(!engine){engine=new Engine();await engine.init(1);}
              if(!btn.isConnected)return;
              [line]=await engine.analyse(m.after,{movetime:700,searchmoves:choices});
            }
            if(!btn.isConnected||app.dataset.view!=='review')return;
            if(!line||!choices.includes(line.pv[0]))throw Error();
            const info=Tactics.trace(m.after,line.pv,m.color);
            if(responseCache.size>=80)responseCache.clear();
            responseCache.set(cacheKey,line);
            let row=detail;
            if(first){row=document.createElement('p');row.className='more-detail';box.appendChild(row);}
            else first=line;
            row.textContent=Tactics.narration(info,id,line.eval)+(S.continuation?' '+info.text:'');
            linkCoach(box,L,idx,info.moves);
          }
          const line=first;
          buttons.forEach(b=>b.hidden=b===btn&&data.offer);
          if(!$('runIdea'))button('runIdea','Reproducir línea',()=>{});
          $('runIdea').hidden=false;
          $('runIdea').onclick=()=>showLine(m.after,line.pv,base,after);
        }catch{if(btn.isConnected&&!first)detail.textContent='No se pudo calcular la respuesta. Vuelve a intentarlo.';}
        finally{engine?.terminate();buttons.forEach(b=>b.disabled=false);}
      });
      btn.dataset.branch=id;
    }
    if(data.offer){
      branch('takeIdea','¿Y si acepta?',data.takes);
      branch('avoidIdea','¿Y si no acepta?',[data.decline]);
      if(app.dataset.view==='review')$('takeIdea').click();
    }else if(!data.missed)branch('bestDefense','Mejor respuesta',[data.decline]);
  }
  function renderCoach() {
    clearPreview();
    const L = cur(), el = $('coach');
    el.scrollTop = 0;
    const idx = L.idx;
    if (!G.analysed && !V) { el.innerHTML = `<div class="head"><b>${idx ? 'Analizando…' : 'Posición inicial'}</b></div><p>La clasificación aparece cuando termina el análisis.</p>`; return; }
    if (idx === 0) {
      el.innerHTML = `<div class="head"><b>${esc(G.opening || 'Posición inicial')}</b><span class="ev">${evalText(L.results[0]?.eval)}</span></div><p>Usa → o haz clic en una jugada. Mueve piezas para explorar variantes.</p>`;
      return;
    }
    const m = L.moves[idx - 1], p = L.plies[idx - 1], res = L.results[idx];
    if (!p) { el.innerHTML = `<div class="head"><b>${esc(es(m.san))}</b><span class="ev">${evalText(res?.eval)}</span></div><p>${V && V.engine ? 'Línea sugerida por el motor.' : 'Calculando…'}</p><div class="actions">${V ? backBtn() : ''}</div>`; bindCoach(); return; }
    const lines = explain(idx - 1, L);
    const prev = L.results[idx - 1];
    const t = !V ? G.spent[idx - 1] : null;
    const canRetry = !V && BAD.includes(p.cls) && prev && prev.lines[0];
    const canFollow = res && res.lines && res.lines[0] && BAD.includes(p.cls);
    const grade=gradeOf(p);
    el.innerHTML = `<div class="head c-${grade}">${icon(grade)}<b class="cls">${esc(headline(es(m.san),grade))}</b><span class="ev">${evalText(res?.eval)}</span></div>
      ${p.official ? '<p class="hint">Etiqueta de Chess.com importada</p>' : ''}
      ${p.tactic||p.complicated ? `<p>${esc(p.tactic||p.complicated)}</p>` : ''}
      ${lines.map(x => `<p>${esc(x)}</p>`).join('')}
      ${t != null ? `<p class="line">${t < 10 ? t.toFixed(1) : Math.round(t)} s en esta jugada</p>` : ''}
      <div class="actions">${canRetry ? `<button class="chip accent" id="retryBtn" type="button">${ICON('refresh')}Reintentar</button>` : ''}${prev && prev.lines[0] && !['best', 'book', 'forced'].includes(p.cls) ? '<button class="chip" id="showBest" type="button">Ver la mejor línea</button>' : ''}${canFollow ? '<button class="chip" id="showFollow" type="button">Ver continuación</button>' : ''}${V ? backBtn() : ''}</div>`;
    alternative(el,L,idx);
    studyMove(L,idx);
    bindCoach();
    linkCoach(el,L,idx);
  }
  const backBtn = () => `<button class="chip" id="backMain" type="button">${ICON('back')}Volver a la partida</button>`;
  function quickStep(steps, index) {
    const i = steps[index].i;
    $('coach').scrollTop = 0;
    quick = { steps, index, i };
    V = null;
    go(i + 1, false);
  }
  function bindCoach() {
    if (quick && !V && (retry || G.idx === quick.i + 1)) {
      const {steps, index, i} = quick;
      const {from, to} = steps[index], last = index + 1 === steps.length;
      const el = $('coach');
      const side = G.moves[i].color === 'w' ? 'Blancas' : 'Negras';
      el.insertAdjacentHTML('afterbegin', `<div class="quick-meta">Momento ${index + 1} de ${steps.length} · ${side} · ${Math.round(from)} % → ${Math.round(to)} %</div>`);
      if (!retry && !BAD.includes(G.plies[i].cls)) {
        const line = G.results[i+1].lines[0]?.san?.slice(0,3).map(es).join(' ');
        el.querySelector('.actions').insertAdjacentHTML('beforebegin', `<p>${side} ${to >= from ? 'mejoran' : 'reducen'} sus opciones de victoria.${line ? ' La mejor continuación es ' + esc(line) + '.' : ''}</p>`);
      }
      el.querySelector('#nextKey')?.remove();
      if (!retry) {
        el.querySelector('#showBest')?.remove();
        el.querySelector('#showFollow')?.remove();
      }
      el.querySelector('.actions').insertAdjacentHTML('afterbegin', `<button type="button" id="quickNext" class="chip accent">${last ? 'Terminar revisión' : 'Siguiente momento ›'}</button>`);
      $('quickNext').onclick = () => {
        if (last) {
          V = null;
          go(i + 1, false);
          setView('summary');
          const personal = [G.headers.White, G.headers.Black].some(name =>
            name && name.toLowerCase() === S.user?.toLowerCase());
          $('quickReview').insertAdjacentHTML('beforebegin', `<button class="btn primary" id="practiceNext" type="button">${personal ? 'Qué practicar en Progreso' : 'Entrenar táctica'} ${ICON('arrowRight')}</button>`);
          $('quickReview').classList.remove('primary');
          $('practiceNext').onclick = () => {
            if (personal) setView('stats');
            else { setView('train'); RV.modes.train.openSub('level'); }
          };
        }
        else quickStep(steps, index + 1);
      };
    }
    const b = $('showBest'); if (b) b.onclick = () => { const L = cur(); showLine(L.fens[L.idx - 1], L.results[L.idx - 1].lines[0].pv, V ? V.base : L.idx - 1, L.results[L.idx - 1]); };
    const f = $('showFollow'); if (f) f.onclick = () => { const L = cur(); showLine(L.fens[L.idx], L.results[L.idx].lines[0].pv, V ? V.base : L.idx, L.results[L.idx]); };
    const k = $('backMain'); if (k) k.onclick = () => { const i = quick ? quick.i + 1 : V ? V.base : retry ? retry.i + 1 : G.idx; V = null; retry = null; go(i, false); };
    const r = $('retryBtn'); if (r) r.onclick = startRetry;
  }
  function showLine(fen, pv, base, res) {
    const g = new Chess(fen);
    const fens = [g.fen()], moves = [];
    for (const u of pv.slice(0, 10)) {
      try { moves.push(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); fens.push(g.fen()); } catch { break; }
    }
    // Conserva el camino hasta el punto de ramificación al seguir una sugerencia.
    const prefix=V && V.fens[V.idx]===fen ? V.idx : V && V.fens[V.idx-1]===fen ? V.idx-1 : 0;
    V = {base, fens:prefix?V.fens.slice(0,prefix).concat(fens):fens,
      moves:prefix?V.moves.slice(0,prefix).concat(moves):moves,
      results:prefix?V.results.slice(0,prefix).concat([res]):[res],
      plies:prefix?V.plies.slice(0,prefix):[], idx:prefix,engine:true};
    go(prefix, false);
    const me = V;
    const step = i => { if (V !== me || i > me.moves.length) return; setTimeout(() => { if (V !== me || !me.engine || app.dataset.view!=='review' || V.idx!==i-1) return; go(i, true); step(i + 1); }, 700); };
    step(prefix+1);
  }

  /* ---------- reintentar una jugada mala ---------- */
  function startRetry() {
    const i = (retry ? retry.i : G.idx - 1), tries = retry?.tries || 0;
    V = null;
    if (quick) quick.preparing = true;
    go(i, false);
    if (quick) quick.preparing = false;
    retry = { i, tries };
    const m = G.moves[i];
    board.setOverlays({ last: G.moves[i - 1] || null, check: checkSquare(new Chess(G.fens[i])) });
    $('coach').innerHTML = `<div class="head">${icon(G.plies[i].cls)}<b>Encuentra una jugada mejor para ${m.color === 'w' ? 'blancas' : 'negras'}</b></div><p>En la partida se jugó ${esc(habla(m.san))} (${esc(label(G.plies[i].cls).toLowerCase())}). Mueve una pieza.</p><div class="actions"><button class="chip" id="retryHint" type="button">Pista</button><button class="chip" id="backMain" type="button">${ICON('back')}Volver a la partida</button></div>`;
    bindCoach();
    $('retryHint').onclick = () => { const u = G.results[i].lines[0].pv[0]; board.setOverlays({ last: G.moves[i - 1] || null, sacrifice: [u.slice(0, 2)] }); };
    highlightMove();
  }
  async function retryMove(from, to) {
    const attempt = retry, i = attempt.i;
    const g = new Chess(G.fens[i]);
    let mv; try { mv = g.move({ from, to, promotion: window.PROMO || 'q' }); } catch { return; }
    board.setPosition(g.fen(), { move: { from, to, rook: rookOf(mv) } });
    moveSound(mv);
    board.legal = null;
    $('coach').innerHTML = `<div class="head"><b>Comprobando ${esc(habla(mv.san))}…</b></div>`;
    const prev = G.results[i];
    const isTop = prev.lines[0] && prev.lines[0].pv[0] === from + to + (mv.promotion || '');
    const uci = from + to + (mv.promotion || '');
    const alt = prev.lines.find((l, k) => k > 0 && l.pv[0] === uci);
    // Si la jugada es la segunda línea del análisis, se usa esa evaluación (misma profundidad, sin ruido)
    let res = null;
    if (!isTop) {
      if (mv.lan === G.moves[i].lan) res = G.results[i+1];
      else if (alt) res = { fen: g.fen(), eval: alt.eval, lines: [{ eval: alt.eval, pv: alt.pv.slice(1), depth: alt.depth }] };
      else {
        try { res = await pool.live(g.fen(), Math.max(14, S.depth)); }
        catch {
          if (retry === attempt) { startRetry(); toast('No se pudo comprobar la jugada. Inténtalo de nuevo.'); }
          return;
        }
      }
    }
    if (retry !== attempt) return;
    const cls = res ? C.classifyMove(prev, res, mv, { profile: S.profile, elo: eloOf(mv.color), inBook: false }).cls : 'best';
    board.setOverlays({ last: mv, badge: { sq: mv.to, cls }, check: checkSquare(g) });
    retry.tries++;
    if (['best', 'great', 'brilliant', 'excellent', 'forced'].includes(cls)) {
      sound('success');
      $('coach').innerHTML = `<div class="head c-${cls}">${icon(cls)}<b class="cls">¡Bien! ${esc(headline(cap1(habla(mv.san)), cls))}</b></div><p>${retry.tries === 1 ? 'A la primera.' : 'Lo encontraste.'}</p><div class="actions"><button class="chip" id="backMain" type="button">${ICON('back')}Volver a la partida</button><button class="chip accent" id="nextKey" type="button">Siguiente error ›</button></div>`;
    } else {
      sound('fail');
      const seq = Tactics.variation(g.fen(), res);
      const reply = seq[0];
      const reason = Tactics.consequence(mv, g.fen(), res, prev).join(' ');
      if (reply) board.setOverlays({ last: mv, badge: { sq: mv.to, cls }, check: checkSquare(g),
        arrows: [{ from: reply.from, to: reply.to, kind: 'best' }] });
      $('coach').innerHTML = `<div class="head c-${cls}">${icon(cls)}<b class="cls">${esc(headline(cap1(habla(mv.san)), cls))}</b></div><p>${esc(reason)}</p>${reply ? `<p class="line">Línea del rival · ${esc(seq.map(x => es(x.san)).join(' '))}</p>` : ''}<div class="actions"><button class="chip accent" id="again" type="button">${ICON('refresh')}Otra vez</button><button class="chip" id="solution" type="button">Ver solución</button><button class="chip" id="backMain" type="button">${ICON('back')}Volver</button></div>`;
      $('again').onclick = startRetry;
      $('solution').onclick = () => { $('coach').querySelector('.line')?.remove(); const u = prev.lines[0].pv[0]; board.setPosition(G.fens[i]); board.setOverlays({ arrows: [{ from: u.slice(0, 2), to: u.slice(2, 4), kind: 'best' }] }); $('coach').querySelector('p').textContent = `La mejor era ${habla(prev.lines[0].san[0])}.`; };
    }
    bindCoach();
    const nk = $('nextKey'); if (nk) nk.onclick = () => { retry = null; G.idx = i + 1; keyMoment(1, true); };
  }

  /* ================= explorar moviendo piezas ================= */
  async function userMove(from, to) {
    if(!G.analysed)return;
    if(app.dataset.view==='summary')setView('review');
    stopPlay();
    if (retry) return retryMove(from, to);
    const L = cur();
    if (!L.fens.length) return;
    const g = new Chess(L.fens[L.idx]);
    let mv;
    try { mv = g.move({ from, to, promotion: window.PROMO || 'q' }); } catch { return; }
    if (!V && G.moves[G.idx]?.lan===mv.lan) { go(G.idx + 1, true); return; }
    if (!V) {
      const base = V ? V.base : G.idx;
      const src = V ? V : G;
      V = { base, fens: [src.fens[src.idx]], moves: [], results: [src.results[src.idx]], plies: [], idx: 0 };
    } else {
      V.engine=false;V.fens = V.fens.slice(0, V.idx + 1); V.moves = V.moves.slice(0, V.idx); V.results = V.results.slice(0, V.idx + 1); V.plies = V.plies.slice(0, V.idx);
    }
    V.fens.push(g.fen()); V.moves.push(mv);ReviewTools.remember(V);
    go(V.fens.length - 1, true);
  }

  // Cada resultado pertenece a una posición, incluso al cambiar de rama.
  const pendingPositions = new Map();
  function analyseBranch(line,idx) {
    const m=line.moves[idx-1];
    const valid=()=>V===line && line.moves[idx-1]===m;
    const visible=()=>valid() && line.idx===idx && app.dataset.view==='review' && !retry;
    function position(i){
      if(line.results[i])return Promise.resolve(line.results[i]);
      const fen=line.fens[i];
      if(!pendingPositions.has(fen)){
        const task=pool.live(fen,11,info=>{
          if(app.dataset.view==='review' && V?.fens[V.idx]===fen && !retry && info?.eval)setEval(info.eval);
        }).finally(()=>pendingPositions.delete(fen));
        pendingPositions.set(fen,task);
      }
      return pendingPositions.get(fen);
    }
    Promise.all([position(idx),position(idx-1)]).then(([after,before])=>{
      if(!valid())return;
      line.results[idx]=after;
      line.results[idx-1]=before;
      line.plies[idx-1]=C.classifyMove(before,after,m,{profile:S.profile,elo:eloOf(m.color),
        inBook:false,prevCls:line.plies[idx-2]?.cls,lastMove:line.moves[idx-2]});
      if(visible()){
        const ply=line.plies[idx-1];
        setEval(after.eval);
        const arrows=[],u=before.lines[0]?.pv[0];

        board.setOverlays({last:m,check:checkSquare(new Chess(after.fen)),arrows,
          badge:{sq:m.to,cls:ply.cls},sacrifice:ply.cls==='brilliant'?ply.sacrifice||[]:[]});
        renderCoach();
      }
    }).catch(e=>{
      console.warn(e);
      if(visible() && $('coach').querySelector('p'))$('coach').querySelector('p').textContent='No se pudo evaluar. Vuelve a esta jugada para reintentar.';
    });
  }

  /* ================= gráfica ================= */
  function graphSvg(svg, game, reveal) {
    const n = game.fens.length - 1;
    const W = Math.max(1, n), H = 100;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const wrap = svg.parentElement;
    wrap.querySelectorAll('.gdot').forEach(e => e.remove());
    if (!game.results.length || game.results.length < game.fens.length || game.results.some(r => !r)) { svg.innerHTML = `<rect class="bg" width="${W}" height="${H}"/><line class="mid" x1="0" x2="${W}" y1="50" y2="50"/>`; return; }
    const ys = game.results.map(r => H * (1 - C.winPct(r.eval, 'w') / 100));
    const d = `M0,${H} ` + ys.map((y, i) => `L${i},${y.toFixed(2)}`).join(' ') + ` L${W},${H} Z`;
    svg.innerHTML = `<rect class="bg" width="${W}" height="${H}"/><g class="${reveal ? 'reveal' : ''}"><path class="area" d="${d}"/></g><line class="mid" x1="0" x2="${W}" y1="50" y2="50"/><line class="cur" x1="-5" x2="-5" y1="0" y2="${H}"/>`;
    wrap.style.position = 'relative';
    (game.plies || []).forEach((p, i) => {
      if (!['blunder', 'mistake', 'miss', 'brilliant', 'great'].includes(p.cls)) return;
      const dd = document.createElement('i');
      dd.className = 'gdot c-' + p.cls;
      dd.style.left = `calc(${(i + 1) / W * 100}% - 4px)`;
      dd.style.top = `calc(${ys[i + 1] / H * 100}% - 4px)`;
      dd.style.animationDelay = reveal ? (0.6 + i / n * 0.8) + 's' : '0s';
      wrap.appendChild(dd);
    });
  }
  function drawGraph(reveal) { graphSvg($('graph'), G, reveal); drawCursor(); }
  function drawCursor() {
    const c = $('graph').querySelector('.cur'); if (!c) return;
    const x = V ? V.base : G.idx;
    c.setAttribute('x1', x); c.setAttribute('x2', x);
  }
  $('graph').addEventListener('click', e => {
    if (!G.fens.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    V = null;
    go(Math.round((e.clientX - r.left) / r.width * (G.fens.length - 1)), false);
  });

  /* ================= momentos clave ================= */
  const KEY = ['brilliant', 'great', 'blunder', 'mistake', 'miss'];
  function keyMoment(dir, badOnly) {
    V = null;
    const set = badOnly ? ['blunder', 'mistake', 'miss'] : KEY;
    for (let i = G.idx + dir; i >= 1 && i <= G.moves.length; i += dir) if (G.plies[i - 1] && set.includes(G.plies[i - 1].cls)) { go(i, false); return; }
    toast('No hay más momentos clave');
  }
  $('kmPrev').onclick = () => keyMoment(-1);
  $('kmNext').onclick = () => keyMoment(1);

  /* ================= controles ================= */
  let playT = null;
  function stopPlay() { clearInterval(playT); playT = null; $('navPlay').innerHTML = ICON('playFill'); }
  function togglePlay() {
    if (playT) return stopPlay();
    $('navPlay').innerHTML = ICON('pause');
    playT = setInterval(() => { const L = cur(); if (L.idx >= L.fens.length - 1) return stopPlay(); go(L.idx + 1); }, 1000);
  }
  const nav = (key, fn) => () => { if (current && current.nav) return current.nav(key); fn(); };
  $('navFirst').onclick = nav('first', () => { stopPlay(); go(0, false); });
  $('navPrev').onclick = nav('prev', () => { stopPlay(); if (retry) { const i = retry.i; retry = null; go(i + 1, false); return; } if (V && V.idx === 0) { const b = V.base; V = null; go(b, false); } else go(cur().idx - 1); });
  $('navNext').onclick = nav('next', () => { stopPlay(); go(cur().idx + 1); });
  $('navLast').onclick = nav('last', () => { stopPlay(); go(cur().fens.length - 1, false); });
  $('navPlay').onclick = nav('play', togglePlay);
  $('navFlip').onclick = () => { clearPreview();setFlip(!board.flipped); if (current && current.flip) current.flip(); else renderPlayers(); };
  document.addEventListener('keydown', e => {
    if (app.dataset.layout !== 'board' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.querySelector('dialog[open]')) return;
    if (current === MODES.challenge && current) return;
    if (e.key === ' ' && e.target.closest('button')) return;
    const k = { ArrowLeft: 'navPrev', ArrowRight: 'navNext', Home: 'navFirst', End: 'navLast', f: 'navFlip', ' ': 'navPlay' }[e.key];
    if (k) { e.preventDefault(); $(k).click(); }
    if (!current && e.key === 'ArrowUp') { e.preventDefault(); keyMoment(-1); }
    if (!current && e.key === 'ArrowDown') { e.preventDefault(); keyMoment(1); }
  });

  // Rueda del ratón sobre el tablero: jugada siguiente / anterior
  let wheelT = 0;
  $('board').addEventListener('wheel', e => {
    const c = $('controls');
    if (app.dataset.layout !== 'board' || c.hidden || !(c.offsetParent || app.dataset.view === 'summary')) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wheelT < 70 || Math.abs(e.deltaY) < 2) return;
    wheelT = now;
    $(e.deltaY > 0 ? 'navNext' : 'navPrev').click();
  }, { passive: false });
  // Pegar (Ctrl+V) un PGN en cualquier pantalla lo analiza directamente
  document.addEventListener('paste', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.querySelector('dialog[open]')) return;
    const t = (e.clipboardData && e.clipboardData.getData('text') || '').trim();
    if (!/^\[\w+ "|(^|\s)1\.\s*[a-hNBRQKO]/.test(t)) { if (t) toast('Eso no parece un PGN.'); return; }
    e.preventDefault();
    toast('Partida pegada. Analizando…');
    start(t);
  });

  /* ================= resumen ================= */
  const ORDER = ['brilliant', 'great', 'complicated', 'book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'];
  const scoreOf = (r, c) => r === '1/2-1/2' ? 0.5 : r === '1-0' ? (c === 'w' ? 1 : 0) : r === '0-1' ? (c === 'b' ? 1 : 0) : 0.5;
  function phaseOf(fen, i, cls) {
    if (cls === 'book' || i < 16) return 'Apertura';
    const g = new Chess(fen);
    let mat = 0; for (const row of g.board()) for (const x of row) if (x && x.type !== 'p' && x.type !== 'k') mat += { n: 3, b: 3, r: 5, q: 9 }[x.type];
    return mat <= 26 ? 'Final' : 'Medio juego';
  }
  const moveAcc = (wb, wa) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, wb - wa)) - 3.1669));
  function renderSummary() {
    const el = $('paneSummary');
    if (!G.analysed) { el.innerHTML = '<p class="hint">El resumen aparece al terminar el análisis.</p>'; return; }
    const steps = G.moves.map((m,i) => {
      const from = C.winPct(G.results[i].eval, m.color), to = C.winPct(G.results[i+1].eval, m.color);
      return { i, from, to, delta: Math.abs(from - to) };
    }).sort((a,b) => b.delta - a.delta).slice(0,3).sort((a,b) => a.i - b.i);
    const h = G.headers;
    const rate = c => G.closed?.acc[c] === G.acc[c] && G.closed.rating ? G.closed.rating[c] : C.estimateRating(G.acc[c], +(c === 'w' ? h.BlackElo : h.WhiteElo) || 0, scoreOf(h.Result, c), G.ratingAcc?.[c],
      S.profile==='chesscom' ? +(c==='w'?h.WhiteElo:h.BlackElo)||0 : 0);
    const counts = { w: {}, b: {} };
    G.plies.forEach((p, i) => { const c = G.moves[i].color; const k = summaryGrade(p); counts[c][k] = (counts[c][k] || 0) + 1; });
    const prof = C.PROFILES[S.profile];
    const sides = ['w', 'b'];
    const keys = ORDER.filter(k => prof.labels[k] && (k !== 'miss' || prof.miss));
    const cells = fn => sides.map(c => '<td>' + fn(c) + '</td>').join('');
    const rows = keys.map(k => `<tr><th scope="row">${icon(k)}${esc(label(k))}${k==='complicated'?' · extra':''}</th>${cells(c => {
      const n = counts[c][k];
      return n ? '<button type="button" data-kind="' + k + '" data-color="' + c + '" aria-label="Ver la primera jugada de '+(c==='w'?'blancas':'negras')+' de tipo '+esc(label(k))+' ('+n+')" title="Ver la primera jugada" >' + n + '</button>' : '<span>0</span>';
    })}</tr>`).join('');
    const published=publishedAccuracy(G.pgn);
    const players = sides.map(c => {
      const name = (c === 'w' ? h.White : h.Black) || '?';
      const accuracy = G.acc[c];
      return `<div class="summary-player"><span class="gav" ${photoAttr(h,name)}>${esc(name[0].toUpperCase())}</span>
        <b title="${esc(name)}">${esc(name)}</b><small>${c === 'w' ? 'Blancas' : 'Negras'} · ${published?'Alfil':'Precisión'}</small>
        <strong>${accuracy == null ? '—' : '<span data-count="' + accuracy.toFixed(1) + '">' + fmtAcc(accuracy) + '</span>%'}</strong>${published?`<small>Chess.com · ${published[c].toFixed(1)}%</small>`:''}</div>`;
    }).join('');
    const ph = {};
    G.plies.forEach((p, i) => {
      const k = phaseOf(G.fens[i], i, p.cls), c = G.moves[i].color;
      ((ph[k] = ph[k] || { w: [], b: [] })[c]).push(moveAcc(C.winPct(G.results[i].eval, c), C.winPct(G.results[i + 1].eval, c)));
    });
    const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
    const phCell = v => v == null ? '<span class="pv">—</span>' :
      `<span class="pv"><span class="phase-track"><i style="width:${Math.max(0,Math.min(100,v))}%"></i></span>${v.toFixed(0)}%</span>`;
    const phases = ['Apertura', 'Medio juego', 'Final'].filter(k => ph[k]).map(k => `<span>${k}</span>${phCell(avg(ph[k].w))}${phCell(avg(ph[k].b))}`).join('');
    const me = (S.user || '').toLowerCase();
    const myC = (h.White || '').toLowerCase() === me ? 'w' : (h.Black || '').toLowerCase() === me ? 'b' : null;
    const a = myC ? G.acc[myC] : null;
    const nBad = G.plies.filter((p, i) => BAD.includes(p.cls) && (!myC || G.moves[i].color === myC)).length;
    const nGood = G.plies.filter((p, i) => ['brilliant', 'great'].includes(p.cls) && (!myC || G.moves[i].color === myC)).length;
    const title = a == null ? 'Partida analizada' : a >= 90 ? '¡Partidón!' : a >= 80 ? 'Muy buena partida' : a >= 65 ? 'Buena partida, con fallos' : 'Partida difícil';
    const detail = (nGood ? `${nGood === 1 ? 'Una jugada' : nGood + ' jugadas'} brillante${nGood === 1 ? '' : 's'} o genial${nGood === 1 ? '' : 'es'}. ` : '') + (nBad ? `Hay ${nBad} ${nBad === 1 ? 'momento' : 'momentos'} que conviene repasar${myC ? '' : ' entre los dos'}.` : 'Sin errores que repasar.');
    el.innerHTML = `
      <section class="recap recap-hero">
        <header class="summary-title"><div class="recap-heading"><small class="eyebrow">Informe de partida</small>
        ${['1-0','0-1','1/2-1/2'].includes(h.Result)?`<b class="match-result">${h.Result==='1/2-1/2'?'½ – ½':h.Result.replace('-',' – ')}</b>`:''}</div>
        <h2>${title}</h2><p>${detail}</p></header>
        <div class="summary-pair" role="group" aria-label="Precisión de cada jugador">${players}</div>
        <div class="recap-cta">
      <button class="btn primary" id="quickReview" type="button">Revisión rápida · ${steps.length} ${steps.length === 1 ? 'momento' : 'momentos'} ${ICON('arrowRight')}</button>
      <button class="link" id="startReview" type="button">Revisar desde el inicio</button>
        </div>
      </section>
      <section class="recap">
        <div class="recap-heading"><h3>Ventaja durante la partida</h3><small>${Math.ceil(G.moves.length/2)} jugadas</small></div>
      <div class="graph-wrap small" title="Pulsa en la gráfica para ver la posición"><svg aria-label="Ventaja a lo largo de la partida" id="sumGraph" preserveAspectRatio="none"></svg></div>
      ${G.opening ? `<button class="link left sum-open" id="toOpening" type="button">${ICON('book')}<span><b>${esc(G.opening)}</b>${G.eco ? ' · ' + G.eco : ''}</span></button>` : ''}
      </section>
      <section class="recap recap-counts">
        <h3>Calidad de las jugadas</h3>${G.official?`<p class="hint" id="officialNote">Etiquetas de Chess.com importadas${G.official<G.plies.length?` en ${G.official} de ${G.plies.length} jugadas. El resto son de Alfil`:''}. La precisión y la puntuación son de Alfil.</p>`:''}
      <table class="scorebook" aria-label="Comparación de jugadores">
        <caption>Pulsa una cifra para revisar la primera jugada de ese tipo.</caption>
        <thead><tr class="tech"><th scope="col">Jugadas</th><th scope="col">Blancas</th><th scope="col">Negras</th></tr></thead>
        <tbody>
        ${rows}
        <tr class="rating"><th scope="row">Puntuación<small>Estimada</small></th>${cells(c => rate(c) ?? '—')}</tr></tbody>
      </table>
      </section>
      ${phases ? `<section class="recap"><h3>Precisión por fase</h3><div class="phases"><span></span><span class="hint">Blancas</span><span class="hint">Negras</span>${phases}</div></section>` : ''}
      <section class="recap"><h3>Herramientas de revisión</h3>
      <div class="summary-study">
        <button type="button" id="guessGame" class="chip">Adivinar jugada</button>
        <button type="button" id="clockGame" class="chip">Bajo presión</button>
        <button type="button" id="calibrateGame" class="chip">Calibrar</button>
        <button type="button" id="officialGame" class="chip">Etiquetas de Chess.com</button>
      </div>
      <div id="verifyNote" role="status" hidden></div>
      <details><summary>Exportar o volver a analizar</summary><div class="sum-actions"><button class="chip" id="expPgn" type="button">${ICON('download')}PGN anotado</button><button class="chip" id="expCopy" type="button">${ICON('copy')}Copiar PGN</button><button class="chip" id="expImg" type="button">${ICON('image')}Imagen</button><button class="chip" id="reanalyse" type="button">${ICON('refresh')}Reanalizar</button></div></details></section>`;
    $('guessGame').onclick=()=>Challenge.start(G,0,'guess');
    $('clockGame').onclick=()=>Challenge.start(G,0,'clock');
    $('calibrateGame').onclick=()=>Calibration.open(G);
    $('officialGame').onclick=()=>Official.open(G);
    ReviewTools.status();
    el.querySelectorAll('[data-count]').forEach(countUp);
    el.scrollTop = 0;
    el.querySelectorAll('[data-kind]').forEach(btn => btn.onclick = () => {
      const i = G.plies.findIndex((p, j) => G.moves[j].color === btn.dataset.color &&
        summaryGrade(p) === btn.dataset.kind);
      V = null; setView('review'); go(i + 1, false);
    });
    graphSvg($('sumGraph'), G, true);
    $('sumGraph').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); setView('review'); V = null; go(Math.round((e.clientX - r.left) / r.width * (G.fens.length - 1)), false); };
    $('quickReview').onclick = () => { stopPlay(); setView('review'); quickStep(steps, 0); };
    $('startReview').onclick = () => { setView('review'); V = null; go(0, false); };
    $('expPgn').onclick = () => download(fileName() + '.pgn', new Blob([annotatedPgn()], { type: 'application/x-chess-pgn' }));
    $('expCopy').onclick = () => navigator.clipboard.writeText(annotatedPgn()).then(() => toast('PGN copiado'), () => toast('No se pudo copiar'));
    $('expImg').onclick = () => boardImage(G.fens[G.idx], G.moves[G.idx - 1], G.plies[G.idx - 1]).then(b => download(fileName() + '.png', b));
    $('reanalyse').onclick = () => { start(G.pgn, { reanalyse: true }); };
    const to = $('toOpening'); if (to) to.onclick = () => { setView('openings'); MODES.openings.showLine(G.moves.slice(0, G.lastBook + 1).map(m => m.san)); };
  }
  function countUp(node) {
    const to = +node.dataset.count, int = node.dataset.int, t0 = performance.now(), D = 900;
    if (!S.speed || matchMedia('(prefers-reduced-motion: reduce)').matches) { node.textContent = node.dataset.count; return; }
    const f = t => { if (!node.isConnected) return; const k = Math.max(0, Math.min(1, (t - t0) / D)), e = 1 - Math.pow(1 - k, 3); node.textContent = int ? Math.round(to * e) : (to * e).toFixed(1); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  const fileName = () => `${G.headers.White || 'blancas'}-vs-${G.headers.Black || 'negras'}`.toLowerCase().replace(/[^a-z0-9áéíóúñ-]+/g, '-');
  function annotatedPgn() {
    const NAG = { brilliant: '!!', great: '!', inaccuracy: '?!', mistake: '?', miss: '?', blunder: '??' };
    const hd = { ...G.headers, Annotator: 'Alfil (Stockfish 19)' };
    let out = Object.entries(hd).map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n';
    const startBlack = G.fens[0].split(' ')[1] === 'b', n0 = +G.fens[0].split(' ')[5] || 1;
    G.moves.forEach((m, i) => {
      const k = i + (startBlack ? 1 : 0);
      if (k % 2 === 0) out += `${n0 + k / 2}. `; else if (i === 0) out += `${n0}... `;
      const p = G.plies[i], ev = G.results[i + 1].eval;
      const evs = ev.type === 'mate' ? '#' + ev.value : (ev.value / 100).toFixed(2);
      const best = BAD.includes(p.cls) && G.results[i].lines[0] ? ` Mejor: ${G.results[i].lines[0].san[0]}.` : '';
      out += m.san + (NAG[p.cls] || '') + ` { [%eval ${evs}] ${label(p.cls)}.${best} } `;
    });
    return out + (G.headers.Result || '*');
  }
  /** Imagen PNG del tablero con la última jugada y su clasificación. */
  async function boardImage(fen, move, ply) {
    const S2 = 640, sq = S2 / 8, cv = document.createElement('canvas');
    cv.width = S2; cv.height = S2;
    const x = cv.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const light = css.getPropertyValue('--sq-l').trim(), dark = css.getPropertyValue('--sq-d').trim();
    const pos = s => { const f = 'abcdefgh'.indexOf(s[0]), r = +s[1] - 1; return board.flipped ? [7 - f, r] : [f, 7 - r]; };
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { x.fillStyle = (r + f) % 2 ? dark : light; x.fillRect(f * sq, r * sq, sq, sq); }
    if (move) { x.fillStyle = 'rgba(255,214,79,.45)'; for (const s of [move.from, move.to]) { const [a, b] = pos(s); x.fillRect(a * sq, b * sq, sq, sq); } }
    const g = new Chess(fen);
    const imgFor = async key => {
      const probe = document.createElement('i'); probe.className = 'pc ' + key; probe.style.cssText = 'position:absolute;visibility:hidden'; app.appendChild(probe);
      const url = /url\("?(.*?)"?\)$/.exec(getComputedStyle(probe).backgroundImage); probe.remove();
      if (!url) return null;
      const im = new Image(); im.src = url[1]; await im.decode().catch(() => { }); return im;
    };
    const cache = {};
    for (const row of g.board()) for (const p of row) {
      if (!p) continue;
      const k = p.color + p.type; cache[k] = cache[k] || await imgFor(k);
      const [a, b] = pos(p.square); if (cache[k]) x.drawImage(cache[k], a * sq, b * sq, sq, sq);
    }
    if (move && ply) {
      const [a, b] = pos(move.to);
      const col = css.getPropertyValue('--c-' + ply.cls).trim();
      const svg = new Blob([icon(ply.cls).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" ').replace(`var(--c-${ply.cls})`, col)], { type: 'image/svg+xml' });
      const im = new Image(); im.src = URL.createObjectURL(svg); await im.decode().catch(() => { });
      x.drawImage(im, Math.min(596, (a + 1) * sq - 32), Math.max(0, b * sq - 12), 44, 44);
      URL.revokeObjectURL(im.src);
    }
    return new Promise(res => cv.toBlob(res, 'image/png'));
  }

  /* ================= caché, historial y datos para estadísticas ================= */
  function saveCache(k, results) {
    const slim = results.map(r => ({ mates:r.mates,plain:r.plain&&{eval:r.plain.eval,lines:r.plain.lines.map(l=>({eval:l.eval,pv:l.pv.slice(0,10)}))},verifiedPass:r.verifiedPass,verified:r.verified,fen: r.fen, eval: r.eval, lines: r.lines.map(l => ({ eval: l.eval, pv: l.pv.slice(0, 10), san: l.san })) }));
    if (!store.set('c.' + k, slim)) { freeSpace(); store.set('c.' + k, slim); }
  }
  // Sin espacio: borrar los análisis más antiguos. El historial y los resultados cerrados se conservan.
  function freeSpace() {
    const hist = getHist();
    for (let i = hist.length - 1; i > 5; i--) store.del('c.' + hist[i].key);
  }
  function dropGame(h) { store.del('c.' + h.key); store.del(closedKey(h.pgn)); }
  const getHist = () => store.get('hist', []);
  /** Resumen por color para estadísticas y para los problemas de "tus errores". */
  function gameStats(game) {
    const st = {};
    for (const c of ['w', 'b']) {
      const s = { hanging: 0, acc: game.acc[c], counts: {}, phaseErr: { Apertura: 0, 'Medio juego': 0, Final: 0 }, phaseMoves: { Apertura: 0, 'Medio juego': 0, Final: 0 }, castle: null, earlyQueen: false, clockErr: { errs: 0, low: 0, quick: 0, withClock: 0 }, errors: [], avgTime: null };
      const times = [];
      game.moves.forEach((m, i) => {
        if (m.color !== c) return;
        const p = game.plies[i];
        if(p.cls==='brilliant')(s.brilliants ||= []).push({ply:i,san:m.san,fen:m.after,before:m.before,eval:game.results[i+1]?.eval});
        if(['brilliant','great'].includes(p.cls)&&(!s.highlight||s.highlight.cls==='great'))s.highlight={cls:p.cls,san:m.san,ply:i};
        s.counts[gradeOf(p)] = (s.counts[gradeOf(p)] || 0) + 1;
        const ph = phaseOf(game.fens[i], i, p.cls);
        s.phaseMoves[ph]++;
        const err = ['mistake', 'blunder', 'miss'].includes(p.cls);
        if (err) {
          s.phaseErr[ph]++;
          const reply = Tactics.moveFromUci(m.after, game.results[i+1].lines[0]?.pv[0]);
          if (Tactics.exposed(m.after, c, reply)) s.hanging++;
        }
        const no = Math.floor(i / 2) + 1;
        if (s.castle == null && (m.flags.includes('k') || m.flags.includes('q'))) s.castle = no;
        if (m.piece === 'q' && no <= 5 && !m.captured) s.earlyQueen = true;
        const t = game.spent && game.spent[i], clk = game.clocks && game.clocks[i];
        if (t != null) times.push(t);
        if (err) s.clockErr.errs++;
        if (err && clk != null) {
          s.clockErr.withClock++;
          const lowThr = Math.max(20, (game.base || 300) * 0.1);
          if (clk + (t || 0) < lowThr) s.clockErr.low++;
          if (t != null && t < 3) s.clockErr.quick++;
        }
        const best = game.results[i].lines[0];
        if (err && best && s.errors.length < 6) s.errors.push({ fen: game.fens[i], best: best.pv[0], bestSan: best.san[0], line: best.san.slice(0, 5), cls: p.cls, san: m.san, ply: i, pre: i ? game.moves[i - 1].from + game.moves[i - 1].to : null });
      });
      if (times.length) s.avgTime = times.reduce((a, b) => a + b, 0) / times.length;
      st[c] = s;
    }
    return st;
  }
  function histItem(game, key, pgn) {
    const h = game.headers, played = gameDate(h);
    return { key, pgn, published:publishedAccuracy(pgn), white: h.White, black: h.Black, we: h.WhiteElo, be: h.BlackElo, result: h.Result, date: played instanceof Date ? played.toLocaleDateString('sv-SE') : played, accW: game.acc.w, accB: game.acc.b, at: Date.now(), tc: timeClass(h.TimeControl), opening: game.opening, eco: game.eco, bookPlies: game.lastBook + 1, plies: game.moves.length, sans: game.moves.slice(0, 16).map(m => m.san), stats: gameStats(game), profile: S.profile };
  }
  function saveHistory() {
    const hist = getHist().filter(x => gameId(x.pgn) !== gameId(G.pgn));
    hist.unshift(histItem(G, G.key, G.pgn));
    while (hist.length > 150 && !isTodayGame(hist[hist.length-1])) dropGame(hist.pop());
    store.set('hist', hist);
  }
  /** Analiza una partida sin abrirla (análisis en lote). */
  async function analyseQuiet(pgn, depth, onProgress, owner = 'batch') {
    const parsed = parsePgn(pgn);
    const key = hash(gameId(pgn) + '@' + depth);
    if (getHist().some(x => x.key === key || gameId(x.pgn) === gameId(pgn))) return 'ya';
    let results = store.get('c.' + key);
    if (!results) {
      results = await pool.analyseAll(parsed.fens, { owner, depth, onProgress: (d, t) => onProgress && onProgress(d / t) });
      results = await secondPass(parsed, results, depth, owner);
      saveCache(key, results);
    }
    if (getHist().some(x => x.key === key || gameId(x.pgn) === gameId(pgn))) return 'ya';
    const game = { ...parsed, results };
    game.closed = closedOf(pgn, game) || closeResult(pgn, key, game, classifyRaw(game));
    Object.assign(game, classifyGame(game));
    const hist = getHist().filter(x => x.key !== key); hist.unshift(histItem(game, key, pgn));
    while (hist.length > 150 && !isTodayGame(hist[hist.length-1])) dropGame(hist.pop());
    store.set('hist', hist);
    return 'ok';
  }
  function archiveTab(tab){
    for(const id of ['online','history','import']){
      $(id+'Area').hidden=id!==tab;
      $(id+'Tab').setAttribute('aria-pressed',String(id===tab));
    }
    $('onlineResults').hidden=tab!=='online';
    if(tab==='history')renderHistory();
  }
  for(const id of ['online','history','import'])$(id+'Tab').onclick=()=>archiveTab(id);
  $('historyQuery').oninput=renderHistory;
  for(const id of ['reviewFilter','resultFilter','paceFilter'])$(id).onchange=()=>renderList($('gamesTitle').textContent);
  function renderHistory() {
    const hist = getHist();
    $('histHead').hidden = !hist.length;
    const q=$('historyQuery').value.trim().toLowerCase();
    const hs=hist.filter(h=>[h.white,h.black,h.opening,h.date].join(' ').toLowerCase().includes(q));
    $('historyTotal').textContent=hist.length;
    $('historyEmpty').hidden=!!hs.length;
    $('historyEmpty').textContent=hist.length?'Sin coincidencias.':'Aquí se guardarán las partidas que analices.';
    $('histList').innerHTML = hs.map((g, i) => gameRow(g, 'data-k', i, g)).join('');
    $('histList').querySelectorAll('.game').forEach(b => b.onclick = () => start(hs[+b.dataset.k].pgn));
  }
  const fmtAcc = a => (a == null ? '–' : a.toFixed(1));
  $('clearHist').onclick = () => { if (!confirmTwice($('clearHist'))) return; getHist().forEach(dropGame); store.del('hist'); renderHistory(); };
  function confirmTwice(btn) {
    if (btn.dataset.armed) return true;
    const old = btn.textContent; btn.dataset.armed = 1; btn.textContent = 'Pulsa otra vez para confirmar';
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = old; }, 2500);
    return false;
  }
  function resClass(result, white, black) {
    const me = (S.user || '').toLowerCase();
    if (result === '1/2-1/2') return 'draw';
    const winner = result === '1-0' ? white : result === '0-1' ? black : null;
    if (!winner || !me) return 'draw';
    return winner.toLowerCase() === me ? 'win' : ([white, black].some(n => (n || '').toLowerCase() === me) ? 'loss' : 'draw');
  }

  /* ================= buscar partidas ================= */
  const listing = { version: 0, archives: [], archIdx: -1, games: [] };
  document.querySelectorAll('#srcSeg button').forEach(b => {
    b.classList.toggle('on', b.dataset.src === S.src);
    b.setAttribute('aria-pressed', String(b.dataset.src === S.src));
    b.onclick = () => { if (S.src !== b.dataset.src) { S.src = b.dataset.src; save(); resetAccount(); } document.querySelectorAll('#srcSeg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); };
  });
  function resetAccount() {
    $('filterGames').hidden = true; LIVE.game=null; LIVE.status='';
    listing.version++; listing.follow = null; listing.games = []; listing.archives = []; listing.busy = false;
    $('gameList').replaceChildren(); $('gamesHead').hidden = true; $('archiveFilters').hidden=true;$('matchSummary').hidden=true;$('onlineEmpty').hidden=false;note('');
    $('livePop').hidden = true; setMeAv(); hydrateAvatars(); renderHistory();
    pool.cancel('auto'); AUTO.version++; LIVE.version++;
    liveSchedule(); setTimeout(autoToday, 1000);
  }
  $('user').value = S.user;
  // El índice mensual, el JSON y la descarga PGN se actualizan por separado.
  const monthRequests=new Map();
  function currentMonth(user) {
    return 'https://api.chess.com/pub/player/'+encodeURIComponent(user.toLowerCase())+'/games/'+new Date().toISOString().slice(0,7).replace('-','/');
  }
  function parseMonthly(text) {
    const records=[];
    for(const block of text.split(/(?=^\[Event ")/m)){
      const pgn=block.trim();
      if(!pgn.startsWith('[Event '))continue;
      const h=Object.fromEntries([...pgn.matchAll(/^\[(\w+) "([^"\n]*)"\]/gm)].map(m=>[m[1],m[2]]));
      if(!h.White || !h.Black || !['1-0','0-1','1/2-1/2'].includes(h.Result) || (h.Variant && !/^(standard|chess)$/i.test(h.Variant)))continue;
      const end=Date.parse((h.EndDate||h.UTCDate||h.Date||'').replaceAll('.','-')+'T'+(h.EndTime||h.UTCTime||'00:00:00')+'Z');
      if(!Number.isFinite(end))continue;
      records.push({pgn,url:h.Link,end_time:end/1000,tc:timeClass(h.TimeControl),
        white:{username:h.White,rating:+h.WhiteElo,result:h.Result==='1-0'?'win':'other'},
        black:{username:h.Black,rating:+h.BlackElo,result:h.Result==='0-1'?'win':'other'}});
    }
    return records;
  }
  async function chessMonth(url,withJson=false){
    const user=decodeURIComponent(url.split('/')[5]);
    if(url!==currentMonth(user))return publishedMonth(url,withJson);
    let rows=[],failed;
    try{rows=await publishedMonth(url,withJson);}catch(e){failed=e;}
    const extra=await newestFromWeb(user,rows);
    if(failed&&!extra.length)throw failed;
    return extra.concat(rows);
  }
  function publishedMonth(url,withJson=false){
    const key=url+'|'+withJson;
    if(monthRequests.has(key))return monthRequests.get(key);
    const task=(async()=>{
      let fresh=[];
      try{
        fresh=parseMonthly(await fetchText(url+'/pgn?t='+Date.now()));
      }catch(e){if(/429|403|limitó|bloqueó/.test(e.message))throw e;}
      if(fresh.length&&!withJson)return fresh;
      try{
        const data=JSON.parse(await fetchText(url+'?t='+Date.now()));
        const rows=(data.games||[]).filter(g=>g.pgn&&(g.rules||'chess')==='chess');
        return [...new Map([...fresh,...rows].map(g=>[gameId(g.pgn),g])).values()];
      }catch(e){if(fresh.length)return fresh;throw e;}
    })().finally(()=>monthRequests.delete(key));
    monthRequests.set(key,task);
    return task;
  }
  /* La API pública de Chess.com puede tardar en incluir una partida. La lista del archivo web se
     actualiza al terminar, así que se usa para completar lo que aún falte. Si no responde, se sigue sin ella. */
  const TCN='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?{~}(^)[_]@#$,./&-*++=';
  const squareOf=i=>'abcdefgh'[i%8]+(1+(i>>3));
  function movesFromTcn(text){
    const moves=[];
    for(let i=0;i+1<text.length;i+=2){
      const from=TCN.indexOf(text[i]);let to=TCN.indexOf(text[i+1]),promotion;
      if(to>63){promotion='qnrbkp'[Math.floor((to-64)/3)];to=from+(from<16?-8:8)+(to-1)%3-1;}
      moves.push({from:squareOf(from),to:squareOf(to),promotion});
    }
    return moves;
  }
  function pgnFromWeb(game){
    const h=game.pgnHeaders,end=new Date(game.endTime*1000).toISOString();
    if(!game.isFinished||!/^(1-0|0-1|1\/2-1\/2)$/.test(h?.Result)||game.type!=='chess')return null;
    const chess=new Chess(),inc=Math.round((game.timeIncrement1||0)/10),base=(game.baseTime1||0)/10;
    const clocks=String(game.moveTimestamps||'').split(',').filter(Boolean).map(Number);
    const clk=t=>{const s=t/10,m=Math.floor(s/60),r=(s%60).toFixed(1).replace('.0','');return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')+':'+(r.split('.')[0].length<2?'0':'')+r;};
    const body=movesFromTcn(game.moveList).map((m,i)=>{
      const san=chess.move(m).san;
      return (i>>1)+1+(i%2?'... ':'. ')+san+(clocks[i]>=0?' {[%clk '+clk(clocks[i])+']}':'');
    });
    const tags={Event:h.Event,Site:h.Site,Date:h.Date,White:h.White,Black:h.Black,Result:h.Result,ECO:h.ECO,
      WhiteElo:h.WhiteElo,BlackElo:h.BlackElo,TimeControl:h.TimeControl||(base+(inc?'+'+inc:'')),Termination:h.Termination,
      EndDate:end.slice(0,10).replaceAll('-','.'),EndTime:end.slice(11,19),Link:'https://www.chess.com/game/live/'+game.uuid};
    return Object.entries(tags).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>'['+k+' "'+String(v).replace(/["\\\n]/g,'')+'"]').join('\n')+'\n\n'+body.join(' ')+' '+h.Result+'\n';
  }
  const web={until:0,at:0,user:'',ids:[],games:new Map()};
  async function newestFromWeb(user,known){
    if(Date.now()<web.until)return [];
    const have=new Set(known.map(g=>/([^/]+)$/.exec(gameId(g.pgn))?.[1]));
    try{
      if(web.user!==user||Date.now()-web.at>8000){
        const list=JSON.parse(await fetchText('https://www.chess.com/callback/games/extended-archive?username='+encodeURIComponent(user)+'&page=1')).data||[];
        Object.assign(web,{user,at:Date.now(),ids:list.filter(g=>g.isLive&&g.gameType?.code==='chess'&&/^\d+$/.test(g.id)&&/^[\w-]+$/.test(g.uuid))});
      }
      const out=[];
      // La lista va de la más nueva a la más antigua: en cuanto aparece una conocida, el resto ya está.
      for(const g of web.ids.slice(0,6)){
        if(have.has(g.uuid)||have.has(String(g.id)))break;
        if(!web.games.has(g.id)){
          const pgn=pgnFromWeb(JSON.parse(await fetchText('https://www.chess.com/callback/live/game/'+g.id)).game);
          web.games.set(g.id,pgn&&{...parseMonthly(pgn)[0],url:'https://www.chess.com/game/live/'+g.id});
        }
        if(web.games.get(g.id)?.pgn)out.push(web.games.get(g.id));
      }
      return out;
    }catch(e){web.until=Date.now()+(/429|403|limitó|bloqueó/.test(e.message)?5*60e3:30e3);return [];}
  }
  // Comparación independiente. Nunca usar la precisión publicada para clasificar.
  const publicScores=new Map();
  function publishedAccuracy(pgn){
    const key=pgn.trim();
    return publicScores.get(key) || getHist().find(h=>h.pgn===pgn)?.published;
  }
  function chessRow(g){
    const a=g.accuracies;
    if(g.pgn && a && [a.white,a.black].every(x=>Number.isFinite(x)&&x>=0&&x<=100)){
      publicScores.set(g.pgn.trim(),{w:a.white,b:a.black});
      if(publicScores.size>800)publicScores.delete(publicScores.keys().next().value);
    }
    return {pgn:g.pgn,url:g.url,white:g.white.username,black:g.black.username,we:g.white.rating,be:g.black.rating,
      result:g.white.result==='win'?'1-0':g.black.result==='win'?'0-1':'1/2-1/2',
      tc:g.tc||({bullet:'Bala',blitz:'Relámpago',rapid:'Rápida',daily:'Diaria'})[g.time_class]||g.time_class,
      date:new Date(g.end_time*1000)};
  }
  // Una partida recién terminada puede tardar: se vuelve a consultar durante unos cinco minutos.
  const FOLLOW=[10,15,20,25,30,40,50,60,60];
  function followSearch(version,url,attempt=0,now=false){
    const current=()=>listing.version===version && app.dataset.view==='find';
    clearTimeout(listing.timer);
    listing.follow=null;
    if(listing.version!==version)return;
    listing.follow=url;
    if(!current())return;
    const stamp=()=>listing.games[0]?.date.toLocaleString('es')||'sin resultados';
    if(attempt>=FOLLOW.length)return note('Última partida · '+stamp()+'. Si aún falta una, vuelve a buscar o pega el PGN.');
    const wait=now?0:FOLLOW[attempt];
    if(wait)note('Última partida · '+stamp()+' · Nueva consulta en '+wait+' s');
    listing.timer=setTimeout(async()=>{
      if(!current())return;
      const latest=listing.games[0]?.date.getTime()||0;
      try{
        const rows=(await chessMonth(url)).map(chessRow);
        if(!current())return;
        if(rows.some(g=>g.date.getTime()>latest)){
          listing.games=rows.concat(listing.games);
          renderList($('gamesTitle').textContent||'Partidas recientes');
          MODES.home?.refresh(listing.games[0]);
          note('Nueva partida · '+stamp());
          return;
        }
      }catch(e){if(!current())return;if(/limitó|bloqueó/.test(e.message))return note(e.message);}
      followSearch(version,url,now?0:attempt+1);
    },wait*1000);
  }
  $('searchForm').onsubmit = async e => {
    e.preventDefault();
    const u = $('user').value.trim().replace(/^https?:\/\/(?:www\.)?(?:chess\.com\/member\/|lichess\.org\/@\/)/i,'').split(/[/?#]/)[0].replace(/^@/,'');
    $('user').value = u; $('filterGames').value = ''; $('filterGames').hidden = true; if (!u) return note('Escribe tu nombre de usuario para buscar partidas.');
    if (S.user !== u) { S.user = u; save(); resetAccount(); }
    const version = ++listing.version;
    $('gamesHead').hidden = true; $('moreGames').disabled = false;
    listing.games = []; listing.busy = true; $('gameList').innerHTML = '';
    $('onlineEmpty').hidden=true;$('archiveFilters').hidden=true;$('matchSummary').hidden=true;
    for(const id of ['reviewFilter','resultFilter','paceFilter'])$(id).value='';
    note('Buscando partidas…');
    try {
      if (S.src === 'chesscom') {
        const a = await fetchText(`https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}/games/archives`).then(JSON.parse)
          .catch(e => { if (/encontrado/.test(e.message)) throw e; return {}; });
        if (version !== listing.version) return;
        const url=currentMonth(u);
        listing.archives=[...new Set([...(a.archives||[]),url])];
        listing.archIdx=listing.archives.length-1;
        try { await loadArchive(version,true); }
        catch(e){if(version!==listing.version)return;if(!/encontrado|404/.test(e.message))throw e;}
        if(version!==listing.version)return;
        if(!listing.games.length && listing.archIdx>0){listing.archIdx--;await loadArchive(version);}
        if(version===listing.version)followSearch(version,url);
      } else {
        const t = await fetchText(`https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=40&pgnInJson=true&opening=true&clocks=true`, 'application/x-ndjson');
        if (version !== listing.version) return;
        const gs = t.trim().split('\n').filter(Boolean).map(JSON.parse);
        $('gamesHead').hidden = false;
        listing.games = gs.filter(g=>g.pgn && (!g.variant || g.variant==='standard') && !['created','aborted','started'].includes(g.status)).map(g => ({ pgn: g.pgn, white: g.players.white.user?.name || 'Anónimo', black: g.players.black.user?.name || 'Anónimo', we: g.players.white.rating, be: g.players.black.rating, result: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '1/2-1/2', tc: { bullet: 'Bala', blitz: 'Relámpago', rapid: 'Rápida', classical: 'Clásica', correspondence: 'Diaria' }[g.speed] || g.speed, date: new Date(g.lastMoveAt || g.createdAt) }));
        renderList('Partidas recientes'); $('moreGames').hidden = true;
      }
      if (version !== listing.version) return;
      if(S.src!=='chesscom')note(listing.games.length ? '' : 'No se encontraron partidas de ajedrez.');
    } catch (err) { if (version !== listing.version) return; const m = String(err.message || err); note(/404|encontrado/.test(m) ? `No existe el usuario ${u} en ${S.src === 'chesscom' ? 'Chess.com' : 'Lichess'}.` : 'No pude descargar las partidas. ' + (err instanceof SyntaxError ? 'La respuesta del servidor no es válida' : m) + '. Puedes pegar el PGN.'); }
    listing.busy = false;
  };
  async function loadArchive(version=listing.version,latest=false){
    const url=listing.archives[listing.archIdx];
    const gs=latest?await chessMonth(url,true):(JSON.parse(await fetchText(url)).games||[]).filter(g=>g.pgn&&(g.rules||'chess')==='chess');
    if(version!==listing.version)return;
    listing.games=listing.games.concat(gs.map(chessRow));
    const [y, m] = listing.archives[listing.archIdx].split('/').slice(-2);
    renderList(`Partidas hasta ${new Date(+y, +m - 1).toLocaleDateString('es', { month: 'long', year: 'numeric' })}`);
    $('gamesHead').hidden = !listing.games.length && listing.archIdx <= 0;
    $('moreGames').hidden = listing.archIdx <= 0;
  }
  $('moreGames').onclick = async () => {
    if (listing.archIdx <= 0 || listing.busy) return;
    const version = listing.version;
    $('moreGames').disabled = true;
    listing.archIdx--;
    try { await loadArchive(version); if (version === listing.version) note(''); }
    catch (e) { if (version === listing.version) { listing.archIdx++; note('No se pudo cargar el mes anterior. Inténtalo de nuevo.'); } }
    finally { if (version === listing.version) $('moreGames').disabled = false; }
  };
  /* ---- filas de partida: modalidad, rival, apertura, precisión y sello ---- */
  let RV_TODAY = () => true;
  const OPEN_CACHE = new Map();
  function openingOfPgn(pgn) {
    if (OPEN_CACHE.has(pgn)) return OPEN_CACHE.get(pgn);
    let name = null;
    try {
      const g = new Chess(); g.loadPgn(pgn); const mv = g.history();
      const r = new Chess();
      for (let i = 0; i < Math.min(mv.length, 30); i++) { r.move(mv[i]); const o = bookOf(r.fen()); if (o) name = o.split('|')[1]; }
    } catch (e) { }
    if (!name) { const m = /\[ECOUrl "[^"]*\/openings\/([^"]+)"\]/.exec(pgn); if (m) name = m[1].replace(/-\d.*$/, '').replace(/-/g, ' '); }
    OPEN_CACHE.set(pgn, name); return name;
  }
  const TC_ICON = { Bala: 'bullet', Blitz: 'bolt', Relámpago: 'bolt', 'Rápida': 'clock', Diaria: 'sun', 'Clásica': 'clock' };
  const seal = a => a == null ? null : a >= 90 ? ['Excelente', 'ex'] : a >= 80 ? ['Muy buena', 'vg'] : a >= 70 ? ['Bueno', 'gd'] : a >= 60 ? ['Regular', 'ok'] : ['Floja', 'bad'];
  const RES_L = { win: 'G', loss: 'P', draw: 'T' };
  function gameDate(h) {
    if (h.UTCDate && h.UTCTime) {
      const date = new Date(h.UTCDate.replaceAll('.', '-') + 'T' + h.UTCTime + 'Z');
      if (Number.isFinite(+date)) return date;
    }
    return h.Date || h.UTCDate;
  }
  function isTodayGame(g) {
    const d = g.date;
    if (d instanceof Date) return d.toDateString() === new Date().toDateString();
    const parts = String(d).match(/^(\d{4})[.\/-](\d{2})[.\/-](\d{2})/);
    return !!parts && new Date(+parts[1], +parts[2]-1, +parts[3]).toDateString() === new Date().toDateString();
  }
  function photoAttr(h,name) {
    if (!name || S.src !== 'chesscom' || /lichess/i.test(h.Site)) return '';
    return 'data-av="' + esc(name) + '"';
  }
  RV_TODAY = isTodayGame;
  function gameRow(g, attr, i, analysed) {
    const me = (S.user || '').toLowerCase();
    const col = (g.white || '').toLowerCase() === me ? 'w' : (g.black || '').toLowerCase() === me ? 'b' : null;
    const res = resClass(g.result, g.white, g.black);
    const opp = col === 'w' ? g.black : col === 'b' ? g.white : null;
    const oppElo = col === 'w' ? g.be : g.we;
    const acc = analysed ? (col === 'b' ? analysed.accB : analysed.accW) : null;
    const sl = seal(acc);
    const op = g.opening || (attr === 'data-i' ? (/^\[Opening "([^"]+)"/m.exec(g.pgn)?.[1] || /^\[ECOUrl "[^"]*\/([^"/]+)"/m.exec(g.pgn)?.[1]?.replace(/-/g,' ') || /^\[ECO "([^"]+)"/m.exec(g.pgn)?.[1]) : openingOfPgn(g.pgn));
    const d = g.date instanceof Date ? g.date : null;
    const who = opp ? `<b>${esc(opp)}</b>${oppElo ? ` <small>${esc(oppElo)}</small>` : ''}` : `<b>${esc(g.white)}</b> <small>${esc(g.we || '')}</small> – <b>${esc(g.black)}</b> <small>${esc(g.be || '')}</small>`;
    return `<button class="game g2" type="button" ${attr}="${i}" style="animation-delay:${Math.min(i, 15) * 28}ms">
      <span class="rtag ${res}">${col ? RES_L[res] : '·'}</span>
      <span class="tc" title="${esc(g.tc || '')}">${ICON(TC_ICON[g.tc] || 'clock')}</span>
      <span class="gav"${isTodayGame(g, analysed) ? ` data-av="${esc(opp || g.white || '')}"` : ''}>${esc(((opp || g.white || '?')[0] || '?').toUpperCase())}</span><span class="gm"><span class="who">${col ? `<i class="pcol ${col}"></i>` : ''}${who}</span><span class="op">${esc(op || 'Apertura desconocida')}</span></span>
      <span class="gr">${sl ? `<span class="accn">${acc.toFixed(1)}</span><span class="seal ${sl[1]}">${sl[0]}</span>` : `<span class="when">${d ? d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : esc(g.tc || '')}</span><span class="go">Revisar ›</span>`}</span>
    </button>`;
  }
  const dayKey = d => d.toDateString();
  function dayLabel(d) {
    const t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
    if (dayKey(d) === dayKey(t)) return 'Hoy'; if (dayKey(d) === dayKey(y)) return 'Ayer';
    return d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() !== t.getFullYear() ? 'numeric' : undefined });
  }
  $('filterGames').oninput = () => renderList($('gamesTitle').textContent);
  function renderList(title) {
    listing.games = [...new Map(listing.games.map(g=>[gameId(g.pgn),g])).values()];
    $('filterGames').hidden = !listing.games.length;
    const q = $('filterGames').value.trim().toLowerCase().replace(/^https?:\/\/(?:www\.)?chess\.com\/game\/(?:live|daily)\/(\d+).*$/,'$1').replace(/^https?:\/\/lichess\.org\/(\w{8}).*$/,'$1');
    const hist = getHist(); const byPgn = new Map(hist.map(h => [gameId(h.pgn), h]));
    $('gamesHead').hidden = !listing.games.length; $('gamesTitle').textContent = title;
    let html = '', cur = null;
    listing.games.sort((a,b) => b.date - a.date);
    const pace=$('paceFilter'), selected=pace.value;
    pace.replaceChildren(new Option('Todos los ritmos',''));
    for(const tc of new Set(listing.games.map(g=>g.tc).filter(Boolean)))pace.add(new Option(tc,tc));
    pace.value=selected;if(pace.selectedIndex<0)pace.value='';
    $('archiveFilters').hidden=!listing.games.length;
    $('onlineEmpty').hidden=true;
    const groups = [];
    listing.games.forEach((g, i) => {
      const id = gameId(g.pgn);
      if(pace.value&&g.tc!==pace.value)return;
      if($('reviewFilter').value&&byPgn.has(id)!==($('reviewFilter').value==='yes'))return;
      if($('resultFilter').value&&resClass(g.result,g.white,g.black)!==$('resultFilter').value)return;
      if(q && ![g.white,g.black,g.url||"",id===g.pgn?'':id].some(v=>String(v).toLowerCase().includes(q))) return;
      const k = g.date ? dayKey(g.date) : '?'; if (!cur || cur.k !== k) groups.push(cur = { k, d: g.date, items: [] }); cur.items.push(i); });
    const counts={win:0,loss:0,draw:0};
    for(const group of groups)for(const i of group.items){
      const g=listing.games[i];
      counts[resClass(g.result,g.white,g.black)]++;
    }
    $('matchSummary').hidden=!groups.length;
    $('matchSummary').innerHTML=`<div class="score-labels"><span>Victorias <b>${counts.win}</b></span><span>Tablas <b>${counts.draw}</b></span><span>Derrotas <b>${counts.loss}</b></span></div><div class="score-line" aria-hidden="true"><i style="flex:${counts.win}"></i><i style="flex:${counts.draw}"></i><i style="flex:${counts.loss}"></i></div>`;
    $('matches').textContent=groups.reduce((n,g)=>n+g.items.length,0)+' de '+listing.games.length;
    if(!groups.length&&listing.games.length)html='<p class="note">No hay partidas con estos filtros.</p>';
    for (const gr of groups) {
      const c = { win: 0, loss: 0, draw: 0 };
      gr.items.forEach(i => { const g = listing.games[i]; c[resClass(g.result, g.white, g.black)]++; });
      html += `<div class="day-head"><b>${gr.d ? dayLabel(gr.d) : 'Sin fecha'}</b><span class="tally"><span class="w">${c.win} ${c.win === 1 ? 'victoria' : 'victorias'}</span><span class="l">${c.loss} ${c.loss === 1 ? 'derrota' : 'derrotas'}</span><span class="d">${c.draw} ${c.draw === 1 ? 'tablas' : 'tablas'}</span></span></div><div class="game-list">`;
      html += gr.items.map(i => gameRow(listing.games[i], 'data-i', i, byPgn.get(gameId(listing.games[i].pgn)))).join('') + '</div>';
    }
    $('gameList').innerHTML = html || (q ? '<p class="note">Sin coincidencias en las partidas cargadas. Prueba otro rival o carga el mes anterior si está disponible.</p>' : '');
    $('gameList').querySelectorAll('.game').forEach(b => b.onclick = () => start(listing.games[+b.dataset.i].pgn));
  }
  function note(t) { $('gamesNote').hidden = !t; $('gamesNote').textContent = t; }

  $('togglePgn').onclick = () => { $('pgnBox').hidden = !$('pgnBox').hidden; if (!$('pgnBox').hidden) $('pgnInput').focus(); };
  $('pgnGo').onclick = () => { $('pgnErr').textContent = ''; start($('pgnInput').value); };
  $('pgnFile').onchange = async e => { const f = e.target.files[0]; if (f) start(await f.text()); e.target.value = ''; };
  $('sampleBtn').onclick = () => start(window.SAMPLE_PGN);

  /* ================= ajustes ================= */
  const HINT = {
    chesscom: 'Puntos esperados con los umbrales de Chess.com (0,02 / 0,05 / 0,10 / 0,20), Genial, Omisión y Brillante más generosos con menos ELO.',
    sigma: 'Escala de Chessigma (Sigma, Increíble, Mejor, Genial, Correcta, Teórica, Extraña, Mala, Payasada) con la curva de victoria de Lichess.',
    wintr: 'Reglas de código abierto de WintrChess tal cual: Crítica, Brillante por sacrificio y Forzada; sin ajuste por ELO.',
  };
  function bindSeg(id, key, conv = x => x, after) {
    const el = $(id);
    const paint = () => el.querySelectorAll('button').forEach(b => {
      const active = String(S[key]) === b.dataset.v;
      b.classList.toggle('on', active);
      b.setAttribute('aria-pressed', String(active));
    });
    el.querySelectorAll('button').forEach(b => b.onclick = () => { S[key] = conv(b.dataset.v); save(); paint(); after && after(); });
    paint();
  }
  const reclass = () => {
    $('profileHint').textContent = HINT[S.profile]; $('eloManualRow').hidden = S.eloMode !== 'manual';
    if (G.analysed) { classifyAll(); renderMoves(); drawGraph(); if (!current && app.dataset.layout === 'board') go(cur().idx, false); if (app.dataset.view === 'summary') renderSummary(); }
  };
  function applySkin() {
    document.documentElement.dataset.skin = S.skin;
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }
  applySkin();
  bindSeg('setSkin', 'skin', String, applySkin);
  bindSeg('setProfile', 'profile', x => x, reclass);
  const laterOnly = () => { reclass(); if (G.analysed) toast('Se aplicará a las próximas revisiones. Esta partida no cambia si no la vuelves a analizar.'); };
  bindSeg('setEloMode', 'eloMode', x => x, laterOnly);
  bindSeg('setDepth', 'depth', Number);
  bindSeg('setSpeed', 'speed', Number, applyLook);
  $('setElo').value = S.elo; $('setEloVal').textContent = S.elo;
  $('setElo').oninput = e => { S.elo = +e.target.value; $('setEloVal').textContent = S.elo; };
  $('setElo').onchange = () => { save(); laterOnly(); };
  const vol = $('setVolume'); vol.value = S.volume; $('setVolumeVal').textContent = S.volume ? S.volume + '%' : 'Sin sonido';
  vol.oninput = () => { S.volume = +vol.value; $('setVolumeVal').textContent = S.volume ? S.volume + '%' : 'Sin sonido'; save(); };
  vol.onchange = () => sound('move');
  /* ================= en vivo: avisar al terminar una partida ================= */
  const LIVE = { version: 0, t: null, busy: false };
  async function latestGame() {
    const u = S.user; if (!u) return null;
    if (S.src === 'lichess') {
      const t = await fetchText(`https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=1&pgnInJson=true&clocks=true`, 'application/x-ndjson');
      const g = t.trim() ? JSON.parse(t.trim().split('\n')[0]) : null; if (!g) return null;
      return { id: g.id, pgn: g.pgn, white: g.players.white.user?.name || 'Anónimo', black: g.players.black.user?.name || 'Anónimo', we: g.players.white.rating, be: g.players.black.rating, result: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '1/2-1/2', tc: { bullet: 'Bala', blitz: 'Relámpago', rapid: 'Rápida', classical: 'Clásica', correspondence: 'Diaria' }[g.speed] || g.speed, date: new Date(g.lastMoveAt || g.createdAt) };
    }
    const url=currentMonth(u);
    let gs=[];
    try{gs=await chessMonth(url);}catch(e){if(!/encontrado|404/.test(e.message))throw e;}
    if(!gs.length){
      const a=JSON.parse(await fetchText(url.slice(0,-7)+'archives'));
      const prev=(a.archives||[]).filter(x=>x!==url).pop();
      if(prev)gs=await chessMonth(prev);
    }
    const g=gs.reduce((best,x)=>!best||x.end_time>best.end_time?x:best,null);
    return g?{...chessRow(g),id:gameId(g.pgn)}:null;
  }
  async function liveTick() {
    if (!S.live || LIVE.busy || !S.user) return;
    LIVE.status='Consultando…';
    LIVE.busy = true;
    const version = LIVE.version;
    try {
      const g = await latestGame();
      if (!S.live || version !== LIVE.version) return;
      const key = 'live.' + S.src + '.' + S.user.toLowerCase();
      LIVE.game=g; LIVE.status='Última consulta · '+new Date().toLocaleTimeString();
      const seen = store.get(key);
      if (!g && !seen) store.set(key, 'empty');
      if (g) {
        store.set(key, g.id);
        if (seen && seen !== g.id && Date.now() - g.date < 30 * 60e3) { showLive(g); setTimeout(autoToday, 2000); }
      }
      $('liveDot').title = 'En vivo · comprobado';
    } catch (e) { if (version === LIVE.version) LIVE.status = $('liveDot').title = 'Sin conexión. Se reintentará en un minuto.'; }
    finally {
      LIVE.busy = false;
      if ($('liveCenter').open) livePanel();
      if (version !== LIVE.version && S.live) liveTick();
    }
  }
  function showLive(g) {
    const me = S.user.toLowerCase(), col = g.white.toLowerCase() === me ? 'w' : 'b';
    const res = resClass(g.result, g.white, g.black);
    const opp = col === 'w' ? g.black : g.white, oppElo = col === 'w' ? g.be : g.we;
    const word = { win: 'Ganaste', loss: 'Perdiste', draw: 'Tablas' }[res];
    const el = $('livePop');
    MODES.home?.refresh(g);
    el.innerHTML = `<div class="lp-card ${res}"><span class="lp-tag">${ICON('live')}Partida terminada · ${esc(g.tc || '')}</span><h2>${word} contra ${esc(opp)} <small>${esc(oppElo || '')}</small></h2><p>${esc(openingOfPgn(g.pgn) || '')}</p><div class="lp-actions"><button class="btn primary" id="lpGo" type="button">Revisar ahora</button><button class="btn ghost" id="lpLater" type="button">Cerrar (Esc)</button></div></div>`;
    if (!listing.busy && !listing.games.some(x => x.pgn === g.pgn)) {
      if (listing.games.length) {
        listing.games.unshift(g);
        renderList($('gamesTitle').textContent);
      } else if (app.dataset.view === 'find') $('searchForm').requestSubmit();
    }
    el.hidden = $('liveCenter').open; if(!el.hidden) sound('done');
    $('lpGo').onclick = () => { el.hidden = true; start(g.pgn); };
    $('lpLater').onclick = () => { el.hidden = true; };
  }
  function liveSchedule() {
    if (!S.live) { LIVE.version++; $('livePop').hidden = true; }
    $('liveDot').setAttribute('aria-pressed', String(!!S.user && S.live));
    $('liveDot').title = !S.user ? 'Busca tu usuario para recibir avisos' : S.live ? 'Desactivar avisos de partidas terminadas' : 'Activar avisos';
    clearInterval(LIVE.t); LIVE.t = null;
    $('liveDot').classList.toggle('on', !!S.live && !!S.user);
    if (S.live && S.user) { liveTick(); LIVE.t = setInterval(liveTick, 60e3); }
  }
  /* ================= analizar solas las partidas de hoy ================= */
  const AUTO = { running: false, version: 0 };
  const gameId = pgn => {
    const link = /^\[Link "([^"]+)"\]/m.exec(pgn)?.[1] || /^\[Site "(https?:\/\/lichess\.org\/[a-zA-Z0-9]{8})"\]/m.exec(pgn)?.[1];
    return link || pgn;
  };
  async function todaysGames() {
    const u=S.user, src=S.src, games=await MODES.home.today();
    if (u!==S.user || src!==S.src) return [];
    const done=new Set(getHist().map(h=>gameId(h.pgn)));
    const list=[];
    for (const g of games) {
      if (src==='chesscom') { avatarOf(g.white); avatarOf(g.black); }
      const id=gameId(g.pgn);
      if (!done.has(id)) { done.add(id); list.push(g.pgn); }
    }
    return list.reverse();
  }
  async function autoToday() {
    if (!S.autoToday || !S.user) return;
    if (AUTO.running) { AUTO.pending = true; return; }
    AUTO.running = true;
    const version = AUTO.version;
    let completed = 0, failed = 0;
    const pill = $('autoPill');
    try {
      const list = await todaysGames();
      for (let i = 0; i < list.length && S.autoToday && version === AUTO.version; i++) {
        pill.style.setProperty('--p','0%');
        pill.hidden = false; pill.innerHTML = `<i></i>${i + 1}/${list.length}`; pill.title = `Analizando las partidas de hoy: ${i + 1} de ${list.length}`;
        try { const status = await analyseQuiet(list[i], S.depth, p => { pill.style.setProperty('--p', (p * 100).toFixed(0) + '%'); }, 'auto'); if (status === 'ok') completed++; } catch (e) { if (e.message === 'cancelado') break; failed++; console.warn(e); }
        if (app.dataset.view === 'find' && listing.games.length) renderList($('gamesTitle').textContent);
        if (app.dataset.view === 'find') renderHistory();
        if (app.dataset.view === 'home') MODES.home?.refresh();
      }
      if(failed && version===AUTO.version) toast('Partidas pendientes de análisis: '+failed+'. Se reintentarán al abrir Alfil.');
      else if (completed && version === AUTO.version) toast(completed === 1 ? 'Se analizó una partida de hoy.' : 'Se analizaron ' + completed + ' partidas de hoy.');
    } catch (e) { console.warn(e); if (version===AUTO.version) toast('No se pudieron cargar las partidas de hoy.'); }
    pill.hidden = true; AUTO.running = false;
    if ((AUTO.pending || version !== AUTO.version) && S.autoToday) { AUTO.pending = false; autoToday(); }
  }
  $('setAuto').checked = S.autoToday; $('setAuto').onchange = e => { S.dailyChoice = true; S.autoToday = e.target.checked; save(); if (S.autoToday) autoToday(); else { AUTO.version++; pool.cancel('auto'); } };
  setTimeout(autoToday, 500);
  $('setLive').checked = S.live; $('setLive').onchange = e => { S.live = e.target.checked; save(); liveSchedule(); };
  const center=$('liveCenter');
  center.onclick=e=>{if(e.target===center)center.close();};
  $('liveDot').onclick=()=>{
    $('livePop').hidden=true;
    livePanel();
    center.showModal();
    if(S.user&&S.live&&!LIVE.busy&&!LIVE.game){liveTick();livePanel();}
  };
  function livePanel(){
    const g=LIVE.game, user=S.user, active=user&&S.live;
    const focus=center.contains(document.activeElement)?document.activeElement.id:null;
    const result=g?resClass(g.result,g.white,g.black):'';
    const outcome={win:'Victoria',loss:'Derrota',draw:'Tablas'};
    center.innerHTML=`<div class="live-content"><header class="foyer"><div><small>${user?esc(user)+' · '+(S.src==='lichess'?'Lichess':'Chess.com'):'Seguimiento de partidas'}</small><h1>En vivo</h1></div>
      <button class="icon-btn" aria-label="Cerrar" id="liveClose">${ICON('close')}</button></header>
      <section class="studio-card studio-feature">
      <small>${ICON('live')} ${active?'Cada minuto':'Sin seguimiento'}</small>
      <h2>${user?active?'Avisos activos':'Avisos en pausa':'Elige una cuenta'}</h2>
      <p>${user?'Recibe un aviso cuando se publique una partida terminada y ábrela para revisarla.':'Busca tu usuario de Chess.com o Lichess en Partidas para recibir avisos al terminar de jugar.'}</p>
      ${user?`<div class="lp-actions"><button class="btn primary" id="liveSwitch">${active?'Pausar avisos':'Activar avisos'}</button>
      ${active?`<button class="btn" id="liveCheck" ${LIVE.busy?'disabled':''}>Actualizar</button>`:''}</div>`:''}
      ${active?`<p role="status">${esc(LIVE.status||'Esperando la primera consulta…')}</p>`:''}</section>
      ${g?`<section class="studio-card live-result"><small class="eyebrow">Última partida · ${esc(g.tc||'')}</small>
      <h3>${esc(g.white)} &nbsp; ${esc(g.result)} &nbsp; ${esc(g.black)}</h3>
      <p>${outcome[result]} · ${esc(g.date.toLocaleString('es'))}</p>
      <button class="btn primary" id="liveReview">Revisar partida</button></section>`:active&&!LIVE.busy?'<p>Aún no hay una partida disponible.</p>':''}
      <button class="btn" id="liveArchive">${user?'Ir a partidas':'Buscar usuario'}</button></div>`;
    $('liveClose').onclick=()=>center.close();
    $('liveArchive').onclick=()=>{center.close();setView('find');archiveTab('online');if(!user)$('user').focus();};
    if($('liveCheck'))$('liveCheck').onclick=()=>{liveTick();livePanel();};
    if(user)$('liveSwitch').onclick=()=>{$('setLive').click();livePanel();};
    if(g)$('liveReview').onclick=()=>{center.close();start(g.pgn);};
    if(focus)$(focus)?.focus({preventScroll:true});
  }
  // Al volver a Alfil después de jugar, se consulta sin esperar al siguiente turno.
  let returned=0;
  function onReturn(){
    if(document.hidden||Date.now()-returned<10e3)return;
    returned=Date.now();
    liveTick();
    if(listing.follow&&!listing.busy&&app.dataset.view==='find')followSearch(listing.version,listing.follow,0,true);
  }
  document.addEventListener('visibilitychange',onReturn);
  window.addEventListener('focus',onReturn);
  setTimeout(liveSchedule, 1500);
  $('setContinuation').checked=!!S.continuation;
  $('setContinuation').onchange=e=>{
    S.continuation=e.target.checked;save();
    if(app.dataset.view==='review'&&!retry&&G.analysed)renderCoach();
  };
  $('setArrow').checked = S.arrow; $('setArrow').onchange = e => { S.arrow = e.target.checked; save(); if (!current && G.fens.length && app.dataset.layout === 'board') go(cur().idx, false); };
  const BOARDS = { sage: ['#e9e4d4', '#8ba57f'], green: ['#eeeed2', '#769656'], wood: ['#f0d9b5', '#b58863'], blue: ['#dee3e6', '#8ca2ad'], slate: ['#c9ccd1', '#6f7782'], walnut: ['#e3c9a0', '#8a5a3b'], cherry: ['#f2dcc2', '#b0685a'], marble: ['#eceae6', '#a9a39a'], ice: ['#e8f1f5', '#7fa6bd'], coral: ['#f3e3d3', '#cf8a6b'], olive: ['#ecebd4', '#9a9a62'], purple: ['#e8e0ef', '#8b75a8'], night: ['#9aa3ad', '#4a5560'], tournament: ['#f4f1e8', '#6f8f72'], sand: ['#f5e9c8', '#c9a66b'] };
  $('setBoard').innerHTML = Object.entries(BOARDS).map(([k, [l, d]]) => `<button type="button" class="sw" data-v="${k}" aria-label="${k}"><i style="background:${l}"></i><i style="background:${d}"></i><i style="background:${d}"></i><i style="background:${l}"></i></button>`).join('');
  const PSETS = ['default','merida'];
  $('setPieces').innerHTML = PSETS.map(k => `<button type="button" class="sw pcs pset ps-${k}" data-v="${k}" aria-label="${k}"><i class="pc wn"></i></button>`).join('');
  const paintSw = () => { $('setBoard').querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.dataset.v === S.board)); $('setPieces').querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.dataset.v === S.pieces)); };
  $('setBoard').onclick = e => { const b = e.target.closest('.sw'); if (!b) return; S.board = b.dataset.v; save(); applyLook(); paintSw(); };
  $('setPieces').onclick = e => { const b = e.target.closest('.sw'); if (!b) return; S.pieces = b.dataset.v; save(); applyLook(); paintSw(); };
  paintSw(); reclass();
  const prefs=$('settings');
  prefs.querySelectorAll('[data-pref]').forEach(tab=>tab.onclick=()=>{
    prefs.querySelectorAll('[data-pref]').forEach(t=>t.setAttribute('aria-pressed',String(t===tab)));
    prefs.querySelectorAll('[data-prefs]').forEach(group=>group.hidden=group.dataset.prefs!==tab.dataset.pref);
    prefs.scrollTop=0;
  });
  $('openSettings').onclick = () => $('settings').showModal();
  $('settings').addEventListener('click', e => { if (e.target === $('settings')) $('settings').close(); });

  /* ================= API para los demás módulos ================= */
  const RV = window.RV = {
    $, S, save, store, board, pool, icon, label, es, habla, headline, sound, moveSound, toast, esc, evalText, fetchText, chessMonth, chessRow, currentMonth, publicData, download, bookOf, hash,
    setView, setPlayers, setEval, showEval, setFlip, checkSquare, kingSquare, rookOf, getHist, gameStats, analyseQuiet, gameId, listing, confirmTwice, isToday: (g, a) => RV_TODAY(g, a), countUp,
    graphSvg, timeClass, refreshNav, hydrate, ICON: window.ICON, lastGame: () => G, sfx: loadSfx, scoreOf, phaseOf, eloOf, GOOD, BAD, modes: MODES, mode: null, start, renderHistory,
    study:{
      stop(){stopPlay();if(V)V.engine=false;},
      context(){
        const L=cur(),i=L.idx;
        return {idx:V?V.base:i,variation:!!V,fen:L.fens[i],before:L.fens[i-1]||L.fens[i],
          move:L.moves[i-1],ply:L.plies[i-1],result:L.results[i],headers:G.headers,pgn:G.pgn,
          line:V?.moves.slice(0,i).map(m=>m.lan)||[],retry:!!retry};
      },
      restore(base,ucis,offset){
        stopPlay();quick=retry=null;
        if(!ucis.length){V=null;go(base,false);return;}
        const g=new Chess(G.fens[base]),moves=[],fens=[g.fen()];
        try{
          for(const u of ucis){
            moves.push(g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}));
            fens.push(g.fen());
          }
        }catch{return toast('No se puede reproducir esta variante.');}
        V={base,moves,fens,idx:offset,results:[G.results[base]],plies:[]};
        go(offset,false);
      }
    },
    reclassify(){if(G.analysed){reclass();saveHistory();}},
    async openAt(pgn,idx=0){
      if(!G.analysed || G.pgn!==pgn)await start(pgn);
      if(!G.analysed || G.pgn!==pgn)return;
      stopPlay();quick=retry=V=null;setView('review');go(idx,false);
    },
    position(fen){setView('openings');MODES.openings.edit(fen);},
    resume(fen,color){setView('openings');MODES.openings.resume(fen,color);},
    register(name, mod) { MODES[name] = mod; },
    pgnOf(moves, headers) { // PGN a partir de jugadas SAN
      const g = new Chess(headers && headers.FEN ? headers.FEN : undefined);
      Object.entries(headers || {}).forEach(([k, v]) => g.setHeader(k, String(v)));
      moves.forEach(s => g.move(s));
      return g.pgn();
    },
  };
  window.__rv = { G, S, board, pool, start, RV };

  /* ================= arranque ================= */
  window.SAMPLE_PGN = `[Event "París, en la ópera"]\n[Site "París"]\n[Date "1858.11.02"]\n[White "Paul Morphy"]\n[Black "Duque de Brunswick y Conde Isouard"]\n[Result "1-0"]\n\n1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8# 1-0`;
  board.setPosition(new Chess().fen(), { animate: false });
  document.addEventListener('DOMContentLoaded', () => setView('home'));
})();
