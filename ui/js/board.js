/* Tablero animado: las piezas se deslizan entre casillas, las capturas se desvanecen,
 * la clasificación aparece con un pequeño rebote y la flecha de la mejor jugada se dibuja sola. */
(function () {
  const FILES = 'abcdefgh';
  const SVGNS = 'http://www.w3.org/2000/svg';

  class Board {
    constructor(el, { onMove } = {}) {
      this.el = el;
      this.flipped = false;
      this.onMove = onMove;
      this.pieces = new Map(); // id -> {el, type, color, sq}
      this.uid = 0;
      el.classList.add('board');
      el.innerHTML = '';
      this.sqLayer = div('sq-layer'); el.appendChild(this.sqLayer);
      this.hlLayer = div('hl-layer'); el.appendChild(this.hlLayer);
      this.pcLayer = div('pc-layer'); el.appendChild(this.pcLayer);
      this.svg = document.createElementNS(SVGNS, 'svg'); this.svg.setAttribute('viewBox', '0 0 100 100'); this.svg.classList.add('arrows'); el.appendChild(this.svg);
      this.markSvg = document.createElementNS(SVGNS, 'svg'); this.markSvg.setAttribute('viewBox', '0 0 100 100'); this.markSvg.classList.add('arrows', 'marks'); el.appendChild(this.markSvg);
      this.marks = []; this.mid = 'mk' + Math.random().toString(36).slice(2, 7);
      this.badgeLayer = div('badge-layer'); el.appendChild(this.badgeLayer);
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const s = div('sq ' + ((r + f) % 2 ? 'd' : 'l'));
        this.sqLayer.appendChild(s);
      }
      this.drawCoords();
      this.selected = null;
      this.legal = null; // función sq -> [destinos]
      el.addEventListener('pointerdown', e => this.pointerDown(e));
      el.addEventListener('contextmenu', e => e.preventDefault());
    }
    drawCoords() {
      [...this.sqLayer.children].forEach((s, i) => {
        s.innerHTML = '';
        const r = Math.floor(i / 8), f = i % 8;
        const sq = this.flipped ? FILES[7 - f] + (r + 1) : FILES[f] + (8 - r);
        if (f === 0) s.insertAdjacentHTML('beforeend', `<span class="co rk">${sq[1]}</span>`);
        if (r === 7) s.insertAdjacentHTML('beforeend', `<span class="co fl">${sq[0]}</span>`);
      });
    }
    xy(sq) {
      const f = FILES.indexOf(sq[0]), r = +sq[1] - 1;
      return this.flipped ? [7 - f, r] : [f, 7 - r];
    }
    sqAt(clientX, clientY) {
      const b = this.el.getBoundingClientRect();
      const x = Math.floor((clientX - b.left) / b.width * 8), y = Math.floor((clientY - b.top) / b.height * 8);
      if (x < 0 || x > 7 || y < 0 || y > 7) return null;
      return this.flipped ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y);
    }
    place(el, sq) { const [x, y] = this.xy(sq); el.style.transform = `translate(${x * 100}%, ${y * 100}%)`; }
    setFlipped(v) {
      this.flipped = v; this.drawCoords();
      this.pieces.forEach(p => this.place(p.el, p.sq));
      this.redrawOverlays(); this.drawMarks();
    }

    /** Muestra una posición. `move` (from/to) ayuda a emparejar piezas para animarlas. */
    setPosition(fen, { move = null, animate = true } = {}) {
      const target = parseFen(fen);
      const placement = fen.split(' ')[0];
      if (placement !== this.lastFen) { this.lastFen = placement;
        this.cancelDrag?.();
        this.clearSelection();
        this.setOverlays({});
        if (this.marks.length) { this.marks = []; this.drawMarks(); } }
      const old = [...this.pieces.values()];
      const used = new Set();
      const next = new Map();
      const assign = (p, sq) => { used.add(p.id); next.set(sq, p); };
      // 1) piezas que siguen en su casilla
      for (const [sq, pc] of target) {
        const p = old.find(o => !used.has(o.id) && o.sq === sq && o.type === pc.type && o.color === pc.color);
        if (p) assign(p, sq);
      }
      // 2) la pieza de la jugada (incluida coronación: el peón viaja y luego cambia)
      if (move) {
        const pc = target.get(move.to);
        if (pc && !next.has(move.to)) {
          const p = old.find(o => !used.has(o.id) && o.sq === move.from && o.color === pc.color);
          if (p) assign(p, move.to);
        }
        if (move.rook) { // enroque
          const pc2 = target.get(move.rook[1]);
          const p = old.find(o => !used.has(o.id) && o.sq === move.rook[0] && pc2 && o.type === pc2.type);
          if (p && !next.has(move.rook[1])) assign(p, move.rook[1]);
        }
      }
      // 3) el resto: la pieza igual más cercana
      for (const [sq, pc] of target) {
        if (next.has(sq)) continue;
        const [tx, ty] = this.xy(sq);
        const cands = old.filter(o => !used.has(o.id) && o.type === pc.type && o.color === pc.color);
        let best = null, bd = Infinity;
        for (const c of cands) { const [x, y] = this.xy(c.sq); const d = Math.hypot(x - tx, y - ty); if (d < bd) { bd = d; best = c; } }
        if (best && bd < 3.5) assign(best, sq);
      }
      // aplicar
      this.pcLayer.querySelectorAll('.dying').forEach(el => el.remove());
      const dur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur'));
      const anim = animate && dur > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.pcLayer.classList.toggle('instant', !anim);
      for (const p of old) {
        if (!used.has(p.id)) { // capturada o desaparecida
          this.pieces.delete(p.id);
          // Al soltar, la pieza que captura ya está en destino.
          clearTimeout(p.timer);
          p.el.remove();
        }
      }
      for (const [sq, pc] of target) {
        let p = next.get(sq);
        if (p) {
          if (p.type !== pc.type) { p.type = pc.type; p.el.className = `pc ${pc.color}${pc.type}`; }
          if (p.sq !== sq) { p.sq = sq; clearTimeout(p.timer); p.el.classList.toggle('moving', anim); this.place(p.el, sq); if (anim) p.timer = setTimeout(() => p.el.classList.remove('moving'), dur); }
        } else {
          const el = div(`pc ${pc.color}${pc.type}`);
          p = { id: ++this.uid, el, type: pc.type, color: pc.color, sq };
          this.place(el, sq);
          if (anim) { el.classList.add('born'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('born'))); }
          this.pcLayer.appendChild(el);
          this.pieces.set(p.id, p);
        }
      }
      this.fen = fen;
      this.clearSelection();
    }

    /* --------- superposiciones --------- */
    setOverlays({ last = null, check = null, arrows = [], badge = null, sacrifice = [] } = {}) {
      if (last?.after && last.after !== this.fen) last = null;
      this.overlays = { last: last && {from:last.from,to:last.to}, check, arrows, badge, sacrifice };
      this.redrawOverlays(true);
    }
    redrawOverlays(fresh = false) {
      const o = this.overlays || {};
      this.hlLayer.innerHTML = '';
      if (o.last) for (const sq of [o.last.from, o.last.to]) this.hl(sq, 'last' + (o.badge ? ' c-' + o.badge.cls : ''));
      if (o.check) this.hl(o.check, 'check');
      (o.sacrifice || []).forEach(sq => this.hl(sq, 'sac'));
      if (this.selected) { this.hl(this.selected, 'sel'); (this.targets || []).forEach(t => this.hl(t.sq, t.capture ? 'cap-dot' : 'dot')); }
      this.svg.innerHTML = `<defs>${['best', 'alt', 'user'].map(k => `<marker id="ah-${k}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ah ${k}"/></marker>`).join('')}</defs>`;
      (o.arrows || []).forEach(a => this.arrow(a.from, a.to, a.kind || 'best', fresh));
      function placeBadge(el, x, y) {
        el.style.left = Math.min(97.3, (x + 1) * 12.5) + '%';
        el.style.top = Math.max(2.7, y * 12.5) + '%';
      }
      const prevBadge = this.badgeLayer.firstChild;
      const same = prevBadge && o.badge && prevBadge.dataset.key === o.badge.sq + o.badge.cls;
      if (!same) {
        this.badgeLayer.innerHTML = '';
        if (o.badge && window.UI_ICON) {
          const b = div('badge c-' + o.badge.cls);
          b.dataset.key = o.badge.sq + o.badge.cls;
          b.title = o.badge.cls==='pending' ? 'Evaluando…' : window.RV.label(o.badge.cls);
          b.setAttribute('aria-label',b.title);
          b.innerHTML = o.badge.cls==='pending' ? '<span>···</span>' : window.UI_ICON(o.badge.cls);
          const [x, y] = this.xy(o.badge.sq);
          placeBadge(b, x, y);
          this.badgeLayer.appendChild(b);
        }
      } else if (prevBadge) {
        const [x, y] = this.xy(o.badge.sq);
        placeBadge(prevBadge, x, y);
      }
    }
    hl(sq, cls) { const d = div('hl ' + cls); d.dataset.square = sq; const [x, y] = this.xy(sq); d.style.transform = `translate(${x * 100}%, ${y * 100}%)`; this.hlLayer.appendChild(d); }
    arrowPath(from, to, sh = 4.2) {
      const [x1, y1] = this.xy(from), [x2, y2] = this.xy(to);
      const c = v => v * 12.5 + 6.25;
      const ax = c(x1), ay = c(y1), bx = c(x2), by = c(y2);
      const len = Math.hypot(bx - ax, by - ay);
      const ex = bx - (bx - ax) / len * sh, ey = by - (by - ay) / len * sh;
      const knight = Math.abs(x1 - x2) * Math.abs(y1 - y2) === 2;
      if (knight) {
        const horiz = Math.abs(x2 - x1) > Math.abs(y2 - y1);
        const mx = horiz ? bx : ax, my = horiz ? ay : by;
        const l2 = Math.hypot(bx - mx, by - my);
        return `M${ax},${ay} L${mx},${my} L${bx - (bx - mx) / l2 * sh},${by - (by - my) / l2 * sh}`;
      }
      return `M${ax},${ay} L${ex},${ey}`;
    }
    arrow(from, to, kind, fresh) {
      const p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('d', this.arrowPath(from, to));
      p.setAttribute('class', 'arrow ' + kind + (fresh ? ' draw' : ''));
      p.setAttribute('marker-end', `url(#ah-${kind})`);
      this.svg.appendChild(p);
    }

    /* --------- marcas propias: flechas y casillas con clic derecho ---------
     * Sin tecla: naranja · Mayús: rojo · Alt: azul · Ctrl: verde. Repetir la misma marca la quita. */
    markColor(e) { return e.shiftKey ? 'r' : e.altKey ? 'b' : (e.ctrlKey || e.metaKey) ? 'g' : 'o'; }
    clearMarks() { if (this.marks.length) { this.marks = []; this.drawMarks(); } }
    toggleMark(m) {
      const i = this.marks.findIndex(x => x.from === m.from && x.to === m.to);
      if (i >= 0) { const same = this.marks[i].c === m.c; this.marks.splice(i, 1); if (same) return this.drawMarks(); }
      this.marks.push(m); this.drawMarks();
      this.el.dispatchEvent(new CustomEvent('marks', { detail: this.marks }));
    }
    drawMarks(preview = null) {
      const id = this.mid;
      let h = `<defs>${['g', 'r', 'b', 'o'].map(c => `<marker id="${id}-${c}" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="4.5" markerHeight="6.5" markerUnits="userSpaceOnUse" preserveAspectRatio="none" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="mk-h ${c}"/></marker>`).join('')}</defs>`;
      const one = (m, pv) => {
        if (m.from === m.to) {
          const [x, y] = this.xy(m.from);
          const color={o:'#ed5040',r:'#ed5040',g:'#66bb55',b:'#4889ff'}[m.c];
          return `<rect x="${x*12.5}" y="${y*12.5}" width="12.5" height="12.5" fill="${color}" opacity=".62"/>`;
        }
        return `<path d="${path(m.from,m.to)}" class="mk-a ${m.c}${pv ? ' pv' : ''}" marker-end="url(#${id}-${m.c})"/>`;
      };
      const path = (from,to) => {
        const [x,y]=this.xy(from),[u,v]=this.xy(to);
        const dx=u-x,dy=v-y,knight=Math.abs(dx*dy)===2;
        const angle=knight ? (Math.abs(dx)>1 ? (dx>0?0:Math.PI) : Math.sign(dy)*Math.PI/2) : Math.atan2(dy,dx);
        return this.arrowPath(from,to,4.45).replace(/^M[^L]+/,'M'+(x*12.5+6.25+4.5*Math.cos(angle))+','+(y*12.5+6.25+4.5*Math.sin(angle))+' ');
      };
      h += this.marks.map(m => one(m, false)).join('');
      if (preview && !(preview.from === preview.to)) h += one(preview, true);
      this.markSvg.innerHTML = h;
    }
    rightDown(e) {
      const from = this.sqAt(e.clientX, e.clientY);
      if (!from) return;
      // cancela una selección o un arrastre en curso
      if (this.selected) { this.clearSelection(); this.redrawOverlays(); }
      let to = from;
      const move = ev => {
        const s = this.sqAt(ev.clientX, ev.clientY) || to;
        if (s !== to) { to = s; this.drawMarks({ from, to, c: this.markColor(ev) }); }
      };
      const up = ev => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (ev.type === 'pointercancel') return this.drawMarks();
        this.toggleMark({ from, to, c: this.markColor(ev) });
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }

    /* --------- interacción (click o arrastrar) --------- */
    clearSelection() { this.selected = null; this.targets = null; }
    pointerDown(e) {
      if (e.button === 2) { e.preventDefault(); return this.rightDown(e); }
      if (e.button !== 0) return;
      this.clearMarks();
      if (!this.legal) return;
      const sq = this.sqAt(e.clientX, e.clientY);
      if (!sq) return;
      if (this.selected && sq !== this.selected && (this.targets || []).some(t => t.sq === sq)) { this.tryMove(this.selected, sq); return; }
      const wasSelected = this.selected === sq;
      const t = this.legal(sq);
      if (!t.length) { this.clearSelection(); this.redrawOverlays(); return; }
      this.selected = sq; this.targets = t; this.redrawOverlays();
      const p = [...this.pieces.values()].find(p => p.sq === sq && !p.el.classList.contains('dying'));
      if (!p) return;
      const b = this.el.getBoundingClientRect();
      const sz = b.width / 8;
      // la pieza se centra bajo el ratón en cuanto la coges (como en Chess.com y Lichess)
      const follow = ev => {
        const x = (ev.clientX - b.left) / sz - 0.5, y = (ev.clientY - b.top) / sz - 0.5;
        p.el.style.transform = `translate(${x * 100}%, ${y * 100}%) scale(1.1)`;
      };
      p.el.classList.add('drag');
      follow(e);
      const hover = div('hl hover'); hover.hidden = true; this.hlLayer.appendChild(hover);
      let ghost = null, moved = false;
      const move = ev => {
        follow(ev);
        if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 3) {
          moved = true;
          ghost = div(`pc ghost ${p.color}${p.type}`); this.place(ghost, sq); this.pcLayer.appendChild(ghost);
        }
        const over = this.sqAt(ev.clientX, ev.clientY);
        if (over && over !== sq) { const [x, y] = this.xy(over); hover.style.transform = `translate(${x * 100}%, ${y * 100}%)`; hover.hidden = false; }
        else hover.hidden = true;
      };
      // Con el botón izquierdo pulsado, el segundo botón genera mousedown.
      const abort = () => {
        up({type:'pointercancel'});
        this.clearSelection(); this.redrawOverlays();
      };
      const secondary = ev => {
        if(ev.button!==2)return;
        ev.preventDefault(); ev.stopImmediatePropagation(); abort();
      };
      const up = ev => {
        window.removeEventListener('mousedown',secondary,true);
        window.removeEventListener('blur',abort);
        this.cancelDrag = null;
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        hover.remove(); if (ghost) ghost.remove();
        const to = ev.type === 'pointercancel' ? null : this.sqAt(ev.clientX, ev.clientY);
        if (to && to !== sq && (this.targets || []).some(t => t.sq === to)) {
          this.place(p.el, to); p.el.classList.remove('drag');
          p.el.classList.add('instant-once'); setTimeout(() => p.el.classList.remove('instant-once'), 30);
          this.tryMove(sq, to, p);
          return;
        }
        // vuelve a su casilla con un deslizamiento corto
        p.el.classList.remove('drag');
        this.place(p.el, sq);
        if (moved && to && to !== sq) this.el.dispatchEvent(new CustomEvent('illegal'));
        if (to === sq && wasSelected && !moved) { this.clearSelection(); this.redrawOverlays(); }
      };
      this.cancelDrag = abort;
      window.addEventListener('mousedown',secondary,true);
      window.addEventListener('blur',abort);
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }
    tryMove(from, to, piece) {
      const p = piece || [...this.pieces.values()].find(x => x.sq === from && !x.el.classList.contains('dying'));
      this.clearSelection(); this.redrawOverlays();
      if (p && p.type === 'p' && (to[1] === '8' || to[1] === '1')) return this.askPromotion(from, to, p);
      this.finishMove(from, to, 'q');
    }
    finishMove(from, to, promo) {
      window.PROMO = promo;
      try { this.onMove && this.onMove(from, to, promo); } finally { window.PROMO = 'q'; }
    }
    /** Selector de coronación: dama, caballo, torre o alfil en la columna de destino. */
    askPromotion(from, to, p) {
      const [x, y] = this.xy(to);
      const dir = y === 0 ? 1 : -1;
      const wrap = div('promo');
      ['q', 'n', 'r', 'b'].forEach((t, i) => {
        const btn = div(`promo-pc pc ${p.color}${t}`);
        btn.style.transform = `translate(${x * 100}%, ${(y + dir * i) * 100}%)`;
        btn.style.animationDelay = i * 35 + 'ms';
        btn.title = { q: 'Dama', n: 'Caballo', r: 'Torre', b: 'Alfil' }[t];
        btn.addEventListener('pointerdown', ev => { ev.stopPropagation(); ev.preventDefault(); wrap.remove(); this.finishMove(from, to, t); });
        wrap.appendChild(btn);
      });
      wrap.addEventListener('pointerdown', ev => { ev.stopPropagation(); ev.preventDefault(); wrap.remove(); this.place(p.el, p.sq); });
      this.el.appendChild(wrap);
    }
  }

  function div(cls) { const d = document.createElement('div'); d.className = cls; return d; }
  function parseFen(fen) {
    const m = new Map();
    fen.split(' ')[0].split('/').forEach((row, r) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) f += +ch;
        else { m.set(FILES[f] + (8 - r), { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? 'w' : 'b' }); f++; }
      }
    });
    return m;
  }

  window.Board = Board;
})();
