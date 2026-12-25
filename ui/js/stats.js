/* Estadísticas: análisis en lote y tus tendencias a partir del historial. */
(function () {
  const RV = window.RV;
  const $ = RV.$, esc = RV.esc;
  const body = $('statsBody');
  let batch = null;

  const me = () => (RV.S.user || '').toLowerCase();
  function mine() {
    const u = me(), out = [];
    for (const h of RV.getHist()) {
      const col = (h.white || '').toLowerCase() === u ? 'w' : (h.black || '').toLowerCase() === u ? 'b' : null;
      if (!col || !h.stats) continue;
      const s = h.stats[col];
      const res = h.result === '1/2-1/2' ? 'draw' : (h.result === '1-0') === (col === 'w') ? 'win' : h.result === '*' ? 'draw' : 'loss';
      out.push({ h, col, s, res, acc: s.acc, opp: col === 'w' ? h.black : h.white, at: h.at || 0, date: h.date });
    }
    return out.sort((a, b) => (a.h.date || '').localeCompare(b.h.date || '') || a.at - b.at);
  }
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const fmt = x => x == null ? '–' : (Math.round(x * 10) / 10).toFixed(1);

  // En historiales anteriores solo se guardaban hasta seis errores por color.
  function hangingCount({h,s,col}) {
    if (s.hanging != null) return s.hanging;
    const results = RV.store.get('c.' + h.key);
    if (!results) return 0;
    return (s.errors || []).filter(e => {
      const after = results[e.ply + 1];
      if (!after?.lines?.[0]) return false;
      return Tactics.exposed(after.fen, col, Tactics.moveFromUci(after.fen, after.lines[0].pv[0]));
    }).length;
  }

  function practice(games = mine()) {
    if (!games.length) return '';
    const options = [];
    function add(title, sub, advice, count) {
      const affected = count ? games.filter(g => count(g) > 0).length : 0;
      if (!count || affected) options.push({title, sub, advice, affected});
    }
    add('Piezas sin defensa', 'vision', 'En cinco posiciones, señala qué pieza podría capturar el rival antes de mover.', hangingCount);
    add('Oportunidades perdidas', 'errors', 'Repite tus errores y calcula dos respuestas a cada jaque o captura antes de elegir.', g => g.s.counts.miss);
    add('Finales', 'endgames', 'Juega dos finales de peones. Calcula quién corona primero antes de avanzar.', g => g.s.phaseErr.Final);
    add('Apuros de tiempo', 'mix', 'Resuelve cinco posiciones en 30 segundos cada una. Reserva los últimos cinco para revisar amenazas.', g => g.s.clockErr?.low);
    const openings = new Map();
    for (const g of games) if (g.s.phaseErr.Apertura && g.h.opening) {
      const key = g.h.opening + (g.col === 'w' ? ' con blancas' : ' con negras');
      openings.set(key, (openings.get(key) || 0) + 1);
    }
    const top = [...openings].sort((a,b) => b[1] - a[1])[0];
    if (top) options.push({title:top[0], affected:top[1], sub:'rep', advice:'Ensaya las primeras ocho jugadas y prepara una respuesta a la primera desviación del rival.'});
    else add('Apertura', 'rep', 'Repite una línea hasta completar el desarrollo y enrocar.', g => g.s.phaseErr.Apertura);
    add('Medio juego', 'errors', 'Repite tres posiciones y anticipa la respuesta más fuerte del rival.', g => g.s.phaseErr['Medio juego']);
    add('Visión de tablero', 'vision', 'Localiza todos los atacantes de una casilla en cinco posiciones.');
    add('Cálculo', 'level', 'Resuelve cinco problemas de tu nivel sin mover hasta ver la respuesta rival.');
    add('Técnica de mate', 'endgames', 'Da mate con rey y dama dos veces, sin ahogar al rey.');
    const picks = options.sort((a,b) => b.affected - a.affected).slice(0,3);
    return `<section class="card practice"><h2>Qué practicar</h2>${picks.map(x => {
      const evidence = x.affected > 1 ? 'En ' + x.affected + ' de ' + games.length + ' partidas' : x.affected ? 'En una partida · indicio aislado' : 'Práctica general';
      return `<div class="practice-row"><div><small>${evidence}</small><br><b>${esc(x.title)}</b><p>${esc(x.advice)}</p></div><button type="button" class="chip accent" data-practice="${x.sub}" aria-label="Entrenar · ${esc(x.title)}">Entrenar ›</button></div>`;
    }).join('')}</section>`;
  }
  function bindPractice(root) {
    root.querySelectorAll('[data-practice]').forEach(b => b.onclick = () => {
      RV.setView('train');
      RV.modes.train.openSub(b.dataset.practice);
    });
  }

  function report(games){
    if(!games.length)return '';
    const now=new Date();
    const day=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());
    function age(g){
      const parts=/^(\d{4})[.-](\d\d)[.-](\d\d)/.exec(g.date||'');
      return parts?(day(now)-Date.UTC(+parts[1],+parts[2]-1,+parts[3]))/86400000:Infinity;
    }
    const period=(n,start=0)=>games.filter(g=>age(g)>=start&&age(g)<start+n);
    const week=period(7), focus=RV.modes.train.plan()[0];
    const accuracy=list=>fmt(avg(list.map(g=>g.acc).filter(Number.isFinite)));
    const counts=k=>week.reduce((n,g)=>n+(g.s.counts?.[k]||0),0);
    const standout=week.slice().sort((a,b)=>(b.s.counts?.brilliant||0)-(a.s.counts?.brilliant||0)||(b.acc||0)-(a.acc||0))[0];
    const highlight=week.find(g=>g.s.highlight?.cls==="brilliant")||week.find(g=>g.s.highlight);
    const blunders=week.flatMap(g=>(g.s.errors||[]).map(e=>({e,g})));
    const retry=blunders.find(x=>x.e.cls==='blunder')||blunders[0];
    const row=(name,detail)=>`<div class="week-row"><span>${name}</span>${detail}</div>`;
    const rates=[...new Set(period(60).map(g=>g.h.tc||'Otros'))];
    const compare=n=>rates.map(tc=>{
      const group=start=>period(n,start).filter(g=>(g.h.tc||'Otros')===tc);
      const a=group(n),b=group(0);
      if(!a.length&&!b.length)return '';
      return row(esc(tc)+'<small>'+n+' días · '+a.length+' → '+b.length+' partidas</small>', '<b>'+accuracy(a)+' → '+accuracy(b)+'</b>');
    }).join('');
    const groups=new Map();
    games.forEach((g,i)=>{
      const line=g.h.sans?.slice(0,8);
      if(!line?.length)return;
      const key=g.col+line.join(' ');
      if(!groups.has(key))groups.set(key,{line,g,i,n:0,l:0});
      const r=groups.get(key);r.n++;if(g.res==='loss')r.l++;
    });
    const weak=[...groups.values()].filter(r=>r.l).sort((a,b)=>b.l-a.l||b.l/b.n-a.l/a.n).slice(0,3);
    return `<section class="week-grid">
      <article class="card"><b>Informe semanal · últimos 7 días</b>
      ${week.length?`<span>${week.length} ${week.length===1?'partida':'partidas'} · ${week.filter(g=>g.res==='win').length} victorias · ${accuracy(week)} de precisión media</span>
      <span>${counts('brilliant')} brillantes · ${counts('great')} geniales · ${counts('miss')} oportunidades perdidas · ${counts('blunder')} ${counts('blunder')===1?'error grave':'errores graves'}</span>
      ${highlight?`<button class="chip accent" data-highlight="${games.indexOf(highlight)}">${esc(RV.label(highlight.s.highlight.cls))} · ${esc(RV.es(highlight.s.highlight.san))} contra ${esc(highlight.opp)}</button>`:''}
      <button class="chip" data-week="${games.indexOf(standout)}">Revisar partida destacada · ${esc(standout.opp)}</button>`:'<small>Sin partidas analizadas esta semana.</small>'}
      ${retry?`<button class="chip accent" data-rematch="${games.indexOf(retry.g)}" data-ply="${retry.e.ply}">Revancha antes de ${esc(RV.es(retry.e.san))} · ${esc(retry.g.opp)}</button>`:''}
      ${focus?`<small>Prioridad de tu historial · ${esc(focus.name)}</small><button id="personalDrill" class="btn primary">Entrenar ${Math.min(5,focus.list.length)} ${focus.list.length===1?'posición':'posiciones'}</button>`:''}</article>
      <article class="card"><b>Precisión por ritmo</b><small>Periodo anterior → actual · últimos 7 y 30 días</small>${(compare(7)+compare(30))||'<small>Sin partidas recientes con fecha.</small>'}</article>
      <article class="card"><b>Repertorio · variantes con más derrotas</b><small>Por color y primeras cuatro jugadas completas</small>
      ${weak.map(r=>row(esc(r.line.map(RV.es).join(' '))+`<small>${r.g.col==='w'?'Blancas':'Negras'} · ${r.l} de ${r.n} perdidas</small>`,`<button class="chip" data-line="${r.i}">Practicar</button>`)).join('')||'<small>Sin derrotas con línea guardada.</small>'}</article>
      </section>`;
  }
  function render() {
    const u = RV.S.user;
    const G = mine();
    const pending = RV.listing.games.filter(g => !RV.getHist().some(h => h.pgn === g.pgn));
    let html = `<header class="foyer"><div><small>${u?esc(u):'Informe personal'}</small><h1>Progreso</h1></div><button class="btn" id="goTrain">Entrenar ahora</button></header>`;
    // análisis en lote
    const batchCard = `<div class="card st-batch"><div><b>Análisis en lote</b><p class="hint left">${batch ? `Analizando ${batch.i + 1} de ${batch.list.length}… ${batch.pct}%` : pending.length ? `${pending.length} partidas de la lista cargada sin analizar (profundidad 12, rápido).` : 'Carga tus partidas en «Partidas» y analízalas todas de una vez desde aquí.'}</p>${batch ? `<div class="bar"><i style="width:${((batch.i + batch.pct / 100) / batch.list.length * 100).toFixed(1)}%"></i></div>` : ''}</div>
      ${batch ? '<button class="btn" id="stStop" type="button">Parar</button>' : pending.length ? `<button class="btn primary" id="stBatch" type="button">Analizar ${Math.min(pending.length, 30)} partidas</button>` : '<button class="btn" id="stHome" type="button">Buscar partidas</button>'}</div>`;
    if (!G.length) {
      body.innerHTML=html+`<section class="studio-card studio-feature"><small>Primeros pasos</small><h2>Tu primera revisión</h2><p>Analiza una partida de tu cuenta para descubrir en qué fase pierdes ventaja y qué posiciones conviene repasar.</p><button class="btn primary" id="firstReview">Ir a partidas</button></section>${pending.length||batch?batchCard:""}`;
      $('firstReview').onclick=()=>RV.setView('find');
      bind(pending); return;
    }
    html+=`<nav class="archive-tabs" aria-label="Secciones del informe"><button data-report="overview">Resumen</button><button data-report="week">Tendencias</button><button data-report="detail">Detalles</button></nav><section class="report-page" id="overview">`;
    const wins = G.filter(g => g.res === 'win').length, draws = G.filter(g => g.res === 'draw').length;
    const accs = G.map(g => g.acc).filter(x => x != null);
    const last10 = accs.slice(-10), prev10 = accs.slice(-20, -10);
    const trend = prev10.length ? avg(last10) - avg(prev10) : null;
    const rating = Math.round(avg(G.map(g => C_est(g.acc))));
    html += `<div class="tiles"><div class="tile"><span class="lbl">Partidas</span><b class="big">${G.length}</b><small>${wins} G · ${draws} T · ${G.length - wins - draws} P</small></div>
      <div class="tile"><span class="lbl">Precisión media</span><b class="big">${fmt(avg(accs))}</b><small>${trend == null ? '' : `${trend >= 0 ? '▲' : '▼'} ${fmt(Math.abs(trend))} en las últimas 10`}</small></div>
      <div class="tile"><span class="lbl">Nivel de juego estimado</span><b class="big">${rating || '–'}</b><small>según tu precisión</small></div></div>`;

    // gráfico partida a partida
    const W = 600, H = 150, n = G.length;
    const lo = Math.max(0, Math.min(50, Math.floor((Math.min(...accs) - 5) / 10) * 10));
    const x = i => n === 1 ? W / 2 : 14 + i * (W - 28) / (n - 1), y = a => H - 10 - ((Math.max(lo, a) - lo) / (100 - lo)) * (H - 20);
    const line = G.map((g, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(g.acc || 0).toFixed(1)}`).join(' ');
    html += `<div class="card"><b>Precisión partida a partida</b><p class="hint left">Cada punto es una partida (verde ganada, gris tablas, rojo perdida). Pulsa uno para abrirla.</p>
      <div class="st-chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${[50, 75, 90].filter(a => a >= lo).map(a => `<line x1="0" x2="${W}" y1="${y(a)}" y2="${y(a)}" class="grid"/>`).join('')}<path d="${line}" class="acc-line"/></svg>
      ${G.map((g, i) => `<button type="button" class="st-dot ${g.res}" data-k="${esc(g.h.key)}" style="left:${(x(i) / W * 100).toFixed(2)}%;top:${(y(g.acc || 0) / H * 100).toFixed(2)}%" title="${esc(g.opp)} · ${fmt(g.acc)}% · ${esc(g.h.date || '')}"></button>`).join('')}
      ${[50, 75, 90].filter(a => a >= lo).map(a => `<span class="st-ax" style="top:${(y(a) / H * 100).toFixed(1)}%">${a}</span>`).join('')}</div></div>`;

    // por ritmo
    const byTc = {};
    G.forEach(g => { const k = g.h.tc || 'Otra'; (byTc[k] = byTc[k] || []).push(g); });
    html+=`${practice(G)}</section><section class="report-page" id="week">${report(G)}</section><section class="report-page" id="detail">`;
    html += `<div class="grid2"><div class="card"><b>Por ritmo</b><table class="st-table"><tr><th></th><th>Partidas</th><th>Precisión</th><th>Victorias</th></tr>${Object.entries(byTc).sort((a, b) => b[1].length - a[1].length).map(([k, a]) => `<tr><td>${esc(k)}</td><td>${a.length}</td><td>${fmt(avg(a.map(g => g.acc).filter(v => v != null)))}</td><td>${pct(a.filter(g => g.res === 'win').length, a.length)}%</td></tr>`).join('')}</table></div>`;

    // errores por fase
    const ph = ['Apertura', 'Medio juego', 'Final'].map(p => {
      const e = G.reduce((s, g) => s + (g.s.phaseErr[p] || 0), 0), m = G.reduce((s, g) => s + (g.s.phaseMoves[p] || 0), 0);
      return { p, e, m, r: m ? e / m * 100 : 0 };
    });
    const worst = ph.filter(p => p.m > 10).sort((a, b) => b.r - a.r)[0];
    const maxR = Math.max(1, ...ph.map(p => p.r));
    html += `<div class="card"><b>Errores por fase</b><div class="bars">${ph.map(p => `<div class="barrow"><span>${p.p}</span><i style="--w:${(p.r / maxR * 100).toFixed(0)}%"></i><b>${p.e} en ${p.m} jugadas (${fmt(p.r)}%)</b></div>`).join('')}</div>${worst && worst.e ? `<p class="hint left">Donde más fallas: <b>${worst.p.toLowerCase()}</b>.${worst.p === 'Final' ? ' Practica en Entrenar › Finales.' : worst.p === 'Apertura' ? ' Repasa tus líneas en Aperturas.' : ' Haz problemas en Entrenar › Por nivel.'}</p>` : ''}</div></div>`;

    // aperturas
    const byOp = {};
    G.forEach(g => { const k = (g.col === 'w' ? '♔ ' : '♚ ') + (g.h.opening || 'Sin nombre'); (byOp[k] = byOp[k] || []).push(g); });
    const ops = Object.entries(byOp).sort((a, b) => b[1].length - a[1].length).slice(0, 10);
    html += `<div class="card"><b>Tus aperturas</b><table class="st-table"><tr><th>Apertura</th><th>Partidas</th><th>Resultado</th><th>Precisión</th></tr>${ops.map(([k, a]) => { const w = a.filter(g => g.res === 'win').length, d = a.filter(g => g.res === 'draw').length; return `<tr><td>${esc(k)}</td><td>${a.length}</td><td><span class="wdl"><i class="w" style="flex:${w}"></i><i class="d" style="flex:${d}"></i><i class="l" style="flex:${a.length - w - d}"></i></span> ${pct(w + d / 2, a.length)}%</td><td>${fmt(avg(a.map(g => g.acc).filter(v => v != null)))}</td></tr>`; }).join('')}</table></div>`;

    // reloj
    const ce = G.reduce((o, g) => { const c = g.s.clockErr || {}; o.errs += c.errs || 0; o.low += c.low || 0; o.quick += c.quick || 0; o.wc += c.withClock || 0; return o; }, { errs: 0, low: 0, quick: 0, wc: 0 });
    const times = G.map(g => g.s.avgTime).filter(v => v != null);
    html += `<div class="grid2"><div class="card"><b>Tu reloj</b>${ce.wc ? `<div class="tiles small"><div class="tile"><span class="lbl">Errores con poco tiempo</span><b class="big">${pct(ce.low, ce.wc)}%</b></div><div class="tile"><span class="lbl">Errores jugando en &lt;3 s</span><b class="big">${pct(ce.quick, ce.wc)}%</b></div><div class="tile"><span class="lbl">Tiempo medio por jugada</span><b class="big">${times.length ? fmt(avg(times)) + ' s' : '–'}</b></div></div><p class="hint left">${ce.quick / ce.wc > 0.4 ? 'Muchos de tus errores son jugadas rápidas: antes de mover, revisa jaques, capturas y amenazas del rival.' : ce.low / ce.wc > 0.35 ? 'Muchos errores llegan con poco tiempo: gasta menos en la apertura.' : 'Tus errores no dependen mucho del reloj.'}</p>` : '<p class="hint left">Las partidas no tenían datos de reloj (los PGN de Chess.com y Lichess sí los traen).</p>'}</div>`;

    // hábitos
    const tips = [];
    const eq = G.filter(g => g.s.earlyQueen).length;
    if (eq / G.length > 0.25) tips.push(`Sacas la dama antes de la jugada 5 en el ${pct(eq, G.length)}% de tus partidas. Desarrolla antes caballos y alfiles.`);
    const lateC = G.filter(g => g.s.castle == null || g.s.castle > 12).length;
    if (lateC / G.length > 0.4) tips.push(`En el ${pct(lateC, G.length)}% de tus partidas enroques tarde (después de la jugada 12) o no enroques.`);
    const misses = G.reduce((s, g) => s + (g.s.counts.miss || 0), 0);
    if (misses / G.length > 0.6) tips.push(`Dejas escapar ventajas: ${misses} fallos (oportunidades perdidas tras un error del rival). Cuando el rival se equivoca, busca jaques, capturas y amenazas.`);
    const bl = G.reduce((s, g) => s + (g.s.counts.blunder || 0), 0);
    if (bl / G.length > 1) tips.push(`Haces ${fmt(bl / G.length)} errores graves por partida. Antes de cada jugada pregúntate: ¿qué puede capturar el rival después?`);
    const br = G.reduce((s, g) => s + (g.s.counts.brilliant || 0) + (g.s.counts.great || 0), 0);
    if (br) tips.push(`Lo bueno: ${br} jugadas brillantes o geniales en total.`);
    if (ce.wc && ce.low / ce.wc > 0.35) tips.push('Apuros de tiempo: muchos errores llegan con menos del 10% del tiempo.');
    html += `<div class="card"><b>Tus hábitos</b>${tips.length ? `<ul class="tips">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="hint left">Nada preocupante. ¡Sigue así!</p>'}<button class="btn" id="stTrain" type="button">Entrenar con mis errores</button></div></div>`;

    body.innerHTML = html+`</section>${pending.length||batch?batchCard:""}<button class="link" id="stClear" type="button">Borrar estadísticas</button>`;
    const tabs=body.querySelectorAll('[data-report]');
    const showReport=id=>{
      body.dataset.section=id;
      tabs.forEach(t=>{t.setAttribute('aria-pressed',String(t.dataset.report===id));$(t.dataset.report).hidden=t.dataset.report!==id;});
    };
    tabs.forEach(t=>t.onclick=()=>showReport(t.dataset.report));
    showReport(body.dataset.section||'overview');
    bind(pending);
  }
  const C_est = a => a == null ? null : (window.Classifier.estimateRating ? window.Classifier.estimateRating(a) : 400 + a * 18);

  function bind(pending) {
    $('goTrain').onclick=()=>RV.setView('train');
    bindPractice(body);
    const games=mine();
    if($('personalDrill'))$('personalDrill').onclick=()=>{RV.setView('train');RV.modes.train.coach();};
    body.querySelectorAll('[data-highlight]').forEach(b=>b.onclick=async()=>{
      const g=games[b.dataset.highlight];
      await RV.start(g.h.pgn);
      if(RV.lastGame().pgn!==g.h.pgn||!RV.lastGame().analysed||$('app').dataset.view!=='summary')return;
      $('startReview').click();
      document.querySelector('.mv[data-i="'+(g.s.highlight.ply+1)+'"]')?.click();
    });
    body.querySelectorAll('[data-week]').forEach(b=>b.onclick=()=>RV.start(games[b.dataset.week].h.pgn));
    body.querySelectorAll('[data-rematch]').forEach(b=>b.onclick=()=>{
      const g=games[b.dataset.rematch],err=g.s.errors.find(e=>e.ply===+b.dataset.ply);
      RV.resume(err.fen,g.col);
    });
    body.querySelectorAll('[data-line]').forEach(b=>b.onclick=()=>{
      const g=games[b.dataset.line];RV.setView('openings');RV.modes.openings.drill(g.h.sans.slice(0,8),g.col);
    });
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('stHome', () => RV.setView('find'));
    on('stStop', () => { if (batch) batch.stop = true; RV.pool.cancel('batch'); });
    on('stBatch', () => runBatch(pending.slice(0, 30)));
    on('stTrain', () => { RV.setView('train'); RV.modes.train.openSub('errors'); });
    on('stClear', e => { if (!RV.confirmTwice(e.currentTarget)) return; const u = me(); const keep = RV.getHist().filter(h => (h.white || '').toLowerCase() !== u && (h.black || '').toLowerCase() !== u); RV.store.set('hist', keep); render(); });
    body.querySelectorAll('.st-dot').forEach(b => b.onclick = () => { const h = RV.getHist().find(x => x.key === b.dataset.k); if (h) RV.start(h.pgn); });
  }

  async function runBatch(list) {
    if (batch) return;
    batch = { list, i: 0, pct: 0, stop: false };
    render();
    for (; batch.i < list.length && !batch.stop; batch.i++) {
      batch.pct = 0;
      try { await RV.analyseQuiet(list[batch.i].pgn, 12, p => { batch.pct = Math.round(p * 100); const t = body.querySelector('.st-batch .hint'); if (t) t.textContent = `Analizando ${batch.i + 1} de ${list.length}… ${batch.pct}%`; const b = body.querySelector('.st-batch .bar i'); if (b) b.style.width = ((batch.i + p) / list.length * 100).toFixed(1) + '%'; }); }
      catch (e) { if (batch.stop) break; console.warn(e); continue; }
      batch.completed = (batch.completed || 0) + 1;
      if (RV.mode === mod) render();
    }
    const n = batch.completed || 0; batch = null;
    RV.sound('done'); RV.toast(n === 1 ? "1 partida analizada" : `${n} partidas analizadas`);
    if (RV.mode === mod) render();
  }

  const mod = { practice, bindPractice, enter() { render(); }, leave() { }, onMove() { }, nav() { }, flip() { } };
  RV.register('stats', mod);
})();
