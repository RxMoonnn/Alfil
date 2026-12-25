/* Adivinar y repetir decisiones de una partida con el tiempo que marcaba el PGN. */
(function () {
  'use strict';
  const {Chess}=window.ChessLib;
  const {board,$,esc,es,ICON}=RV;
  const pane=$('paneChallenge');
  let session=null;
  const side=c=>c==='w'?'Blancas':'Negras';
  const validTime=n=>Number.isFinite(n)&&n>0;
  const literalTime=n=>n.toLocaleString('es',{maximumFractionDigits:2})+' s';
  const notation=(g,i)=>g.fens[i].split(' ')[5]+(g.moves[i].color==='w'?'.':'…');
  const player=(g,c)=>g.headers[c==='w'?'White':'Black']||side(c);
  const button=(id,label,primary=false)=>`<button type="button" id="${id}" class="btn${primary?' primary':''}">${label}</button>`;
  const listen=(id,fn)=>{if($(id))$(id).onclick=fn;};

  // [%clk] es el tiempo DESPUÉS de mover, con el incremento ya abonado.
  // Nunca se usa el reloj del rival ni se inventa un tiempo para un PGN sin marcas.
  function available(g,i) {
    if(!g.clocks?.length||!g.moves[i])return null;
    if(i>=2)return validTime(g.clocks[i-2])?g.clocks[i-2]:null;
    if(g.fens[0]!==new Chess().fen()||!Number.isFinite(g.clocks[i]))return null;
    return validTime(g.base)?g.base:null;
  }
  function displayClock(t) {
    const ds=Math.ceil(Math.max(0,t)*10), sec=Math.floor(ds/10);
    const pad=n=>String(n).padStart(2,'0');
    if(sec>=3600)return Math.floor(sec/3600)+':'+pad(Math.floor(sec/60)%60)+':'+pad(sec%60);
    return Math.floor(sec/60)+':'+pad(sec%60)+(sec<10?','+ds%10:'');
  }
  function candidates(s) {
    return s.game.moves.map((m,i)=>i).filter(i=>s.game.moves[i].color===s.color &&
      (s.kind==='guess'||available(s.game,i)!==null));
  }
  function start(game,idx=0,kind='guess') {
    if(!game?.moves?.length||!game.fens)return RV.toast('Primero abre una partida.');
    if(session)leave();
    const origin=Math.min(game.moves.length,Math.max(0,Number.isInteger(idx)?idx:0));
    const from=Math.min(origin,game.moves.length-1);
    session={game,origin,kind:kind==='clock'?'clock':'guess',color:game.moves[from].color,from,limit:5,phase:'setup'};
    RV.setView('challenge');
  }
  function resetBoard() {
    board.cancelDrag?.();
    board.el.querySelector('.promo')?.remove();
    board.clearSelection();
    board.clearMarks();
    board.legal=null;
  }
  function leave() {
    clearInterval(session?.timer);
    resetBoard();session=null;
    pane.replaceChildren();
  }
  function back(s,idx=s.origin){
    RV.openAt(s.game.pgn,idx);
  }
  function frame(s,content) {
    pane.innerHTML=`<div class="sub-head">
      <button class="link" id="chExit" type="button">${ICON('back')}Volver a la partida</button>
      <button class="icon-btn sm" type="button" id="chFlip" aria-label="Girar tablero" title="Girar tablero (F)">${ICON('flip')}</button>
    </div><div class="pp">${content}</div>`;
    pane.scrollTop=0;
    listen('chExit',()=>back(s));
    listen('chFlip',()=>{resetDrag();RV.setFlip(!board.flipped);mod.flip();});
    listen('chRestart',()=>setup(s));
  }
  function resetDrag(){
    board.cancelDrag?.();
    board.el.querySelector('.promo')?.remove();
    board.pieces.forEach(p=>board.place(p.el,p.sq));
    board.clearSelection();board.redrawOverlays();
  }
  function draw(s,i,attempt,cls) {
    resetBoard();
    RV.showEval(false);RV.setEval(null);
    const g=s.game,fen=attempt?.after||g.fens[i];
    const pos=new Chess(fen);
    board.setPosition(fen,{animate:!!attempt,move:attempt?{from:attempt.from,to:attempt.to,rook:RV.rookOf(attempt)}:null});
    board.setOverlays({last:attempt||g.moves[i-1],check:RV.checkSquare(pos),badge:cls?{sq:attempt.to,cls}:null});
    updatePlayers(s);
    if(s.phase==='play')board.legal=sq=>pos.moves({square:sq,verbose:true}).map(m=>({sq:m.to,capture:!!m.captured}));
  }
  function updatePlayers(s){
    const info=c=>({name:player(s.game,c),elo:s.game.headers[c==='w'?'WhiteElo':'BlackElo'],tag:c===s.color?'Tú':''});
    RV.setPlayers(board.fen,{w:info('w'),b:info('b')});
  }
  function setup(s) {
    clearInterval(s.timer);
    s.phase='setup';s.replies=[];
    const g=s.game,list=candidates(s),i=list.find(n=>n>=s.from)??list.at(-1);
    const pressure=s.kind==='clock';
    RV.setFlip(s.color==='b');
    draw(s,i??s.from);
    const selector=(id,attr,items,value)=>`<div id="${id}" class="seg ch-selector" aria-label="${attr}" role="group">${items.map(([key,label])=>`<button data-choice="${key}" type="button" class="${value===key?'on':''}" aria-pressed="${value===key}">${label}</button>`).join('')}</div>`;
    const option=n=>`<option value="${n}" ${i===n?'selected':''}>${notation(g,n)} ${side(s.color)}${pressure?' · '+displayClock(available(g,n)):''}</option>`;
    const amount=list.filter(n=>n>=i).length;
    frame(s,`
      <div>${selector('chKind','Modo de práctica',[['guess','Adivina la jugada'],['clock','Bajo presión']],s.kind)}</div>
      <div class="ch-hero">
        <small>${pressure?ICON('clock')+' Simulador de presión':ICON('target')+' Adivina la jugada'}</small>
        <h2 class="pp-title">${pressure?'Contra el reloj':'¿Qué jugarías?'}</h2>
        <p>${pressure?'Cada posición empieza con el tiempo que tenía el jugador al recibir el turno. El reloj arranca al comenzar.':'Encuentra una buena jugada sin ver la evaluación. Sumas puntos por calidad y aciertos si coincides con la partida.'}</p>
      </div>
      <div class="ch-field"><span>Tu color</span>${selector('chColor','Tu color',[['w','Blancas'],['b','Negras']],s.color)}</div>
      ${list.length?`<label class="ch-field">Empezar en<select id="chFrom" class="search-in">${list.map(option).join('')}</select></label>
      <div class="ch-field"><span>Posiciones</span>${selector('chLength','Posiciones',[[1,'1'],...([5,10].filter(n=>n<amount).map(n=>[n,String(n)])),...(amount>1?[[0,'Todas ('+amount+')']]:[])],amount===1?1:s.limit>=amount?0:s.limit)}</div>
      ${button('chStart','Comenzar',true)}
      ${pressure?'<p class="ch-muted">Solo aparecen turnos con tiempo conocido en el PGN. Cada reto usa la posición de la partida aunque juegues otra variante.</p>':''}`:
      `<p class="ch-muted" role="status">${pressure?'No hay tiempos de reloj para este color en el PGN. Prueba el otro color o juega sin límite.':'Este color no tiene jugadas registradas. Prueba el otro color.'}</p>
      ${pressure?button('chUntimed','Jugar sin reloj',true):''}`}
    `);
    const choose=(id,key)=>$(id)?.querySelectorAll('button').forEach(b=>b.onclick=()=>{
      s[key]=key==='limit'?Number(b.dataset.choice):b.dataset.choice;
      setup(s);
    });
    choose('chKind','kind');choose('chColor','color');choose('chLength','limit');
    if($('chFrom'))$('chFrom').onchange=e=>{s.from=Number(e.target.value);setup(s);};
    listen('chUntimed',()=>{s.kind='guess';setup(s);});
    listen('chStart',()=>{
      s.from=i;s.queue=list.filter(n=>n>=i).slice(0,s.limit||list.length);
      next(s);
    });
  }
  function progress(s){
    const k=s.replies.length,n=s.queue.length;
    const number=Math.min(k+(s.phase==='answer'?0:1),n);
    return `<div class="ch-progress"><div><b>Posición ${number} de ${n}</b><span>${total(s)} pts</span></div><progress max="${n}" value="${k}" aria-label="Posiciones resueltas"></progress></div>`;
  }
  const total=s=>s.replies.reduce((sum,r)=>sum+r.points,0);
  function next(s){
    if(s.replies.length===s.queue.length)return finish(s);
    const i=s.queue[s.replies.length];s.index=i;s.phase='play';
    const duration=s.kind==='clock'?available(s.game,i):null;
    draw(s,i);
    frame(s,`${progress(s)}
      <div class="ch-hero"><small>${notation(s.game,i)} ${side(s.color)}</small>
      ${duration?`<div id="chTime" role="timer" aria-label="Tiempo restante">${displayClock(duration)}</div>`:'<h2 class="pp-title">Te toca</h2>'}
      <p>${duration?'Juega antes de que se agote tu tiempo.':'Mueve una pieza para comparar tu decisión con la partida y con Stockfish.'}</p></div>
      <div class="ch-actions">${button('chReveal','Ver solución')}${button('chRestart','Reiniciar')}</div>
      <p class="ch-muted">Cada jugada vale hasta 100 puntos. Ver la solución sin jugar cuenta como cero.</p>`);
    listen('chReveal',()=>resolve(s,'skip'));
    s.started=performance.now();s.duration=duration;
    if(duration)s.timer=setInterval(()=>{
      const left=remaining(s);
      if(left<=0)return resolve(s,'timeout');
      $('chTime').textContent=displayClock(left);$('chTime').classList.toggle('low',left<=10);
    },80);
  }
  function remaining(s){return s.duration-(performance.now()-s.started)/1000;}
  function onMove(from,to){
    const s=session;if(s?.phase!=='play')return;
    const g=new Chess(s.game.fens[s.index]);
    let m;
    try {m=g.move({from,to,promotion:window.PROMO||'q'});}catch{return;}
    resolve(s,'move',m);
  }
  // La calidad y la coincidencia son independientes. Una alternativa excelente
  // debe puntuar mejor que repetir el mismo error cometido en la partida.
  const value={best:100,forced:100,brilliant:100,great:100,book:95,excellent:90,good:75,
    complicated:75,inaccuracy:50,mistake:25,miss:15,blunder:0};
  async function resolve(s,reason,m){
    if(s!==session||s.phase!=='play')return;
    clearInterval(s.timer);
    const spent=(performance.now()-s.started)/1000;
    if(s.duration&&spent>=s.duration){reason='timeout';m=null;}
    const game=s.game,i=s.index,orig=game.moves[i],same=orig.lan===m?.lan;
    const reply={i,reason,same,m,points:0,spent:Math.min(spent,s.duration||Infinity)};
    s.phase='checking';
    if(!m)resetDrag();
    draw(s,i,m,m?'pending':null);
    if(m)frame(s,progress(s)+'<div class="ch-hero" role="status">Stockfish está evaluando tu jugada…</div>');
    try {
      const before=game.results[i]||await RV.pool.live(orig.before,12);
      if(s!==session)return;
      reply.best=before.lines[0]?.san[0];
      if(m){
        const after=(same&&game.results[i+1])||await RV.pool.live(m.after,12);
        if(s!==session)return;
        const graded=(same&&game.plies[i])||Classifier.classifyMove(before,after,m,{
          profile:RV.S.profile,elo:RV.eloOf(s.color,game.headers),inBook:false,
          prevCls:game.plies[i-1]?.cls,lastMove:game.moves[i-1]
        });
        reply.cls=graded.cls;
        reply.points=value[graded.cls]??0;
        reply.eval=after.eval;
      }
    }catch{
      if(s!==session)return;
      s.phase='unavailable';
      frame(s,`${progress(s)}<p class="ch-muted">El motor no pudo evaluar la posición. No se descontaron puntos.</p>${button('chRepeat','Repetir posición',true)}${button('chRestart','Reiniciar')}`);
      listen('chRepeat',()=>next(s));
      return;
    }
    s.phase='answer';
    s.replies.push(reply);
    draw(s,i,m||orig,reply.cls);
    RV.moveSound(m||orig);
    const heading=reason==='skip'?'Solución':reason==='timeout'?'Tiempo agotado':same?'¡Coincidiste!':'Otra variante';
    const row=(label,content)=>`<div class="ch-result"><span>${label}</span><b>${content}</b></div>`;
    const originalTime=game.spent?.[i];
    frame(s,`${progress(s)}<div class="ch-hero" role="status"><small>+${reply.points} pts</small>
      <h2 class="pp-title">${heading}</h2>
      ${m?row('Tu jugada',RV.icon(reply.cls)+esc(es(m.san))+' · '+esc(RV.label(reply.cls))):''}
      ${row('En la partida',esc(es(orig.san)))}
      ${reply.best?row('Stockfish',esc(es(reply.best))):''}
      ${m?row('Evaluación tras tu jugada',esc(RV.evalText(reply.eval))):''}
      ${reason!=='skip'?row('Tiempo usado',literalTime(reply.spent)):''}
      ${s.kind==='clock'&&Number.isFinite(originalTime)?row('Tiempo usado en la partida',literalTime(originalTime)):''}
    </div>${button('chNext',s.queue.length===s.replies.length?'Ver resultado':'Siguiente posición',true)}
    <div class="ch-actions">${button('chReview','Revisar esta jugada')}${button('chRestart','Reiniciar')}</div>`);
    listen('chNext',()=>next(s));
    listen('chReview',()=>back(s,i+1));
  }
  function finish(s){
    s.phase='done';
    const count=s.replies.length,expired=s.replies.filter(r=>r.reason==='timeout').length;
    const misses=s.replies.filter(r=>r.points<75);
    const missedList=misses.length?`<section class="ch-field"><b>Para repasar</b><div class="chips">${misses.map(r=>`<button type="button" class="chip" data-review="${r.i+1}">${notation(s.game,r.i)} ${esc(es(s.game.moves[r.i].san))}</button>`).join('')}</div></section>`:'';
    frame(s,`<div class="ch-hero" role="status">
      <small>Reto completado</small><h2 class="pp-title">${total(s)} de ${100*count} puntos</h2>
      <p>Coincidencias con la partida · ${s.replies.filter(r=>r.same).length} de ${count}</p>
      ${expired?`<p>Fuera de tiempo · ${expired}</p>`:''}</div>
      ${missedList}
      ${misses.length?button('chRetry','Repetir las pendientes',true):''}
      ${button('chRestart','Nuevo reto',!misses.length)}`);
    pane.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>back(s,Number(b.dataset.review)));
    listen('chRetry',()=>{s.queue=misses.map(r=>r.i);s.replies=[];next(s);});
  }
  const mod={
    enter(){ $('controls').hidden=true;setup(session); },
    leave,onMove,
    nav(key){if(key==='next'&&session?.phase==='answer')next(session);},
    flip(){if(session)updatePlayers(session);},
    wantsNav:()=>false
  };
  RV.register('challenge',mod);
  window.Challenge={start,canClock:g=>!!g?.moves?.some((_,i)=>available(g,i)!==null)};
})();

