/* Jugar contra el bot: ELO 400–3000, estilos, imitar a un rival, avisos con deshacer, pistas, premove y entrenador. */
(function () {
  const { Chess } = window.ChessLib;
  const RV = window.RV, C = window.Classifier, T = window.Tactics;
  const $ = RV.$, esc = RV.esc;
  const pane = $('panePlay');

  const STYLE = { balanced: 'Equilibrado', aggressive: 'Agresivo', positional: 'Posicional', trickster: 'Tramposo', rival: 'Rival' };
  const TRAPS = [
    ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'],
    ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'],
    ['e4', 'e5', 'Bc4', 'Nc6', 'Qf3', 'Nd4', 'Qxf7#'],
    ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#'],
    ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2', 'fxg1=N+'],
    ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6', 'Bg5', 'a6', 'Na3', 'b5'],
    ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6'],
    ['d4', 'Nf6', 'Bg5', 'Ne4', 'Bf4', 'c5', 'f3', 'Qa5+'],
  ];

  let P = null;           // partida en curso
  let botEng = null;
  const cfg = Object.assign({ elo: 1200, color: 'w', style: 'balanced', rival: '', warn: true, showEval: false }, RV.store.get('playCfg', {}));
  const saveCfg = () => RV.store.set('playCfg', cfg);

  function strength(elo) {
    if (elo >= 3000) return { limit: false, skill: 20, movetime: 1500, rand: 0, depth: 22 };
    if (elo >= 1350) return { limit: true, elo: Math.min(3190, elo), movetime: elo >= 2600 ? 1200 : 700, rand: 0, depth: 20 };
    const t = (1350 - elo) / 950;
    return { limit: false, skill: 0, depth: Math.max(1, Math.round(1 + 4 * (1 - t))), movetime: 0, rand: 0.45 * Math.pow(Math.max(0, t), 1.5) };
  }

  /* ---------- rivales sacados de tus partidas analizadas ---------- */
  function rivals() {
    const me = (RV.S.user || '').toLowerCase(), m = new Map();
    for (const h of RV.getHist()) {
      const white = (h.white || '').toLowerCase() === me, black = (h.black || '').toLowerCase() === me;
      if (!white && !black) continue;
      const name = white ? h.black : h.white, elo = +(white ? h.be : h.we) || 0;
      const k = (name || '').toLowerCase();
      const o = m.get(k) || { name, n: 0, elos: [], games: [] };
      o.n++; if (elo) o.elos.push(elo); o.games.push({ pgn: h.pgn, color: white ? 'b' : 'w' });
      m.set(k, o);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }
  function rivalBook(r) {
    const book = new Map();
    for (const gm of r.games) {
      try {
        const g = new Chess(); g.loadPgn(gm.pgn);
        const hist = g.history({ verbose: true }).slice(0, 24);
        const b = new Chess();
        for (const mv of hist) {
          if (mv.color === gm.color) { const k = b.fen().split(' ').slice(0, 4).join(' '); const arr = book.get(k) || []; arr.push(mv.san); book.set(k, arr); }
          b.move(mv.san);
        }
      } catch { /* PGN raro */ }
    }
    return book;
  }

  const BOTS = [
    { name: 'Novato', elo: 600, color: '#9cc7e8' }, { name: 'Aficionado', elo: 900, color: '#a7d38a' },
    { name: 'Club', elo: 1200, color: '#e8c87a' }, { name: 'Fuerte', elo: 1500, color: '#e8a36f' },
    { name: 'Experto', elo: 1800, color: '#e07f7f' }, { name: 'Maestro', elo: 2200, color: '#c08ee0' },
  ];
  /* ---------- configuración ---------- */
  function renderSetup() {
    const rv = rivals();
    setTimeout(() => RV.refreshNav && RV.refreshNav());
    pane.innerHTML = `
      <div class="studio play-studio">
        <header class="foyer"><div><small>Partida contra el motor</small><h1>Jugar</h1></div><button class="btn" id="customStart">Desde una posición</button></header>
        <div class="play-layout"><div class="play-options">
        <section class="studio-card"><h3>Elige tu rival</h3>
          <div class="bots">${BOTS.map(b => `<button class="bot${cfg.elo === b.elo ? ' on' : ''}" type="button" data-elo="${b.elo}"><span class="bav" style="background:${b.color}">${b.elo >= 3000 ? 'SF' : b.name[0]}</span><span><b>${b.name}</b><small>${b.elo >= 3000 ? 'Máxima fuerza' : 'ELO ' + b.elo}</small></span></button>`).join('')}</div>
          <div class="custom-elo"><span class="lbl">Otro nivel</span><input type="range" id="pElo" min="400" max="3000" step="50" value="${cfg.elo}"><b id="pEloVal">${cfg.elo >= 3000 ? 'Máx.' : cfg.elo}</b></div></section>
        <div class="field studio-card"><h3>Estilo de juego</h3>
          <select id="pStyle">${[['balanced', 'Equilibrado: juega lo que dice el motor'], ['aggressive', 'Agresivo: busca jaques, capturas y ataque al rey'], ['positional', 'Posicional: jugadas tranquilas y buen centro'], ['trickster', 'Tramposo: intenta trampas de apertura'], ['rival', 'Imitar a un rival de tus partidas']].map(([v, l]) => `<option value="${v}"${cfg.style === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <select id="pRival" ${cfg.style === 'rival' && rv.length ? '' : 'hidden'}>${rv.map(r => `<option value="${esc(r.name)}"${cfg.rival === r.name ? ' selected' : ''}>${esc(r.name)} · ${r.n} ${r.n > 1 ? 'partidas' : 'partida'}${r.elos.length ? ' · ' + Math.round(r.elos.reduce((a, b) => a + b, 0) / r.elos.length) : ''}</option>`).join('')}</select>
          <p class="hint left" id="pRivalHint" ${cfg.style === 'rival' ? '' : 'hidden'}>${rv.length ? 'El bot repite las aperturas de tu rival y juega con su ELO.' : 'Primero analiza partidas tuyas: el bot aprende las aperturas de tus rivales.'}</p>
        </div>
        </div><aside class="studio-card studio-feature">
        <div class="opponent"><span class="rival-art" aria-hidden="true">♞</span><div><small>Stockfish</small><h2 id="rivalTitle"></h2></div></div>
        <div class="field"><span class="lbl">Juegas con</span><div class="seg wide" id="pColor">${[['w', 'Blancas'], ['b', 'Negras'], ['r', 'Al azar']].map(([v, l]) => `<button type="button" data-v="${v}" class="${cfg.color === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <h3>Ayudas</h3>
        <label class="check"><input type="checkbox" id="pWarn" ${cfg.warn ? 'checked' : ''}> Avisar de errores y permitir deshacer</label>
        <label class="check"><input type="checkbox" id="pEval" ${cfg.showEval ? 'checked' : ''}> Mostrar la barra de evaluación</label>
        <button class="btn primary block" id="pStart" type="button" style="height:48px;font-size:17px">Empezar partida</button>
        <p class="hint left">Al terminar podrás revisar cada jugada con el entrenador.</p>
        </aside></div>
      </div>`;
    $('customStart').onclick=()=>{RV.setView('openings');RV.modes.openings.edit();};
    const syncRival=()=>{
      const imitation=cfg.style==='rival';
      const r=rv.find(x=>x.name===cfg.rival)||rv[0];
      const linked=imitation&&r?.elos.length;
      $('rivalTitle').textContent=imitation&&r?r.name:BOTS.find(b=>b.elo===cfg.elo)?.name||(cfg.elo>=3000?'Máxima fuerza':'Elo '+cfg.elo);
      $('pStart').disabled=imitation&&!r;
      pane.querySelectorAll('[data-elo],#pElo').forEach(b=>b.disabled=!!linked);
    };
    syncRival();
    const elo = $('pElo');
    const paintElo = () => { syncRival(); $('pEloVal').textContent = cfg.elo >= 3000 ? 'Máx.' : cfg.elo; previewColor(); pane.querySelectorAll('[data-elo]').forEach(b => b.classList.toggle('on', +b.dataset.elo === cfg.elo)); };
    elo.oninput = () => { cfg.elo = +elo.value; paintElo(); saveCfg(); };
    pane.querySelectorAll('[data-elo]').forEach(b => b.onclick = () => { cfg.elo = +b.dataset.elo; elo.value = cfg.elo; paintElo(); saveCfg(); });
    pane.querySelectorAll('#pColor button').forEach(b => b.onclick = () => { cfg.color = b.dataset.v; saveCfg(); pane.querySelectorAll('#pColor button').forEach(x => x.classList.toggle('on', x === b)); previewColor(); });
    $('pStyle').onchange = e => { cfg.style = e.target.value; saveCfg(); renderSetup(); };
    const pr = $('pRival'); if (pr) pr.onchange = e => { cfg.rival = e.target.value; syncRival(); saveCfg(); };
    $('pWarn').onchange = e => { cfg.warn = e.target.checked; saveCfg(); };
    $('pEval').onchange = e => { cfg.showEval = e.target.checked; saveCfg(); };
    $('pStart').onclick = () => {
      let color = cfg.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : cfg.color;
      let elo = cfg.elo, rivalB = null, rivalName = null;
      if (cfg.style === 'rival') {
        const r = rivals().find(x => x.name === (cfg.rival || (rivals()[0] || {}).name));
        if (r) { rivalB = rivalBook(r); rivalName = r.name; if (r.elos.length) elo = Math.round(r.elos.reduce((a, b) => a + b, 0) / r.elos.length / 50) * 50; }
      }
      startGame({ color, elo, style: cfg.style, warn: cfg.warn, rivalBook: rivalB, rivalName });
    };
  }
  function previewColor() {
    const c = cfg.color === 'b' ? 'b' : 'w';
    RV.setFlip(c === 'b');
    RV.setPlayers(new Chess().fen(), info(c));
  }

  function info(color, elo = cfg.elo, style = cfg.style, rivalName) {
    const bot = { name: rivalName || (BOTS.find(b => b.elo === elo) || { name: elo >= 3000 ? 'Stockfish' : 'Bot' }).name, elo: elo >= 3000 ? 'Máx.' : elo, tag: style !== 'balanced' && style !== 'rival' ? STYLE[style] : '' };
    const me = { name: 'Tú' };
    return color === 'w' ? { w: me, b: bot } : { w: bot, b: me };
  }

  /* ---------- partida ---------- */
  async function startGame(opts) {
    const gen = (P ? P.gen : 0) + 1;
    P = { ...opts, gen, chess: new Chess(opts.fen), moves: [], fens: [], evals: [], plies: [], view: null, thinking: false, over: null, premove: null, hint: 0, paused: false };
    P.fens.push(P.chess.fen());
    RV.setFlip(P.color === 'b');
    RV.showEval(cfg.showEval && !P.exam);
    renderGame();
    redraw(false);
    if (!botEng) { botEng = new Engine(); await botEng.init(1); }
    await botEng.halt();
    const st = strength(P.elo);
    await botEng.setOption('MultiPV', P.style === 'balanced' || P.style === 'rival' ? 1 : 4);
    if (st.limit) { await botEng.setOption('Skill Level', 20); await botEng.setOption('UCI_LimitStrength', 'true'); await botEng.setOption('UCI_Elo', st.elo); }
    else { await botEng.setOption('UCI_LimitStrength', 'false'); await botEng.setOption('Skill Level', st.skill); }
    botEng.send('ucinewgame');
    evalPos(0);
    if (P.chess.turn() !== P.color) botMove();
  }

  async function evalPos(i) {
    if (!P || P.evals[i]) return P && P.evals[i];
    const me = P;
    const r = await RV.pool.live(P.fens[i], 12);
    if (me !== P) return null;
    P.evals[i] = r;
    if (RV.mode === mod && cfg.showEval && !P.exam && (P.view == null ? P.fens.length - 1 : P.view) === i) RV.setEval(r.eval);
    return r;
  }

  function applyMove(mv) {
    const m = P.chess.move(mv);
    P.moves.push(m); P.fens.push(P.chess.fen());
    P.hint = 0;
    RV.moveSound(m);
    if (P.chess.isGameOver()) finish();
    return m;
  }

  function finish(reason) {
    const g = P.chess;
    let res, text;
    if (reason === 'resign') { res = P.color === 'w' ? '0-1' : '1-0'; text = 'Te rendiste.'; }
    else if (g.isCheckmate()) { const loser = g.turn(); res = loser === 'w' ? '0-1' : '1-0'; text = loser === P.color ? 'Jaque mate. Gana el bot.' : '¡Jaque mate! Ganaste.'; }
    else { res = '1/2-1/2'; text = g.isStalemate() ? 'Tablas por ahogado.' : g.isThreefoldRepetition() ? 'Tablas por repetición.' : g.isInsufficientMaterial() ? 'Tablas por material insuficiente.' : 'Tablas por la regla de 50 jugadas.'; }
    P.over = { res, text };
    P.premove = null;
    RV.sound(res === '1/2-1/2' ? 'move' : ((res === '1-0') === (P.color === 'w') ? 'success' : 'fail'));
    if (P.onEnd) P.onEnd(res === '1/2-1/2' ? 'draw' : ((res === '1-0') === (P.color === 'w') ? 'win' : 'loss'));
  }

  async function botMove() {
    if (!P || P.over || P.paused) return;
    const me = P, gen = P.gen;
    P.thinking = true; renderGame();
    const t0 = Date.now();
    const g = new Chess(P.chess.fen());
    const legal = g.moves({ verbose: true });
    const byUci = u => u && legal.find(m => m.from + m.to + (m.promotion || '') === u || (m.from === u.slice(0, 2) && m.to === u.slice(2, 4)));
    let mv = null;
    // 1) aperturas del rival
    if (P.rivalBook) {
      const opts = P.rivalBook.get(g.fen().split(' ').slice(0, 4).join(' '));
      if (opts && opts.length) { const s = opts[Math.floor(Math.random() * opts.length)]; mv = legal.find(m => m.san === s); }
    }
    // 2) trampas de apertura
    if (!mv && P.style === 'trickster') {
      const hist = P.moves.map(m => m.san);
      const cands = TRAPS.filter(t => t.length > hist.length && hist.every((s, i) => t[i] === s)).map(t => t[hist.length]);
      if (cands.length) { const s = cands[Math.floor(Math.random() * cands.length)]; mv = legal.find(m => m.san === s); }
    }
    // 3) motor con fuerza limitada (+ jugada al azar en niveles bajos)
    if (!mv) {
      const st = strength(P.elo);
      if (st.rand && Math.random() < st.rand) mv = legal[Math.floor(Math.random() * legal.length)];
      else {
        await botEng.halt();
        const lines = await botEng.analyse(g.fen(), st.movetime ? { movetime: st.movetime } : { depth: st.depth });
        if (me !== P || gen !== P.gen) return;
        mv = byUci(lines[0] && lines[0].pv[0]) || legal[0];
        if (P.style !== 'balanced' && P.style !== 'rival' && lines.length > 1) mv = styled(g, lines, byUci) || mv;
      }
    }
    const wait = 450 - (Date.now() - t0);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    if (me !== P || gen !== P.gen || P.over) return;
    applyMove({ from: mv.from, to: mv.to, promotion: mv.promotion });
    P.thinking = false;
    redraw(true);
    renderGame();
    evalPos(P.fens.length - 1);
    // premove pendiente
    if (P.premove && !P.over) {
      const pm = P.premove; P.premove = null;
      const ok = new Chess(P.chess.fen()).moves({ verbose: true }).some(m => m.from === pm.from && m.to === pm.to);
      if (ok) setTimeout(() => { if (P !== me || gen !== P.gen || P.over || RV.mode !== mod) return; window.PROMO = pm.promotion || 'q'; try { userMove(pm.from, pm.to); } finally { window.PROMO = 'q'; } }, 120); else redraw(false);
    }
  }

  // Elige entre las líneas casi igual de buenas la que mejor encaja con el estilo
  function styled(g, lines, byUci) {
    const sgn = g.turn() === 'w' ? 1 : -1;
    const sc = l => (l.eval.type === 'mate' ? sgn * Math.sign(l.eval.value) * (1e5 - Math.abs(l.eval.value)) : sgn * l.eval.value);
    const top = sc(lines[0]);
    const margin = P.elo >= 1800 ? 35 : P.elo >= 1200 ? 70 : 120;
    const ks = RV.kingSquare(g, g.turn() === 'w' ? 'b' : 'w') || 'e8';
    const dist = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(+a[1] - +b[1]));
    let best = null, bv = -1e9;
    for (const l of lines) {
      if (top - sc(l) > margin) continue;
      const m = byUci(l.pv[0]); if (!m) continue;
      let v = 0;
      if (P.style === 'aggressive' || P.style === 'trickster') {
        if (m.san.includes('+')) v += 3; if (m.captured) v += 2; if (dist(m.to, ks) < dist(m.from, ks)) v += 1;
        if (m.piece === 'p' && Math.abs(m.to.charCodeAt(0) - ks.charCodeAt(0)) <= 1) v += 1;
      } else if (P.style === 'positional') {
        if (!m.captured && !m.san.includes('+')) v += 2; if ('cdef'.includes(m.to[0]) && '3456'.includes(m.to[1])) v += 1;
        if (m.piece === 'p' && 'de'.includes(m.to[0])) v += 1; if (m.captured && m.piece !== 'p') v -= 1;
      }
      v += Math.random() * 0.5;
      if (v > bv) { bv = v; best = m; }
    }
    return best;
  }

  async function userMove(from, to) {
    if (!P || P.over) return;
    if (P.view != null) { P.view = null; redraw(false); return; }
    if (P.chess.turn() !== P.color || P.thinking) { // premove
      if (P.exam) return;
      P.premove = { from, to, promotion: window.PROMO || 'q' }; redraw(false); RV.toast('Premove guardado. Clic derecho para cancelar.');
      return;
    }
    let m;
    try { m = new Chess(P.chess.fen()).move({ from, to, promotion: window.PROMO || 'q' }); } catch { return; }
    if (!m) return;
    const i = P.moves.length;
    applyMove({ from, to, promotion: m.promotion });
    redraw(true);
    renderGame();
    const me = P;
    // entrenador: clasificar la jugada
    const coachP = (async () => {
      const before = P.evals[i] || await evalPos(i);
      const after = await evalPos(i + 1);
      if (me !== P || !before || !after) return null;
      const r = C.classifyMove(before, after, P.moves[i], { profile: RV.S.profile, elo: P.elo, inBook: !!RV.bookOf(P.fens[i + 1]) && P.moves.slice(0, i + 1).every((x, k) => RV.bookOf(P.fens[k + 1])), prevCls: null, lastMove: P.moves[i - 1] });
      P.plies[i] = r;
      if (P.view == null && P.moves.length - 1 <= i + 1) redraw(false);
      renderGame();
      return r;
    })();
    if (P.over) return;
    if (P.warn && !P.exam) {
      const r = await coachP;
      if (me !== P) return;
      if (r && ['mistake', 'blunder', 'miss'].includes(r.cls)) { P.paused = true; renderGame(); return; }
    }
    botMove();
  }

  function undo() {
    if (!P || P.exam || !P.moves.length) return;
    let k = P.moves.length - 1;
    while (k >= 0 && P.moves[k].color !== P.color) k--;
    if (k < 0) return;
    P.gen++;
    P.thinking = false; P.paused = false; P.over = null; P.premove = null;
    P.moves = P.moves.slice(0, k); P.fens = P.fens.slice(0, k + 1); P.plies = P.plies.slice(0, k);
    P.chess = new Chess(P.fens[0]); P.moves.forEach(m => P.chess.move(m.san));
    P.moves = P.chess.history({ verbose: true });
    redraw(true); renderGame();
  }

  /* ---------- dibujo ---------- */
  function redraw(animate) {
    if (RV.mode !== mod) return;
    if (!P) return;
    const idx = P.view == null ? P.fens.length - 1 : P.view;
    const fen = P.fens[idx];
    const g = new Chess(fen);
    const last = P.moves[idx - 1];
    RV.board.setPosition(fen, { move: last && animate ? { from: last.from, to: last.to, rook: RV.rookOf(last) } : null, animate });
    const ply = P.plies[idx - 1];
    const arrows = [];
    if (P.hint === 2 && P.evals[idx] && P.evals[idx].lines[0]) { const u = P.evals[idx].lines[0].pv[0]; arrows.push({ from: u.slice(0, 2), to: u.slice(2, 4), kind: 'best' }); }
    if (P.premove) arrows.push({ from: P.premove.from, to: P.premove.to, kind: 'user' });
    const hintSq = P.hint === 1 && P.evals[idx] && P.evals[idx].lines[0] ? [P.evals[idx].lines[0].pv[0].slice(0, 2)] : [];
    RV.board.setOverlays({ last, check: RV.checkSquare(g), arrows, badge: ply && last && last.color === P.color ? { sq: last.to, cls: ply.cls } : null, sacrifice: hintSq });
    const live = P.view == null && !P.over;
    RV.board.legal = live ? sq => {
      const p = g.get(sq); if (!p || p.color !== P.color) return [];
      if (g.turn() === P.color && !P.thinking && !P.paused) return g.moves({ square: sq, verbose: true }).map(m => ({ sq: m.to, capture: !!m.captured }));
      if (P.exam) return [];
      // premove: movimientos de la pieza como si fuera su turno
      const parts = fen.split(' '); parts[1] = P.color; parts[3] = '-';
      try { return new Chess(parts.join(' ')).moves({ square: sq, verbose: true }).map(m => ({ sq: m.to, capture: !!m.captured })); } catch { return []; }
    } : null;
    RV.setPlayers(fen, info(P.color, P.elo, P.style, P.rivalName));
    if (cfg.showEval && !P.exam) RV.setEval(P.evals[idx] ? P.evals[idx].eval : null);
  }

  function renderGame() {
    if (!P) return renderSetup();
    const last = P.moves.length - 1;
    let k = last; while (k >= 0 && P.moves[k].color !== P.color) k--;
    const m = P.moves[k], ply = P.plies[k];
    let coach = '';
    if (P.over) coach = `<div class="head"><b>${esc(P.over.text)}</b><span class="ev">${P.over.res}</span></div>`;
    else if (P.paused && ply) coach = `<div class="head c-${ply.cls}">${RV.icon(ply.cls)}<b class="cls">${esc(RV.headline(RV.es(m.san), ply.cls))}</b></div>${coachLines(k).map(t => `<p>${esc(t)}</p>`).join('')}<div class="actions"><button class="chip accent" id="gUndo2" type="button">Deshacer y probar otra</button><button class="chip" id="gGoOn" type="button">Seguir jugando</button></div>`;
    else if (m && ply) coach = `<div class="head c-${ply.cls}">${RV.icon(ply.cls)}<b class="cls">${esc(RV.headline(RV.es(m.san), ply.cls))}</b></div>${coachLines(k).slice(0, 2).map(t => `<p>${esc(t)}</p>`).join('')}`;
    else if (m) coach = `<div class="head"><b>El entrenador está revisando tu jugada…</b></div>`;
    else coach = `<div class="head"><b>${P.exam ? `Examen de nivel ${P.elo}` : P.chess.turn() === P.color ? 'Te toca. ¡Suerte!' : 'El bot empieza.'}</b></div>${P.exam ? '<p>Sin deshacer ni pistas. Tienes que ganar.</p>' : ''}`;
    const status = P.over ? '' : P.thinking ? '<span class="thinking">El bot está pensando<i></i><i></i><i></i></span>' : P.chess.turn() === P.color ? 'Te toca' : '';
    let mv = '';
    P.moves.forEach((x, i) => { if (i % 2 === 0) mv += `<span class="no">${i / 2 + 1}.</span>`; const p = P.plies[i]; mv += `<button class="mv ${p ? 'c-' + p.cls : ''}" type="button" data-i="${i + 1}">${p ? RV.icon(p.cls) : ''}<span class="san">${esc(RV.es(x.san))}</span></button>`; });
    pane.innerHTML = `
      <div class="coach">${coach}</div>
      <div class="pp-status">${status}</div>
      <div class="moves compact" id="gMoves">${mv}</div>
      <div class="pp-actions">
        ${P.over ? `<button class="btn primary" id="gReview" type="button">Revisar la partida</button>${P.exam ? '<button class="btn" id="gExam" type="button">Ver el resultado del examen</button>' : ''}<button class="btn" id="gNew" type="button">Nueva partida</button>` : `
        ${P.exam ? '' : '<button class="chip" id="gHint" type="button">Pista</button><button class="chip" id="gUndo" type="button">Deshacer</button>'}
        <button class="chip" id="gResign" type="button">Rendirse</button>${P.exam ? '' : '<button class="chip" id="gNew" type="button">Nueva partida</button>'}`}
      </div>`;
    const gm = $('gMoves'); gm.scrollTop = gm.scrollHeight;
    RV.refreshNav && RV.refreshNav();
    gm.querySelectorAll('.mv').forEach(b => b.onclick = () => { P.view = +b.dataset.i === P.fens.length - 1 ? null : +b.dataset.i; redraw(false); });
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('gUndo', undo); on('gUndo2', undo);
    on('gGoOn', () => { P.paused = false; renderGame(); botMove(); });
    on('gHint', () => { P.hint = Math.min(2, P.hint + 1); evalPos(P.fens.length - 1).then(() => redraw(false)); });
    on('gResign', () => { if (!RV.confirmTwice($('gResign'))) return; P.gen++; P.thinking = false; finish('resign'); renderGame(); redraw(false); });
    on('gNew', () => { if (P.over || RV.confirmTwice($('gNew'))) { P = null; renderSetup(); previewColor(); RV.showEval(cfg.showEval); } });
    on('gReview', () => {
      const hd = { Event: P.exam ? 'Examen de nivel ' + P.elo : 'Partida contra el bot', Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'), White: P.color === 'w' ? (RV.S.user || 'Tú') : `Bot ${P.elo}`, Black: P.color === 'b' ? (RV.S.user || 'Tú') : `Bot ${P.elo}`, Result: P.over.res };
      if (P.color === 'w') hd.BlackElo = P.elo; else hd.WhiteElo = P.elo;
      RV.start(RV.pgnOf(P.moves.map(x => x.san), hd));
    });
    on('gExam', () => { RV.setView('train'); });
  }
  function coachLines(k) {
    const m = P.moves[k], p = P.plies[k];
    if (!m || !p) return [];
    const out = T.explain(P.fens[k], m, P.fens[k + 1], { cls: p.cls, before: P.evals[k], after: P.evals[k + 1], lastMove: P.moves[k - 1], sacrifice: p.sacrifice });
    const best = P.evals[k] && P.evals[k].lines[0];
    if (best && RV.BAD.includes(p.cls)) out.push(`Era mejor ${RV.habla ? RV.habla(best.san[0]) : RV.es(best.san[0])}.`);
    return out;
  }

  RV.board.el.addEventListener('contextmenu', e => { if (RV.mode === mod && P && P.premove) { e.preventDefault(); P.premove = null; redraw(false); } });

  const mod = {
    enter() {
      if (P) { RV.setFlip(P.color === 'b'); RV.showEval(cfg.showEval && !P.exam); redraw(false); renderGame(); }
      else { renderSetup(); RV.showEval(false); RV.board.setPosition(new Chess().fen()); RV.board.setOverlays({}); RV.board.legal = null; previewColor(); RV.setEval(null); }
    },
    leave() { /* la partida queda guardada en memoria */ },
    onMove: userMove,
    nav(k) {
      if (!P) return;
      const n = P.fens.length - 1, cur = P.view == null ? n : P.view;
      const to = k === 'first' ? 0 : k === 'prev' ? cur - 1 : k === 'next' ? cur + 1 : n;
      P.view = to >= n ? null : Math.max(0, to);
      redraw(false);
    },
    flip() { if (P) redraw(false); else previewColor(); },
    startGame(opts) { RV.setView('play'); return startGame(opts); },
    get game() { return P; },
    wantsNav: () => !!P,
  };
  RV.register('play', mod);
})();
