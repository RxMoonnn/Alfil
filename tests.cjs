const assert=require('node:assert/strict');
global.window=global;
require('./ui/js/chess.js');
require('./ui/js/complicado.js');
for (const [fen,san,pattern] of [
 ['2kr3r/ppp2p1p/2b1p3/4Pq2/8/PQP5/4BPPP/R4RK1 b - - 0 20','Qe4',/mate en g2.*e2/],
 ['r2q1rk1/pp1n1pp1/2pbp2p/8/3P2n1/3B1N2/PPP1QPPP/R1B1R1K1 w - - 0 13','Ng5',/e2.*g4/],
 ['3r2k1/p4ppp/1pn2q2/8/5N2/1QP4P/P4PP1/4R1K1 w - - 0 1','Qd5',/d8|c6/],
 [ChessLib.DEFAULT_POSITION,'e4',null]
]){
 const g=new ChessLib.Chess(fen),m=g.move(san),p={cls:'good',loss:.03};
 Complicado.apply({moves:[m],fens:[fen,g.fen()],plies:[p]});
 console.log(san,p.complicated);
 assert.equal(p.cls,'good');assert.equal(p.loss,.03);
 if(pattern)assert.match(p.complicated,pattern);else assert.ok(!p.complicated);
}
require('./ui/js/data.js');
const seen = new Set();
for (const exercise of [...DATA.rated,...DATA.puzzles]) {
  assert(!seen.has(exercise.id),exercise.id);
  seen.add(exercise.id);
  const g = new ChessLib.Chess(exercise.fen);
  assert.equal(g.turn(),exercise.color,exercise.id);
  assert(exercise.line.length);
  for (const san of exercise.line) g.move(san);
}
console.log(seen.size,'ejercicios legales');
for (const lesson of DATA.endgames) new ChessLib.Chess(lesson.fen);
require('./ui/js/engine.js');
global.Worker=class {postMessage(){} terminate(){}};
(async()=>{
  const e=new Engine();
  const init=e.init(2);
  e.worker.onerror();
  await assert.rejects(init,/Stockfish/);
  const active=new Engine();
  const search=active.analyse(ChessLib.DEFAULT_POSITION);
  active.worker.onerror();
  await assert.rejects(search,/Stockfish/);
  console.log('Errores de motor controlados');
})().catch(err=>{console.error(err);process.exitCode=1});
