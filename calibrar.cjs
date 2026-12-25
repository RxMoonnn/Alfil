const fs=require('fs');
global.window=global;
require('./ui/js/chess.js');
require('./ui/js/classify.js');
const md=fs.readFileSync(process.argv[2],'utf8');
const targets=[...md.matchAll(/\| (\d+,\d+) \/ (\d+,\d+) \|/g)].flatMap(m=>m.slice(1).map(v=>+v.replace(',','.')));
const games=md.split(/^## \d+\. /m).slice(1).map(section=>{
 const evals=[{type:'cp',value:25}],plies=[];
 for(const line of section.split('\n')){
 const row=line.split('|').map(x=>x.trim());
 if(!/^\d+$/.test(row[1])||row.length!==9)continue;
 for(const i of [4,7]){
 if(!row[i]||row[i]==='—')continue;
 const cp=Number(row[i]);
 // Omitir la pérdida cuando falta el signo de mate.
 evals.push(Number.isFinite(cp)?{type:'cp',value:Math.round(100*cp)}:evals.at(-1));
 plies.push({cls:({Libro:'book',Forzada:'forced',Mejor:'best',Genial:'great',Brillante:'brilliant'})[row[i-1].split(' ')[0]]});
 }}
 return {evals,plies};
});
const estimates=games.flatMap(g=>['w','b'].map(c=>Classifier.gameAccuracy(g.evals,c,'w','chesscom',g.plies)));
if(targets.length!==12||games.length!==6||games.some(g=>!g.plies.length))throw Error('Formato');
console.log(games.map(g=>g.plies.length),estimates.map(x=>x.toFixed(1)),targets);
console.log('MAE',estimates.reduce((a,v,i)=>a+Math.abs(v-targets[i]),0)/12);
