// Herramientas de estudio para posiciones de una partida ya revisada.
(()=>{
 const R=window.RV, {Chess}=ChessLib, {$,es,esc,board,study,pool}=R;
 const pane=$('paneLab'),game=R.lastGame;
 let branches=[],key='',epoch=0,snapshot=null,checkId=0,note='',active='';
 const count=()=>$('treeCount').textContent=branches.length?' · '+branches.length:'';
 function remember(v){
   const path=v.moves.map(m=>m.lan),base=v.base;
   if(!path.length||v.fens[0]!==game().fens[base])return;
   const prefix=(a,b)=>a.every((u,i)=>u===b[i]);
   if(branches.some(x=>x.base===base&&prefix(path,x.path)))return;
   branches=branches.filter(x=>x.base!==base||!prefix(x.path,path));
   branches.push({base,path,san:v.moves.map(m=>es(m.san))});
   if(!R.store.set(key,branches))R.toast('Sin espacio para guardar la variante. Sigue disponible en esta sesión.');
   count();
 }
 function hide(){
   if(!active)return;
   epoch++;active='';
   pane.hidden=true;pane.replaceChildren();$('paneReview').hidden=false;
   if(snapshot&&snapshot.fen===board.fen)board.setOverlays(snapshot.overlay);
   snapshot=null;
   document.querySelectorAll('#toolStrip button').forEach(b=>b.removeAttribute('aria-pressed'));
 }
 function tool(id,title,draw){
   $(id).onclick=()=>{
     if(id===active)return hide();
     hide();study.stop();
     const ctx=study.context();
     if(ctx.retry)return R.toast('Termina el reintento o vuelve a la partida.');
     snapshot={fen:board.fen,overlay:board.overlays};active=id;
     $(id).setAttribute('aria-pressed','true');
     $('paneReview').hidden=true;pane.hidden=false;
     pane.innerHTML=`<header><strong>${title}</strong><button id="labClose" class="icon-btn" aria-label="Cerrar">${ICON('close')}</button></header><div id="labBody"></div>`;
     $('labClose').onclick=hide;pane.scrollTop=0;
     const token=++epoch;
     draw($('labBody'),ctx,()=>epoch===token);
   };
 }
 const btn=(id,label)=>`<button class="chip" id="${id}">${label}</button>`;
 const number=fen=>fen.split(' ')[5]+(fen.split(' ')[1]==='w'?'.':'…');
 const play=m=>{hide();board.finishMove(m.from,m.to,m.promotion||'q');};
 const arrows=(...moves)=>board.setOverlays({...snapshot.overlay,arrows:moves.filter(Boolean).map((m,i)=>({from:m.from,to:m.to,kind:i?'alt':'best'}))});
 tool('variationTree','Árbol de variantes',(el,c)=>{
   const g=game();
   el.innerHTML=`<p>Mueve una pieza para crear una rama. Cada jugada te lleva a la posición correspondiente.</p>${btn('mainPath','Volver a la partida')}`;
   $('mainPath').onclick=()=>study.restore(c.idx,[],0);
   const roots=new Map();
   for(const b of branches){
     if(!roots.has(b.base))roots.set(b.base,new Map());
     let level=roots.get(b.base);
     b.path.forEach((u,i)=>{
       if(!level.has(u))level.set(u,{b,i,next:new Map()});
       level=level.get(u).next;
     });
   }
   function show(level,parent){
     for(const {b,i,next} of level.values()){
       const node=document.createElement('div');node.className='twig';
       const a=document.createElement('button');a.className='chip';
       const fen=g.fens[b.base].split(' '),n=i+Number(fen[1]==='b');
       a.textContent=(+fen[5]+Math.floor(n/2))+(n%2?'… ':'. ')+b.san[i];
       if(c.idx===b.base&&c.line.length===i+1&&c.line.every((u,j)=>u===b.path[j]))a.classList.add('accent');
       a.onclick=()=>study.restore(b.base,b.path,i+1);node.append(a);parent.append(node);
       show(next,next.size>1?node:parent);
     }
   }
   for(const base of [...roots.keys()].sort((a,b)=>a-b)){
     const group=document.createElement('article'),a=document.createElement('button');
     a.className='link';a.textContent='Partida · '+number(g.fens[base])+' '+es(g.moves[base]?.san||'final');
     a.onclick=()=>study.restore(base,[],0);group.append(a);show(roots.get(base),group);el.append(group);
   }
   if(!roots.size)el.insertAdjacentHTML('beforeend','<p>Aún no hay variantes guardadas para esta partida.</p>');
 });
 tool('compareMoves','Comparar dos jugadas',(el,c,valid)=>{
   const g=new Chess(c.fen),moves=g.moves({verbose:true});
   if(moves.length<2){el.textContent='No hay dos jugadas legales para comparar.';return;}
   const ranks=c.result?.lines.map(l=>l.pv[0])||[];
   moves.sort((a,b)=>(ranks.indexOf(a.lan)+1||99)-(ranks.indexOf(b.lan)+1||99));
   el.innerHTML='<p>Elige dos alternativas para '+(g.turn()==='w'?'blancas':'negras')+'. La evaluación se muestra desde el lado de las blancas.</p>'+[0,1].map(i=>`<label>Opción ${i?'B':'A'}<select id="candidate${i}" class="search-in">${moves.map((m,j)=>`<option value="${j}" ${i===j?'selected':''}>${es(m.san)}</option>`).join('')}</select></label>`).join('')+btn('compareRun','Comparar con Stockfish')+'<div id="duel"></div>';
   let run=0;
   const compare=async()=>{
     const id=++run,list=[0,1].map(i=>moves[+$('candidate'+i).value]),out=$('duel');
     if(list[0]===list[1]){out.textContent='Selecciona dos movimientos diferentes.';return;}
     arrows(...list);out.textContent='Calculando ambas respuestas…';
     try{
       const results=await Promise.all(list.map(m=>pool.live(m.after,12)));
       if(!valid()||id!==run)return;
       const score=results.map(r=>Classifier.winPct(r.eval,g.turn()));
       out.innerHTML='<p>'+(Math.abs(score[0]-score[1])<1?'Evaluaciones similares.':'Stockfish prefiere '+es(list[score[0]>score[1]?0:1].san)+'.')+'</p>';
       list.forEach((m,i)=>{
         const r=results[i],line=r.lines[0],seq=Tactics.trace(m.after,line?.pv,m.color);
         const reason=Tactics.describe(c.fen,m,c.move)|| (m.san.includes('+')?'Da jaque.':'');
         const reply=seq.moves[0];
         const text=reply?.captured?'El rival puede capturar '+Tactics.art(reply.captured)+' en '+reply.to+'.':seq.why;
         const card=document.createElement('article');
         card.innerHTML=`<b>${es(m.san)} · ${R.evalText(r.eval)}</b><p>${esc(reason)} ${esc(text)}</p><p>${esc(seq.text|| (m.san.endsWith('#')?'Jaque mate':'Tablas'))}</p>${btn('try'+i,'Explorar '+es(m.san))}`;
         out.append(card);card.onmouseenter=()=>{if(valid())arrows(m,reply);};$('try'+i).onclick=()=>play(m);
       });
     }catch{if(valid()&&id===run)out.textContent='No se pudo completar la comparación. Inténtalo de nuevo.';}
   };
   $('compareRun').onclick=compare;
   el.onchange=()=>{run++;$('duel').textContent='';arrows(...[0,1].map(i=>moves[+$('candidate'+i).value]));};
   arrows(moves[0],moves[1]);
 });
 tool('seeThreat','¿Qué amenaza el rival?',async(el,c,valid)=>{
   const g=new Chess(c.fen),side=g.turn(),opp=side==='w'?'b':'w';
   if(g.isGameOver()){el.textContent='La partida ha terminado en esta posición.';return;}
   el.textContent='Buscando amenazas y defensas…';
   try{
     const actual=c.result||await pool.live(c.fen,12);
     if(!valid())return;
     const defense=Tactics.moveFromUci(c.fen,actual.lines[0]?.pv[0]);
     let threats=[],why;
     if(g.isCheck()){
       const king=R.kingSquare(g,side);
       threats=g.attackers(king,opp).map(from=>({from,to:king}));
       why='Estás en jaque. Debes proteger al rey de '+king+'.';
     }else{
       const parts=c.fen.split(' ');parts[1]=opp;parts[3]='-';
       const fen=parts.join(' '),enemy=new Chess(fen);
       const mate=enemy.moves({verbose:true}).find(m=>m.san.endsWith('#'));
       const reply=mate||Tactics.moveFromUci(fen,(await pool.live(fen,12)).lines[0]?.pv[0]);
       if(!valid())return;
       if(reply){
         threats=[reply];
         const fork=Tactics.forkTargets(reply.after,reply.to);
         const target=mate?'daría mate':reply.captured?'capturaría '+Tactics.art(reply.captured)+' en '+reply.to:fork?'atacaría '+fork.map(t=>t.square).join(' y '):reply.san.includes('+')?'daría jaque':'sería la primera opción del motor';
         why='Si cedieras el turno, '+es(reply.san)+' '+target+'. Es una hipótesis, no una secuencia forzada.';
       }else why='No se encontró una amenaza inmediata.';
     }
     arrows(...threats);
     el.innerHTML=`<article><strong>${esc(why)}</strong><p>${threats.map(m=>m.from+' → '+m.to).join(' · ')}</p>${btn('markThreat','Ver amenaza')}</article>`;
     $('markThreat').onclick=()=>arrows(...threats);
     if(defense){
       el.insertAdjacentHTML('beforeend',`<article><b>Respuesta recomendada · ${es(defense.san)}</b><p>${esc(actual.lines[0].san.slice(0,5).map(es).join(' '))}</p>${btn('markDefense','Ver defensa')} ${btn('tryDefense','Probar jugada')}</article>`);
       $('markDefense').onclick=()=>arrows(defense);$('tryDefense').onclick=()=>play(defense);
     }
   }catch{if(valid())el.textContent='No se pudo evaluar esta posición.';}
 });
 tool('moreStudy','Estudiar esta posición',(el,c)=>{
   const actions=[
     ['saveStudy','Guardar en mi biblioteca',()=>Collection.save(c)],
     ['shareStudy','Compartir PNG o GIF',()=>Collection.share(c)],
     ['guessStudy','Adivinar en la partida',()=>Challenge.start(game(),c.idx,'guess')],
     ['clockStudy','Practicar con el reloj original',()=>Challenge.start(game(),c.idx,'clock')],
     ['galleryStudy','Galería de brillantes',()=>Collection.open()],
     ['calStudy','Calibrar esta partida',()=>Calibration.open(game())]];
   el.innerHTML='<div class="study-options">'+actions.map(([id,t])=>btn(id,t)).join('')+'</div>';
   for(const [id,,act] of actions)$(id).onclick=()=>{hide();act();};
 });
 $('openGallery').onclick=()=>Collection.open();
 $('openLibrary').onclick=()=>Collection.open('library');
 $('setCalibration').onclick=()=>{$('settings').close();Calibration.open(game());};
 function status(){
   const el=$('verifyNote');if(el){el.hidden=!note;el.textContent=note;}
 }
 function reset(){hide();note='';branches=[];count();}
 function ready(g){
   key='tree.'+R.hash(R.gameId(g.pgn));branches=R.store.get(key,[]);count();
   const depth=g.results[0]?.verifiedPass;
   note=depth?'Jugadas clave comprobadas · profundidad '+depth:'';status();
 }
 $('setDouble').checked=R.S.doubleCheck;
 $('setDouble').onchange=e=>{R.S.doubleCheck=e.target.checked;R.save();};
 window.ReviewTools={hide,ready,remember,reset,status};
})();
