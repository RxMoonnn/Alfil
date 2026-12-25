"""Una partida revisada no cambia sola: ni al rato, ni al reabrirla, ni con otros ajustes, reglas o sin análisis guardado."""
from pathlib import Path
from playwright.sync_api import sync_playwright
SNAP="""()=>{const g=RV.lastGame(),h=RV.getHist()[0];return JSON.stringify({cls:g.plies.map(p=>[p.cls,p.complicated||null]),acc:g.acc,hist:[h.accW,h.accB],
 nums:document.querySelector('#paneSummary').innerText.replace(/\\s+/g,' ')})}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge');p=b.new_page();p.set_default_timeout(40000);errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.route('https://**',lambda r:r.abort())
 E=p.evaluate
 def load():
  p.goto(Path('Alfil.html').resolve().as_uri());E("Object.assign(RV.S,{depth:8,autoToday:false,live:false,volume:0,speed:0})")
 def snap():
  p.wait_for_timeout(1500);return E(SNAP)
 load();E("RV.start(SAMPLE_PGN)");p.wait_for_selector('#startReview')
 assert E("RV.lastGame().results[0].verifiedPass")==11
 first=snap();p.wait_for_timeout(4000);assert E(SNAP)==first,'cambia con el tiempo'
 def reopen(why):
  E("RV.start(SAMPLE_PGN)");p.wait_for_function("RV.lastGame().analysed");got=snap();assert got==first,(why,first,got)
 reopen('reabrir')
 load();reopen('reiniciar')
 E("Object.assign(RV.S,{depth:12,eloMode:'manual',elo:2600})");reopen('ajustes')
 E("window.oldC=Classifier.classifyGame;Classifier.classifyGame=(...a)=>{const r=oldC(...a);r.plies.forEach(x=>x.cls='blunder');r.acc={w:1,b:1};return r};0");reopen('reglas nuevas')
 E("void(Classifier.classifyGame=oldC);Object.assign(RV.S,{depth:8,eloMode:'game'})")
 E("RV.store.del('c.'+RV.getHist()[0].key)");reopen('sin análisis guardado')
 # partida de una versión anterior: conserva su precisión
 E("""()=>{const h=RV.getHist();h[0].accW=77.7;h[0].accB=66.6;RV.store.set('hist',h);Object.keys(localStorage).filter(k=>k.startsWith('alfil.r.')).forEach(k=>localStorage.removeItem(k))}""")
 load();E("RV.start(SAMPLE_PGN)");p.wait_for_function("RV.lastGame().analysed");assert E("RV.lastGame().acc")=={'w':77.7,'b':66.6} and E("RV.getHist()[0].accW")==77.7
 # volver a analizar sí la sustituye; cancelar a medias no pierde la anterior
 E("RV.S.depth=18;void RV.start(SAMPLE_PGN,{reanalyse:true})");p.wait_for_timeout(500);p.click('#cancelBtn');E("RV.S.depth=8")
 E("RV.start(SAMPLE_PGN)");p.wait_for_function("RV.lastGame().analysed");assert E("RV.lastGame().acc.w")==77.7
 E("RV.start(SAMPLE_PGN,{reanalyse:true})");p.wait_for_function("RV.lastGame().analysed");assert E("RV.lastGame().acc.w")!=77.7
 print('bytes cerrado',E("Object.entries(localStorage).filter(([k])=>k.startsWith('alfil.r.')).map(([k,v])=>v.length)"))
 E("document.getElementById('clearHist').click();document.getElementById('clearHist').click()");assert E("Object.keys(localStorage).filter(k=>/^alfil\\.[cr]\\./.test(k)).length")==0
 assert not errors,errors
 b.close()
print('stable ok')
