/* Explicaciones tácticas en español: capturas, piezas colgadas, ataques dobles, amenazas. */
(function () {
  const { Chess } = window.ChessLib;
  const C = window.Classifier;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const NAME = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' };
  const FEM = { r: 1, q: 1 };
  const art = t => (FEM[t] ? 'la ' : 'el ') + NAME[t];
  const es = san => (window.RV && RV.es ? RV.es(san) : san);
  const list = a => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]);
  const flip = c => (c === 'w' ? 'b' : 'w');

  function pieces(g) { return g.board().flat().filter(Boolean); }

  /** Piezas rivales atacadas a la vez por la pieza de `sq` (ataque doble). */
  function forkTargets(fen, sq) {
    let g; try { g = new Chess(fen); } catch { return null; }
    const me = g.get(sq);
    if (!me) return null;
    const opp = flip(me.color);
    const targets = pieces(g).filter(p => p.color === opp && p.type !== 'p').filter(p => {
      if (!g.attackers(p.square, me.color).includes(sq)) return false;
      if (p.type === 'k') return true;
      const defended = g.attackers(p.square, opp).length > 0;
      return VAL[p.type] > VAL[me.type] || !defended;
    });
    return targets.length >= 2 ? targets : null;
  }

  /** Piezas propias que quedan sin suficiente protección después de la jugada. */
  function hanging(fen, colour, ignore = []) {
    let g; try { g = new Chess(fen); } catch { return []; }
    return pieces(g).filter(p => p.color === colour && p.type !== 'k' && p.type !== 'p' && !ignore.includes(p.square))
      .filter(p => { try { return !C.isPieceSafe(g, p); } catch { return false; } })
      .sort((a, b) => VAL[b.type] - VAL[a.type]);
  }

  function moveFromUci(fen, uci) {
    try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
  }

  /** Descripción de lo que hace la jugada. */
  function describe(fenBefore, m, lastMove) {
    if (m.flags.includes('k')) return 'Enroque corto: el rey se pone a salvo y la torre se activa.';
    if (m.flags.includes('q')) return 'Enroque largo: el rey se refugia en el flanco de dama y la torre llega al centro.';
    if(m.promotion||m.flags.includes('e'))return 'Has elegido '+action(m)+'.';
    if (m.captured) {
      if (lastMove && lastMove.captured && lastMove.to === m.to) return 'Recapturas en '+m.to+' con '+art(m.piece)+'.';
      const g = new Chess(fenBefore);
      const defended = g.attackers(m.to, flip(m.color)).length > 0;
      if (!defended || VAL[m.captured] > VAL[m.piece]) return `Gana material: ${art(m.captured)} de ${m.to} no estaba bien defendid${FEM[m.captured] ? 'a' : 'o'}.`;
      return `${cap(art(m.piece))} captura ${art(m.captured)} de ${m.to}.`;
    }
    return null;
  }
  const cap = s => s[0].toUpperCase() + s.slice(1);

  // Reproducir la variante evita interpretar una recaptura como ganancia limpia.
  function variation(fen, result) {
    const g = new Chess(fen), moves = [];
    for (const u of result?.lines?.[0]?.pv?.slice(0, 6) || []) {
      try { moves.push(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); }
      catch { break; }
    }
    return moves;
  }
  const gain = m => (VAL[m.captured] || 0) + (m.promotion ? VAL[m.promotion] - 1 : 0);
  const balance = (moves, c) => moves.reduce((v, m) => v + (m.color === c ? 1 : -1) * gain(m), 0);
  const target = p => art(p.type) + ' de ' + p.square;
  function exposed(fen, colour, reply) {
    if (!reply?.captured || reply.captured === 'p') return false;
    const g = new Chess(fen), p = g.get(reply.to);
    return p?.color === colour && !C.isPieceSafe(g, { ...p, square: reply.to });
  }
  function consequence(m, fen, after, before) {
    const seq = variation(fen, after), r = seq[0];
    const ev = C.subjective(after.eval, m.color);
    const prior = before && C.subjective(before.eval, m.color);
    const out = [];
    if (prior?.type === 'mate' && prior.value > 0 && !(ev.type === 'mate' && ev.value > 0))
      {const win=moveFromUci(m.before,before.lines[0]?.pv[0]);if(win)out.push('Había un mate en '+prior.value+'. El primer paso era '+action(win)+'.');}
    if (!r) return out.concat(new Chess(fen).isStalemate() ? 'El rey rival queda ahogado y la partida termina en tablas.' : 'La partida termina aquí.');
    const fork=forkTargets(r.after,r.to);
    if(r.san.endsWith('#'))out.push('El rival puede '+action(r)+'.');
    else if(fork)out.push('Si el rival '+action(r,'third',false)+', ataca a la vez '+list(fork.map(t=>art(t.type)+' de '+t.square))+'.');
    else if(r.captured)out.push('El rival puede '+action(r)+'.');
    else if(r.san.endsWith('+')||r.promotion)out.push('El rival puede '+action(r)+'.');
    else if(seq[2]?.captured)out.push('Si el rival '+action(r,'third')+' y decides '+action(seq[1])+', podrá '+action(seq[2])+'.');
    else out.push('La mejor respuesta del rival es '+action(r)+'.');
    if(ev.type==='mate'&&ev.value<0&&!r.san.endsWith('#'))out.push('El rival tiene mate forzado en '+Math.abs(ev.value)+'.');
    return out;
  }

  // Piezas que se entregan: la que mueve y las que quedan atacadas (dos como máximo).
  function offers(m, sacrifice) {
    const g = new Chess(m.after), replies = g.moves({ verbose: true }), moved = g.get(m.to);
    const list = (sacrifice || []).slice(0, 1);
    if (list.length && !list.includes(m.to) && moved && VAL[moved.type] >= 3 && moved.type !== 'k' &&
        VAL[moved.type] > (VAL[m.captured] || 0) && !C.isPieceSafe(g, { ...moved, square: m.to })) list.push(m.to);
    return list.map(sq => ({ sq, piece: g.get(sq),
      // Al coronar capturando se explica la dama, que es lo habitual.
      take: replies.filter(r => r.captured && r.to === sq && (!r.promotion || r.promotion === 'q')) }))
      .filter(o => o.piece?.color === m.color && o.take.length);
  }
  // Mate en una que amenaza la jugada si el rival no hiciera nada.
  function mateThreat(m) {
    if (/[+#]$/.test(m.san)) return null;
    const f = m.after.split(' ');
    f[1] = m.color; f[3] = '-';
    try {
      const mates = new Chess(f.join(' ')).moves({ verbose: true }).filter(x => x.san.endsWith('#') && (!x.promotion || x.promotion === 'q'));
      return mates.find(x => x.from === m.to) || mates[0] || null;
    } catch { return null; }
  }
  /** Idea de una brillante: qué se entrega y qué se consigue a cambio. */
  function brilliantIdea(m, sacrifice, after) {
    const list = offers(m, sacrifice);
    if (!list.length) return '';
    const old = new Chess(m.before), own = list.find(o => o.sq === m.to), other = list.find(o => o.sq !== m.to);
    const parts = [];
    if (own) parts.push('entregas ' + art(own.piece.type) + ' en ' + own.sq + (m.captured ? ' por ' + (FEM[m.captured] ? 'una ' : 'un ') + NAME[m.captured] : ''));
    if (other) {
      const was = old.get(other.sq);
      const ignored = was?.color === m.color && old.attackers(other.sq, flip(m.color)).length && !C.isPieceSafe(old, { ...was, square: other.sq });
      parts.push((ignored ? 'ignoras la amenaza contra ' : 'dejas que capturen ') + 'tu ' + NAME[other.piece.type] + ' de ' + other.sq);
    }
    const ev = C.subjective(after.eval, m.color), check = m.san.endsWith('+'), threat = mateThreat(m);
    let gain = '';
    if (threat) gain = 'Así amenazas ' + action(threat) + '.';
    else if (ev.type === 'mate' && ev.value > 0) gain = (check ? 'Das jaque y tienes' : 'A cambio tienes') + ' mate forzado en ' + ev.value + '.';
    else if (ev.type === 'cp') gain = (check ? 'Das jaque y ' : 'Aun así, ') + (ev.value >= 150 ? 'tienes una ventaja clara.' : ev.value >= -50 ? 'mantienes la partida igualada.' : 'es tu mejor opción.');
    return cap(parts.join(' e ').replace(/ e (?!i)/, ' y ')) + '. ' + gain;
  }

  /**
   * ctx: { cls, before (pos analizada antes), after (pos analizada después), lastMove }
   * Devuelve frases cortas para el entrenador.
   */
  function explain(fenBefore, m, fenAfter, ctx) {
    const out = [];
    const { cls, before, after } = ctx;
    const bad = ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(cls);
    const d = describe(fenBefore, m, ctx.lastMove);
    const fork = forkTargets(fenAfter, m.to);
    if(m.san.endsWith('#'))return ['Jaque mate con '+art(m.piece)+' en '+m.to+'.'];
    const idea = cls==='brilliant' && after ? brilliantIdea(m, ctx.sacrifice, after) : '';
    if (idea) return [idea];
    if (fork && !bad && cls!=='brilliant') out.push(`Ataque doble: ${art(m.piece)} ataca a la vez ${list(fork.map(p => art(p.type)))}.`);
    else if (d && !bad) out.push(d);
    if (bad && after) out.push(...consequence(m, fenAfter, after, before));
    return out;
  }

  // Reproduce solo jugadas legales de la variante guardada.
  function trace(fen,pv,side){
    const g=new Chess(fen), moves=[];
    let net=0;
    for(const u of (pv||[]).slice(0,7)){
      const m=moveFromUci(g.fen(),u);
      if(!m)break;
      g.move(m.san);moves.push(m);
      net+=(m.color===side?1:-1)*((VAL[m.captured]||0)+(m.promotion?VAL[m.promotion]-1:0));
    }
    const text=moves.map(m=>RV.es(m.san)).join(' ');
    const key=moves.find(m=>m.san.endsWith('#'))||moves.find(m=>m.color===side&&m.captured)||moves.find(m=>m.color===side&&m.san.includes('+'));
    let why='';
    if(key){
      const who=key.color==='w'?'Las blancas':'Las negras';
      why=who+(key.san.endsWith('#')?' dan mate con ':key.captured?' capturan '+art(key.captured)+' en '+key.to+' con ':' dan jaque con ')+RV.es(key.san)+'.';
    }
    if(net&&!g.isCheckmate())why+=' Balance material de esta línea para '+(side==='w'?'blancas':'negras')+' '+(net>0?'+':'−')+Math.abs(net)+'.';
    return {moves,text,why};
  }
  function action(m,person='inf',check=true){
    const verb=(inf,third)=>person==='inf'?inf:third;
    const castle=m.flags.includes('k')||m.flags.includes('q');
    const origin=/^[KQRBN][a-h1-8]+x?[a-h][1-8]/.test(m.san)||m.piece==='p'&&m.captured;
    const piece=art(m.piece)+(origin?' de '+m.from:'');
    let text;
    if(castle)text=verb('enrocar','enroca')+(m.flags.includes('k')?' en corto':' en largo');
    else if(m.captured)text=verb('capturar','captura')+' '+art(m.captured)+(m.flags.includes('e')?' al paso':'')+' en '+m.to+' con '+piece;
    else text=verb('mover','mueve')+' '+piece+' a '+m.to;
    if(m.promotion)text+=' y '+verb('coronar','corona')+' '+NAME[m.promotion];
    if(check&&/[+#]$/.test(m.san))text+=' y '+verb('dar','da')+(m.san.endsWith('#')?' mate':' jaque');
    return text;
  }
  function plan(moves){
    const [a,b,c]=moves;if(!a)return '';
    let text='Era mejor '+action(a);
    if(!a.san.endsWith('#')){
      const fork=forkTargets(a.after,a.to);
      if(fork)text+=' para atacar a la vez '+list(fork.map(t=>art(t.type)+' de '+t.square));
    }
    if(!b||!c)return text+'.';
    const block=a.san.endsWith('+')&&!b.captured&&b.piece!=='k'&&!b.promotion;
    const answer=block?'bloquea con '+art(b.piece)+' en '+b.to:action(b,'third');
    const recapture=c.captured&&b.to===c.to&&!c.promotion;
    const continuation=recapture?'capturar'+(FEM[c.captured]?'la':'lo')+' con '+art(c.piece)+(c.san.endsWith('#')?' y dar mate':c.san.endsWith('+')?' y '+(a.san.endsWith('+')?'volver a ':'')+'dar jaque':''):action(c);
    return text+'. Si el rival '+answer+', puedes '+continuation+'.';
  }
  function narration(seq,kind,ev){
    const [a,b]=seq.moves;
    if(!a)return 'La partida ha terminado.';
    let text=kind==='takeIdea'?'Si el rival '+action(a,'third',false):kind==='avoidIdea'?'Si el rival rechaza el sacrificio y '+action(a,'third',false):'Si el rival '+action(a,'third',false);
    if(a.san.endsWith('#'))return text+', te da mate.';
    if(!b)return text+', '+(new Chess(a.after).isDraw()?'la partida termina en tablas.':'esa es la respuesta calculada.');
    if(kind==='takeIdea'&&new Chess(a.before).moves().length===1)text='El rival solo puede '+action(a)+'. Entonces puedes '+action(b);
    else text+=', puedes '+action(b);
    if(b.san.endsWith('#'))return text+'.';
    const fork=forkTargets(b.after,b.to);
    if(fork)text+='. Así atacas a la vez '+list(fork.map(t=>art(t.type)+' de '+t.square));
    if(ev?.type==='mate'&&ev.value){
      const winning=(ev.value>0)===(b.color==='w');
      text+=winning?(kind==='takeIdea'?'. Así das mate en '+Math.abs(ev.value)+' jugadas':'. Tienes mate forzado en '+Math.abs(ev.value)):'. El rival tiene mate forzado en '+Math.abs(ev.value);
    }else{
      const later=seq.moves.slice(2).find(m=>m.color===b.color&&m.captured&&m.captured!=='p');
      if(later)text+='. En esta variante también consigues '+action(later);
      else if(kind==='takeIdea'&&a.piece==='k')text+='. Has obligado al rey a salir de '+a.from+' para tomar en '+a.to;
    }
    return text+'.';
  }
  function insight(m,p,before,after){
    const g=new Chess(m.after), replies=g.moves({verbose:true});
    const given=offers(m,(p.sacrifice||[]).filter(sq=>g.get(sq)?.color===m.color&&replies.some(r=>r.captured&&r.to===sq)));
    const offer=given[0]?.sq, take=given[0]?.take||[];
    const decline=replies.filter(r=>!r.captured||!given.some(o=>o.sq===r.to));
    const missed=p.cls==='miss', source=missed?before:after;
    const line=trace(source.fen,source.lines[0]?.pv,m.color);
    const notes=[],arrows=[];
    for(const o of given)arrows.push({from:o.take[0].from,to:o.sq,kind:'alt'});
    if(p.complicated||p.tactic){
      const old=new Chess(m.before);
      for(const t of pieces(g).filter(t=>t.color!==m.color&&t.type!=='p')){
        const opened=g.attackers(t.square,m.color).find(s=>s!==m.to&&!old.attackers(t.square,m.color).includes(s));
        if(opened)arrows.push({from:opened,to:t.square,kind:'best'});
      }
    }
    const targets=forkTargets(m.after,m.to)||[];
    if(targets.length){
      if(!p.tactic&&!given.some(o=>o.sq===m.to))notes.push('Desde '+m.to+' atacas '+list(targets.map(t=>art(t.type)+' de '+t.square))+'.');
      targets.forEach(t=>arrows.push({from:m.to,to:t.square,kind:'best'}));
    }
    if(p.cls==='great'||missed){
      const alt=before.lines.find(l=>l.pv[0]!==m.lan);
      if(alt&&!missed){const other=moveFromUci(m.before,alt.pv[0]);if(other)notes.push('Si hubieras optado por '+action(other)+', la evaluación sería '+RV.evalText(alt.eval)+' en lugar de '+RV.evalText(after.eval)+'.');}
    }
    if(!RV.S.continuation && missed && line.moves.length && line.why)notes.push(line.why);
    if(!offer && RV.S.continuation && line.text)notes.push((missed?'Oportunidad perdida · ':'Continuación calculada · ')+line.text+'. '+line.why);
    if(!arrows.length&&line.moves.length)arrows.push({from:line.moves[0].from,to:line.moves[0].to,kind:'best'});
    if(!arrows.length)arrows.push({from:m.from,to:m.to,kind:'best'});
    return {offer,take,takes:given.map(o=>o.take),decline,notes,arrows,missed};
  }
  window.Tactics = { action, plan, narration, trace, insight, explain, brilliantIdea, variation, consequence, exposed, forkTargets, hanging, describe, moveFromUci, art, NAME, es };
})();
