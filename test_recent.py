"""Una partida que falta en la API pública aparece desde el archivo web, sin duplicarse, y sin él todo sigue igual."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from datetime import datetime,timezone
import json,time
now=int(time.time());u=lambda i:f'{i:08d}-aaaa-11f1-b000-000000000000'
month='https://api.chess.com/pub/player/tester/games/'+datetime.now(timezone.utc).strftime('%Y/%m')
def api(i,ago):
 t=datetime.fromtimestamp(now-ago,timezone.utc)
 pgn=f'[Event "Live Chess"]\n[White "tester"]\n[Black "rival{i}"]\n[Result "0-1"]\n[EndDate "{t:%Y.%m.%d}"]\n[EndTime "{t:%H:%M:%S}"]\n[Link "https://www.chess.com/game/live/{u(i)}"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
 return dict(pgn=pgn,rules='chess',end_time=now-ago,url=f'https://www.chess.com/game/live/{i}',white=dict(username='tester',result='checkmated'),black=dict(username=f'rival{i}',result='win'))
item=lambda i:dict(id=i,uuid=u(i),isLive=True,gameType=dict(code='chess'))
web=dict(game=dict(id=9,uuid=u(9),isFinished=True,type='chess',endTime=now-5,moveList='nv0KoE7F',moveTimestamps='2998,2991,605,42',baseTime1=3000,timeIncrement1=0,
 pgnHeaders=dict(Event='Live Chess',Site='Chess.com',Date='2026.12.23',White='tester',Black='nuevo',Result='0-1',WhiteElo=800,BlackElo=810,TimeControl='300')))
def page(b,mode):
 p=b.new_page();p.errors=[];p.on('pageerror',lambda e:p.errors.append(str(e)))
 p.add_init_script("localStorage.setItem('alfil.settings',JSON.stringify({user:'tester',live:false,autoToday:false,dailyChoice:true}))")
 p.add_init_script("""window.D=%s;window.calls=[];window.__TAURI__={core:{invoke:async(cmd,{url})=>{calls.push(url);
  if(url.endsWith('/archives')){if(D.mode==='sinindice')throw 'Error 500';return JSON.stringify({archives:[D.month]});}
  if(url.includes('extended-archive')){if(D.mode==='limite')throw 'Error 429';return JSON.stringify({data:D.list});}
  if(url.includes('/callback/live/game/'))return JSON.stringify(D.web);
  if(url.includes('/pgn'))return D.games.map(g=>g.pgn).join('\\n\\n');
  if(url.includes('/games/'))return JSON.stringify({games:D.games});
  return '{}';}}};"""%json.dumps(dict(mode=mode,month=month,list=([] if mode=='tarde' else [item(9)])+[item(2),item(1)],web=web,games=[api(1,7200),api(2,3600)])))
 p.goto(Path('Alfil.html').resolve().as_uri());p.evaluate("RV.setView('find',{search:false})")
 p.click('#searchForm button[type=submit]');p.wait_for_function("document.querySelectorAll('#gameList .game').length>=2",timeout=8000);p.wait_for_timeout(200)
 return p
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge');n=lambda p:p.locator('#gameList .game').count()
 for mode in ('normal','sinindice'):
  p=page(b,mode);assert n(p)==3,(mode,n(p));assert 'nuevo' in p.locator('#gameList .game').first.inner_text()
 pgn=p.evaluate("RV.listing.games[0].pgn");print(pgn);assert '2. g4 ' in pgn and '{[%clk 0:04:59.8]}' in pgn and '{[%clk 0:00:04.2]}' in pgn and 'Qh4#' in pgn
 assert p.evaluate("calls.filter(u=>u.includes('/live/game/')).length")==1
 # cuando la API ya la incluye, sigue habiendo una sola
 g=api(9,5);p.evaluate("g=>{D.games.push(g);document.getElementById('searchForm').requestSubmit()}",g);p.wait_for_timeout(700);assert n(p)==3
 assert not p.errors,p.errors
 p=page(b,'limite');assert n(p)==2;p.evaluate("document.getElementById('searchForm').requestSubmit()");p.wait_for_timeout(700)
 assert n(p)==2 and p.evaluate("calls.filter(u=>u.includes('extended')).length")<=2;assert not p.errors
 # termina una partida con la lista abierta: aparece al volver a la ventana
 p=page(b,'tarde');assert n(p)==2;p.wait_for_timeout(8200)
 p.evaluate("i=>{D.list.unshift(i);window.dispatchEvent(new Event('focus'))}",item(9));p.wait_for_timeout(900)
 assert n(p)==3,p.inner_text('#gamesNote');assert 'Nueva partida' in p.inner_text('#gamesNote');assert not p.errors
 b.close()
print('recent ok')
