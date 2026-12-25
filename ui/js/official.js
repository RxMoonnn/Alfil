// Etiquetas oficiales importadas de revisiones que el usuario ya hizo en Chess.com.
// Son datos, no predicciones: se guardan en este equipo y se señalan siempre como importadas.
(()=>{
 const KEY='official.v1',sides=['blancas','negras'],{Chess}=window.ChessLib;
 const IDS={brillante:'brilliant',genial:'great',astuta:'complicated',libro:'book',mejor:'best',excelente:'excellent',bueno:'good',
   imprecision:'inaccuracy',error:'mistake',omision:'miss',error_grave:'blunder',forzado:'forced',forzada:'forced',
   brilliant:'brilliant',great_find:'great',great:'great',book:'book',best:'best',excellent:'excellent',good:'good',
   inaccuracy:'inaccuracy',mistake:'mistake',incorrect:'miss',miss:'miss',blunder:'blunder',forced:'forced'};
 const idOf=v=>IDS[String(v??'').trim().toLowerCase()]||null;
 const keyOf=(headers,moves)=>[headers?.White,headers?.Black].map(n=>String(n||'').toLowerCase()).join('|')+'|'+moves.map(m=>m.san).join(' ');
 const db=()=>RV.store.get(KEY,{}),enabled=()=>RV.S.official!==false;

 // Convierte los formatos conocidos en una lista de [san | null, etiqueta].
 function rows(d){
   if(Array.isArray(d.plies))return d.plies.map(p=>[null,p.cls]);
   const r=d.revision||d.jugadores||d;
   const field=k=>sides.map(s=>d[k]?d[k][s]:r[s]?.[k]);
   let a=['movimientos','jugadas','clasificaciones_en_orden','clasificaciones','clasificaciones_orden_pgn'].map(k=>d[k]).find(Boolean);
   if(!a&&r.blancas)a=Object.fromEntries(field(r.blancas.movimientos?'movimientos':'clasificaciones').map((v,i)=>[sides[i],v]));
   if(a&&!Array.isArray(a)){const o=[];for(let i=0;i<Math.max(a.blancas?.length||0,a.negras?.length||0);i++)for(const s of sides)if(a[s]?.[i])o.push(a[s][i]);a=o;}
   if(!Array.isArray(a)||!a.length)throw Error('sin etiquetas');
   if(!Array.isArray(a[0]))a=a.flatMap(v=>sides.map(s=>v[s]).filter(Boolean));
   if(a[0]?.length===5)a=a.flatMap(v=>[1,3].filter(j=>v[j]).map(j=>v.slice(j,j+2)));
   return a;
 }
 function parse(d){
   if(d.estado&&d.estado!=='completa')throw Error('revisión incompleta');
   const pgn=d.pgn||d.pgn_lineas?.join('\n');
   if(!pgn)throw Error('sin PGN');
   const g=new Chess();
   try{g.loadPgn(pgn);}catch{throw Error('PGN no válido');}
   const moves=g.history({verbose:true}),list=rows(d);
   if(list.length!==moves.length)throw Error('las etiquetas no cuadran con las jugadas');
   if(list.some(([san],i)=>san&&san!==moves[i].san))throw Error('las jugadas no coinciden con el PGN');
   const labels=list.map(([,k])=>idOf(k));
   if(!labels.some(Boolean))throw Error('sin etiquetas reconocibles');
   return [keyOf(g.getHeaders?g.getHeaders():g.header(),moves),labels];
 }
 function importData(files){
   const all=db(),bad=[];let added=0;
   for(const {name,text} of files){
     let list;
     try{const d=JSON.parse(text.replace(/^\uFEFF/,''));list=Array.isArray(d)?d:Array.isArray(d.games)?d.games:[d];}
     catch{bad.push([name,'no es un JSON válido']);continue;}
     for(const d of list){try{const [k,v]=parse(d);all[k]=v;added++;}catch(e){bad.push([name,e.message]);}}
   }
   if(added&&!RV.store.set(KEY,all))return {added:0,bad:[['','No hay espacio disponible.']]};
   return {added,bad};
 }
 // La precisión y la puntuación siguen siendo las de Alfil.
 function apply(game,raw){
   if(RV.S.profile!=='chesscom'||!enabled())return raw;
   const labels=db()[keyOf(game.headers,game.moves)];
   if(labels?.length!==raw.plies.length)return raw;
   const plies=raw.plies.map((p,i)=>{
     const k=labels[i];if(!k)return p;
     const q={...p,localClass:p.cls,official:true,cls:k==='complicated'?'excellent':k};
     if(k==='complicated')q.complicated=p.complicated||p.tactic||'Chess.com la marcó como Astuta.';else delete q.complicated;
     return q;
   });
   return {...raw,plies,official:plies.filter(p=>p.official).length};
 }
 const panel=document.createElement('dialog');
 panel.className='cl-dialog cal-dialog';panel.id='officialDialog';document.body.append(panel);
 function open(game,message=''){
   const n=Object.keys(db()).length,here=game?.analysed&&db()[keyOf(game.headers,game.moves)];
   panel.innerHTML=`<header class="cl-header"><h2>Etiquetas de Chess.com</h2><button class="chip" id="offClose">Cerrar</button></header>
     <p>Importa revisiones que ya hiciste en Chess.com para ver en Alfil sus etiquetas exactas. El resto de partidas usa la estimación de Alfil.</p>
     <p>${n} ${n===1?'partida importada':'partidas importadas'}.${game?.analysed?(here?' Esta partida tiene etiquetas oficiales.':' Esta partida no tiene etiquetas oficiales.'):''}</p>
     <label><input id="offEnabled" type="checkbox" ${enabled()?'checked':''}> Usar las etiquetas importadas</label>
     <p><label class="btn primary" for="offFiles">Elegir archivos JSON</label><input id="offFiles" type="file" accept=".json,application/json" multiple hidden></p>
     <p id="offMsg" role="status" style="white-space:pre-line">${RV.esc(message)}</p>
     ${n?'<button class="chip" id="offClear">Eliminar todas</button>':''}`;
   if(!panel.open)panel.showModal();
   const $=id=>panel.querySelector('#'+id);
   $('offClose').onclick=()=>panel.close();
   $('offEnabled').onchange=e=>{RV.S.official=e.target.checked;RV.save();RV.reclassify();};
   $('offFiles').onchange=async e=>{
     const files=await Promise.all([...e.target.files].map(async f=>({name:f.name,text:await f.text()})));
     const {added,bad}=importData(files);RV.reclassify();
     open(game,[`${added} ${added===1?'revisión leída':'revisiones leídas'}.`,...bad.map(([f,m])=>`${f}: ${m}`)].join('\n'));
   };
   if($('offClear'))$('offClear').onclick=e=>{if(RV.confirmTwice(e.currentTarget)){RV.store.del(KEY);RV.reclassify();open(game,'Etiquetas eliminadas.');}};
 }
 window.Official={open,apply,importData,parse};
})();
