from pathlib import Path
from playwright.sync_api import sync_playwright
from datetime import datetime,timedelta
import json
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(8000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 now=datetime.now()
 url='https://api.chess.com/pub/player/tester/games/'+now.strftime('%Y/%m')
 games=[]
 for i in range(8):
  day=now if i else now-timedelta(days=1)
  pgn=f'[White "tester"]\n[Black "other{i}"]\n[Date "{day:%Y.%m.%d}"]\n[Link "https://www.chess.com/game/live/{i}"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
  games.append(dict(pgn=pgn,end_time=int(day.timestamp()),white=dict(username='tester'),black=dict(username='other'+str(i),result='win')))
 p.route("https://images.example/**",lambda r:r.fulfill(path="ui/icon-192.png",content_type="image/png"))
 p.add_init_script("""window.__TAURI__={core:{invoke:async(cmd,{url})=>JSON.stringify(url.endsWith('/archives')?{archives:[%s]}:url.includes('/games/')?{games:%s}:{avatar:'https://images.example/avatar.png'})}};"""%(json.dumps(url),json.dumps(games+[games[-1]])))
 p.add_init_script("""localStorage.setItem('alfil.settings',JSON.stringify({user:'tester',live:false,depth:8,autoToday:false}))""")
 # Desde file:// Chromium pierde a veces localStorage al recargar. La app usa un origen http, igual que aquí.
 p.route('http://alfil.localhost/',lambda r:r.fulfill(path='Alfil.html',content_type='text/html; charset=utf-8'))
 p.goto('http://alfil.localhost/')
 E=p.evaluate
 try:
  p.wait_for_function('RV.getHist().length===7')
  assert not p.locator('#homeBody .last-game').count()
  p.click('#hReview')
  p.wait_for_function("document.querySelectorAll('#gameList .gav.has-av').length>=7")
  assert E('RV.pool.engines.length')<=2
  p.select_option('#reviewFilter','yes')
  assert p.locator('#gameList .game').count()==7
  p.click('#historyTab')
  assert p.locator('#histList .game').count()==7
  times=E('RV.getHist().map(h=>h.at)')
  print('games',len(times),'rows',p.locator('#histList .game').count(),E("document.querySelectorAll('#gameList .gav.has-av').length"))
  p.reload()
  p.wait_for_timeout(1800)
  assert times==E('RV.getHist().map(h=>h.at)')
  assert not errors,errors
 except:
  print(errors,E('RV.getHist().length'),p.inner_text('body')[:450])
  raise
 b.close()
