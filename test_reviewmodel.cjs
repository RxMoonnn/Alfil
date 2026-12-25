const assert = require('node:assert/strict');
global.window = global;
require('./ui/js/chess.js');
require('./ui/js/classify.js');
require('./ui/js/reviewmodel.js');
const chess = new ChessLib.Chess();
const fens = [chess.fen()];
const moves = ['e4','e5','Qh5','Nc6','Bc4','Nf6','Qxf7#'].map(san=>{
 const move=chess.move(san);fens.push(chess.fen());return move;
});
const results=fens.map((fen,i)=>{
 const score=i===7?{type:'mate',value:0,mated:'b'}:{type:'cp',value:i===6?850:30};
 const pv=moves.slice(i).map(m=>m.lan);
 return {fen,eval:score,lines:pv.length?[{eval:score,pv}]:[]};
});
const game={fens,moves,results,headers:{}};
const evaluate=profile=>Classifier.classifyGame(game,profile,()=>1200,()=>null);
const model=window.ReviewModel;
window.ReviewModel=null;
const original=evaluate('chesscom'), sigma=evaluate('sigma'), wintr=evaluate('wintr');
window.ReviewModel=model;
const updated=evaluate('chesscom');
assert.deepEqual(updated.acc,original.acc);
assert.deepEqual(updated.ratingAcc,original.ratingAcc);
assert.deepEqual(sigma,evaluate('sigma'));
assert.deepEqual(wintr,evaluate('wintr'));
const protectedMoves=['book','forced','great','miss','blunder','brilliant','good'].map(cls=>({cls,complicated:cls==='good'}));
const expected=structuredClone(protectedMoves);
model.apply(game,protectedMoves);
assert.deepEqual(protectedMoves,expected);
console.log('Modelo local, perfiles y categorías protegidas OK');

// A low Elo in a PGN must not override protected grades.
const low={...game,headers:{WhiteElo:'650',BlackElo:'700'}};
const keep=structuredClone(expected);
model.apply(low,keep);
assert.deepEqual(keep,expected);
const third=structuredClone(low);
third.results[0].lines=[
 {eval:{type:'cp',value:30},pv:['d2d4']},
 {eval:{type:'cp',value:20},pv:['c2c4']},
 {eval:{type:'cp',value:-28},pv:['e2e4']}
];
const ordinary=()=>moves.map(()=>({cls:'excellent'}));
const grades=ordinary();
model.apply(third,grades);
assert.equal(grades[0].cls,'good');
third.results[0].lines[2].eval.value=15;
const closer=ordinary();
model.apply(third,closer);
assert.equal(closer[0].cls,'excellent');
