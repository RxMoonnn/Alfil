// Señal táctica independiente. Nunca sustituye la nota del motor.
(function () {
  const { Chess } = window.ChessLib;
  const names = {n:'caballo', b:'alfil', r:'torre', q:'dama'};
  function detect(before, after, move) {
    const {color,from,to} = move;
    const g = new Chess(after);
    if (g.isCheck() || move.captured) return;
    const prev = new Chess(before);
    const targets = [];
    let discovered;
    for (const piece of g.board().flat()) {
      if (!piece || piece.color === color || !names[piece.type]) continue;
      const sq = piece.square;
      const attacks = g.attackers(sq,color);
      if (attacks.includes(to) && !prev.attackers(sq,color).includes(from)) targets.push(sq);
      const source = attacks.find(s => s !== to && !prev.attackers(sq,color).includes(s));
      if (source) discovered = {source,sq};
    }
    const exposed = g.isAttacked(to,g.turn());
    if (discovered && exposed) {
      const piece = g.get(discovered.source).type;
      const actor = ({q:'la dama',b:'el alfil',r:'la torre'})[piece] || 'la pieza';
      const target = names[g.get(discovered.sq).type];
      return 'Al mover de ' + from + ' a ' + to + ', abres la línea de ' + discovered.source + ' a ' + discovered.sq + '. Ahora ' + actor + ' ataca ' + (['dama','torre'].includes(target)?'la ':'el ') + target + ', pero la pieza de ' + to + ' queda expuesta.';
    }
    if (!targets.length) return;
    // Pasar el turno solo para comprobar la amenaza si el rival la ignora.
    const fen = after.split(' ');
    fen[1] = color; fen[3] = '-';
    const threat = new Chess(fen.join(' '));
    const mate = threat.moves({square:to,verbose:true}).find(m => m.san.endsWith('#') && targets.some(t=>t!==m.to));
    const targetName=s=>(['q','r'].includes(g.get(s).type)?'la ':'el ')+names[g.get(s).type]+' en '+s;
    if (mate) {
      const scores={q:9,r:5,b:3,n:3};
      const priority=s=>(g.isAttacked(s,g.turn())?0:10)+scores[g.get(s).type];
      const sq=targets.filter(t=>t!==mate.to).sort((a,b)=>priority(b)-priority(a))[0];
      return 'Amenazas mate en '+mate.to+' y atacas '+targetName(sq)+'.';
    }
    if (exposed && targets.length >= 2 && targets.some(t=>['q','r'].includes(g.get(t).type)))
      return 'Tu pieza queda atacada en ' + to + ', pero crea un ataque doble sobre ' + targets.map(targetName).join(' y ') + '.';
  }
  function apply({moves,fens,plies}) {
    plies.forEach((p,i)=>{
      if (!['best','excellent','good','inaccuracy','mistake','blunder','miss','great','brilliant'].includes(p.cls)) return;
      const reason = detect(fens[i],fens[i+1],moves[i]);
      if (reason) {
        p.tactic=reason;
        if(['best','excellent','good'].includes(p.cls))p.complicated=reason;
      }
    });
  }
  window.Complicado = {apply,detect};
})();
