const assert=require('node:assert/strict');
global.window=global;
require('./ui/js/chess.js');
require('./ui/js/classify.js');
require('./ui/js/complicado.js');
require('./ui/js/tactics.js');
const {Chess}=ChessLib;
const g=new Chess('r1bqk2r/pppp3p/2n3p1/4p3/2B1n3/2P2N2/PPP3PP/R1BQK2R w KQkq - 0 10');
const m=g.move('Qd5');
const text=Complicado.detect(m.before,m.after,m);
console.log(text);
assert.match(text,/mate en f7.*caballo en e4/);
const pos=new Chess('6k1/8/5n2/8/8/8/8/K2Q4 w - - 0 1');
const moves=['Qg1+','Ng4','Qxg4+'].map(s=>pos.move(s));
console.log(Tactics.plan(moves));
assert.match(Tactics.plan(moves),/dama a g1.*caballo en g4.*capturarlo con la dama/);
const fixtures=[
 ChessLib.DEFAULT_POSITION,
 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1',
 '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
 '4k3/8/8/8/3Pp3/8/8/4K3 b - d3 0 1',
 '1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1',
 '4k3/8/8/8/8/8/p7/1R2K3 b - - 0 1',
 '4k3/8/8/8/8/2N3N1/8/4K3 w - - 0 1',
 '7k/8/5KQ1/8/8/8/8/8 w - - 0 1'
];
let total=0;
for(const fen of fixtures)for(const move of new Chess(fen).moves({verbose:true})){
 for(const voice of ['inf','third']){
 const phrase=Tactics.action(move,voice);
 assert(!/undefined|null/.test(phrase));
 if(move.flags.includes('e'))assert.match(phrase,/al paso/);
 if(move.promotion)assert.match(phrase,/corona/);
 if(move.san.endsWith('#'))assert.match(phrase,/mate/);
 if(move.san==='Ne4'||move.san==='Nce4'||move.san==='Nge4')assert(phrase.includes(move.from));
 total++;
 }
}
console.log(total,'frases revisadas');
require('./ui/js/data.js');
let lines=0;
for(const puzzle of [...DATA.rated,...DATA.puzzles]){
 const game=new Chess(puzzle.fen);
 const moves=puzzle.line.map(s=>game.move(s));
 for(let i=0;i<moves.length;i++){
   const variation=moves.slice(i,i+3);
   const plan=Tactics.plan(variation);
   const answer=Tactics.narration({moves:variation},'bestDefense',null);
   assert(!/undefined|null|NaN|  |\.\./.test(plan+answer),puzzle.id+' '+plan+' '+answer);
   lines++;
 }
}
console.log(lines,'variantes sin errores de plantilla');
