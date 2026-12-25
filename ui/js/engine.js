/* Grupo de motores Stockfish 19 lite (WASM, un hilo por copia) que analiza posiciones en paralelo. */
(function () {
  const { Chess } = window.ChessLib;
  const ENGINE_URL = () => window.ENGINE_URL || 'engine/stockfish.js';

  class Engine {
    constructor() {
      this.worker = new Worker(ENGINE_URL());
      this.listeners = new Set();
      this.worker.onerror = () => this.fail('No se pudo cargar Stockfish. Vuelve a intentar el análisis.');
      this.worker.onmessage = e => { const line = typeof e.data === 'string' ? e.data : ''; this.listeners.forEach(l => l(line)); };
      this.busy = false;
    }
    fail(message) {
      this.failure = new Error(message);
      this.busy = false;
      for (const listener of this.listeners) listener(null);
      this.listeners.clear();
      this.worker.terminate();
    }
    send(cmd) { this.worker.postMessage(cmd); }
    waitFor(pred) {
      if (this.failure) return Promise.reject(this.failure);
      return new Promise((resolve,reject)=>{
        const timer = setTimeout(()=>this.fail('Stockfish no responde.'),30000);
        const l = line => {
          if (line !== null && !pred(line)) return;
          clearTimeout(timer);
          this.listeners.delete(l);
          if (this.failure) reject(this.failure); else resolve(line);
        };
        this.listeners.add(l);
      });
    }
    async init(multipv) {
      this.send('uci');
      await this.waitFor(l => l === 'uciok');
      this.send('setoption name Hash value 32');
      this.send('setoption name MultiPV value ' + multipv);
      this.send('isready');
      await this.waitFor(l => l === 'readyok');
    }
    /** Analiza una posición. Devuelve líneas ordenadas por MultiPV con eval desde el punto de vista de las blancas. */
    analyse(fen, { depth = 16, movetime = 0, maxTime = 0, searchmoves, onInfo } = {}) {
      const white = fen.split(' ')[1] === 'w';
      const lines = [];
      let maxDepth = 0;
      if (this.failure) return Promise.reject(this.failure);
      return new Promise((resolve,reject) => {
        const l = line => {
          if (line === null) return reject(this.failure);
          if (line.startsWith('info') && line.includes(' pv ') && !line.includes('bound')) {
            const d = +(/ depth (\d+)/.exec(line) || [])[1];
            const mpv = +(/ multipv (\d+)/.exec(line) || [0, 1])[1];
            const sc = / score (cp|mate) (-?\d+)/.exec(line);
            const pv = line.split(' pv ')[1].trim().split(' ');
            if (!sc) return;
            let value = +sc[2];
            if (!white) value = -value;
            lines[mpv - 1] = { eval: { type: sc[1] === 'cp' ? 'cp' : 'mate', value }, pv, depth: d };
            if (d > maxDepth) maxDepth = d;
            if (onInfo && mpv === 1) onInfo(lines[0]);
          } else if (line.startsWith('bestmove')) {
            this.listeners.delete(l);
            this.busy = false;
            resolve(lines.filter(Boolean));
          }
        };
        this.listeners.add(l);
        this.busy = true;
        this.send('position fen ' + fen);
        const limit = movetime ? 'movetime ' + movetime : 'depth ' + depth + (maxTime ? ' movetime ' + maxTime : '');
        this.send('go ' + limit + (searchmoves?.length ? ' searchmoves ' + searchmoves.join(' ') : ''));
      });
    }
    stop() { this.send('stop'); }
    async setOption(name, value) { this.send(`setoption name ${name} value ${value}`); this.send('isready'); await this.waitFor(l => l === 'readyok'); }
    async halt() { if (this.busy) { this.stop(); await this.waitFor(l => l.startsWith('bestmove')); } }
    terminate() { this.worker.terminate(); }
  }

  // Posiciones terminales (mate, ahogado, tablas) no necesitan motor
  function terminalEval(fen) {
    const g = new Chess(fen);
    if (g.isCheckmate()) return { type: 'mate', value: 0, mated: g.turn() };
    if (g.isDraw() || g.isStalemate()) return { type: 'cp', value: 0 };
    return null;
  }

  function sanLine(fen, pv, max = 12) {
    const g = new Chess(fen), out = [];
    for (const u of pv.slice(0, max)) {
      try { out.push(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
    }
    return out;
  }

  // Con ventaja decisiva, la profundidad normal suele quedarse a las puertas del mate.
  // Un mate en 3 o menos ya está confirmado y no necesita otra búsqueda.
  const nearMate = e => !!e && (e.type === 'mate' ? Math.abs(e.value) > 3 : Math.abs(e.value) >= 600);
  const MATE_SEARCH = { depth: 30, maxTime: 1500 };

  class EnginePool {
    constructor() { this.engines = []; this.size = Math.max(1, Math.min(6, Math.floor((navigator.hardwareConcurrency || 2) / 2))); this.queue = []; this.active = null; }
    async ready(owner) {
      const count = owner === 'review' ? this.size : Math.min(2,this.size);
      this.engines = this.engines.filter(e=>!e.failure);
      if(this.engines.length>=count)return;
      const es = Array.from({length:count-this.engines.length},()=>new Engine());
      try { await Promise.all(es.map(e=>e.init(3))); }
      catch(err){ es.forEach(e=>e.fail(err.message)); throw err; }
      this.engines.push(...es);
    }
    analyseAll(fens, { depth, onProgress, owner = 'review' }) {
      return new Promise((resolve, reject) => {
        const job = { owner, depth, onProgress, fens, resolve, reject,
          results: new Array(fens.length), pending: fens.map((_, i) => i), done: 0 };
        if (owner === 'review') {
          this.cancel('review');
          this.queue.unshift(job);
          if (this.active && !this.active.cancelled) this.interrupt();
        } else this.queue.push(job);
        this.drain();
      });
    }
    interrupt() {
      this.active.paused = true;
      this.engines.forEach(e => { if (e.busy) e.stop(); });
    }
    cancel(owner = 'review') {
      this.queue = this.queue.filter(job => {
        if (job.owner !== owner) return true;
        job.reject(new Error('cancelado'));
        return false;
      });
      if (this.active?.owner === owner) {
        this.active.cancelled = true;
        this.interrupt();
      }
    }
    async drain() {
      if (this.active || !this.queue.length) return;
      const job = this.active = this.queue.shift();
      job.paused = false;
      try {
        await this.ready(job.owner);
        const work = async eng => {
          while (!job.paused && job.pending.length) {
            const i = job.pending.shift(), fen = job.fens[i];
            const term = terminalEval(fen);
            let plain = null;
            let lines = term ? [] : await eng.analyse(fen, { depth: job.depth });
            if (!job.paused && nearMate(lines[0]?.eval)) {
              const deep = await eng.analyse(fen, MATE_SEARCH);
              if (deep[0]?.eval.type === 'mate') {
                if (lines[0].eval.type !== 'mate') plain = { eval: lines[0].eval, lines };
                lines = deep;
              }
            }
            // Descartar resultados parciales de stop y esperar todos los bestmove.
            if (job.paused) { job.pending.push(i); return; }
            lines.forEach(l => { l.san = sanLine(fen, l.pv, 10); });
            const res = { mates: 1, fen, eval: term || lines[0]?.eval || {type:'cp', value:0}, lines };
            if (plain) res.plain = plain;
            job.results[i] = res;
            job.done++;
            job.onProgress?.(job.done, job.fens.length, i, res);
          }
        };
        // En segundo plano (partidas de hoy, lotes) solo 2 motores: la PC sigue fluida.
        const engs = job.owner === 'review' ? this.engines : this.engines.slice(0, 2);
        const workers = await Promise.allSettled(engs.map(work));
        const error = workers.find(r => r.status === 'rejected');
        if (error) throw error.reason;
        if (job.cancelled) throw new Error('cancelado');
        if (job.paused) this.queue.push(job);
        else job.resolve(job.results);
      } catch (err) { job.reject(err); }
      finally { this.active = null; this.drain(); }
    }
    /** Análisis en vivo de una sola posición (para explorar variantes). */
    /** Análisis de una sola posición en un motor aparte (cola FIFO). interrupt corta la búsqueda en curso. */
    live(fen, depth, onInfo, interrupt = false) {
      if (!this.liveEng || this.liveEng.failure) { this.liveEng = new Engine(); this.liveReady = this.liveEng.init(2); }
      if (interrupt && this.liveEng.busy) this.liveEng.stop();
      const run = async () => {
        await this.liveReady;
        const term = terminalEval(fen);
        if (term) return { fen, eval: term, lines: [] };
        const lines = await this.liveEng.analyse(fen, { depth, onInfo });
        lines.forEach(l => { l.san = sanLine(fen, l.pv, 10); });
        return { fen, eval: lines[0] ? lines[0].eval : { type: 'cp', value: 0 }, lines };
      };
      const p = (this.liveQ || Promise.resolve()).then(run, run);
      this.liveQ = p.catch(() => {});
      return p;
    }
  }

  window.nearMate = nearMate;
  window.EnginePool = EnginePool;
  window.Engine = Engine;
  window.terminalEval = terminalEval;
  window.sanLine = sanLine;
})();
