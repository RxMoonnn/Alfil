// Referencias locales. Cada partida se excluye de su propia predicción.
(()=>{
 const R=RV, key='references.v1', db=()=>R.store.get(key,[]), id=g=>R.hash(g.fens.join('|'));
 const panel=document.createElement('dialog');
 panel.className='cl-dialog cal-dialog';document.body.append(panel);
 const grades=['excellent','good','inaccuracy','mistake'];
 function predict(rows,k,x){
   const sample=rows.flatMap(r=>r.pairs).filter(p=>p.kind===k);
   const neighbours=sample.map(p=>({...p,w:1/(1+Math.abs(x-p.x)/10)}));
   const bias=neighbours.reduce((a,p)=>a+p.w*(p.y-p.x),0)/(2+neighbours.reduce((a,p)=>a+p.w,0));
   return Math.max(0,Math.min(100,x+Math.min(6,Math.max(-6,bias))));
 }
 function rawGame(g){return Classifier.classifyGame(g,R.S.profile,R.eloOf,R.bookOf);}
 const enabled=()=>!!R.S.calibrated;
 function apply(g,raw){
   if(!enabled())return raw;
   const refs=db().filter(r=>r.id!==id(g));
   if(refs.length<3)return raw;
   const acc={...raw.acc},plies=raw.plies.map(p=>({...p}));
   for(const color of ['w','b'])if(Number.isFinite(acc[color]))acc[color]=predict(refs,'accuracy',acc[color]);
   for(const p of plies){
     if(!grades.includes(p.cls)||p.complicated)continue;
     const sample=refs.flatMap(r=>r.labels).filter(x=>x.from===p.cls&&Math.abs(x.loss-p.loss)<.025);
     const votes=grades.map(k=>sample.filter(x=>x.to===k).length);
     const best=votes.indexOf(Math.max(...votes));
     if(sample.length>=5&&votes[best]>=sample.length*.8&&Math.abs(best-grades.indexOf(p.cls))===1)p.cls=grades[best];
   }
   return {...raw,plies,acc};
 }
 function open(g){
   const rows=db(),valid=g?.analysed,raw=valid?rawGame(g):null,hash=valid?id(g):'',current=rows.find(r=>r.id===hash);
   let base=0,adjusted=0,n=0;
   for(const r of rows)for(const p of r.pairs){
     base+=Math.abs(p.y-p.x);adjusted+=Math.abs(p.y-predict(rows.filter(t=>t!==r),p.kind,p.x));n++;
   }
   const metric=rows.length>=4&&n?'Error medio al excluir cada partida · '+(base/n).toFixed(2)+' puntos sin ajuste y '+(adjusted/n).toFixed(2)+' con ajuste.':'Añade al menos cuatro partidas con referencias para evaluar el ajuste.';
   panel.innerHTML=`<header class="cl-header"><h2>Calibración local</h2><button class="chip" id="calClose">Cerrar</button></header>
     <p>${rows.length} partidas · ${metric}</p>
     <label><input id="calEnabled" type="checkbox" ${enabled()?'checked':''}> Aplicar a nuevas revisiones y a la actual</label>
     <p>Se requieren tres partidas adicionales. El ajuste de precisión usa referencias cercanas y se limita a seis puntos. No cambia mates ni jugadas especiales.</p>
     ${valid?`<form id="calForm"><h3>Precisión de Chess.com</h3>
       ${['w','b'].map(c=>`<label>${R.esc(g.headers[c==='w'?'White':'Black']||c)} · Alfil ${raw.acc[c]?.toFixed(1)??'—'}<input class="search-in" type="number" step="0.1" min="0" max="100" id="ref${c}" value="${current?.pairs.find(p=>p.c===c)?.y??''}" placeholder="0–100"></label>`).join('')}
       <details><summary>Clasificación por jugada</summary><p>Solo se ajustan categorías contiguas si coinciden al menos 4 de 5 ejemplos de pérdidas similares.</p>
       ${raw.plies.map((p,i)=>grades.includes(p.cls)&&!p.complicated?`<label>${i+1} · ${R.es(g.moves[i].san)} · ${R.label(p.cls)}<select data-ref="${i}"><option value="">Sin referencia</option>${grades.map(k=>`<option value="${k}" ${current?.labels.some(x=>x.i===i&&x.to===k)?'selected':''}>${R.label(k)}</option>`).join('')}</select></label>`:'').join('')}</details>
       <button class="btn primary">Guardar referencia</button><p id="calMsg" role="status"></p></form>`:'<p>Abre una partida analizada para añadir sus valores.</p>'}
     ${rows.map((r,i)=>`<p>${R.esc(r.title)} · ${r.pairs.map(p=>p.y).join(' / ')} <button class="chip" data-delref="${i}">Eliminar</button></p>`).join('')}`;
   if(!panel.open)panel.showModal();
   R.$('calClose').onclick=()=>panel.close();
   R.$('calEnabled').onchange=e=>{R.S.calibrated=e.target.checked;R.save();R.reclassify();};
   const commit=data=>{
     if(!R.store.set(key,data))return R.toast('No hay espacio disponible.');
     R.reclassify();open(g);
   };
   panel.querySelectorAll('[data-delref]').forEach(b=>b.onclick=()=>{if(R.confirmTwice(b))commit(rows.filter((r,i)=>i!==+b.dataset.delref));});
   if(valid)R.$('calForm').onsubmit=e=>{
     e.preventDefault();
     const pairs=['w','b'].filter(c=>Number.isFinite(raw.acc[c])&&R.$('ref'+c).value!=='').map(c=>({kind:'accuracy',c,x:raw.acc[c],y:+R.$('ref'+c).value}));
     const labels=Array.from(panel.querySelectorAll('[data-ref]')).filter(a=>a.value).map(a=>{
       const i=+a.dataset.ref;return {i,loss:raw.plies[i].loss,from:raw.plies[i].cls,to:a.value};
     });
     if(!pairs.length)return R.$('calMsg').textContent='Escribe la precisión de al menos un jugador.';
     commit([{id:hash,title:[g.headers.White,g.headers.Black].join(' · '),pairs,labels},...rows.filter(r=>r.id!==hash)]);
     R.$('calMsg').textContent='Referencia guardada.';
   };
 }
 window.Calibration={open,apply,enabled};
})();
