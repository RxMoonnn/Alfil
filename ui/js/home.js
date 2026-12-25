/* Inicio: punto de partida con tu última partida, el problema del día, jugar y tu precisión reciente. */
(function () {
  const RV = window.RV, I = window.ICON;
  const $ = RV.$, esc = RV.esc;
  const body = $('homeBody');
  body.addEventListener('click', e => {
    const b=e.target.closest('[data-look]');
    if(b) document.querySelector('#setSkin [data-v="'+b.dataset.look+'"]').click();
  });
  let recent = null, recentFor = null, loading = false, loadedAt = 0;

  const me = () => (RV.S.user || '').toLowerCase();
  const myColor = (w, b) => (w || '').toLowerCase() === me() ? 'w' : (b || '').toLowerCase() === me() ? 'b' : null;
  function resOf(result, col) {
    if (!col || result === '*') return 'draw';
    if (result === '1/2-1/2') return 'draw';
    return (result === '1-0') === (col === 'w') ? 'win' : 'loss';
  }
  const RES_TXT = { win: 'G', loss: 'P', draw: 'T' };
  const greet = () => { const h = new Date().getHours(); return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches'; };

  let request=null;
  function recentGames() {
    const u=RV.S.user,src=RV.S.src,key=u+src,day=new Date().toDateString();
    if(request?.key===key && request.day===day && Date.now()-request.at<15000) return request.promise;
    const promise=(async()=>{
      let games = [];
      if (src === 'lichess') {
        const start=new Date(); start.setHours(0,0,0,0);
        let t = await RV.fetchText(`https://lichess.org/api/games/user/${encodeURIComponent(u)}?since=${+start}&pgnInJson=true&clocks=true`, 'application/x-ndjson');
        if (!t.trim()) t = await RV.fetchText(`https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=5&pgnInJson=true&clocks=true`, 'application/x-ndjson');
        games = t.trim().split('\n').filter(Boolean).map(JSON.parse).filter(g=>g.pgn && (!g.variant || g.variant==="standard") && !["started","created","aborted"].includes(g.status)).map(g => ({ pgn: g.pgn, white: g.players.white.user?.name || 'Anónimo', black: g.players.black.user?.name || 'Anónimo', we: g.players.white.rating, be: g.players.black.rating, result: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '1/2-1/2', tc: ({bullet:'Bala',blitz:'Relámpago',rapid:'Rápida',classical:'Clásica',correspondence:'Diaria'})[g.speed] || 'Ajedrez', date: new Date(g.lastMoveAt || g.createdAt) }));
      } else {
        const a = JSON.parse(await RV.fetchText(`https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}/games/archives`));
        const arch=[...new Set([...(a.archives||[]),RV.currentMonth(u)])].slice(-2).reverse();
        for(const url of arch){
          try{games=games.concat((await RV.chessMonth(url)).map(RV.chessRow));}
          catch(e){if(!/encontrado|404/.test(e.message))throw e;}
          const midnight=new Date(); midnight.setHours(0,0,0,0);
          if (games.length>=5 && midnight.getUTCMonth()===new Date().getUTCMonth()) break;
        }
        games = games.sort((a,b) => b.date-a.date);
      }
      games=[...new Map(games.map(g=>[RV.gameId(g.pgn),g])).values()];
      const today=games.filter(g=>RV.isToday(g));
      return today.length?today:games.slice(0,5);
    })();
    request={key,day,at:Date.now(),promise};
    return promise;
  }
  async function loadRecent() {
    const u=RV.S.user; if(!u||loading)return;
    const key=u+RV.S.src;
    if(recentFor===key&&recent&&Date.now()-loadedAt<15000)return;
    loading=true;
    try { recent=await recentGames(); }
    catch(e){recent={error:String(e.message||e)}}
    recentFor=key;loadedAt=Date.now();loading=false;
    if(key!==RV.S.user+RV.S.src)return loadRecent();
    if(RV.mode===mod)render();else if(RV.mode===profile)renderRecent();
  }
  function gameRow(g, i, analysed) {
    const col = myColor(g.white, g.black), res = resOf(g.result, col);
    const opp = col === 'w' ? g.black : col === 'b' ? g.white : `${g.white} – ${g.black}`;
    const oppElo = col === 'w' ? g.be : col === 'b' ? g.we : '';
    const acc = analysed ? (col === 'b' ? analysed.accB : analysed.accW) : null;
    let d = g.date instanceof Date ? g.date : null;
    if (!d && typeof g.date === 'string') { const m = g.date.match(/^(\d{4})[.\-/](\d{2})[.\-/](\d{2})/); if (m) d = new Date(+m[1], +m[2] - 1, +m[3]); }
    if (!d && typeof g.date === 'number') d = new Date(g.date);
    const when = d && !isNaN(d) ? d.toLocaleDateString('es', { day: 'numeric', month: 'short' }) : '';
    return `<button class="last-game" type="button" data-g="${i}" style="animation-delay:${Math.min(i,8) * 40}ms"><span class="res-dot ${res}">${RES_TXT[res]}</span><span class="gav"${RV.isToday(g, analysed) ? ` data-av="${esc(opp)}"` : ''}>${esc((opp || '?')[0].toUpperCase())}</span><span class="vs"><b>${col ? 'contra ' : ''}${esc(opp)} ${oppElo ? `<small>(${esc(oppElo)})</small>` : ''}</b><small>${[g.tc, when].filter(Boolean).map(esc).join(' · ') || 'Partida'}</small></span>${acc != null ? `<span class="acc-badge">${acc.toFixed(1)}<small>precisión</small></span>` : '<span class="chip">Revisar</span>'}</button>`;
  }

  function spark(vals) {
    if (vals.length < 2) return '';
    const W = 300, H = 60, lo = Math.min(...vals) - 3, hi = Math.max(...vals) + 3;
    const pts = vals.map((v, i) => [i / (vals.length - 1) * W, H - (v - lo) / (hi - lo || 1) * H]);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="sparkGrad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs><path class="a" d="${d}L${W},${H}L0,${H}Z"/><path class="l" d="${d}"/></svg>`;
  }

  function render() {
    const u = RV.S.user;
    if (recentFor !== u + RV.S.src) recent = null;
    const hist = RV.getHist();
    const T = RV.modes.train;

    const mineH = hist.filter(h => myColor(h.white, h.black));
    const accs = mineH.slice(0, 15).reverse().map(h => myColor(h.white, h.black) === 'w' ? h.accW : h.accB).filter(v => v != null);
    const avg = accs.length ? accs.reduce((a, b) => a + b, 0) / accs.length : null;
    const errs = T && T.errorCount ? T.errorCount() : 0;


    const puzzle = T?.dailyPuzzle();
    const squares = puzzle ? new ChessLib.Chess(puzzle.fen).board().flat() : [];
    if (puzzle?.color === 'b') squares.reverse();
    const preview = squares.map(p => '<span>' + (p ? '<i class="pc ' + p.color + p.type + '"></i>' : '') + '</span>').join('');
    const last=RV.lastGame();
    const resume=last.analysed&&(!u||myColor(last.headers.White,last.headers.Black))?last:null;
    const done=T.dailyDone(), streak=T.streak();
    const date=new Date().toLocaleDateString('es',{weekday:'long',day:'numeric',month:'long'});
    const action=(id,icon,name,desc)=>`<button class="home-action" id="${id}"><i>${I(icon)}</i><span><b>${name}</b><small>${desc}</small></span>${I('arrowRight')}</button>`;
    body.innerHTML=`<header class="foyer"><div><small>${date}</small><h1>${greet()}${u?', '+esc(u):''}</h1></div><button class="btn" id="hReview">${I('review')} Ir a partidas</button></header>
    <div class="home-stage">
      <section class="daily-cover">
       <div class="daily-copy"><small>${I('puzzle')} Problema del día</small>
       <h2>${done?'Vuelve a resolverlo':puzzle?.color==='b'?'Juegan negras':'Juegan blancas'}</h2>
       <p>${done?'Ya completaste el reto de hoy. Repasa la solución a tu ritmo.':'Encuentra la mejor jugada y sigue la línea hasta el final.'}</p>
       <button class="btn primary" id="hDaily">${done?'Repasar':'Resolver'} ${I('arrowRight')}</button></div>
       <button class="preview" id="hPreview" aria-label="Abrir el problema diario">${preview}</button>
      </section>
      <aside class="home-actions">
      ${action('hPlay','playFill','Jugar contra Stockfish','Elige el nivel y el estilo')}
      ${action('hOpen','book','Aperturas','Explora líneas y practica variantes')}
      ${action('hTrain','train','Entrenar','Táctica, finales y ejercicios')}
      </aside>
    </div>
    <section class="home-lower"><div class="pulse">
      <header><strong>Tu progreso</strong><button class="link" id="hStats">Ver informe ${I('arrowRight')}</button></header>
      <div class="home-numbers"><div><b>${streak}</b><small>${streak===1?'Día seguido':'Días seguidos'}</small></div><div><b>${T.rating()}</b><small>Puntos de táctica</small></div><div><b>${avg===null?'—':avg.toFixed(1)+' %'}</b><small>Precisión reciente</small></div></div>
      ${accs.length>1?spark(accs):'<p>Analiza dos partidas de tu cuenta para ver aquí la evolución de tu precisión.</p>'}
    </div>
    <div class="home-actions">
    ${resume?action('hResume','repeat','Retomar revisión',esc(resume.headers.White)+' · '+esc(resume.headers.Black)):action('hExample','sparkle','Partida de la Ópera','Descubre la revisión con un clásico')}
    ${errs?action('hErr','target','Repasar mis errores',errs+' posiciones para practicar'):action('hLibrary','book','Mi biblioteca','Estudia tus posiciones guardadas')}
    </div></section>`;
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('hExample', () => RV.start(window.SAMPLE_PGN));
    on('hReview', () => RV.setView('find'));
    on('hOpen',()=>RV.setView('openings'));
    on('hLibrary',()=>Collection.open('library'));
    on('hResume',()=>RV.openAt(resume.pgn,resume.idx));
    on('hDaily', () => { RV.setView('train'); T && T.daily(); });
    on('hPreview', () => $('hDaily').click());
    on('hTrain', () => { RV.setView('train'); T && T.home(); });
    on('hPlay', () => RV.setView('play'));
    on('hStats', () => RV.setView('stats'));
    on('hErr', () => { if (!errs) return RV.setView('find'); RV.setView('train'); T && T.openSub('errors'); });
  }

  /* Perfil público y análisis locales */
  const profileBody = $('profileBody');
  const formats = [['bullet', 'Bala'], ['blitz', 'Blitz'], ['rapid', 'Rápida'], ['daily', 'Diaria'], ['puzzle', 'Problemas']];
  function ratings(data, lichess) {
    const value = n => Number.isFinite(n) ? n.toLocaleString('es') : '—';
    const rows = formats.map(([key, title]) => {
      const chess = data['chess_' + key];
      const perf = data.perfs?.[key === 'daily' ? 'correspondence' : key];
      const puzzle = key === 'puzzle';
      const current = lichess ? (perf?.games ? perf.rating : null) : puzzle ? data.tactics?.last?.rating : chess?.last?.rating;
      const best = lichess ? null : puzzle ? data.tactics?.highest?.rating : chess?.best?.rating;
      const record = lichess || puzzle ? null : chess?.record;
      return `<tr><th scope="row">${title}</th><td>${value(current)}</td><td>${value(best)}</td>
        <td>${record ? [record.win, record.loss, record.draw].map(value).join(' / ') : '—'}</td></tr>`;
    }).join('');
    return `<table class="ratings"><thead><tr><th>Modalidad</th><th>Actual</th><th>Mejor</th><th>G / P / T</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="hint left">Ganadas / perdidas / tablas. El guion indica que no hay datos públicos disponibles.</p>`;
  }
  function profileHistory() {
    const seen = new Set();
    return RV.getHist().filter(h => {
      if (!myColor(h.white, h.black)) return false;
      const site = h.pgn?.match(/^\[Site "([^"]+)"/mi)?.[1] || '';
      if (/lichess\.org/i.test(site) && RV.S.src !== 'lichess') return false;
      if (/chess\.com/i.test(site) && RV.S.src !== 'chesscom') return false;
      if (h.pgn && seen.has(h.pgn)) return false;
      seen.add(h.pgn);
      return true;
    });
  }
  function renderRecent() {
    const el = $('profileGames');
    if (!el) return;
    const hist = profileHistory();
    const local = recentFor !== RV.S.user + RV.S.src || !Array.isArray(recent) || !recent.length;
    const games = (local ? hist : recent).filter(g => g.pgn).slice(0, 5);
    const message = loading ? 'Buscando tus últimas partidas…' : local
      ? games.length ? 'Mostrando las últimas partidas analizadas en este equipo.' : 'No hay partidas disponibles. Busca otra cuenta o importa un PGN en Partidas.' : '';
    el.innerHTML = (message ? '<p class="hint left">' + message + '</p>' : '') +
      games.map((g,i) => gameRow(g, i, hist.find(h => RV.gameId(h.pgn) === RV.gameId(g.pgn)))).join('');
    el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => RV.start(games[b.dataset.g].pgn));
  }
  function country(code) {
    if (!/^[a-z]{2}$/i.test(code)) return '';
    try { return new Intl.DisplayNames(['es'], { type: 'region' }).of(code.toUpperCase()); }
    catch { return code; }
  }
  let visit = 0;
  async function openProfile() {
    const token = ++visit, user = me(), src = RV.S.src, lichess = src === 'lichess';
    const find = () => { RV.setView('find', { search: false }); $('user').focus(); $('user').select(); };
    if (!user) {
      profileBody.innerHTML = `<header class="foyer"><div><small>Identidad de juego</small><h1>Mi perfil</h1></div></header><section class="studio-card studio-feature"><small>Cuenta pública</small><h2>Juega con tu nombre</h2><p>Busca tu usuario de Chess.com o Lichess para ver tus puntuaciones y partidas. No necesitas contraseña.</p>
        <div><button type="button" class="btn primary" id="findUser">Buscar usuario</button></div></section>`;
      $('findUser').onclick = find;
      return;
    }
    const acc = profileHistory().map(h => {
      const color = myColor(h.white, h.black);
      return color === 'w' ? h.accW : color === 'b' ? h.accB : null;
    }).filter(Number.isFinite);
    const mean = acc.length ? (acc.reduce((a,b) => a+b, 0) / acc.length).toFixed(1) + '%' : '—';
    profileBody.innerHTML = `
      <header class="foyer"><div><small>Identidad de juego</small><h1>Mi perfil</h1></div><button class="btn" id="profileStats">Ver progreso ${I('arrowRight')}</button></header>
      <header class="profile-head studio-card studio-feature"><span id="portrait" class="gav">${esc(user[0].toUpperCase())}</span>
        <div><span class="lbl">${lichess ? 'Lichess' : 'Chess.com'}</span><h2>${esc(RV.S.user)}</h2>
        <div id="identity" role="status">Consultando el perfil…</div>
        <button class="link" type="button" id="findUser">Cambiar usuario</button></div>
        <div class="profile-mean">Precisión media<strong>${mean}</strong><small>${acc.length ? acc.length + (acc.length === 1 ? ' partida analizada' : ' partidas analizadas') : 'Analiza tu primera partida'}</small></div>
      </header>
      <div class="profile-grid"><section class="studio-card"><small class="eyebrow">${lichess?'Lichess':'Chess.com'}</small><h2>Puntuaciones</h2><div id="ratings" role="status">Cargando puntuaciones…</div></section>
      <section class="studio-card"><small class="eyebrow">Actividad</small><div class="dcard-head"><h2>Últimas partidas</h2><button class="link" id="profileAll" type="button">Ver todas ${I('arrowRight')}</button></div>
      <div class="mini-list" id="profileGames"></div></section></div>${RV.modes.stats.practice()}`;
    $('findUser').onclick = find;
    RV.modes.stats.bindPractice(profileBody);
    $('profileStats').onclick=()=>RV.setView('stats');
    $('profileAll').onclick = () => RV.setView('find');
    loadRecent();
    renderRecent();
    let hasIdentity = false;
    const active = () => visit === token && RV.mode === profile;
    try {
      const info = await RV.publicData(src, user);
      if (!active()) return;
      const date = lichess ? info.createdAt : info.joined * 1000;
      const region = country(lichess ? info.profile?.flag || info.profile?.country : info.country?.split('/').pop());
      const joined = date ? 'Desde el ' + new Date(date).toLocaleDateString('es', {dateStyle:'long', timeZone:'UTC'}) : '';
      $('identity').textContent = [lichess ? info.profile?.realName : info.name, region, joined].filter(Boolean).join(' · ') || 'Sin datos públicos adicionales';
      hasIdentity = true;
      if (/^https:\/\//i.test(info.avatar)) {
        const photo = new Image();
        photo.alt = '';
        photo.onload = () => { if (active()) $('portrait').replaceChildren(photo); };
        photo.src = info.avatar;
      }
      const stats = lichess ? info : await RV.publicData(src, user, true);
      if (active()) $('ratings').innerHTML = ratings(stats, lichess);
    } catch (e) {
      if (!active()) return;
      if (!hasIdentity) $('identity').textContent = 'Perfil público no disponible';
      $('ratings').textContent = 'No se pudieron cargar las puntuaciones. ' + (e instanceof SyntaxError ? 'Respuesta no válida.' : e.message);
    }
  }
  const profile = { enter: openProfile, leave() { visit++; } };
  RV.register('profile', profile);

  const mod = { async today() {
    const key=RV.S.user+RV.S.src;
    const list=await recentGames();
    if(key!==RV.S.user+RV.S.src)return [];
    recent=list;recentFor=key;loadedAt=Date.now();
    if(RV.mode===mod)render();
    return list.filter(g=>RV.isToday(g));
  }, refresh(game) {
    if (game) {
      if (Array.isArray(recent) && recentFor === RV.S.user + RV.S.src)
        recent = [game, ...recent.filter(g => g.pgn !== game.pgn)];
      else loadedAt = 0;
    }
    if (RV.mode === mod) render();
    if (RV.mode === profile) renderRecent();
  }, enter() { render(); }, leave() { }, onMove() { }, nav() { }, flip() { } };
  RV.register('home', mod);
})();
