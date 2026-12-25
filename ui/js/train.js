/* Entrenar: sesión diaria, problemas por nivel, examen de ELO, Repetición por ciclos, visión de tablero,
 * errores de tus partidas, problemas de maestros, finales y repertorio. */
(function () {
  const ICON = window.ICON;
  const { Chess } = window.ChessLib;
  const RV = window.RV, C = window.Classifier;
  const $ = RV.$, esc = RV.esc, store = RV.store;
  const pane = $('paneTrain');
  const D = window.DATA;
  const SUBS = [['mix', 'Sesión'], ['level', 'Por nivel'], ['exam', 'Examen'], ['wood', 'Repetición por ciclos'], ['vision', 'Visión'], ['errors', 'Errores'], ['puzzles', 'Problemas'], ['endgames', 'Finales'], ['rep', 'Repertorio']];
  const WOOD_N = 24;
  let sub = null; // null = cuadrícula de modos
  let A = null; // actividad en curso

  /* ---------- utilidades ---------- */
  const dayKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const today = () => dayKey(new Date());
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fmtT = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
  const rating = () => store.get('pzRating', Math.max(600, Math.min(1800, RV.S.eloMode === 'manual' ? RV.S.elo : 900)));
  function rate(pr, ok) {
    const r = rating(), e = 1 / (1 + Math.pow(10, (pr - r) / 400));
    const nr = Math.round(r + 32 * ((ok ? 1 : 0) - e));
    store.set('pzRating', Math.max(400, Math.min(3000, nr)));
    return nr - r;
  }
  function markDay() { const d = store.get('trainDays', []); if (!d.includes(today())) { d.push(today()); store.set('trainDays', d.slice(-400)); } }
  function streak() {
    const d = new Set(store.get('trainDays', []));
    let n = 0; const t = new Date();
    if (!d.has(today())) t.setDate(t.getDate() - 1);
    while (d.has(dayKey(t))) { n++; t.setDate(t.getDate() - 1); }
    return n;
  }
  const RATED = D.rated.map(p => ({ ...p, kind: 'rated' }));
  const MASTER = D.puzzles.map(p => ({ ...p, kind: 'master' }));
  const byId = id => RATED.find(p => p.id === id) || MASTER.find(p => p.id === id) || myErrors().find(p => p.id === id);
  function near(r, spread = 150, excludeDone = true) {
    const done = store.get('pzDone', {});
    let c = RATED.filter(p => Math.abs(p.rating - r) <= spread && (!excludeDone || !done[p.id]));
    if (c.length < 5) c = RATED.filter(p => Math.abs(p.rating - r) <= spread * 2.5);
    if (!c.length) c = [...RATED].sort((a,b)=>Math.abs(a.rating-r)-Math.abs(b.rating-r)).slice(0,24);
    return c;
  }
  function myErrors() {
    const me = (RV.S.user || '').toLowerCase(), out = [];
    for (const h of RV.getHist()) {
      const col = (h.white || '').toLowerCase() === me ? 'w' : (h.black || '').toLowerCase() === me ? 'b' : null;
      if (!col || !h.stats || !h.stats[col]) continue;
      for (const e of h.stats[col].errors || []) if (e.fen && e.line?.length) out.push({ phase: RV.phaseOf(e.fen,e.ply,e.cls), id: 'err-' + h.key + '-' + e.ply, kind: 'errors', fen: e.fen, color: col, best: e.best, bestSan: e.bestSan, line: e.line.slice(0, 3), mate: null, cls: e.cls, played: e.san, vs: col === 'w' ? h.black : h.white, pre: e.pre });
    }
    return out;
  }
  function personalPlan() {
    const done = store.get('pzDone', {});
    const due = new Set(deckDue().map(e => e.id));
    const items = [...new Map(myErrors().map(e => [e.fen,e])).values()];
    const groups = new Map();
    for (const e of items) {
      const key = e.phase + ' · ' + RV.label(e.cls);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    const priority = e => due.has(e.id) ? 5 : done[e.id]?.ok ? 0.25 : done[e.id] ? 3 : 1;
    const weight = list => list.reduce((n,e)=>n+priority(e),0);
    return [...groups].sort((a,b)=>weight(b[1])-weight(a[1])).map(([name,list])=>({
      name, list:list.sort((a,b)=>priority(b)-priority(a))
    }));
  }
  function planCard() {
    const focus = personalPlan()[0];
    if (!focus) return '';
    return `<section class="focus-plan"><small>PLAN PERSONAL</small><h3>${esc(focus.name)}</h3>
      <p>${focus.list.length} ${focus.list.length===1?'posición de tu historial':'posiciones de tu historial'}. Primero repasas los fallos pendientes.</p>
      <button class="btn primary" data-m="focus" type="button">Practicar · ${Math.min(5,focus.list.length)}</button></section>`;
  }
  function deckDue() { return store.get('deck', []).filter(x => x.due <= Date.now()); }
  function deckResult(id, ok) {
    let deck = store.get('deck', []);
    const it = deck.find(x => x.id === id);
    const DAYS = [1, 3, 7, 14, 30];
    if (!ok) { if (it) { it.box = 0; it.due = Date.now() + 864e5; } else deck.push({ id, box: 0, due: Date.now() + 864e5 }); }
    else if (it) { it.box++; if (it.box >= DAYS.length) deck = deck.filter(x => x !== it); else it.due = Date.now() + DAYS[it.box] * 864e5; }
    store.set('deck', deck);
  }

  /* =================== motor de problemas =================== */
  function startPuzzle(pz, opts = {}) {
    A = { type: 'puzzle', sub, pz, opts, chess: new Chess(pz.fen), step: 0, status: 'solve', hint: 0, firstTry: true, t0: Date.now(), busy: false, msg: '' };
    RV.setFlip(pz.color === 'b');
    drawPuzzle(false, pz.pre ? { from: pz.pre.slice(0, 2), to: pz.pre.slice(2, 4) } : null);
    render();
  }
  function drawPuzzle(animate, last, extra = {}) {
    const g = A.chess;
    RV.board.setPosition(g.fen(), { animate, move: animate && last ? last : null });
    const arrows = [];
    if (A.hint === 2 || A.status === 'shown') { const s = A.pz.line[A.step]; const m = s && tryMove(g.fen(), s); if (m) arrows.push({ from: m.from, to: m.to, kind: 'best' }); }
    const hintSq = A.hint === 1 ? (() => { const m = tryMove(g.fen(), A.pz.line[A.step]); return m ? [m.from] : []; })() : [];
    RV.board.setOverlays({ last, check: RV.checkSquare(g), arrows, sacrifice: hintSq, ...extra });
    RV.board.legal = A.status === 'solve' && !A.busy && g.turn() === A.pz.color ? sq => g.moves({ square: sq, verbose: true }).map(m => ({ sq: m.to, capture: !!m.captured })) : null;
    RV.setPlayers(g.fen(), A.pz.color === 'w' ? { w: { name: 'Tú' }, b: { name: 'Rival' } } : { b: { name: 'Tú' }, w: { name: 'Rival' } });
  }
  const tryMove = (fen, san) => { try { return new Chess(fen).move(san); } catch { return null; } };
  async function puzzleMove(from, to, promotion = window.PROMO || 'q') {
    const puzzle = A;
    if (A.waiting && A.status === 'solve') {
      A.pending = {from,to,promotion};
      A.msg = 'Premove: ' + from + ' → ' + to + ' · Esc para cancelar';
      render();
      return;
    }
    if (A.status !== 'solve' || A.busy) return;
    const g = A.chess;
    let m; try { m = new Chess(g.fen()).move({ from, to, promotion }); } catch { return; }
    const expected = A.pz.line[A.step];
    const exp = tryMove(g.fen(), expected);
    let ok = exp && exp.from === m.from && exp.to === m.to && (exp.promotion || 'q') === (m.promotion || 'q');
    if (!ok && m.san.includes('#')) ok = true;
    const fenBefore = g.fen();
    g.move(m.san);
    RV.moveSound(m);
    // alternativas válidas en problemas sacados de partidas (comprobadas con Stockfish)
    if (!ok && (A.pz.kind === 'errors' || A.pz.kind === 'master') && A.step === 0) {
      A.busy = true; drawPuzzle(true, m); A.msg = 'Comprobando tu jugada…'; render();
      try {
        const [before, after] = [await RV.pool.live(fenBefore, 12), await RV.pool.live(g.fen(), 12)];
        if (A !== puzzle) return;
        const r = C.classifyMove(before, after, m, { profile: 'chesscom', elo: 2000, inBook: false });
        if (['best', 'excellent', 'great', 'brilliant'].includes(r.cls)) { A.busy = false; A.msg = ''; return finishPuzzle(true, m, 'También vale: Stockfish confirma que es igual de buena.'); }
      } catch { }
      if (A !== puzzle) return;
      A.busy = false;
    }
    if (!ok) return failPuzzle(m, fenBefore);
    A.step++;
    A.hint = 0;
    if (A.step >= A.pz.line.length) return finishPuzzle(true, m);
    drawPuzzle(true, m, { badge: { sq: m.to, cls: 'best' } });
    A.waiting = A.busy = true;
    A.msg = 'Correcto. Puedes anticipar tu siguiente jugada.';
    // Ofrecer destinos geométricos sin revelar la respuesta del rival.
    RV.board.legal = sq => {
      const pc = g.get(sq);
      if (!pc || pc.color !== puzzle.pz.color) return [];
      return ChessLib.SQUARES.filter(t => {
        const x = Math.abs(t.charCodeAt(0)-sq.charCodeAt(0)), y = Math.abs(t[1]-sq[1]);
        if (!x && !y) return false;
        const dy = (t[1]-sq[1]) * (pc.color==='w'?1:-1);
        return {n:x*y===2,b:x===y,r:!x||!y,q:x===y||!x||!y,
          k:Math.max(x,y)===1||(!y&&x===2),
          p:(dy===1&&x<=1)||(dy===2&&!x&&sq[1]===(pc.color==='w'?'2':'7'))}[pc.type];
      }).map(sq=>({sq,capture:!!g.get(sq)}));
    };
    render();
    setTimeout(() => {
      if (A !== puzzle || !A.waiting) return;
      const pending = A.pending;
      A.pending = null; A.waiting = false;
      const r = A.chess.move(A.pz.line[A.step]); A.step++; A.busy = false; RV.moveSound(r);
      if (A.step >= A.pz.line.length) return finishPuzzle(true, r);
      A.msg = 'Te toca.';
      drawPuzzle(true, r);
      if (pending) {
        const legal = g.moves({square:pending.from,verbose:true}).some(m=>m.to===pending.to && (!m.promotion || m.promotion===pending.promotion));
        if (legal) return puzzleMove(pending.from,pending.to,pending.promotion);
        A.msg = 'Premove descartado porque ya no es legal. Te toca.';
      }
      render();
    }, 800);
  }
  function finishPuzzle(ok, m, extraMsg) {
    A.status = 'done';
    const secs = (Date.now() - A.t0) / 1000;
    const first = A.firstTry;
    drawPuzzle(true, m, { badge: { sq: m.to, cls: first ? 'brilliant' : 'best' } });
    RV.sound('success');
    markDay();
    let msg = first ? '¡Resuelto a la primera!' : 'Resuelto.';
    if (extraMsg) msg += ' ' + extraMsg;
    const done = store.get('pzDone', {}); done[A.pz.id] = { ok: first, t: Date.now() }; store.set('pzDone', done);
    if (A.pz.kind === 'rated' && A.opts.rated !== false && !A.rated) { A.rated = true; const d = rate(A.pz.rating, first); msg += ` Puntuación ${rating()} (${d >= 0 ? '+' : ''}${d}).`; }
    if (A.opts.deck !== false) deckResult(A.pz.id, first);
    A.msg = msg;
    render();
    A.opts.onDone && A.opts.onDone({ ok: first, secs });
  }
  async function failPuzzle(m, fenBefore) {
    if (A.firstTry && A.pz.kind === 'rated' && A.opts.rated !== false && !A.rated) { A.rated = true; rate(A.pz.rating, false); }
    if (A.firstTry && A.opts.deck !== false) deckResult(A.pz.id, false);
    const puzzle = A, wasFirst = A.firstTry;
    A.firstTry = false;
    A.status = 'fail'; A.busy = true;
    drawPuzzle(true, m, { badge: { sq: m.to, cls: 'mistake' } });
    RV.sound('fail');
    A.msg = 'No es esa. Mira cómo te la castigaría el rival…'; render();
    A.failFen = fenBefore;
    try {
      const r = await RV.pool.live(A.chess.fen(), 12);
      const u = r.lines[0] && r.lines[0].pv[0];
      if (A !== puzzle) return;
      const reason = Tactics.consequence(m, m.after, r).join(' ');
      A.msg = reason;
      if (u && A.status === 'fail') {
        const rm = A.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        await new Promise(res => setTimeout(res, 350));
        if (A !== puzzle) return;
        RV.moveSound(rm); drawPuzzle(true, rm);
        A.msg = reason + ' Línea del rival · ' + r.lines[0].san.slice(0, 6).map(RV.es).join(' ');
      }
    } catch { if (A === puzzle) A.msg = 'No se pudo calcular la respuesta. Puedes volver a intentarlo.'; }
    if (A !== puzzle) return;
    A.busy = false;
    if (wasFirst && A.opts.onFail) A.opts.onFail();
    render();
  }
  function retryPuzzle() { A.chess = new Chess(A.failFen); A.status = 'solve'; A.msg = ''; drawPuzzle(true, null); render(); }
  document.addEventListener('keydown', e=>{
    if (e.key==='Escape' && A?.waiting && A.pending) {
      A.pending=null; A.msg='Premove cancelado.'; render();
    }
  });
  function showSolution() {
    const puzzle = A;
    A.status = 'shown'; A.chess = new Chess(A.failFen || A.chess.fen()); A.busy = true; render();
    const step = () => {
      if (A !== puzzle) return;
      if (A.step >= A.pz.line.length) { if (A) { A.busy = false; A.status = 'done'; render(); } return; }
      const m = A.chess.move(A.pz.line[A.step]); A.step++; RV.moveSound(m); drawPuzzle(true, m); setTimeout(step, 750);
    };
    setTimeout(step, 300);
  }
  function puzzleCard(title, extra = '') {
    const pz = A.pz;
    const who = pz.color === 'w' ? 'blancas' : 'negras';
    const goal = pz.mate ? `mate en ${pz.mate}` : (pz.kind === 'rated' && (pz.themes || []).includes('crushing')) ? 'la jugada ganadora' : 'la mejor jugada';
    let desc = `Juegan ${who}: encuentra ${goal}.`;
    if (pz.kind === 'errors') desc = `${RV.icon(pz.cls)} En tu partida contra ${esc(pz.vs || 'tu rival')} jugaste ${esc(RV.es(pz.played))} (${esc(RV.label(pz.cls).toLowerCase())}). Encuentra una jugada mejor para ${who}.`;
    if (pz.kind === 'master') desc = `${esc(pz.game || '')}${pz.players ? ' · ' + esc(pz.players) : ''}${pz.year ? ' · ' + esc(pz.year) : ''}. Juegan ${who}: encuentra ${goal}.`;
    const actions = A.status === 'solve' && A.busy ? '' : A.status === 'solve' ? `<button class="chip" data-a="hint" type="button">${A.hint ? 'Ver solución' : 'Pista'}</button>${A.opts.skip ? '<button class="chip" data-a="skip" type="button">Saltar</button>' : ''}`
      : A.status === 'fail' ? `<button class="chip accent" data-a="retry" type="button" ${A.busy ? 'disabled' : ''}>${ICON('refresh')}Reintentar</button><button class="chip" data-a="solution" type="button" ${A.busy ? 'disabled' : ''}>Ver solución</button>${A.opts.next ? `<button class="chip" data-a="next" type="button">${A.opts.giveUp || 'Siguiente'}</button>` : ''}`
        : `${A.opts.next ? `<button class="chip accent" data-a="next" type="button">Siguiente${ICON('next')}</button>` : ''}${A.opts.again ? '<button class="chip" data-a="again" type="button">Otro problema</button>' : ''}`;
    return `<div class="coach"><div class="head"><b>${esc(title)}</b><span class="head-r">${extra}${pz.rating ? `<span class="pill">${pz.rating}</span>` : ''}</span></div><p>${desc}</p>${A.msg ? `<p class="msg">${esc(A.msg)}</p>` : ''}<div class="actions">${actions}</div></div>`;
  }
  function bindPuzzle() {
    pane.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'hint') { if (A.hint >= 1) { A.hint = 2; A.firstTry = false; A.failFen = A.chess.fen(); showSolution(); } else { A.hint = 1; drawPuzzle(false, null); render(); } }
      if (a === 'retry') retryPuzzle();
      if (a === 'solution') showSolution();
      if (a === 'next') A.opts.next();
      if (a === 'again') A.opts.again();
      if (a === 'skip') A.opts.skip();
    });
  }

  /* =================== pantallas =================== */
  const TITLES = { level: 'Por nivel', exam: 'Examen de ELO', wood: 'Repetición por ciclos', vision: 'Visión de tablero', errors: 'Tus errores', puzzles: 'Problemas de maestros', endgames: 'Finales', rep: 'Repertorio' };
  const I = window.ICON;
  function grid() {
    const daily = dailyPuzzle(), dd = store.get('dailyDone', {})[today()];
    const st = streak(), done = store.get('pzDone', {}), w = store.get('wood', null), vb = store.get('visionBest', {});
    const R = store.get('rep', { w: [], b: [] }), eg = store.get('egDone', {});
    const goal = store.get('goalElo', null), errs = myErrors().length, due = deckDue().length;
    const plan=planCard();
    const tile = (k,ic,t,d,stat) => `<button class="home-action" type="button" data-open="${k}"><i>${I(ic)}</i><span><b>${t}</b><small>${d}</small>${stat?`<em>${stat}</em>`:''}</span>${I('arrowRight')}</button>`;
    return `<div class="training-lead">
      <section class="studio-card studio-feature"><small>${due?due+' para repasar':'Rutina de táctica'}</small><h2>Sesión de 10</h2>
      <p>Combina posiciones de tus partidas con problemas adaptados a tu nivel.</p>
      <button class="btn primary" data-open="session">Empezar sesión ${I('arrowRight')}</button></section>
      <aside class="home-actions"><button class="home-action" data-m="daily"><i>${I('flame')}</i><span><b>Problema del día</b><small>${dd===undefined?'Dificultad '+(daily?.rating||'–'):'Completado'} · ${st} ${st===1?'día seguido':'días seguidos'}</small></span>${I('arrowRight')}</button>
      ${plan||tile('editor','target','Posición personalizada','Coloca las piezas o importa una posición FEN')}</aside>
      </div><h3>Mejora tu técnica</h3><div class="training-grid">
      ${tile('level', 'target', 'Por nivel', 'Problemas con puntuación que sube si aciertas', `Puntuación ${rating()}`, 1)}
      ${tile('errors', 'flag', 'Tus errores', 'Las posiciones donde fallaste en tus partidas', errs ? `${errs} ${errs === 1 ? 'posición' : 'posiciones'}` : 'Sin errores pendientes', 2)}
      ${tile('exam', 'grad', 'Examen de ELO', '10 problemas y una partida contra el bot', goal ? `Meta ${goal}` : '', 3)}
      ${tile('wood', 'refresh', 'Repetición por ciclos', 'El mismo bloque, cada vuelta más rápido', w ? `${w.cycles.length} vueltas` : '', 4)}
      ${tile('vision', 'eye', 'Visión de tablero', 'Encuentra casillas en 30 segundos', vb.w || vb.b ? `Récord ${Math.max(vb.w || 0, vb.b || 0)}` : '', 5)}
      ${tile('puzzles', 'crown', 'Maestros', 'Posiciones de partidas clásicas', `${MASTER.filter(p => done[p.id]).length} de ${MASTER.length}`, 6)}
      </div><h3>Estudia posiciones</h3><div class="training-grid">
      ${plan?tile('editor','target','Posición personalizada','Coloca las piezas o importa una posición FEN'):''}
      ${tile('openings', 'book', 'Aperturas', 'Explora la teoría y guarda tus líneas', '', 8)}
      ${tile('endgames', 'trophy', 'Finales', 'Gana o aguanta contra Stockfish', `${Object.keys(eg).length} de ${D.endgames.length}`, 7)}
      ${tile('rep', 'copy', 'Repertorio', 'Practica las líneas que guardaste', R.w.length + R.b.length ? `${R.w.length + R.b.length} líneas` : '', 9)}
    </div>`;
  }
  function render() {
    let html;
    if (A) html = `<div class="sub-head"><button class="icon-btn" data-m="back" type="button" aria-label="Volver">${I('back')}</button><b>${esc(TITLES[A.sub] || TITLES[sub] || 'Entrenar')}</b></div><div class="pp">${activity()}</div>`;
    else if (sub) html = `<div class="sub-head"><button class="icon-btn" data-m="grid" type="button" aria-label="Volver">${I('back')}</button><b>${TITLES[sub]}</b></div><div class="pp">${menu().replace(/<h3>[^<]*<\/h3>/, '')}</div>`;
    else html = `<div class="studio train-studio"><header class="foyer"><div><small>Práctica personal</small><h1>Entrenar</h1></div><b class="rating-tag">${rating()} puntos de táctica</b></header>${grid()}</div>`;
    pane.innerHTML = html;
    pane.querySelectorAll('[data-open]').forEach(b => b.onclick = () => {
      const k = b.dataset.open;
      if (k === 'find') return RV.setView('find');
      if (k === 'session') return startSession('mix');
      if (k === 'editor') { RV.setView('openings'); return RV.modes.openings.edit(); }
      if (k === 'openings') return RV.setView('openings');
      sub = k; render();
    });
    bindMenu();
    if (A && A.type === 'puzzle') bindPuzzle();
    RV.refreshNav && RV.refreshNav();
  }
  function idleBoard() { RV.board.setPosition(new Chess().fen()); RV.board.setOverlays({}); RV.board.legal = null; RV.setPlayers(new Chess().fen(), {}); }

  function activity() {
    const s = A.session;
    if (A.type === 'puzzle') {
      const title = A.title || 'Problema';
      const prog = s ? `<span class="pill">${s.idx + 1} de ${s.ids.length}</span>` : '';
      return puzzleCard(title, prog) + backRow();
    }
    if (A.type === 'vision') return visionCard();
    if (A.type === 'endgame') return endgameCard();
    if (A.type === 'rep') return repCard();
    if (A.type === 'examResult') return examResult();
    return '';
  }
  const backRow = () => '';

  function menu() {
    const r = rating();
    if (sub === 'mix') {
      const daily = dailyPuzzle(), dd = store.get('dailyDone', {})[today()];
      const due = deckDue().length, errs = myErrors().length;
      return `<div class="tile hero-tile"><div><span class="lbl">Problema del día · dificultad ${daily ? daily.rating : '–'}</span><h3>🔥 ${streak()} ${streak() === 1 ? 'día seguido' : 'días seguidos'}</h3>
          <p class="hint left">${dd === undefined ? 'Un problema nuevo cada día, de tu nivel. Entrenar algo cada día mantiene tu racha.' : dd ? '¡Resuelto a la primera! Vuelve mañana para el siguiente.' : 'Hecho por hoy. Vuelve mañana para el siguiente.'}</p></div>
          <button class="btn ${dd === undefined ? 'primary' : ''}" data-m="daily" type="button">Resolver el problema del día</button></div>
        <div class="tiles"><div class="tile"><span class="lbl">Tu puntuación</span><b class="big">${r}</b></div><div class="tile"><span class="lbl">Para repasar hoy</span><b class="big">${due}</b></div><div class="tile"><span class="lbl">De tus errores</span><b class="big">${errs}</b></div></div>
        <button class="btn primary" data-m="session" type="button">Practicar</button>
        <p class="hint left">Mezcla los problemas que fallaste (repaso espaciado), errores de tus partidas y problemas de tu nivel.</p>`;
    }
    if (sub === 'level') {
      const done = store.get('pzDone', {}), n = Object.keys(done).filter(k => k.startsWith('lc-')).length;
      return `<div class="tiles"><div class="tile"><span class="lbl">Puntuación de problemas</span><b class="big">${r}</b></div><div class="tile"><span class="lbl">Resueltos</span><b class="big">${n}</b></div></div>
        <button class="btn primary" data-m="level" type="button">Problema de mi nivel</button>
        <div class="field"><span class="lbl">O elige dificultad</span><div class="chips">${[600, 900, 1200, 1500, 1800, 2100, 2400].map(x => `<button class="chip" data-lv="${x}" type="button">${x}</button>`).join('')}</div></div>
        <p class="hint left">${RATED.length} problemas de Lichess con puntuación. Tu puntuación sube o baja según aciertes a la primera.</p>`;
    }
    if (sub === 'exam') {
      const goal = store.get('goalElo', Math.min(2400, Math.ceil((r + 300) / 100) * 100));
      const passed = store.get('examPassed', {});
      const next = nextExam(goal, passed);
      return `<div class="empty"><h3>Examen de ELO</h3><p class="hint left">Pon tu meta y examínate nivel a nivel. Cada examen tiene 10 problemas del nivel y una partida contra un bot de ese ELO. Apruebas con 7 problemas bien y ganando la partida (o 9 bien y tablas).</p></div>
        <form class="row" id="goalForm"><label class="lbl" for="goalElo">Mi meta</label><input id="goalElo" class="num-in" type="number" min="500" max="2400" step="100" value="${goal}"><button class="chip" type="submit">Guardar meta</button></form>
        <div class="levels">${levelsTo(goal).map(l => `<span class="pill ${passed[l] ? 'ok' : ''}">${passed[l] ? '✓ ' : ''}${l}</span>`).join('')}</div>
        ${next ? `<button class="btn primary" data-m="exam" data-lv="${next}" type="button">Examinarme de ${next}</button>` : '<p class="msg">¡Aprobaste todos los niveles hasta tu meta! Sube la meta para seguir.</p>'}`;
    }
    if (sub === 'wood') {
      const w = store.get('wood', null);
      if (!w) return `<div class="empty"><h3>Método del pájaro carpintero</h3><p class="hint left">Resuelves un bloque fijo de ${WOOD_N} problemas un poco por debajo de tu nivel y luego lo repites entero varias veces. Cada vuelta deberías ir más rápido: la idea es que los patrones tácticos se vuelvan automáticos.</p></div><button class="btn primary" data-m="woodNew" type="button">Crear mi bloque de ${WOOD_N} problemas</button>`;
      const best = w.cycles.reduce((b, c) => (!b || c.secs < b.secs ? c : b), null);
      return `<div class="tiles"><div class="tile"><span class="lbl">Vueltas</span><b class="big">${w.cycles.length}</b></div><div class="tile"><span class="lbl">Mejor tiempo</span><b class="big">${best ? fmtT(best.secs) : '–'}</b></div><div class="tile"><span class="lbl">Último</span><b class="big">${w.cycles.length ? fmtT(w.cycles[w.cycles.length - 1].secs) : '–'}</b></div></div>
        ${w.cycles.length ? `<div class="bars">${w.cycles.map((c, i) => `<div class="barrow"><span>Vuelta ${i + 1}</span><i style="--w:${Math.min(100, c.secs / (w.cycles[0].secs || 1) * 100)}%"></i><b>${fmtT(c.secs)} · ${c.errors} fallos</b></div>`).join('')}</div>` : ''}
        <button class="btn primary" data-m="wood" type="button">${w.cur ? `Continuar la vuelta (${w.cur.idx + 1} de ${w.ids.length})` : `Empezar la vuelta ${w.cycles.length + 1}`}</button>
        <p class="hint left">${w.cycles.length ? `Objetivo de esta vuelta: bajar de ${fmtT(Math.max(30, Math.round((best ? best.secs : 600) * 0.85)))} sin fallar más.` : 'Intenta resolverlos todos sin prisa la primera vez; en las siguientes vueltas, cada vez más rápido.'}</p>
        <button class="link left" data-m="woodReset" type="button">Bloque nuevo</button>`;
    }
    if (sub === 'vision') {
      const best = store.get('visionBest', {});
      return `<div class="empty"><h3>Visión de tablero</h3><p class="hint left">Aparece el nombre de una casilla y tienes que pulsarla en el tablero. 30 segundos. Entrena para leer partidas y calcular sin perderte.</p></div>
        <div class="tiles"><div class="tile"><span class="lbl">Récord con blancas</span><b class="big">${best.w || 0}</b></div><div class="tile"><span class="lbl">Récord con negras</span><b class="big">${best.b || 0}</b></div></div>
        <div class="chips"><button class="btn primary" data-vis="w" type="button">Con blancas abajo</button><button class="btn" data-vis="b" type="button">Con negras abajo</button><button class="btn" data-vis="r" type="button">Al azar</button></div>`;
    }
    if (sub === 'errors') {
      const e = myErrors();
      if (!e.length) return `<div class="empty"><h3>Aprende de tus errores</h3><p class="hint left">Aún no hay errores para practicar. Busca tu usuario y analiza una partida. También puedes analizar varias desde Progreso.</p></div><button type="button" class="btn primary" data-open="find">Buscar partidas</button>`;
      const g = { blunder: 0, mistake: 0, miss: 0 }; e.forEach(x => g[x.cls] = (g[x.cls] || 0) + 1);
      return `<div class="empty"><h3>Aprende de tus errores</h3><p class="hint left">${e.length} posiciones de tus partidas: errores graves (${g.blunder}), errores (${g.mistake}) y omisiones (${g.miss || 0}). Si fallas, la jugada se queda en el tablero y ves cómo te la castigaría el rival.</p></div><button class="btn primary" data-m="errors" type="button">Practicar · ${Math.min(10,e.length)}</button>`;
    }
    if (sub === 'puzzles') {
      const done = store.get('pzDone', {}), n = MASTER.filter(p => done[p.id]).length;
      return `<div class="empty"><h3>Problemas de maestros</h3><p class="hint left">${MASTER.length} posiciones de partidas clásicas y de maestros, verificadas con Stockfish. Llevas ${n}.</p></div>
        <div class="chips"><button class="btn primary" data-m="master" type="button">Siguiente problema</button><button class="btn" data-m="masterRandom" type="button">Problema al azar</button></div>
        <div class="o-results">${MASTER.slice(0, 63).map((p, i) => `<button class="o-row" type="button" data-mp="${i}">${done[p.id] ? (done[p.id].ok ? '✓ ' : '· ') : ''}<b>${esc(p.game || 'Partida')}</b><small>${esc(p.players || '')} ${esc(p.year || '')}</small></button>`).join('')}</div>`;
    }
    if (sub === 'endgames') {
      const done = store.get('egDone', {});
      return `<div class="empty"><h3>Finales básicos</h3><p class="hint left">Juega contra Stockfish a máxima fuerza. Consigue el objetivo en el número de jugadas indicado.</p></div>
        <div class="o-results">${D.endgames.map((e, i) => `<button class="o-row" type="button" data-eg="${i}">${done[e.id] ? '✓ ' : ''}<b>${esc(e.title)}</b><small>${e.goal === 'mate' ? 'Da mate' : e.goal === 'promote' ? 'Corona' : 'Haz tablas'} en ${e.limit} jugadas</small></button>`).join('')}</div>`;
    }
    if (sub === 'rep') {
      const R = store.get('rep', { w: [], b: [] });
      if (!R.w.length && !R.b.length) return `<div class="empty"><h3>Repertorio</h3><p class="hint left">Aún no tienes líneas guardadas. Ve a Aperturas, juega la línea que quieras y pulsa «Guardar con blancas» o «con negras».</p></div><button class="btn" data-m="toOpenings" type="button">Ir a Aperturas</button>`;
      return `<div class="empty"><h3>Repertorio</h3><p class="hint left">El rival elige respuestas de tu repertorio y tú tienes que jugar tus jugadas.</p></div>
        <div class="chips">${R.w.length ? `<button class="btn primary" data-rep="w" type="button">Practicar con blancas (${R.w.length})</button>` : ''}${R.b.length ? `<button class="btn" data-rep="b" type="button">Practicar con negras (${R.b.length})</button>` : ''}</div>`;
    }
    return '';
  }

  function bindMenu() {
    pane.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const m = b.dataset.m;
      if (m === 'back') { if (A && A.leaveHook) A.leaveHook(); if (A && A.timer) clearInterval(A.timer); A = null; idleBoard(); render(); }
      if (m === 'grid') { sub = null; render(); }
      if (m === 'daily') startDaily();
      if (m === 'focus') startSession('focus');
      if (m === 'session') startSession('mix');
      if (m === 'errors') startSession('errors');
      if (m === 'level') startLevel(rating());
      if (m === 'exam') startExam(+b.dataset.lv);
      if (m === 'woodNew' || m === 'woodReset') { if (m === 'woodReset' && !RV.confirmTwice(b)) return; const ids = shuffle(near(rating() - 200, 200, false)).slice(0, WOOD_N).map(p => p.id); store.set('wood', { ids, cycles: [], cur: null }); render(); }
      if (m === 'wood') startWood();
      if (m === 'master') startMaster(nextMaster());
      if (m === 'masterRandom') startMaster(MASTER[Math.floor(Math.random() * MASTER.length)]);
      if (m === 'toOpenings') RV.setView('openings');
    });
    pane.querySelectorAll('[data-lv]:not([data-m])').forEach(b => b.onclick = () => startLevel(+b.dataset.lv));
    pane.querySelectorAll('[data-mp]').forEach(b => b.onclick = () => startMaster(MASTER[+b.dataset.mp]));
    pane.querySelectorAll('[data-eg]').forEach(b => b.onclick = () => startEndgame(D.endgames[+b.dataset.eg]));
    pane.querySelectorAll('[data-vis]').forEach(b => b.onclick = () => startVision(b.dataset.vis === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : b.dataset.vis));
    pane.querySelectorAll('[data-rep]').forEach(b => b.onclick = () => startRep(b.dataset.rep));
    const gf = $('goalForm'); if (gf) gf.onsubmit = e => { e.preventDefault(); const v = Math.round(+$('goalElo').value / 100) * 100; if (v >= 500 && v <= 2400) { store.set('goalElo', v); render(); } };
    pane.querySelectorAll('[data-x]').forEach(b => b.onclick = () => xAction(b.dataset.x, b));
  }

  /* ---------- problema del día, sesión, nivel ---------- */
  function dailyPuzzle() {
    const key = today(), saved = store.get('dailyPick', {});
    const fixed = saved?.day === key && RATED.find(p=>p.id===saved.id);
    if (fixed) return fixed;
    const pool = near(rating(), 200, false);
    if (!pool.length) return null;
    let h = 0; for (const c of today()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const pick = pool[h % pool.length];
    store.set('dailyPick',{day:key,id:pick.id});
    return pick;
  }
  function startDaily() {
    const pz = dailyPuzzle(); if (!pz) return;
    A = null;
    startPuzzle(pz, { rated: store.get('dailyDone', {})[today()] === undefined, onDone: r => { const d = store.get('dailyDone', {}); if (d[today()] === undefined) { d[today()] = r.ok; store.set('dailyDone', d); } }, onFail: () => { const d = store.get('dailyDone', {}); if (d[today()] === undefined) { d[today()] = false; store.set('dailyDone', d); } }, again: () => startLevel(rating()) });
    A.sub = sub; A.title = 'Problema del día'; render();
  }
  function startSession(kind) {
    let ids;
    if (kind === 'focus') ids = (personalPlan()[0]?.list || []).slice(0,5).map(e=>e.id);
    else if (kind === 'errors') ids = personalPlan().flatMap(g=>g.list).slice(0, 10).map(p => p.id);
    else {
      const due = deckDue().map(x => x.id).filter(byId);
      const errs = shuffle(myErrors()).slice(0, 3).map(p => p.id);
      const lv = shuffle(near(rating())).map(p => p.id);
      ids = [...new Set([...due.slice(0, 5), ...errs, ...lv])].slice(0, 10);
    }
    if (!ids.length) { RV.toast('No hay problemas para esta sesión'); return; }
    runSession({ ids, idx: 0, ok: 0, kind, t0: Date.now() });
  }
  function runSession(s) {
    if (s.idx >= s.ids.length) {
      A = { type: 'examResult', sub, session: s, summary: true }; RV.sound('done'); render(); return;
    }
    const pz = byId(s.ids[s.idx]);
    if (!pz) { s.idx++; return runSession(s); }
    const next = () => { s.idx++; runSession(s); };
    startPuzzle(pz, { next, skip: next, onDone: r => { if (r.ok) s.ok++; } });
    A.sub = sub; A.session = s; A.title = s.kind === 'errors' ? 'Aprende de tus errores' : 'Sesión de entrenamiento'; render();
  }
  function startLevel(r) {
    const c = near(r);
    const pz = c[Math.floor(Math.random() * c.length)];
    startPuzzle(pz, { next: () => startLevel(rating()), again: () => startLevel(rating()) });
    A.sub = sub; A.title = 'Problema por nivel'; render();
  }
  function nextMaster() { const done = store.get('pzDone', {}); return MASTER.find(p => !done[p.id]) || MASTER[Math.floor(Math.random() * MASTER.length)]; }
  function startMaster(pz) {
    startPuzzle(pz, { rated: false, next: () => startMaster(nextMaster()) });
    A.sub = sub; A.title = pz.src === 'classic' ? 'Partida clásica' : 'Problema de maestros'; render();
  }

  /* ---------- examen ---------- */
  const levelsTo = goal => { const out = []; for (let l = 600; l <= goal; l += 200) out.push(l); if (out[out.length - 1] !== goal) out.push(goal); return out; };
  const nextExam = (goal, passed) => levelsTo(goal).find(l => !passed[l]);
  function startExam(level) {
    const ids = shuffle(RATED.filter(p => Math.abs(p.rating - level) <= 120)).slice(0, 10).map(p => p.id);
    const s = { ids, idx: 0, ok: 0, results: [], level, exam: true };
    examStep(s);
  }
  function examStep(s) {
    if (s.idx >= s.ids.length) {
      A = { type: 'examResult', sub, session: s, stage: s.ok >= 7 ? 'game' : 'done' }; if (s.ok < 7) RV.sound('fail'); render(); return;
    }
    const pz = byId(s.ids[s.idx]);
    const next = () => { s.results[s.idx] = !!s.results[s.idx]; s.idx++; examStep(s); };
    startPuzzle(pz, { rated: false, deck: false, next, giveUp: 'No lo sé, siguiente', onDone: r => { s.results[s.idx] = r.ok; if (r.ok) s.ok++; } });
    A.sub = sub; A.session = s; A.title = `Examen ${s.level} · Parte 1 · Táctica`; render();
  }
  function examResult() {
    const s = A.session;
    if (A.summary) return `<div class="coach"><div class="head"><b>Sesión terminada</b></div><p>${s.ok} de ${s.ids.length} a la primera${s.t0 ? ' en ' + fmtT((Date.now() - s.t0) / 1000) : ''}. Puntuación ${rating()}.</p><div class="actions"><button class="chip accent" data-x="again" type="button">Otra sesión</button><button class="chip" data-m="back" type="button">${ICON('back')}Volver</button></div></div>`;
    const tac = s.ok, perf = s.level + (tac - 6) * 60;
    if (A.stage === 'game') return `<div class="coach"><div class="head"><b>Examen de nivel ${s.level}</b></div><p>Parte 1 · Táctica: <b>${tac} de ${s.ids.length}</b> ${tac >= 7 ? '✓' : '✗ (hacían falta 7)'}.</p><p>Parte 2 · Partida contra un bot de <b>${s.level}</b>, sin deshacer ni pistas. Tienes que ganar${tac >= 9 ? ' (con 9 o más, tablas también vale)' : ''}.</p><div class="pills">${s.results.map(r => `<span class="pill ${r ? 'ok' : 'bad'}">${r ? '✓' : '✗'}</span>`).join('')}</div><div class="actions"><button class="chip accent" data-x="examGame" type="button">Jugar la partida del examen</button></div></div>`;
    const passed = (tac >= 7 && s.game === 'win') || (tac >= 9 && s.game === 'draw');
    return `<div class="coach"><div class="head"><b>Resultado del examen de nivel ${s.level}</b></div><p>${passed ? '¡Aprobado!' : 'Esta vez no.'} Táctica ${tac}/10 · Partida: <b>${s.game === 'win' ? 'ganada ✓' : s.game === 'draw' ? 'tablas' : s.game ? 'perdida ✗' : 'no se juega (hacían falta 7 problemas)'}</b></p><p class="hint left">Tu táctica en este examen equivale a un nivel de unos <b>${perf}</b>.${passed ? '' : tac < 7 ? ' Practica en «Por nivel» y vuelve a intentarlo.' : ' La táctica ya está: ahora toca convertir la ventaja en la partida.'}</p><div class="actions"><button class="chip accent" data-x="examAgain" type="button">${passed ? 'Siguiente nivel' : 'Repetir examen'}</button><button class="chip" data-m="back" type="button">${ICON('back')}Volver</button></div></div>`;
  }
  function xAction(x) {
    const s = A && A.session;
    if (x === 'again') startSession(s.kind);
    if (x === 'examGame') {
      const color = Math.random() < 0.5 ? 'w' : 'b';
      const exam = A;
      window.RV.modes.play.startGame({ color, elo: s.level, style: 'balanced', warn: false, exam: true, onEnd: res => { s.game = res; const passed = (s.ok >= 7 && res === 'win') || (s.ok >= 9 && res === 'draw'); if (passed) { const p = store.get('examPassed', {}); p[s.level] = true; store.set('examPassed', p); } exam.stage = 'done'; A = exam; sub = 'exam'; } });
    }
    if (x === 'examAgain') { const goal = store.get('goalElo', 1200); const nx = nextExam(goal, store.get('examPassed', {})); if (nx) startExam(nx); else { A = null; render(); } }
  }

  /* ---------- Repetición por ciclos ---------- */
  function startWood() {
    const w = store.get('wood');
    if (!w.cur) w.cur = { idx: 0, t0: Date.now(), errors: 0, elapsed: 0 };
    w.cur.t0 = Date.now();
    store.set('wood', w);
    woodStep();
  }
  function woodStep() {
    const w = store.get('wood');
    if (w.cur.idx >= w.ids.length) {
      const secs = Math.round(w.cur.elapsed + (Date.now() - w.cur.t0) / 1000);
      w.cycles.push({ secs, errors: w.cur.errors, t: Date.now() }); w.cur = null; store.set('wood', w);
      A = null; RV.sound('done'); RV.toast(`Vuelta terminada en ${fmtT(secs)}`); render(); return;
    }
    const pz = byId(w.ids[w.cur.idx]);
    if (!pz) { w.cur.idx++; store.set('wood',w); return woodStep(); }
    const next = () => { const ww = store.get('wood'); ww.cur.idx++; store.set('wood', ww); woodStep(); };
    startPuzzle(pz, { rated: false, deck: false, next, onFail: () => { const ww = store.get('wood'); ww.cur.errors++; store.set('wood', ww); } });
    A.sub = sub; A.title = `Repetición por ciclos · vuelta ${w.cycles.length + 1}`; A.session = { idx: w.cur.idx, ids: w.ids };
    A.leaveHook = () => { const ww = store.get('wood'); if (ww && ww.cur) { ww.cur.elapsed += (Date.now() - ww.cur.t0) / 1000; ww.cur.t0 = Date.now(); store.set('wood', ww); } };
    render();
  }

  /* ---------- visión de tablero ---------- */
  function startVision(color) {
    RV.setFlip(color === 'b');
    A = { type: 'vision', sub, color, score: 0, miss: 0, endAt: Date.now() + 30000, target: randSq(), status: 'play' };
    RV.board.setPosition('8/8/8/8/8/8/8/8 w - - 0 1'); RV.board.setOverlays({}); RV.board.legal = null;
    $('pTop').innerHTML = ''; $('pBot').innerHTML = '';
    render();
    clearInterval(A.timer);
    A.timer = setInterval(() => {
      if (!A || A.type !== 'vision') return;
      const left = Math.max(0, Math.ceil((A.endAt - Date.now()) / 1000));
      const el = $('visLeft'); if (el) el.textContent = left;
      if (left <= 0) { clearInterval(A.timer); A.status = 'end'; const b = store.get('visionBest', {}); if (A.score > (b[A.color] || 0)) { b[A.color] = A.score; store.set('visionBest', b); A.record = true; } markDay(); RV.sound('done'); render(); }
    }, 200);
  }
  const randSq = () => 'abcdefgh'[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8));
  function visionCard() {
    if (A.status === 'play') return `<div class="coach vision"><div class="head"><b>Visión · ${A.color === 'w' ? 'blancas' : 'negras'} abajo</b></div><p class="vision-target" id="visTarget">${A.target}</p><p class="hint">Pulsa esa casilla. Quedan <b id="visLeft">30</b> s · aciertos <b>${A.score}</b> · fallos ${A.miss}</p></div>${backRow()}`;
    return `<div class="coach"><div class="head"><b>${A.score} aciertos${A.record ? ' · ¡récord!' : ''}</b></div><p>${A.miss} fallos. Récord con ${A.color === 'w' ? 'blancas' : 'negras'}: ${store.get('visionBest', {})[A.color] || 0}.</p><div class="actions"><button class="chip accent" data-vis="${A.color}" type="button">Otra vez</button><button class="chip" data-m="back" type="button">${ICON('back')}Volver</button></div></div>`;
  }
  RV.board.el.addEventListener('pointerdown', e => {
    if (RV.mode !== mod || !A || A.type !== 'vision' || A.status !== 'play') return;
    const sq = RV.board.sqAt(e.clientX, e.clientY); if (!sq) return;
    const ok = sq === A.target;
    if (ok) { A.score++; RV.sound('move'); } else { A.miss++; RV.sound('fail'); }
    RV.board.setOverlays({ last: null, sacrifice: [], arrows: [], badge: { sq, cls: ok ? 'best' : 'blunder' } });
    A.target = randSq();
    const t = $('visTarget'); if (t) { t.textContent = A.target; t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump'); }
    const hint = pane.querySelector('.vision .hint'); if (hint) hint.innerHTML = `Pulsa esa casilla. Quedan <b id="visLeft">${Math.max(0, Math.ceil((A.endAt - Date.now()) / 1000))}</b> s · aciertos <b>${A.score}</b> · fallos ${A.miss}`;
  });

  /* ---------- finales contra Stockfish ---------- */
  function startEndgame(lesson) {
    const color = lesson.color || 'w';
    A = { type: 'endgame', sub, lesson, color, chess: new Chess(lesson.fen), userMoves: 0, status: 'play', msg: '', busy: false };
    RV.setFlip(color === 'b');
    drawEnd(false);
    render();
    if (A.chess.turn() !== color) engineReply();
  }
  function drawEnd(animate, last) {
    const g = A.chess;
    RV.board.setPosition(g.fen(), { animate, move: animate && last ? { from: last.from, to: last.to, rook: RV.rookOf(last) } : null });
    RV.board.setOverlays({ last, check: RV.checkSquare(g) });
    RV.board.legal = A.status === 'play' && !A.busy && g.turn() === A.color ? sq => g.moves({ square: sq, verbose: true }).map(m => ({ sq: m.to, capture: !!m.captured })) : null;
    RV.setPlayers(g.fen(), A.color === 'w' ? { w: { name: 'Tú' }, b: { name: 'Stockfish' } } : { b: { name: 'Tú' }, w: { name: 'Stockfish' } });
  }
  function endCheck(last) {
    const L = A.lesson, g = A.chess;
    if (L.goal === 'mate' && g.isCheckmate() && g.turn() !== A.color) return win('¡Mate! Lección superada.');
    if (L.goal === 'promote' && last && last.promotion && last.color === A.color) return win('¡Coronaste! Lección superada.');
    if (L.goal === 'promote' && !g.board().flat().some(p => p && p.type === 'p' && p.color === A.color)) return lose('Perdiste el peón.');
    if (g.isCheckmate() && g.turn() !== A.color) return win('¡Mate! Lección superada.');
    if (g.isCheckmate()) return lose('Te dieron mate.');
    if (g.isDraw() || g.isStalemate()) return L.goal === 'draw' ? win('¡Tablas! Defensa conseguida.') : lose(g.isStalemate() ? 'Ahogado: son tablas. Deja siempre una casilla libre al rey rival.' : 'La partida terminó en tablas.');
    if (A.userMoves >= L.limit && g.turn() === A.color) return L.goal === 'draw' ? win(`Aguantaste ${L.limit} jugadas. ¡Defensa conseguida!`) : lose(`Se acabaron las ${L.limit} jugadas. Inténtalo de nuevo con un plan más directo.`);
    return false;
  }
  function win(msg) { A.status = 'won'; A.msg = msg; const d = store.get('egDone', {}); d[A.lesson.id] = true; store.set('egDone', d); markDay(); RV.sound('success'); drawEnd(false); render(); return true; }
  function lose(msg) { A.status = 'lost'; A.msg = msg; RV.sound('fail'); drawEnd(false); render(); return true; }
  async function engineReply() {
    A.busy = true; render();
    const me = A;
    let r;
    try { r = await RV.pool.live(A.chess.fen(), 16); }
    catch {
      if (A===me) { A.busy=false; A.msg='El motor se detuvo. Reinicia el ejercicio para volver a intentarlo.'; render(); }
      return;
    }
    if (A !== me || A.status !== 'play') return;
    const u = r.lines[0] && r.lines[0].pv[0];
    let m = null;
    if (u) m = A.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    A.busy = false;
    if (m) RV.moveSound(m);
    drawEnd(true, m);
    if (!endCheck(m)) render();
  }
  function endgameMove(from, to) {
    if (A.status !== 'play' || A.busy) return;
    let m; try { m = A.chess.move({ from, to, promotion: window.PROMO || 'q' }); } catch { return; }
    A.userMoves++;
    RV.moveSound(m);
    drawEnd(true, m);
    if (endCheck(m)) return;
    engineReply();
  }
  function endgameCard() {
    const L = A.lesson;
    return `<div class="coach"><div class="head"><b>${esc(L.title)}</b><span class="pill head-r">${L.goal === 'mate' ? 'Da mate' : L.goal === 'promote' ? 'Corona' : 'Haz tablas'} · ${A.userMoves}/${L.limit}</span></div><p>${esc(L.text)}</p>${A.msg ? `<p class="msg">${esc(A.msg)}</p>` : A.busy ? '<p class="hint left">Stockfish piensa…</p>' : `<p class="hint left">Te toca. Jugadas usadas: ${A.userMoves} de ${L.limit}.</p>`}<div class="actions">${A.status !== 'play' ? `<button class="chip accent" data-x2="retry" type="button">${ICON('refresh')}Reintentar</button>` : '<button class="chip" data-x2="retry" type="button">Reiniciar</button>'}</div></div>${backRow()}`;
  }

  /* ---------- repertorio ---------- */
  function startRep(color) {
    const lines = store.get('rep', { w: [], b: [] })[color];
    A = { type: 'rep', sub, color, lines, chess: new Chess(), hist: [], status: 'play', msg: 'El rival elige una respuesta de tu repertorio…', ok: 0, bad: 0 };
    RV.setFlip(color === 'b');
    drawRep(false);
    render();
    if (color === 'b') scheduleRep(500);
  }
  const matching = () => A.lines.filter(l => l.moves.length > A.hist.length && A.hist.every((s, i) => l.moves[i] === s));
  function drawRep(animate, last, extra = {}) {
    const g = A.chess;
    RV.board.setPosition(g.fen(), { animate, move: animate && last ? { from: last.from, to: last.to, rook: RV.rookOf(last) } : null });
    RV.board.setOverlays({ last, check: RV.checkSquare(g), ...extra });
    RV.board.legal = A.status === 'play' && g.turn() === A.color ? sq => g.moves({ square: sq, verbose: true }).map(m => ({ sq: m.to, capture: !!m.captured })) : null;
    RV.setPlayers(g.fen(), A.color === 'w' ? { w: { name: 'Tú' }, b: { name: 'Repertorio' } } : { b: { name: 'Tú' }, w: { name: 'Repertorio' } });
  }
  function scheduleRep(ms) {
    const attempt = A;
    setTimeout(()=>{ if(A===attempt && RV.mode===mod) repOpp(); },ms);
  }
  function repOpp() {
    if (!A || A.type !== 'rep') return;
    const cands = matching();
    if (!cands.length) { A.status = 'end'; A.msg = '¡Línea completada! Pulsa «Otra línea» para seguir.'; markDay(); RV.sound('success'); drawRep(false); render(); return; }
    const l = cands[Math.floor(Math.random() * cands.length)];
    const m = A.chess.move(l.moves[A.hist.length]); A.hist.push(m.san); RV.moveSound(m);
    A.msg = 'Juega la jugada de tu repertorio.';
    if (!matching().length) { A.status = 'end'; A.msg = '¡Línea completada!'; markDay(); RV.sound('success'); }
    drawRep(true, m); render();
  }
  function repMove(from, to) {
    if (A.status !== 'play') return;
    const cands = matching();
    const g = new Chess(A.chess.fen());
    let m; try { m = g.move({ from, to, promotion: window.PROMO || 'q' }); } catch { return; }
    const expected = [...new Set(cands.map(l => l.moves[A.hist.length]))];
    if (!expected.length) { A.msg = 'Esta posición no está en tu repertorio.'; render(); return; }
    if (expected.includes(m.san)) {
      A.chess.move(m.san); A.hist.push(m.san); A.ok++; RV.moveSound(m);
      drawRep(true, m, { badge: { sq: m.to, cls: 'book' } });
      if (!matching().length) return repOpp();
      A.msg = 'Correcto.'; render();
      scheduleRep(550);
    } else {
      A.bad++; RV.sound('fail');
      const e = new Chess(A.chess.fen()).move(expected[0]);
      drawRep(false, null, { arrows: [{ from: e.from, to: e.to, kind: 'best' }] });
      A.msg = `En tu repertorio aquí juegas ${RV.es(expected.join(' o '))}.`; render();
    }
  }
  function repCard() {
    return `<div class="coach"><div class="head"><b>Repertorio con ${A.color === 'w' ? 'blancas' : 'negras'}</b><span class="pill head-r">✓ ${A.ok} · ✗ ${A.bad}</span></div><p>${esc(A.msg)}</p><p class="line">${esc(A.hist.map(RV.es).join(' '))}</p><div class="actions"><button class="chip accent" data-x2="repNext" type="button">Otra línea</button></div></div>${backRow()}`;
  }

  pane.addEventListener('click', e => {
    const b = e.target.closest('[data-x2]'); if (!b || !A) return;
    if (b.dataset.x2 === 'retry') startEndgame(A.lesson);
    if (b.dataset.x2 === 'repNext') startRep(A.color);
  });

  const mod = {
    enter() {
      RV.showEval(false);
      if (A && A.type === 'puzzle') { RV.setFlip(A.pz.color === 'b'); drawPuzzle(false, null); }
      else if (A && A.type === 'endgame') { RV.setFlip(A.color === 'b'); drawEnd(false); }
      else if (A && A.type === 'rep') { RV.setFlip(A.color === 'b'); drawRep(false); }
      else if (A && A.type === 'examResult') { /* vuelve del examen */ }
      else { A = null; idleBoard(); }
      render();
    },
    leave() { if (A?.type==='rep' || A?.type==='endgame' && A.busy || A?.type === 'puzzle' && A.busy) { A = null; RV.board.legal = null; } if (A && A.leaveHook) A.leaveHook(); if (A && A.type === 'vision') { clearInterval(A.timer); A = null; } },
    onMove(from, to) {
      if (!A) return;
      if (A.type === 'puzzle') return puzzleMove(from, to);
      if (A.type === 'endgame') return endgameMove(from, to);
      if (A.type === 'rep') return repMove(from, to);
    },
    nav() { },
    flip() { },
    get state() { return A; },
    wantsNav: () => false,
    streak, rating,
    dailyPuzzle,
    dailyDone: () => store.get('dailyDone', {})[today()] !== undefined,
    daily() { sub = null; startDaily(); },
    home() { if (A && A.leaveHook) A.leaveHook(); if (A && A.timer) clearInterval(A.timer); A = null; sub = null; idleBoard(); render(); },
    openSub(k) { A = null; sub = k; idleBoard(); render(); },
    coach(){sub='errors';startSession('focus');},
    plan:personalPlan,
    errorCount: () => myErrors().length,
  };
  RV.register('train', mod);
})();
