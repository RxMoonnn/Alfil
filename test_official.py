# Importa las revisiones locales y comprueba que Alfil muestra esas etiquetas, y que al desactivarlas vuelve a las suyas.
import json,glob,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
if not Path('../datos/chesscom-6.json').exists():
 print('Omitida: necesita revisiones personales que no están en el repositorio');sys.exit()
files=sorted(glob.glob('private/calibracion/*.json'))+['../datos/chesscom-6.json']
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge');p=b.new_page();errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.route('https://**',lambda r:r.abort())
 p.goto(Path('Alfil.html').resolve().as_uri());E=p.evaluate
 E("Object.assign(RV.S,{depth:8,doubleCheck:false,autoToday:false,live:false,volume:0})")
 E("RV.start(SAMPLE_PGN)");p.wait_for_selector('#startReview',timeout=60000)
 assert not p.locator('#officialNote').count()
 p.click('#officialGame');p.set_input_files('#offFiles',files)
 p.wait_for_function("document.querySelector('#offMsg').textContent");print(p.inner_text('#offMsg'));p.click('#offClose')
 pgn=json.load(open('../datos/chesscom-6.json',encoding='utf8'))['games'][0]
 E("p=>RV.start(p)",pgn['pgn']);p.wait_for_selector('#officialNote',timeout=60000);print(p.inner_text('#officialNote'))
 M=dict(great_find='great',incorrect='miss',Brilliant='brilliant');want=[M.get(x['cls'],x['cls']) for x in pgn['plies']]
 got=E("RV.lastGame().plies.map(p=>p.official?p.cls:'?')");n=sum(a==w for a,w in zip(got,want) if w in E("Object.keys(Classifier.RANK)"));print('coinciden',n,'de',sum(w in E("Object.keys(Classifier.RANK)") for w in want))
 assert all(a==w for a,w in zip(got,want) if a!='?') and got.count('?')<=1
 acc=E("RV.lastGame().acc");E("RV.openAt(RV.lastGame().pgn,12)");assert 'importada' in p.inner_text('#coach')
 E("RV.setView('summary')");p.locator('#paneSummary').screenshot(path='private/oficial.png')
 p.click('#officialGame');p.locator('#officialDialog').screenshot(path='private/oficial-dialogo.png');p.uncheck('#offEnabled');p.click('#offClose')
 assert not p.locator('#officialNote').count() and E("RV.lastGame().plies.every(p=>!p.official)") and E("RV.lastGame().acc")==acc
 assert E("Official.importData([{name:'x',text:'{'}]).added")==0
 assert not errors,errors
 print('OK');b.close()
