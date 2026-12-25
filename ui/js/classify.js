/* Clasificador de jugadas.
 * Núcleo portado de WintrChess (GPL-3.0, github.com/WintrCat/wintrchess, shared/src/lib/reporter)
 * con perfiles que imitan Chess.com Game Review y Chessigma y ajustes según el ELO de cada jugador.
 * Evaluaciones: { type: 'cp' | 'mate', value } siempre desde el punto de vista de las blancas.
 */
(function () {
  const { Chess } = window.ChessLib;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: Infinity };

  /* ---------------- utilidades ---------------- */
  const minBy = (arr, f) => { let best, bv = Infinity; for (const x of arr) { const v = f(x); if (v < bv) { bv = v; best = x; } } return best; };
  // igualdad estricta de objetos planos (como lodash.isEqual: las claves deben coincidir)
  const eq = (a, b) => { const ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) return false; return ka.every(k => a[k] === b[k]); };
  const xorWith = (a, b) => a.filter(x => !b.some(y => eq(x, y))).concat(b.filter(y => !a.some(x => eq(x, y))));
  const differenceWith = (a, b) => a.filter(x => !b.some(y => eq(x, y)));
  const flip = c => (c === 'w' ? 'b' : 'w');
  const safeChess = fen => { try { return new Chess(fen); } catch { return null; } };
  function setFenTurn(fen, colour) {
    const p = fen.split(' ');
    if (p[1] !== colour) p[3] = '-';
    p[1] = colour;
    return p.join(' ');
  }
  const captureSquare = mv => (mv.isEnPassant && mv.isEnPassant() ? mv.to[0] + mv.from[1] : mv.to);
  const toRaw = m => ({ piece: m.piece, color: m.color, from: m.from, to: m.to, promotion: m.promotion });
  const toBoardPiece = m => ({ ...m, type: m.piece, square: m.from });
  const boardPieces = board => board.board().flat().filter(Boolean);

  /* ---------------- atacantes / defensores ---------------- */
  function directAttackingMoves(board, piece) {
    const ab = safeChess(setFenTurn(board.fen(), flip(piece.color)));
    if (!ab) return [];
    const moves = ab.moves({ verbose: true }).filter(m => captureSquare(m) === piece.square).map(toRaw);
    const kingSq = ab.attackers(piece.square).find(sq => ab.get(sq)?.type === 'k');
    if (kingSq && !moves.some(m => m.piece === 'k')) moves.push({ piece: 'k', color: flip(piece.color), from: kingSq, to: piece.square });
    return moves;
  }

  function attackingMoves(board, piece, transitive = true) {
    const attacks = directAttackingMoves(board, piece);
    if (!transitive) return attacks;
    const frontier = attacks.map(a => ({ directFen: board.fen(), square: a.from, type: a.piece }));
    let guard = 0;
    while (frontier.length && guard++ < 64) {
      const t = frontier.pop();
      if (t.type === 'k') continue;
      const tb = safeChess(t.directFen);
      if (!tb) continue;
      const old = directAttackingMoves(tb, piece);
      tb.remove(t.square);
      const revealed = xorWith(old.filter(a => a.from !== t.square), directAttackingMoves(tb, piece));
      attacks.push(...revealed);
      frontier.push(...revealed.map(a => ({ directFen: tb.fen(), square: a.from, type: a.piece })));
    }
    return attacks;
  }

  function defendingMoves(board, piece, transitive = true) {
    const db = safeChess(board.fen());
    const attacks = attackingMoves(db, piece, false);
    const sets = attacks.map(am => {
      const cb = safeChess(setFenTurn(db.fen(), flip(piece.color)));
      if (!cb) return undefined;
      try { cb.move(am); } catch { return undefined; }
      return attackingMoves(cb, { type: am.piece, color: am.color, square: am.to }, transitive);
    }).filter(Boolean);
    const smallest = minBy(sets, s => s.length);
    if (!smallest) {
      const flipped = { type: piece.type, color: flip(piece.color), square: piece.square };
      db.put({ type: flipped.type, color: flipped.color }, piece.square);
      return attackingMoves(db, flipped, transitive);
    }
    return smallest;
  }

  function isPieceSafe(board, piece, playedMove) {
    const direct = attackingMoves(board, piece, false).map(toBoardPiece);
    const attackers = attackingMoves(board, piece).map(toBoardPiece);
    const defenders = defendingMoves(board, piece).map(toBoardPiece);
    if (playedMove?.captured && piece.type === 'r' && VAL[playedMove.captured] === 3 && attackers.length === 1 && defenders.length > 0 && VAL[attackers[0].type] === 3) return true;
    if (direct.some(a => VAL[a.type] < VAL[piece.type])) return false;
    if (attackers.length <= defenders.length) return true;
    const lowest = minBy(direct, a => VAL[a.type]);
    if (!lowest) return true;
    if (VAL[piece.type] < VAL[lowest.type] && defenders.some(d => VAL[d.type] < VAL[lowest.type])) return true;
    if (defenders.some(d => d.type === 'p')) return true;
    return false;
  }

  function unsafePieces(board, colour, playedMove) {
    const capVal = playedMove?.captured ? VAL[playedMove.captured] : 0;
    return boardPieces(board).filter(p => p.color === colour && p.type !== 'p' && p.type !== 'k' && VAL[p.type] > capVal && !isPieceSafe(board, p, playedMove));
  }

  /* ---------------- niveles de peligro / piezas atrapadas ---------------- */
  function relativeUnsafeAttacks(board, threatened, colour, playedMove) {
    return unsafePieces(board, colour, playedMove)
      .filter(u => u.square !== threatened.square && VAL[u.type] >= VAL[threatened.type])
      .flatMap(u => attackingMoves(board, u, false));
  }
  function moveCreatesGreaterThreat(board, threatened, acting) {
    const ab = safeChess(board.fen());
    const prev = relativeUnsafeAttacks(ab, threatened, acting.color);
    let baked;
    try { baked = ab.move(acting); } catch { return false; }
    const now = relativeUnsafeAttacks(ab, threatened, acting.color, baked);
    if (differenceWith(now, prev).length > 0) return true;
    return VAL[threatened.type] < VAL.q && ab.moves().some(m => m.includes('#'));
  }
  function moveLeavesGreaterThreat(board, threatened, acting) {
    const ab = safeChess(board.fen());
    try { ab.move(acting); } catch { return false; }
    if (relativeUnsafeAttacks(ab, threatened, acting.color).length > 0) return true;
    return VAL[threatened.type] < VAL.q && ab.moves().some(m => m.includes('#'));
  }
  const hasDangerLevels = (board, threatened, acting, strat = 'leaves') =>
    acting.every(m => (strat === 'creates' ? moveCreatesGreaterThreat(board, threatened, m) : moveLeavesGreaterThreat(board, threatened, m)));

  function isPieceTrapped(board, piece, danger = true) {
    const cb = safeChess(setFenTurn(board.fen(), piece.color));
    if (!cb) return false;
    const standing = isPieceSafe(cb, piece);
    const moves = cb.moves({ square: piece.square, verbose: true });
    const allUnsafe = moves.every(m => {
      if (m.captured === 'k') return false;
      const eb = safeChess(cb.fen());
      if (danger && moveCreatesGreaterThreat(eb, piece, m)) return true;
      const em = eb.move(m);
      return !isPieceSafe(eb, { ...piece, square: em.to }, em);
    });
    return !standing && allUnsafe;
  }

  /* ---------------- puntos esperados ---------------- */
  // Pendiente de la curva logística según ELO: los jugadores con menos ELO convierten peor las ventajas,
  // así que la misma ventaja en centipeones vale menos puntos esperados (más indulgente).
  function gradientFor(elo, profile) {
    if (profile === 'wintr') return 0.0035;
    const e = Math.max(400, Math.min(2800, elo || 1500));
    const f = e <= 1500 ? 0.86 + (e - 400) / 1100 * 0.14 : 1 + (e - 1500) / 1300 * 0.12;
    return (profile === 'sigma' ? 0.00368208 : 0.0035) * f;
  }
  function expectedPoints(ev, moveColour, k) {
    if (ev.type === 'mate') {
      if (ev.value === 0) return moveColour === 'w' ? 1 : 0;
      return ev.value > 0 ? 1 : 0;
    }
    return 1 / (1 + Math.exp(-k * ev.value));
  }
  function epLoss(prev, cur, colour, k) {
    return Math.max(0, (expectedPoints(prev, flip(colour), k) - expectedPoints(cur, colour, k)) * (colour === 'w' ? 1 : -1));
  }
  const subjective = (ev, colour) => ({ type: ev.type, value: ev.value * (colour === 'w' ? 1 : -1) });
  const winPct = (ev, colour) => { // Lichess win% subjetivo (0-100)
    const s = subjective(ev, colour);
    if (s.type === 'mate') { if (s.value === 0) return ev.mated === colour ? 0 : 100; return s.value > 0 ? 100 : 0; }
    const cp = Math.max(-1000, Math.min(1000, s.value));
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  };

  /* ---------------- perfiles ---------------- */
  const PROFILES = {
    chesscom: {
      name: 'Chess.com',
      t: [0.0005, 0.025, 0.048, 0.10, 0.20], // mejor, excelente, buena, imprecisión, error
      labels: { brilliant: 'Brillante', great: 'Genial', best: 'Mejor', excellent: 'Excelente', good: 'Bueno', complicated: 'Complicado', book: 'Libro', inaccuracy: 'Imprecisión', mistake: 'Error', miss: 'Omisión', blunder: 'Error grave', forced: 'Mejor' },
      miss: true, forced: false,
    },
    sigma: {
      name: 'Chessigma',
      t: [0.002, 0.0183, 0.0452, 0.0879, 0.1863],
      labels: { brilliant: 'Sigma', great: 'Increíble', best: 'Mejor', excellent: 'Genial', good: 'Correcta', book: 'Teórica', inaccuracy: 'Extraña', mistake: 'Mala', miss: 'Mala', blunder: 'Payasada', forced: 'Forzada' },
      miss: false, forced: true,
    },
    wintr: {
      name: 'WintrChess',
      t: [0.01, 0.045, 0.08, 0.12, 0.22],
      labels: { brilliant: 'Brillante', great: 'Crítica', best: 'Mejor', excellent: 'Excelente', good: 'Correcta', book: 'Teoría', inaccuracy: 'Imprecisión', mistake: 'Error', miss: 'Fallo', blunder: 'Error grave', forced: 'Forzada' },
      miss: false, forced: true,
    },
  };
  const RANK = { blunder: 0, miss: 0.5, mistake: 1, inaccuracy: 2, good: 3, excellent: 4, best: 5, great: 5, brilliant: 5, forced: 5, book: 5 };

  // Reglas de WintrChess cuando hay mate en juego (valores subjetivos)
  function mateClassify(prevEv, curEv, colour) {
    const sgn = colour === 'w' ? 1 : -1;
    const prevS = prevEv.value * sgn, curS = curEv.value * sgn;
    if (prevEv.type === 'mate' && curEv.type === 'mate') {
      if (prevS > 0 && curS < 0) return curS < -3 ? 'mistake' : 'blunder';
      const mateLoss = (curEv.value - prevEv.value) * sgn;
      if (mateLoss < 0 || (mateLoss === 0 && curS < 0)) return 'best';
      if (mateLoss < 2) return 'excellent';
      if (mateLoss < 7) return 'good';
      return 'inaccuracy';
    }
    if (prevEv.type === 'mate' && curEv.type === 'cp') {
      if (curS >= 800) return 'excellent';
      if (curS >= 400) return 'good';
      if (curS >= 200) return 'inaccuracy';
      if (curS >= 0) return 'mistake';
      return 'blunder';
    }
    if (prevEv.type === 'cp' && curEv.type === 'mate') {
      if (curS > 0) return 'best';
      if (curS >= -2) return 'blunder';
      if (curS >= -5) return 'mistake';
      return 'inaccuracy';
    }
    return null;
  }

  function pointLossClass(loss, t) {
    if (loss < t[0]) return 'best';
    if (loss < t[1]) return 'excellent';
    if (loss < t[2]) return 'good';
    if (loss < t[3]) return 'inaccuracy';
    if (loss < t[4]) return 'mistake';
    return 'blunder';
  }

  // "Candidata crítica": no se estaba ganando de sobra, no se está perdiendo, no es escapar de jaque...
  function isCriticalCandidate(P, C, winCp) {
    const second = P.secondSubj;
    if (second) { if (second.type === 'cp' && second.value >= winCp) return false; }
    else if (C.eval.type === 'cp' && C.subj.value >= winCp) return false;
    if (C.subj.value < 0) return false;
    if (C.move.promotion === 'q') return false;
    if (P.board.isCheck()) return false;
    return true;
  }

  function considerCritical(P, C, k, gap, winCp) {
    if (!isCriticalCandidate(P, C, winCp)) return false;
    if (C.subj.type === 'mate' && C.subj.value > 0) return false;
    if (C.move.captured) {
      const safe = isPieceSafe(P.board, { color: flip(C.move.color), square: captureSquare(C.move), type: C.move.captured });
      if (!safe) return false;
    }
    if (!P.second) return false;
    return epLoss(P.eval, P.second.eval, C.move.color, k) >= gap;
  }

  function considerBrilliant(P, C, winCp, lenient) {
    if (!isCriticalCandidate(P, C, winCp)) return false;
    if (C.move.promotion) return false;
    const prevUnsafe = unsafePieces(P.board, C.move.color);
    const nowUnsafe = unsafePieces(C.board, C.move.color, C.move);
    if (!C.board.isCheck() && nowUnsafe.length < prevUnsafe.length) return false;
    const protectedByDanger = nowUnsafe.every(u => hasDangerLevels(C.board, u, attackingMoves(C.board, u, false)));
    if (protectedByDanger && !lenient) return false;
    const prevTrapped = prevUnsafe.filter(u => isPieceTrapped(P.board, u));
    const trapped = nowUnsafe.filter(u => isPieceTrapped(C.board, u));
    const movedTrapped = prevTrapped.some(t => t.square === C.move.from);
    if (trapped.length === nowUnsafe.length || movedTrapped || trapped.length < prevTrapped.length) return false;
    return nowUnsafe.length > 0 ? nowUnsafe : false;
  }

  // Material neto que el rival puede ganar de inmediato tras la jugada.
  function offeredMaterial(board, move) {
    const val = p => (p === 'k' ? 0 : VAL[p] || 0);
    let best = null;
    for (const r of board.moves({ verbose: true })) {
      if (!r.captured || r.captured === 'p') continue;
      const next = safeChess(board.fen());
      if (!next) continue;
      next.move(r);
      const retaken = r.piece !== 'k' && next.moves({ verbose: true }).some(q => q.captured && q.to === r.to);
      const net = val(r.captured) - (retaken ? val(r.piece) : 0) + (r.promotion ? 8 : 0) - val(move.captured);
      if (!best || net > best.net) best = { net, square: r.to };
    }
    return best;
  }
  // Entrega de material que es la única forma clara de ganar. Exige que la
  // segunda opción sea mucho peor para no premiar ventajas ya decididas.
  function decisiveSacrifice(P, C) {
    const m = C.move, score = e => (e.type === 'mate' ? Math.sign(e.value) * 3000 : e.value);
    if (!P.secondSubj || m.piece === 'k' || m.promotion) return null;
    const mating = C.subj.type === 'mate' && C.subj.value > 0;
    if (!mating && !(C.subj.type === 'cp' && C.subj.value >= 300)) return null;
    const offer = offeredMaterial(C.board, m), second = P.secondSubj;
    if (!offer) return null;
    // Entregar una torre o más por el mate más rápido, aunque haya otro más lento.
    if (mating && P.subj.type === 'mate' && offer.net >= 5 &&
        (second.type !== 'mate' || second.value < 0 || second.value >= P.subj.value)) return [offer.square];
    if (score(P.subj) - score(second) < 300 || (mating && score(second) >= 1000)) return null;
    return offer.net >= (mating ? 3 : 2) ? [offer.square] : null;
  }

  /* Datos de una posición analizada:
   * pos = { fen, eval, lines: [{ eval, pv: [uci], san }] } */
  function extract(pos, colour) {
    const board = safeChess(pos.fen);
    const top = pos.lines?.[0];
    const second = pos.lines?.[1];
    let secondSubj;
    if (second?.eval) secondSubj = subjective(second.eval, colour);
    return { board, lines: pos.lines || [], eval: pos.eval, top, second, secondSubj, subj: subjective(pos.eval, colour) };
  }

  // Comparar las alternativas dentro de la misma búsqueda evita confundir
  // fluctuaciones entre dos ra?ces con una diferencia real entre jugadas.
  function reviewClass(P, C, rank, loss, k, ctx) {
    const m = C.move, a = P.subj.value, b = C.subj.value;
    const lines = P.lines;
    const gap = i => lines[i] ? epLoss(P.eval, lines[i].eval, m.color, k) : null;
    const prevError = ['mistake', 'blunder', 'miss'].includes(ctx.prevCls);
    const recapture = m.captured && ctx.lastMove?.captured && ctx.lastMove.to === m.to;
    if (rank === 0) {
      const second = gap(1), third = gap(2) ?? second;
      // Recuperar es genial si castiga un error grave y es lo único que gana.
      if (recapture && ctx.prevCls === 'blunder' && P.subj.type === 'cp' && a >= 200 &&
          P.secondSubj?.type === 'cp' && P.secondSubj.value <= 0) return 'great';
      if (second == null || recapture || m.promotion || P.subj.type === 'mate') return 'best';
      const margin = (ctx.elo || 1500) < 1200 ? 0.10 : 0.13;
      // Salvación, táctica decisiva o castigo inmediato de un error.
      const rescue = a >= -60 && a <= 100 && second >= 0.25;
      const decisive = a > 100 && second >= margin && third >= 0.25 &&
        (m.captured || prevError || (a < 500 && !P.board.isCheck()));
      const turnaround = prevError && m.captured && a >= -50 && third >= margin;
      const escape = P.board.isCheck() && a > 100 && a < 500 && P.secondSubj.type === 'cp' && P.secondSubj.value >= -50 && second >= 0.03 && third >= 0.06;
      if (b >= -60 && (rescue || decisive || turnaround || escape)) return 'great';
      return 'best';
    }
    const t = PROFILES.chesscom.t;
    if (P.subj.type === 'mate' || C.subj.type === 'mate') {
      if (C.subj.type === 'mate' && b < 0 && P.subj.type === 'cp' && a < -400)
        return b >= -3 ? 'mistake' : 'good';
      if (P.subj.type === 'mate' && a > 0 && C.subj.type === 'cp' && b >= 600) return 'good';
      return mateClassify(P.eval, C.eval, m.color);
    }
    if (!lines.length) return pointLossClass(loss, t);
    if (rank > 0 && gap(rank) <= 0.003 && loss <= 0.012) return 'best';
    if (rank > 0 && prevError && m.captured && !recapture && b >= 300 &&
        gap(rank) < 0.03 && loss < 0.04 && gap(2) >= 0.06) return 'great';
    // Un empate práctico entre líneas requiere confirmación en la posición siguiente.
    if (rank > 0 && loss <= 0.005 && gap(rank) <= 0.01 && Math.abs(a) < 500) return 'best';
    // Distinguir perder el último recurso defensivo de seguir en una posición perdida.
    if (a < -350 && a > -800 && b < -600 && loss >= 0.04 && loss < 0.20 && gap(1) < 0.03) return 'mistake';
    if (Math.abs(a) >= 350 && Math.abs(a) < 550 && a * b > 0 && loss >= 0.025 && loss < 0.065)
      return rank > 0 && gap(rank) > 0.055 ? 'inaccuracy' : 'good';
    // Con ventaja decisiva, una oscilación grande en centipeones puede
    // dejar intacto el resultado práctico para ambos jugadores.
    if (a * b > 0 && Math.min(Math.abs(a), Math.abs(b)) >= 550) {
      if (a < 0 && loss >= 0.04) return 'good';
      return loss < 0.025 || Math.abs(a - b) < 800 ? 'excellent' : 'good';
    }
    return pointLossClass(Math.max(loss, t[0]), t);
  }

  // ctx incluye perfil, Elo, libro y contexto de la respuesta anterior.
  function classifyMove(prev, cur, move, ctx) {
    const profile = PROFILES[ctx.profile] ? ctx.profile : 'chesscom';
    const P = extract(prev, move.color);
    const C = extract(cur, move.color);
    C.move = move;
    const k = gradientFor(ctx.elo, profile);
    const prof = PROFILES[profile];
    const loss = epLoss(P.eval, C.eval, move.color, k);
    const res = { cls: 'best', loss, k, sacrifice: null };

    if (P.board && P.board.moves().length <= 1) { res.cls = 'forced'; return res; }
    if (ctx.inBook) { res.cls = 'book'; return res; }
    if (C.board && C.board.isCheckmate()) {
      if (profile === 'chesscom' && ctx.prevCls === 'blunder' && ctx.prevLoss >= 0.3) res.cls = 'great';
      // Mate que era la única jugada ganadora, si el rival pudo elegir otra respuesta.
      if (profile === 'chesscom' && ctx.prevCls !== 'forced' && P.secondSubj &&
          P.secondSubj.value <= 0) res.cls = 'great';
      return res;
    }

    const uci = move.from + move.to + (move.promotion || '');
    const topPlayed = P.top && P.top.pv[0] === uci;
    let cls;
    const rank = P.lines.findIndex(l => l.pv[0] === uci);
    if (profile === 'chesscom') cls = reviewClass(P, C, rank, loss, k, ctx);
    else if (topPlayed) cls = 'best';
    else cls = mateClassify(P.eval, C.eval, move.color) || pointLossClass(loss, prof.t);
    // Una jugada distinta pero con la misma evaluación que la mejor también es "mejor"
    if (profile !== 'chesscom' && !topPlayed && cls !== 'best' && P.second && P.second.pv[0] === uci && P.top &&
        epLoss(P.top.eval, P.second.eval, move.color, k) < prof.t[0]) cls = 'best';

    // Ajustes por ELO de Chess.com: "Genial"/"Brillante" son más generosos con jugadores de menos ELO
    const elo = ctx.elo || 1500;
    const winCp = profile === 'wintr' ? 700 : Math.round(elo < 1000 ? 850 : elo < 1600 ? 750 : elo < 2200 ? 650 : 550);
    if (profile !== 'chesscom' && topPlayed && considerCritical(P, C, k, profile === 'wintr' ? 0.10 : 0.12, winCp)) {
      if (profile === 'wintr' || !move.captured || ctx.lastMove?.to !== move.to) cls = 'great';
    }

    // Brillante: sacrificio sólido (mejor jugada o casi)
    const brilOk = profile === 'chesscom' ? RANK[cls] >= RANK.excellent : RANK[cls] >= RANK.best;
    const compensation = profile === 'chesscom' && rank === 1 && loss < 0.05 &&
      C.subj.type === 'cp' && C.subj.value >= 150 && move.captured && !ctx.lastMove?.captured;
    if (brilOk || compensation) {
      const lenient = profile === 'chesscom' && loss < 0.02 && C.subj.type === 'cp' && C.subj.value >= -50;
      const sac = considerBrilliant(P, C, winCp, lenient || compensation);
      if (sac) { cls = 'brilliant'; res.sacrifice = sac.map(s => s.square); }
    }

    // Sacrificio con jaque que conserva un mate forzado y permite
    // una captura de menor valor. La alternativa no debe dar mate.
    if (profile === 'chesscom' && topPlayed && P.secondSubj?.type === 'cp' && P.secondSubj.value < 1000 &&
        C.subj.type === 'mate' && C.subj.value > 0 && C.board.isCheck() &&
        !move.promotion && VAL[move.piece] >= 3 && move.piece !== 'k' &&
        VAL[move.piece] > (VAL[move.captured] || 0) &&
        C.board.moves({verbose:true}).some(r => r.to === move.to && VAL[r.piece] < VAL[move.piece])) {
      cls = 'brilliant';
      res.sacrifice = [move.to];
    }

    const sameMate = P.subj.type === 'mate' && rank > 0 && P.lines[rank].eval.type === 'mate' && P.lines[rank].eval.value === P.eval.value;
    if (profile === 'chesscom' && (topPlayed || sameMate) && ['best', 'great'].includes(cls)) {
      const offered = decisiveSacrifice(P, C);
      if (offered) { cls = 'brilliant'; res.sacrifice = offered; }
    }

    // Omisión (Chess.com): no aprovechar el error del rival / dejar pasar un mate
    if (prof.miss && ['inaccuracy', 'mistake', 'blunder'].includes(cls)) {
      const pW = winPct(P.eval, move.color), cW = winPct(C.eval, move.color);
      const hadMate = P.eval.type === 'mate' && P.subj.value > 0;
      const keptMate = C.eval.type === 'mate' && C.subj.value > 0;
      const oppErred = ctx.prevCls && ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(ctx.prevCls);
      const winThr = elo < 1200 ? 75 : 70;
      // Una ventaja recién concedida que se devuelve en la respuesta inmediata.
      if (['mistake', 'blunder'].includes(ctx.prevCls) && pW >= 35 && pW < 75 && cW < 50 &&
          loss >= 0.10 && (pW >= 50 || cW >= 15) && C.eval.type !== 'mate') cls = 'miss';
      if (ctx.prevCls === 'blunder' && P.board.isCheck() && pW >= winThr && cW < 30 && !keptMate) cls = 'miss';
      if ((hadMate && !keptMate && cW > 20) || (oppErred && pW >= winThr && cW < winThr && cW >= 30)) cls = 'miss';
    }

    if (cls === 'forced' && !prof.forced) cls = 'best';
    res.cls = cls;
    return res;
  }

  /* ---------------- precisión ---------------- */
  const moveAccuracyFromWin = (wb, wa) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, wb - wa)) - 3.1669));

  // Aproximación con una media armónica acotada. El perfil sigma pondera por volatilidad.
  function gameAccuracy(evals, colour, startColour = 'w', profile = 'chesscom', plies = [], competitive = false) {
    const wins = evals.map(e => winPct(e, 'w'));
    const n = wins.length;
    if (n < 2) return null;
    const win = Math.max(2, Math.min(8, Math.floor(n / 10)));
    const std = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };
    const windows = [];
    for (let i = 0; profile !== 'chesscom' && i < n - 1; i++) {
      const s = Math.max(0, Math.min(i - Math.floor(win / 2), n - win));
      windows.push(Math.max(0.5, Math.min(12, std(wins.slice(s, s + win)))));
    }
    const accs = [], weights = [];
    for (let i = 0; i < n - 1; i++) {
      const mover = (i % 2 === 0) === (startColour === 'w') ? 'w' : 'b';
      if (mover !== colour) continue;
      const wb = colour === 'w' ? wins[i] : 100 - wins[i];
      const wa = colour === 'w' ? wins[i + 1] : 100 - wins[i + 1];
      if (competitive && wb < 20) continue;
      // La teoría y las respuestas obligadas no pierden precisión.
      const cls = plies[i]?.cls;
      const factor = ['book', 'forced'].includes(cls) ? 0 : ['best', 'great', 'brilliant'].includes(cls) ? 0.5 : 1;
      // Dos puntos de margen para pequeñas oscilaciones entre búsquedas
      // consecutivas a profundidad limitada.
      const noise = 2;
      accs.push(profile === 'chesscom' ? 100 * Math.exp(-0.12 * factor * Math.max(0, wb - wa - noise)) : moveAccuracyFromWin(wb, wa));
      if (profile !== 'chesscom') weights.push(windows[i]);
    }
    if (!accs.length) return null;
    if (profile === 'chesscom') {
      // Limitar el peso de un único vuelco sin dejar de penalizar errores repetidos.
      const mean = accs.reduce((s, a) => s + a, 0) / accs.length;
      const harmonic = accs.length / accs.reduce((s, a) => s + 1 / Math.max(a, 15), 0);
      return Math.min(mean, (mean + harmonic) / 2);
    }
    const wm = accs.reduce((s, a, i) => s + a * weights[i], 0) / weights.reduce((s, w) => s + w, 0);
    const hm = accs.length / accs.reduce((s, a) => s + 1 / Math.max(a, 1), 0);
    return (wm + hm) / 2;
  }

  // Precisión estilo WintrChess: media de 103.16·e^(−4·pérdida) − 3.17
  function wintrAccuracy(losses) {
    if (!losses.length) return null;
    return losses.reduce((s, l) => s + Math.max(0, Math.min(100, 103.16 * Math.exp(-4 * l) - 3.17)), 0) / losses.length;
  }

  // ELO estimado de la partida (aproximación a la "puntuación de partida" de Chess.com)
  function estimateRating(acc, oppElo, scored, adjusted = acc, ownElo = 0) {
    if (acc == null) return null;
    const fromAcc = acc >= 50 ? 400 + (acc - 50) * 50 * Math.pow((acc - 50) / 50, 0.6) * 1.15 : 100 + acc * 6;
    // Muestra de referencia alrededor de 650 Elo.
    const performance = adjusted == null
      ? (acc - 70) * 30 + (scored - 0.5) * 300
      : (adjusted - 66) * 40 + (scored - 0.5) * 50;
    let r = oppElo && Number.isFinite(scored) ? oppElo + performance : fromAcc;
    if (ownElo > 0 && adjusted != null && Number.isFinite(scored)) {
      const level = Math.max(0, Math.min(1, (ownElo - 1000) / 1600));
      const expert = ownElo + (adjusted - 80) * 20 + (scored - 0.5) * 100;
      r += level * (expert - r);
    }
    return Math.round(Math.max(100, Math.min(3300, r)) / 50) * 50;
  }

  // Reconocer también los pasos intermedios de las variantes del explorador.
  let prefixes;
  function knownPrefix(moves, i) {
    if (i < 2 || i >= 10 || !window.DATA?.openings) return false;
    if (!prefixes) {
      prefixes = new Set();
      for (const [, , line] of window.DATA.openings) {
        const tokens = line.split(' ');
        for (let n = 3; n <= Math.min(10, tokens.length); n++)
          prefixes.add(tokens.slice(0,n).join(' '));
      }
    }
    return prefixes.has(moves.slice(0,i+1).map(m=>m.san).join(' '));
  }
  // Si la búsqueda extra solo halló mate en uno de los dos lados de la jugada,
  // comparar ambos con la búsqueda normal: la diferencia sería de profundidad.
  function comparable(results, i) {
    const a = results[i], b = results[i + 1], mate = r => r.eval.type === 'mate';
    if (mate(a) === mate(b)) return [a, b];
    return [a.plain ? { ...a, ...a.plain } : a, b.plain ? { ...b, ...b.plain } : b];
  }

  function classifyGame(game, profile, eloOf, bookOf) {
    let inBook = true;
    const plies = [];
    game.moves.forEach((m, i) => {
      const opening = bookOf(game.fens[i + 1]);
      const theory = inBook && profile === 'chesscom' && game.fens[0] === window.ChessLib.DEFAULT_POSITION && knownPrefix(game.moves,i);
      if (profile === 'chesscom' && inBook && i >= 3) {
        const pos = game.results[i];
        const rank = pos.lines?.findIndex(l => l.pv[0] === m.lan);
        const loss = epLoss(pos.eval, game.results[i + 1].eval, m.color, gradientFor(eloOf(m.color, game.headers), profile));
        // Admitir desarrollo natural de caballos al final de una línea conocida.
        const development = !opening && i < 10 && m.piece === 'n' && /^[bg][18]$/.test(m.from) &&
          /^[cf][36]$/.test(m.to) && rank >= 0 && loss < 0.01;
        inBook = (theory && loss < 0.045) || development || (!!opening && loss < 0.045 && !(rank > 0 && pos.eval.value * (m.color === 'w' ? 1 : -1) < -100));
      } else inBook = inBook && (!!opening || theory);
      const ctx = { profile, elo: eloOf(m.color, game.headers), inBook, prevLoss: plies[i - 1]?.loss, prevCls: i ? plies[i - 1].cls : null, lastMove: game.moves[i - 1] };
      let r;
      try { r = classifyMove(...comparable(game.results, i), m, ctx); } catch (e) { console.warn(e); r = { cls: 'good', loss: 0 }; }
      plies.push({ ...r, opening: opening ? opening.split('|')[1] : null, eco: opening ? opening.split('|')[0] : null });
    });
    if (window.Complicado) window.Complicado.apply({ fens: game.fens, moves: game.moves, plies });
    const evals = game.results.map(r => r.eval);
    const startColour = game.fens[0].split(' ')[1];
    const acc = {}, ratingAcc = {};
    for (const col of ['w', 'b']) {
      acc[col] = profile === 'wintr' ? wintrAccuracy(plies.filter((p, i) => game.moves[i].color === col).map(p => p.loss)) : gameAccuracy(evals, col, startColour, profile, plies);
      ratingAcc[col] = null;
      if (profile === 'chesscom' && acc[col] != null) {
        // Las jugadas sin opciones reales de salvar la partida pueden inflar
        // la precisión. Para la puntuación, ponderar la fase disputada.
        const turns = game.moves.map((m, i) => m.color === col ? winPct(evals[i], col) : null).filter(v => v != null);
        const viable = turns.filter(v => v >= 20).length;
        const weight = (1 - viable / turns.length) * Math.min(1, viable / 6);
        const active = gameAccuracy(evals, col, startColour, profile, plies, true) ?? acc[col];
        ratingAcc[col] = acc[col] + weight * Math.min(0, active - acc[col]);
      }
    }
    // Solo las etiquetas del informe. Mantener la precisión y la puntuación
    // independientes del modelo y no solicitar búsquedas adicionales.
    if (profile === 'chesscom') window.ReviewModel?.apply(game, plies);
    let opening = null, eco = null, lastBook = -1;
    plies.forEach((p, i) => { if (p.opening) { opening = p.opening; eco = p.eco; } if (p.cls === 'book') lastBook = i; });
    return { plies, acc, ratingAcc, opening, eco, lastBook };
  }
  window.Classifier = {
    classifyGame, comparable,
    PROFILES, RANK, classifyMove, gameAccuracy, wintrAccuracy, estimateRating, winPct, expectedPoints, gradientFor,
    isPieceSafe, subjective,
  };
})();
