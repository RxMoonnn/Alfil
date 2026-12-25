/* Alfil · Colecciones locales, fichas PNG y animación GIF. */
(function () {
  'use strict';
  const R = window.RV, { Chess } = window.ChessLib, esc = R.esc, icon = window.ICON;
  const libraryKey = 'positions.v1';
  const library = () => R.store.get(libraryKey, []);
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const dateOf = date => /^\d{4}[.-]\d\d[.-]\d\d/.test(date) ? date.slice(0, 10).replaceAll('.', '-') : '';
  const dateLabel = date => date ? new Date(date + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin fecha';
  const player = (h, color) => color === 'w' ? h.White || 'Blancas' : h.Black || 'Negras';
  const opposite = color => color === 'w' ? 'b' : 'w';
  const evaluation = ctx => ctx.result?.eval ? R.evalText(ctx.result.eval) : '';
  const grade = ctx => ctx.ply?.complicated && ['good','best','excellent'].includes(ctx.ply.cls) ? 'complicated' : ctx.ply?.cls;
  const san = ctx => {
    if (!ctx.move) return ctx.fen.split(' ')[1] === 'b' ? 'Juegan negras' : 'Juegan blancas';
    return (ctx.before?.split(' ')[5] || '1') + (ctx.move.color === 'b' ? '… ' : '. ') + R.es(ctx.move.san);
  };
  const shell = document.createElement('dialog');
  shell.className = 'cl-dialog';
  shell.setAttribute('aria-labelledby', 'cl-title');
  shell.addEventListener('keydown', e => e.stopPropagation());
  shell.addEventListener('click', e => {
    if (e.target !== shell) return;
    const b = shell.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) shell.close();
  });
  document.body.appendChild(shell);
  const $ = sel => shell.querySelector(sel);
  function screen(title, content, back = null) {
    shell.classList.toggle('cl-detail', !!back);
    shell.innerHTML = `<header class="cl-header">
      ${back ? `<button class="cl-icon" aria-label="Volver" id="cl-back">${icon('back')}</button>` : ''}
      <div class="cl-title-box"><small class="eyebrow">Mi colección</small><h2 id="cl-title">${esc(title)}</h2></div>
      <button class="cl-icon" id="cl-close" aria-label="Cerrar">${icon('close')}</button>
    </header>${content}`;
    if (back) $('#cl-back').onclick = back;
    $('#cl-close').onclick = () => shell.close();
    shell.scrollTop = 0;
    if (!shell.open) shell.showModal();
  }
  function save(ctx, item = null, back = () => shell.close()) {
    const list = library();
    item ||= list.find(x => x.fen === ctx.fen);
    const folders = [...new Set(list.map(x => x.folder))];
    const defaultTitle = ctx.move ? san(ctx) + ' · ' + player(ctx.headers || {}, ctx.move.color) : san(ctx);
    screen(item ? 'Editar posición' : 'Guardar posición', `
      <form id="cl-form">
        <div class="cl-editor">
          <div>${miniature(ctx)}<p class="cl-muted">${esc(san(ctx))} · ${esc(evaluation(ctx) || 'Sin evaluación')}</p></div>
          <div class="cl-fields">
            <label>Nombre<input id="cl-name" maxlength="90" required value="${esc(item?.name || defaultTitle.slice(0,90))}"></label>
            <label>Carpeta<input id="cl-folder" maxlength="50" list="cl-folders" value="${esc(item?.folder || 'Favoritas')}" placeholder="Elige o crea una carpeta"></label>
            <datalist id="cl-folders">${folders.map(f => `<option value="${esc(f)}"></option>`).join('')}</datalist>
            <label>Etiquetas separadas por comas<input id="cl-tags" maxlength="250" value="${esc(item?.tags.join(', ') || '')}" placeholder="Clavada, mate, finales"></label>
            <label>Comentario<textarea id="cl-notes" rows="4" maxlength="3000" placeholder="¿Qué quieres recordar?">${esc(item?.notes || '')}</textarea></label>
          </div>
        </div>
        <p class="cl-muted" role="status" id="cl-message">La posición y las notas se guardan en este dispositivo.</p>
        <footer class="cl-actions">${item ? '<button type="button" class="chip" id="cl-remove">Eliminar</button>' : ''}
          <button type="submit" class="btn primary" id="cl-submit">${icon('check')}Guardar</button>
        </footer>
      </form>`, back);
    const persist = rows => {
      if (!R.store.set(libraryKey, rows)) {
        $('#cl-message').textContent = 'No queda espacio local para guardar los cambios.';
        return;
      }
      open('library');
    };
    $('#cl-form').onsubmit = e => {
      e.preventDefault();
      const value = selector => $(selector).value.trim();
      if (!value('#cl-name')) return $('#cl-name').focus();
      const row = {
        fen: ctx.fen, before: ctx.before,
        move: ctx.move ? {color: ctx.move.color, from: ctx.move.from, to: ctx.move.to, san: ctx.move.san} : null,
        result: {eval: ctx.result?.eval}, headers: {White: ctx.headers?.White, Black: ctx.headers?.Black},
        ply: grade(ctx) ? {cls:grade(ctx)} : null, name: value('#cl-name'),
        folder: value('#cl-folder') || 'Favoritas', notes: value('#cl-notes'),
        tags: [...new Set(value('#cl-tags').split(',').map(x=>x.trim()).filter(Boolean))],
        date: new Date().toLocaleDateString('sv-SE')
      };
      persist([row,...library().filter(x => x.fen !== ctx.fen)]);
    };
    if (item) $('#cl-remove').onclick = e => {
      if (R.confirmTwice(e.currentTarget)) persist(library().filter(x => x.fen !== ctx.fen));
    };
    $('#cl-name').select();
  }

  // Los registros nuevos contienen todas las brillantes. Los antiguos solo almacenaban una destacada por color.
  function brilliantMoves() {
    const rows = [];
    for (const h of R.getHist()) for (const color of ['w','b']) {
      const stats = h.stats?.[color];
      if (!stats) continue;
      const highlights = stats.brilliants || (stats.highlight?.cls === 'brilliant' ? [stats.highlight] : []);
      for (const x of highlights) {
        rows.push({source:h, x, color, date:dateOf(h.date), author:color==='w'?h.white:h.black, opponent:color==='w'?h.black:h.white});
      }
    }
    return rows.sort((a,b) => b.date.localeCompare(a.date));
  }
  function resolve(row) {
    if (!row.source) return row;
    const {source:h,x} = row, idx = x.ply+1;
    let {before,fen} = x;
    if (!before || !fen) {
      const replay = new Chess();
      replay.loadPgn(h.pgn);
      const mv = replay.history({verbose:true})[x.ply];
      before = mv.before;fen = mv.after;
    }
    const move = new Chess(before).move(x.san);
    return {fen,before,move,idx,ply:{cls:'brilliant'},headers:{White:h.white,Black:h.black},pgn:h.pgn,
      result:{eval:x.eval || R.store.get('c.'+h.key)?.[idx]?.eval}};
  }
  function idea(ctx) {
    const m=ctx.move;
    if (m.san.endsWith('#')) return 'Jaque mate con '+R.es(m.san)+'.';
    const fork=window.Tactics.forkTargets(ctx.fen,m.to);
    if (fork) return 'Ataque doble sobre '+fork.map(t=>t.square).join(' y ')+'.';
    const position=new Chess(ctx.fen);
    if (position.moves({verbose:true}).some(x=>x.to===m.to&&x.captured)) return 'La pieza en '+m.to+' se ofrece al rival. Revisa qué sucede si la captura.';
    return window.Tactics.describe(ctx.before,m) || 'Abre la revisión para explorar las respuestas del rival.';
  }
  function point(square, flipped) {
    const x=square.charCodeAt(0)-97,y=8-Number(square[1]);
    return flipped?[7-x,7-y]:[x,y];
  }
  function miniature(ctx) {
    const flip=ctx.move?.color==='b', move=ctx.move, cls=grade(ctx);
    const pos=sq=>{const [x,y]=point(sq,flip);return `left:${x*12.5}%;top:${y*12.5}%`;};
    const pieces=new Chess(ctx.fen).board().flat().filter(Boolean);
    return `<div class="cl-mini pset ps-${R.S.pieces}" aria-hidden="true">
      ${move?[move.from,move.to].map(s=>`<span style="${pos(s)}"></span>`).join(''):''}
      ${pieces.map(p=>`<i class="pc ${p.color+p.type}" style="${pos(p.square)}"></i>`).join('')}
      ${move&&cls?`<em style="${pos(move.to)}">${R.icon(cls)}</em>`:''}
    </div>`;
  }
  function open(tab='gallery', state={}) {
    const gallery=tab==='gallery', me=normalize(R.S.user);
    const rows=gallery?brilliantMoves():library();
    const folders=gallery?[]:[...new Set(rows.map(x=>x.folder))].sort();
    const options=gallery?[['','Todos los jugadores'],['mine','Mis brillantes'],['w','Jugadas blancas'],['b','Jugadas negras']]:[['','Todas las carpetas'],...folders.map(f=>[f,f])];
    screen(gallery?'Galería de brillantes':'Biblioteca personal', `
      <nav class="cl-tabs" aria-label="Colecciones">
        <button id="cl-gallery" aria-pressed="${gallery}">${icon('sparkle')}Brillantes</button>
        <button id="cl-library" aria-pressed="${!gallery}">${icon('book')}Posiciones</button>
      </nav>
      <div class="cl-filters">
        <input type="search" aria-label="Buscar" id="cl-query" placeholder="${gallery?'Buscar jugador, rival o jugada':'Buscar posición, nota o etiqueta'}">
        <select aria-label="${gallery?'Jugador o color':'Carpeta'}" id="cl-filter">${options.map(([k,t])=>`<option value="${esc(k)}">${esc(t)}</option>`).join('')}</select>
        ${gallery?'<input type="date" aria-label="Fecha de la partida" id="cl-date">':''}
      </div>
      <div class="cl-status"><span id="cl-count" aria-live="polite"></span><button class="link" id="cl-reset">Limpiar filtros</button></div>
      <div id="cl-results"></div>
      <button type="button" class="chip" id="cl-more">Mostrar más</button>`);
    const query=$('#cl-query'), filter=$('#cl-filter'), date=$('#cl-date');
    query.value=state.search||'';
    filter.value=state.filter??(gallery&&me&&rows.some(x=>normalize(x.author)===me)?'mine':'');
    if (date)date.value=state.date||'';
    $('#cl-gallery').onclick=()=>open('gallery');
    $('#cl-library').onclick=()=>open('library');
    let limit=state.limit||12;
    function render() {
      const q=normalize(query.value.trim()),f=filter.value;
      const result=rows.filter(row=>{
        if (gallery){
          if(date.value && row.date!==date.value)return false;
          if(f==='mine'&&normalize(row.author)!==me)return false;
          if(f&&f!=='mine'&&f!==row.color)return false;
          return normalize([row.author,row.opponent,R.es(row.x.san),row.source.opening].join(' ')).includes(q);
        }
        return (!f||f===row.folder)&&normalize([row.name,row.folder,row.notes,...row.tags].join(' ')).includes(q);
      });
      const restore=()=>open(tab,{search:query.value,filter:filter.value,date:date?.value,limit,scroll:shell.scrollTop});
      $('#cl-count').textContent=result.length+' de '+rows.length+(gallery?' · Historial de análisis':' · En este dispositivo');
      $('#cl-more').hidden=limit>=result.length;
      $('#cl-more').onclick=()=>{limit+=12;render();};
      const grid=$('#cl-results');grid.replaceChildren();
      if(!result.length){
        const empty=document.createElement('p');empty.className='cl-empty';
        empty.textContent=rows.length?'No hay coincidencias con estos filtros.':gallery?'Aquí aparecerán las jugadas brillantes de tus partidas analizadas.':'En la revisión, guarda una posición y añade una nota para empezar tu biblioteca.';
        grid.appendChild(empty);
      }
      for(const row of result.slice(0,limit)){
        const card=document.createElement('article');grid.appendChild(card);
        let ctx;
        try{ctx=resolve(row);}catch{card.textContent='No se pudo leer la partida. Intenta analizarla de nuevo.';continue;}
        const heading=gallery?san(ctx):row.name;
        const sub=gallery?row.author+' · '+row.opponent:row.folder;
        const meta=gallery?idea(ctx):row.notes;
        card.innerHTML=`<button class="cl-position" title="${gallery?'Abrir revisión':'Explorar posición'}">
          ${miniature(ctx)}<span class="cl-caption">
          <b>${esc(heading)}</b><small class="cl-names">${esc(sub)}</small>
          <small>${esc(dateLabel(row.date))} ${evaluation(ctx)?' · '+esc(evaluation(ctx)):''}</small>
          <span class="cl-note" title="${esc(meta||san(ctx))}">${esc(meta||san(ctx))}</span>
          ${gallery?'':`<small class="cl-tags">${row.tags.map(t=>'#'+esc(t)).join(' ')}</small>`}
          </span></button>
          <footer class="cl-actions">
            <button class="chip accent" data-act="go">${gallery?'Revisar':'Explorar'}</button>
            <button class="chip" data-act="save">${gallery?'Guardar':'Editar'}</button>
            <button class="cl-icon" aria-label="Exportar" title="Exportar PNG o GIF" data-act="share">${icon('download')}</button>
          </footer>`;
        const go=()=>{shell.close(); if(gallery)R.openAt(ctx.pgn,ctx.idx);else R.position(ctx.fen);};
        card.querySelector('.cl-position').onclick=go;
        card.querySelector('[data-act="go"]').onclick=go;
        card.querySelector('[data-act="save"]').onclick=()=>save(ctx,gallery?null:row,restore);
        card.querySelector('[data-act="share"]').onclick=()=>share(ctx,restore);
      }
    }
    query.oninput=filter.onchange=()=>{limit=12;render();};
    if(date)date.onchange=filter.onchange;
    $('#cl-reset').onclick=()=>{query.value=filter.value='';if(date)date.value='';filter.onchange();};
    render();shell.scrollTop=state.scroll||0;
  }

  // El tablero se dibuja de cero para no incluir en la descarga fotos ni otros datos de la interfaz.
  async function artwork(ctx,flip) {
    const canvas=document.createElement('canvas');
    canvas.width=704;canvas.height=824;
    const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    const css=getComputedStyle(document.documentElement);
    const color=k=>css.getPropertyValue(k).trim();
    const load=async url=>{const im=new Image();im.src=url;await im.decode();return im;};
    const pieces={}, cls=grade(ctx), move=ctx.move;
    const after=new Chess(ctx.fen).board().flat().filter(Boolean);
    const before=move&&ctx.before?new Chess(ctx.before).board().flat().filter(Boolean):after;
    await Promise.all([...new Set([...before,...after].map(p=>p.color+p.type))].map(async key=>{
      const probe=document.createElement('i');probe.className='pc '+key;
      probe.style.visibility='hidden';R.$('app').appendChild(probe);
      const match=/url\("?(.*?)"?\)$/.exec(getComputedStyle(probe).backgroundImage);
      probe.remove();
      if(!match)throw Error('Pieza no disponible');
      pieces[key]=await load(match[1]);
    }));
    let badge;
    if(cls){
      const svg=R.icon(cls).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ').replace('var(--c-'+cls+')',color('--c-'+cls));
      badge=await load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
    }
    const logo=document.querySelector('.alfil-logo');
    const at=s=>{const [x,y]=point(s,flip);return [32+x*80,99+y*80];};
    const draw=(p,x,y)=>c.drawImage(pieces[p.color+p.type],Math.round(x),Math.round(y),80,80);
    const labels=(str,x,y,size,weight,ink,max,align='left')=>{
      c.font=weight+' '+size+'px "Segoe UI",Arial,sans-serif';c.fillStyle=ink;c.textAlign=align;
      c.fillText(str,x,y,max);
    };
    const h=ctx.headers||{}, white=player(h,'w'),black=player(h,'b');
    function frame(progress){
      c.fillStyle='#101915';c.fillRect(0,0,704,824);
      if(logo?.naturalWidth)c.drawImage(logo,21,18,60,60);
      labels('Alfil',88,61,36,750,'#eaf6e4',110);
      labels(white+'  ·  '+black,672,57,23,600,'#d8e6dd',448,'right');
      for(let y=0;y<8;y++)for(let x=0;x<8;x++){
        c.fillStyle=color((x+y)%2?'--sq-d':'--sq-l');c.fillRect(32+x*80,99+y*80,80,80);
      }
      if(move){
        c.fillStyle='rgba(255,209,55,.50)';
        for(const sq of [move.from,move.to])c.fillRect(...at(sq),80,80);
      }
      if(!move||progress===1) {
        for(const p of after)draw(p,...at(p.square));
      } else {
        const moving=[[move.from,move.to]];
        if(move.san.startsWith('O-O')){
          const rank=move.from[1];
          moving.push(move.san.startsWith('O-O-O')?['a'+rank,'d'+rank]:['h'+rank,'f'+rank]);
        }
        for(const p of before)if(!moving.some(([from])=>from===p.square))draw(p,...at(p.square));
        for(const [from,to] of moving){
          const [x,y]=at(from),[u,v]=at(to),p=before.find(pc=>pc.square===from);
          if(p)draw(p,x+(u-x)*progress,y+(v-y)*progress);
        }
      }
      if(move&&badge&&progress===1){
        const [x,y]=at(move.to);
        c.drawImage(badge,Math.min(636,x+55),Math.max(84,y-14),48,48);
      }
      if(badge)c.drawImage(badge,32,762,38,38);
      labels(san(ctx)+(cls?'   ·   '+R.label(cls):''),badge?83:32,790,26,700,'#edf6ee',452);
      labels(evaluation(ctx),672,790,27,700,'#bceb86',130,'right');
      return canvas;
    }
    return frame;
  }

  // Paleta de la posición final. Los colores extra se asignan al tono más próximo.
  function paletteFor(pixels){
    const counts=new Map(),indices=new Map();
    for(let i=0;i<pixels.length;i+=4){
      const rgb=(pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2];
      counts.set(rgb,(counts.get(rgb)||0)+1);
    }
    const colors=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)).slice(0,256);
    const palette=new Uint8Array(768);
    colors.forEach((rgb,i)=>{
      palette.set([rgb>>16,rgb>>8&255,rgb&255],3*i);indices.set(rgb,i);
    });
    function indexed(data){
      const out=new Uint8Array(data.length/4);
      for(let i=0;i<out.length;i++){
        const r=data[4*i],g=data[4*i+1],b=data[4*i+2],rgb=r<<16|g<<8|b;
        let idx=indices.get(rgb);
        if(idx===undefined){
          let best=Infinity;
          for(let j=0;j<colors.length;j++){
            const dist=(r-palette[j*3])**2+(g-palette[j*3+1])**2+(b-palette[j*3+2])**2;
            if(dist<best){best=dist;idx=j;}
          }
          indices.set(rgb,idx);
        }
        out[i]=idx;
      }
      return out;
    }
    return {palette,indexed};
  }
  // GIF89a, LZW con tabla acotada a 12 bits. Cada subbloque ocupa hasta 255 bytes.
  function compress(indices){
    const bytes=[],dict=new Map();
    let width=9,next=258,buffer=0,bits=0;
    function send(code){
      buffer|=code<<bits;bits+=width;
      while(bits>=8){bytes.push(buffer&255);buffer>>>=8;bits-=8;}
      if(next===1<<width&&width<12)width++;
    }
    send(256);
    let prefix=indices[0];
    for(let i=1;i<indices.length;i++){
      const symbol=indices[i],key=(prefix<<8)|symbol;
      const pair=dict.get(key);
      if(pair!==undefined){prefix=pair;continue;}
      send(prefix);
      if(next<4096)dict.set(key,next++);
      else{send(256);width=9;next=258;dict.clear();}
      prefix=symbol;
    }
    send(prefix);send(257);
    if(bits)bytes.push(buffer&255);
    const packed=[8];
    for(let i=0;i<bytes.length;i+=255)packed.push(Math.min(255,bytes.length-i),...bytes.slice(i,i+255));
    packed.push(0);
    return new Uint8Array(packed);
  }
  async function gif(frame,report){
    const canvas=frame(1),w=canvas.width,h=canvas.height;
    const pixels=()=>canvas.getContext('2d').getImageData(0,0,w,h).data;
    const {palette,indexed}=paletteFor(pixels());
    const word=n=>[n&255,n>>8];
    const parts=['GIF89a',new Uint8Array([...word(w),...word(h),247,0,0]),palette,
      new Uint8Array([33,255,11]),'NETSCAPE2.0',new Uint8Array([3,1,0,0,0])];
    for(let i=0;i<=10;i++){
      report(i);
      await new Promise(resolve=>setTimeout(resolve,0));
      frame(1-(1-i/10)**3);
      parts.push(new Uint8Array([33,249,4,4,...word(i===0?75:i===10?175:5),0,0,44,0,0,0,0,...word(w),...word(h),0]),compress(indexed(pixels())));
    }
    parts.push(new Uint8Array([59]));
    return new Blob(parts,{type:'image/gif'});
  }
  async function share(ctx,back=()=>shell.close()){
    const movable=ctx.before&&ctx.move;
    screen('Compartir jugada',`<div class="cl-export">
      <div class="cl-preview"></div>
      <div class="cl-fields">
        <b>${esc(san(ctx))}</b>
        <p class="cl-muted">La ficha incluye los nombres de los jugadores y la evaluación disponible.</p>
        <label class="cl-orient"><input type="checkbox" id="cl-flip" ${(ctx.move?ctx.move.color==='b':R.board.flipped)?'checked':''}> Negras abajo</label>
        <button type="button" class="btn primary" id="cl-png" disabled>${icon('image')}Guardar PNG</button>
        ${movable?`<button type="button" class="btn" id="cl-gif" disabled>${icon('play')}Guardar GIF animado</button>`:''}
        <span class="cl-muted" role="status" id="cl-message">Preparando la vista previa…</span>
      </div></div>`,back);
    const png=$('#cl-png'),anim=$('#cl-gif'),message=$('#cl-message'),flip=$('#cl-flip'),preview=$('.cl-preview');
    const name='Alfil-'+(ctx.move?.san||'posicion').replace(/[^a-z0-9-]/gi,'');
    const busy=on=>{png.disabled=flip.disabled=on;if(anim)anim.disabled=on;};
    async function prepare(){
      busy(true);
      try{
        const frame=await artwork(ctx,flip.checked);
        if(!message.isConnected)return;
        preview.replaceChildren(frame(1));message.textContent='Listo para descargar.';
        const saveFile=async motion=>{
          busy(true);
          try{
            const blob=motion?await gif(frame,i=>{
              if(!message.isConnected)throw Error();
              message.textContent='Generando GIF · '+i*10+' %';
            }):await new Promise(resolve=>frame(1).toBlob(resolve,'image/png'));
            if(!message.isConnected)return;
            if(!blob)throw Error();
            R.download(name+(motion?'.gif':'.png'),blob);
            message.textContent='Descarga iniciada.';
          }catch{message.textContent='No se pudo generar el archivo.';}
          finally{busy(false);frame(1);}
        };
        png.onclick=()=>saveFile(false);
        if(anim)anim.onclick=()=>saveFile(true);
        busy(false);
      }catch{message.textContent='No se pudo dibujar esta posición.';}
    }
    flip.onchange=prepare;await prepare();
  }
  window.Collection={open,save,share};
})();

