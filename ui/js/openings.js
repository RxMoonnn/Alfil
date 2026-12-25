/* Explorador de aperturas y repertorio. */
(function () {
  const ICON = window.ICON;
  const { Chess } = window.ChessLib;
  const RV = window.RV;
  const $ = RV.$, esc = RV.esc;
  const pane = $('paneOpen');
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const LIST = (window.DATA.openings || []).map(([eco, name, moves]) => ({ eco, name, moves: moves.split(' '), key: norm(eco + ' ' + name) }));
  const FAMILIES = ['Siciliana', 'Francesa', 'Caro-Kann', 'Española', 'Italiana', 'Gambito de Dama', 'India de Rey', 'Nimzo-India', 'Eslava', 'Grünfeld', 'Londres', 'Inglesa', 'Escandinava', 'Pirc', 'Holandesa', 'Alekhine', 'Petrov', 'Escocesa', 'Vienesa', 'Gambito de Rey'];

  const O = { moves: [], idx: 0, query: '' };
  const rep = () => RV.store.get('rep', { w: [], b: [] });

  function fens() { const g = new Chess(), out = [g.fen()]; for (const s of O.moves) { g.move(s); out.push(g.fen()); } return out; }
  function nameAt(fs, i) { for (let k = i; k >= 0; k--) { const b = RV.bookOf(fs[k]); if (b) return { eco: b.split('|')[0], name: b.split('|')[1], exact: k === i, at: k }; } return null; }

  function continuations(fen, path) {
    const g = new Chess(fen);
    const out = [];
    for (const m of g.moves({ verbose: true })) {
      const g2 = new Chess(fen); g2.move(m.san);
      const b = RV.bookOf(g2.fen());
      if (!b) continue;
      const pre = path.concat(m.san);
      const pop = LIST.filter(o => o.moves.length >= pre.length && pre.every((s, i) => o.moves[i] === s)).length;
      out.push({ san: m.san, eco: b.split('|')[0], name: b.split('|')[1], pop });
    }
    return out.sort((a, b) => b.pop - a.pop);
  }

  let feedback = RV.store.get('openingFeedback') !== false, revision = 0, timer;
  const positions = new Map();
  async function evaluate(fen) {
    if (positions.has(fen)) return positions.get(fen);
    const result = await RV.pool.live(fen, 11);
    if (positions.size >= 100) positions.delete(positions.keys().next().value);
    positions.set(fen, result);
    return result;
  }
  const assessment = () => '<label class="op-switch">Valorar jugadas<input type="checkbox" role="switch" id="opFeedback" '+(feedback?'checked':'')+'></label><div id="opVerdict" aria-live="polite"></div>';
  function assess(g, move, previous, inBook, arrows=[]) {
    const fen=g.fen(), output=$('opVerdict'), toggle=$('opFeedback');
    toggle.onchange=()=>{
      feedback=toggle.checked;
      RV.store.set('openingFeedback',feedback);
      assess(g,move,previous,inBook,arrows);
    };
    const id=++revision;
    clearTimeout(timer);
    RV.showEval(true);
    RV.setEval(positions.get(fen)?.eval || null);
    const paint=cls=>RV.board.setOverlays({last:move,check:RV.checkSquare(g),arrows,
      badge:cls?{sq:move.to,cls}:null});
    paint(null);
    output.textContent=feedback&&move?'Valorando…':'';
    timer=setTimeout(async()=>{
      try {
        const after=await evaluate(fen);
        if(id!==revision)return;
        RV.setEval(after.eval);
        if(!feedback || !move)return;
        async function grade(m,post,book){
          const before=await evaluate(m.before);
          const result=window.Classifier.classifyMove(before,post,m,{profile:RV.S.profile,elo:RV.S.elo,inBook:false,prevCls:null,lastMove:null});
          return book && result.loss < .045 && post.eval.type!=='mate' ? 'book' : result.cls;
        }
        const cls=await grade(move,after,inBook);
        if(id!==revision)return;
        paint(cls);
        const verdict=(m,c)=>'<span>'+RV.icon(c)+esc(RV.es(m.san))+' · '+esc(RV.label(c))+'</span>';
        output.innerHTML=verdict(move,cls);
        if(previous && previous.color===side && move.color!==side){
          const own=await grade(previous,await evaluate(previous.after),!!RV.bookOf(previous.after));
          if(id===revision)output.innerHTML=verdict(previous,own)+verdict(move,cls);
        }
      }catch(e){if(id===revision)output.textContent='Evaluación no disponible';}
    },160);
  }
  function render(animate = true, lastMove = null) {
    const fs = fens();
    const fen = fs[O.idx];
    const path = O.moves.slice(0, O.idx);
    const nm = nameAt(fs, O.idx);
    RV.board.setPosition(fen, { animate, move: lastMove });
    const g = new Chess(fen);
    const mv = O.idx ? new Chess(fs[O.idx - 1]).move(O.moves[O.idx - 1]) : null;
    RV.board.setOverlays({ last: mv, check: RV.checkSquare(g) });
    RV.board.legal = sq => g.moves({ square: sq, verbose: true }).map(m => ({ sq: m.to, capture: !!m.captured }));
    RV.setPlayers(fen, { w: { name: 'Blancas' }, b: { name: 'Negras' } });
    const conts = continuations(fen, path);
    const r = rep();
    const results = O.query ? LIST.filter(o => o.key.includes(norm(O.query))).slice(0, 40) : [];
    pane.innerHTML = `
      <div class="sub-head"><button class="icon-btn" id="oBack" type="button" aria-label="Volver">${ICON('back')}</button><b>Aperturas</b></div>
      <div class="pp">
        <input class="search-in" id="oSearch" type="search" autocomplete="off" placeholder="Buscar: Siciliana, Londres, Caro-Kann, B90…" value="${esc(O.query)}">
        ${practiceMenu()}
        ${O.query ? `<div class="o-results">${results.length ? results.map((o, i) => `<button class="o-row" type="button" data-r="${i}"><b>${esc(o.eco)}</b> ${esc(o.name)}<small>${esc(o.moves.slice(0, 8).map(RV.es).join(' '))}${o.moves.length > 8 ? '…' : ''}</small></button>`).join('') : '<p class="hint left">No hay aperturas con ese nombre.</p>'}</div>` : `
        <div class="field"><span class="lbl">Aperturas principales</span><div class="chips">${FAMILIES.map(f => `<button class="chip" type="button" data-f="${esc(f)}">${esc(f)}</button>`).join('')}</div></div>`}
        <div class="o-current">
          <span class="lbl">${O.idx ? 'Posición actual' : 'Posición inicial'}</span>
          <h3>${nm ? `<span class="eco">${esc(nm.eco)}</span> ${esc(nm.name)}` : 'Elige una apertura o mueve una pieza'}</h3>
          ${O.idx && nm && !nm.exact ? `<p class="hint left">Fuera de teoría. La última variante conocida es ${esc(nm.name)}.</p>` : ''}
          <div class="o-path">${path.map((s, i) => `<button class="chip${i === O.idx - 1 ? ' on' : ''}" type="button" data-p="${i + 1}">${i % 2 === 0 ? (i / 2 + 1) + '.' : ''}${esc(RV.es(s))}</button>`).join('')}</div>
          ${O.idx ? `<div class="actions"><button class="chip" type="button" data-save="w">Guardar con blancas</button><button class="chip" type="button" data-save="b">Guardar con negras</button><button class="chip" type="button" id="oReset">Empezar de cero</button></div>` : ''}
        </div>
        ${conts.length ? `<div class="field"><span class="lbl">Continuaciones de teoría (${conts.length})</span><div class="o-conts">${conts.slice(0, 14).map(c => `<button class="o-row" type="button" data-c="${esc(c.san)}"><b>${esc(RV.es(c.san))}</b> ${esc(c.name)}<small>${esc(c.eco)}</small></button>`).join('')}</div></div>` : (O.idx ? '<p class="hint left">Esta jugada no está en el libro.</p>' : '')}
        ${(r.w.length || r.b.length) ? `<div class="field"><span class="lbl">Tu repertorio</span><div class="o-rep">${['w', 'b'].flatMap(c => r[c].map((l, i) => `<div class="o-row rep"><button type="button" class="o-load" data-load="${c}${i}"><b>${c === 'w' ? '♔' : '♚'}</b> ${esc(l.name || 'Línea')}<small>${esc(l.moves.map(RV.es).join(' '))}</small></button><button class="icon-btn sm" type="button" data-del="${c}${i}" aria-label="Borrar">${ICON('trash')}</button></div>`)).join('')}</div><p class="hint left">Practícalo en Entrenar › Repertorio.</p></div>` : ''}
      </div>`;
    bindPractice();
    assess(g,mv,null,!!RV.bookOf(fen));
    $('oBack').onclick = () => RV.setView('train');
    const s = $('oSearch');
    s.oninput = () => { O.query = s.value; const pos = s.selectionStart; render(false); const n = $('oSearch'); n.focus(); n.setSelectionRange(pos, pos); };
    pane.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { showLine(results[+b.dataset.r].moves); });
    pane.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { O.query = b.dataset.f; render(false); $('oSearch').focus(); });
    pane.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const to = +b.dataset.p; animTo(to); });
    pane.querySelectorAll('[data-c]').forEach(b => b.onclick = () => play(b.dataset.c));
    pane.querySelectorAll('[data-save]').forEach(b => b.onclick = () => {
      const c = b.dataset.save, R = rep();
      const line = { moves: O.moves.slice(0, O.idx), name: nm ? nm.name : 'Línea propia' };
      if (!R[c].some(l => l.moves.join(' ') === line.moves.join(' '))) R[c].push(line);
      RV.store.set('rep', R); RV.toast(`Guardada con ${c === 'w' ? 'blancas' : 'negras'}`); render(false);
    });
    pane.querySelectorAll('[data-load]').forEach(b => b.onclick = () => { const c = b.dataset.load[0], i = +b.dataset.load.slice(1); showLine(rep()[c][i].moves); });
    pane.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const R = rep(), c = b.dataset.del[0], i = +b.dataset.del.slice(1); R[c].splice(i, 1); RV.store.set('rep', R); render(false); });
    const rs = $('oReset'); if (rs) rs.onclick = () => { animation++; O.moves = []; O.idx = 0; render(true); };
  }
  function play(san) {
    animation++;
    const fs = fens();
    const g = new Chess(fs[O.idx]);
    let m; try { m = g.move(san); } catch { return; }
    O.moves = O.moves.slice(0, O.idx).concat(m.san); O.idx++;
    RV.moveSound(m);
    render(true, { from: m.from, to: m.to, rook: RV.rookOf(m) });
  }
  let animation = 0;
  function animTo(to) {
    const token = ++animation;
    const step = () => {
      if (token !== animation || O.idx === to || to > O.moves.length) return;
      const fs = fens();
      if (O.idx < to) { const m = new Chess(fs[O.idx]).move(O.moves[O.idx]); O.idx++; render(true, { from: m.from, to: m.to, rook: RV.rookOf(m) }); }
      else { O.idx--; render(true); }
      setTimeout(step, Math.max(90, RV.S.speed * 0.8));
    };
    step();
  }
  function showLine(moves) { const token = ++animation; O.moves = moves.slice(); O.idx = 0; O.query = ''; render(false); setTimeout(() => token === animation && animTo(moves.length), 150); }

  // Se comparte el tablero del explorador. Cada búsqueda pertenece a una sesión.
  let studio = null, engine = null, side = 'w';
  function closeStudio() {
    animation++;
    revision++; clearTimeout(timer);
    studio = null;
    if (engine) { engine.fail('Sesión terminada'); engine = null; }
    RV.board.legal = null;
    RV.setFlip(false);
    RV.showEval(false);
  }
  const labelSide = c => c === 'w' ? 'blancas' : 'negras';
  const sideSelect = () => `<select id="practiceSide" class="search-in" aria-label="Tu color"><option value="w">Juego con blancas</option><option value="b" ${side==='b'?'selected':''}>Juego con negras</option></select>`;
  const action = (id,text,primary=false) => `<button type="button" class="btn ${primary?'primary':''}" id="${id}">${text}</button>`;
  const listen = (id,fn) => { if ($(id)) $(id).onclick=fn; };
  const startFen = new Chess().fen();
  function selectedFamily() {
    if(O.query || !O.moves.length)return '';
    const entry=LIST.find(o=>o.moves.length===O.moves.length && o.moves.every((m,i)=>m===O.moves[i]));
    return entry?.name.split(':')[0] || '';
  }
  function practiceMenu() {
    return `<section class="focus-plan"><small>PRÁCTICA DE APERTURAS</small>${sideSelect()}
      ${assessment()}
      ${action('playHere','Seguir desde aquí contra Stockfish',true)}
      <div class="actions">${O.moves.length?action('exactLine','Repetir variante'):''}
      ${O.query || O.moves.length?action('familyLine','Practicar apertura'):''}
      ${action('stockLine','Stockfish elige',!O.moves.length)}${action('editPos','Editar posición')}</div>
      <p>${O.query?'Practica cualquiera de las líneas de la búsqueda o selecciona una variante.':O.moves.length?'Variante exacta · '+O.moves.length+' movimientos. Apertura · '+esc(selectedFamily()||'continuaciones de la línea actual')+'.':'Busca una apertura o deja que el motor elija sus respuestas de libro.'}</p></section>`;
  }
  function bindPractice() {
    $('practiceSide').onchange=e=>side=e.target.value;
    listen('playHere',()=>begin(null,'Partida de práctica',fens()[O.idx]));
    listen('editPos',()=>edit(fens()[O.idx]));
    listen('exactLine',()=>begin([O.moves.slice()], 'Variante exacta'));
    listen('stockLine',()=>begin(LIST.map(o=>o.moves),'Stockfish elige'));
    listen('familyLine',()=>{
      const path=O.moves.slice(0,O.idx);
      const family=selectedFamily();
      const lines=LIST.filter(o=>O.query ? o.key.includes(norm(O.query)) :
        family ? o.name.split(':')[0]===family : path.every((m,i)=>m===o.moves[i]));
      if (!lines.length) return RV.toast('No hay líneas de libro para esta selección.');
      begin(lines.map(o=>o.moves),family||O.query||'Práctica de apertura');
    });
  }
  function edit(fen=startFen) {
    closeStudio();
    const s=studio={editing:true,fen,brush:'P'};
    RV.board.setPosition(fen,{animate:false}); RV.board.setOverlays({});
    $('pTop').textContent='Editor de posición'; $('pBot').textContent='Elige una pieza y pulsa una casilla';
    pane.innerHTML=`<div class="pp"><h2 class="pp-title">Configura el tablero</h2>
      <div class="palette">${[...'KQRBNPkqrbnp'].map((c,i)=>`<button class="chip" type="button" data-brush="${c}" aria-label="${['Rey','Dama','Torre','Alfil','Caballo','Peón'][i%6]} · ${labelSide(i<6?'w':'b')}"><i class="pc ${i<6?'w':'b'}${c.toLowerCase()}"></i></button>`).join('')}</div>
      <div class="actions"><button class="chip" data-brush="1">Borrar pieza</button>${action('emptyPos','Vaciar')}${action('initialPos','Inicial')}</div>
      <label class="field">Turno<select class="search-in" id="turnPos"><option value="w">Blancas</option><option value="b">Negras</option></select></label>
      <label class="field">FEN<input class="search-in" id="fenPos" spellcheck="false"></label>
      <div class="actions">${action('loadPos','Cargar FEN')}${action('copyPos','Copiar FEN')}</div>
      <p class="hint left">Al colocar piezas se borran los derechos de enroque y captura al paso. Puedes indicarlos en la FEN.</p>
      ${sideSelect()}<div class="actions">${action('solvePos','Practicar posición',true)}${action('exitPos','Volver')}</div>
      <p role="alert" id="posError"></p></div>`;
    const paint=()=>pane.querySelectorAll('[data-brush]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.brush===s.brush)));
    pane.querySelectorAll('[data-brush]').forEach(b=>b.onclick=()=>{s.brush=b.dataset.brush;paint()});paint();
    $('turnPos').value=fen.split(' ')[1]; $('fenPos').value=fen;
    $('practiceSide').onchange=e=>side=e.target.value;
    $('turnPos').onchange=e=>{const a=s.fen.split(' ');a[1]=e.target.value;a[3]='-';$('fenPos').value=s.fen=a.join(' ')};
    listen('emptyPos',()=>edit('8/8/8/8/8/8/8/8 w - - 0 1'));
    listen('initialPos',()=>edit());
    listen('exitPos',back);
    listen('copyPos',async()=>{try{await navigator.clipboard.writeText($('fenPos').value);RV.toast('FEN copiada')}catch{$('fenPos').select()}});
    function valid(run){
      try {
        const g=new Chess($('fenPos').value.trim());
        const other=g.turn()==='w'?'b':'w';
        const king=g.board().flat().find(p=>p?.type==='k'&&p.color===other);
        if (!king || g.isAttacked(king.square,g.turn())) throw Error();
        for (const [symbol,kingSq,rookSq] of [['K','e1','h1'],['Q','e1','a1'],['k','e8','h8'],['q','e8','a8']]) {
          if (!g.fen().split(' ')[2].includes(symbol)) continue;
          const color=kingSq[1]==='1'?'w':'b';
          if (g.get(kingSq)?.type!=='k'||g.get(kingSq)?.color!==color||g.get(rookSq)?.type!=='r'||g.get(rookSq)?.color!==color) throw Error();
        }
        if(run) begin(null,'Posición personalizada',g.fen()); else edit(g.fen());
      } catch { $('posError').textContent='Posición inválida. Comprueba los dos reyes, los peones y el turno.'; }
    }
    listen('loadPos',()=>valid(false));listen('solvePos',()=>valid(true));
  }
  RV.board.el.addEventListener('pointerdown',e=>{
    if(!studio?.editing || e.button!==0)return;
    const sq=RV.board.sqAt(e.clientX,e.clientY); if(!sq)return;
    e.preventDefault(); e.stopImmediatePropagation();
    const rows=studio.fen.split(' ')[0].split('/').map(row=>row.replace(/[1-8]/g,n=>'1'.repeat(+n)).split(''));
    rows[8-Number(sq[1])][sq.charCodeAt(0)-97]=studio.brush;
    studio.fen=rows.map(row=>row.join('').replace(/1+/g,r=>String(r.length))).join('/')+' '+$('turnPos').value+' - - 0 1';
    $('fenPos').value=studio.fen; $('posError').textContent='';
    RV.board.setPosition(studio.fen,{animate:false});
  },true);
  function back(){closeStudio();render(false)}
  function begin(lines,title,fen=startFen){
    closeStudio();
    studio={lines,title,fen,g:new Chess(fen),moves:[],msg:'',busy:false};
    RV.setFlip(side==='b'); advance();
  }
  function drawSession(last){
    const s=studio,g=s.g;
    const history=g.history({verbose:true});
    RV.board.setPosition(g.fen(),{move:last&&{from:last.from,to:last.to,rook:RV.rookOf(last)},animate:!!last});
    RV.board.setOverlays({last,check:RV.checkSquare(g),arrows:s.arrow?[s.arrow]:[]});
    RV.setPlayers(g.fen(),Object.fromEntries(['w','b'].map(c=>[c,{name:c===side?'Tú':'Stockfish'}])));
    RV.board.legal=s.busy||s.end?null:sq=>g.moves({square:sq,verbose:true}).map(m=>({sq:m.to,capture:!!m.captured}));
    const book=RV.bookOf(g.fen());
    pane.innerHTML=`<div class="pp"><h2 class="pp-title">${esc(s.title)}</h2>
      <section class="focus-plan"><small>${labelSide(side).toUpperCase()} · ${s.moves.length} MOVIMIENTOS</small>
      ${assessment()}
      <h3>${esc(s.end|| (s.busy?'Stockfish está pensando…':'Te toca'))}</h3>
      <p aria-live="polite">${esc(s.msg || (s.lines?'Encuentra una continuación de libro.':'Juega libremente o pide una pista.'))}</p>
      ${book?'<p>'+esc(book.split('|')[1]||'')+'</p>':''}</section>
      <p class="line">${esc(s.moves.map(RV.es).join(' '))}</p>
      <div class="actions">${!s.end&&!s.busy?action('tipPos','Mejor jugada',true):''}
      ${s.end&&s.lines&&!g.isGameOver()?action('continuePos','Seguir contra Stockfish',true):''}
      ${s.moves.length&&!s.busy?action('undoPos','Deshacer'):''}
      ${action('againPos','Repetir')}${action('changePos','Editar posición')}${action('exitPos','Volver')}</div></div>`;
    assess(g,history.at(-1),history.at(-2),!!book,s.arrow?[s.arrow]:[]);
    listen('exitPos',back);listen('againPos',()=>begin(s.lines,s.title,s.fen));
    listen('continuePos',()=>begin(null,'Partida de práctica',g.fen()));
    listen('changePos',()=>edit(g.fen()));
    listen('tipPos',()=>think(true));
    listen('undoPos',()=>{
      do {g.undo();s.moves.pop()} while(s.moves.length&&g.turn()!==side);
      s.end=s.msg='';advance();
    });
  }
  function advance(last){
    const s=studio,g=s.g;
    s.arrow=null;s.msg='';
    s.options=s.lines?[...new Set(s.lines.filter(l=>s.moves.every((m,i)=>l[i]===m)).map(l=>l[s.moves.length]).filter(Boolean))]:null;
    if(g.isGameOver())s.end=g.isCheckmate()?'Jaque mate':'Tablas';
    else if(s.options&&!s.options.length)s.end='¡Línea completada!';
    if(!s.end&&g.turn()!==side)return think(false,last);
    drawSession(last);
  }
  function practiceMove(from,to){
    const s=studio;if(s.busy||s.editing||s.end||s.g.turn()!==side)return;
    let m;try{m=s.g.move({from,to,promotion:window.PROMO||'q'})}catch{return}
    if(s.options&&!s.options.includes(m.san)){
      s.g.undo();s.msg='Esa jugada sale de la línea. Prueba otra o pide la mejor jugada.';drawSession();return;
    }
    s.moves.push(m.san);RV.moveSound(m);advance(m);
  }
  async function think(hint,last){
    const s=studio,g=s.g;s.busy=true;s.arrow=null;drawSession(last);
    try{
      const allowed=g.moves({verbose:true}).filter(m=>!s.options||s.options.includes(m.san));
      if(!allowed.length)throw Error();
      let best=allowed[0],line='';
      if(allowed.length>1){
        if(!engine){engine=new Engine();await engine.init(1)}
        if(studio!==s)return;
        const lines=await engine.analyse(g.fen(),{movetime:650,searchmoves:s.options?allowed.map(m=>m.lan):null});
        if(studio!==s)return;
        best=allowed.find(m=>m.lan===lines[0]?.pv[0]);
        if(!best)throw Error();
        if(!s.options)line=window.sanLine(g.fen(),lines[0].pv,5).map(RV.es).join(' ');
      }
      s.busy=false;
      if(hint){s.msg='Sugerencia · '+(line||RV.es(best.san));s.arrow={from:best.from,to:best.to,kind:'best'};drawSession()}
      else {const m=g.move(best.san);s.moves.push(m.san);RV.moveSound(m);advance(m)}
    }catch{
      if(studio!==s)return;
      s.busy=false;s.end='No se pudo calcular la jugada';s.msg='Pulsa Repetir para reiniciar el motor.';drawSession();
    }
  }

  const mod = {
    enter() { RV.showEval(false); render(false); },
    edit,
    drill(line,color){side=color;begin([line],'Tu variante');},
    resume(fen,color){side=color;begin(null,'Revancha contra Stockfish',fen);},
    onMove(from, to) {
      if(studio)return practiceMove(from,to);
      const g = new Chess(fens()[O.idx]);
      let m; try { m = g.move({ from, to, promotion: window.PROMO || 'q' }); } catch { return; }
      play(m.san);
    },
    leave() { closeStudio(); },
    nav(k) { if(studio)return; animation++; const n = O.moves.length; const to = k === 'first' ? 0 : k === 'prev' ? O.idx - 1 : k === 'next' ? O.idx + 1 : n; if (to < 0 || to > n) return; if (Math.abs(to - O.idx) === 1) animTo(to); else { O.idx = to; render(false); } },
    flip() { if(!studio)render(false); },
    showLine,
  };
  RV.register('openings', mod);
})();
