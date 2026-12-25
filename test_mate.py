"""Mates cercanos, recapturas geniales y sacrificios por mate."""
from pathlib import Path
from playwright.sync_api import sync_playwright
PGN = ('[White "A"]\n[Black "B"]\n[WhiteElo "800"]\n[BlackElo "800"]\n[Result "1-0"]\n\n'
 '1. e4 c5 2. Nf3 e6 3. Bc4 a6 4. Nc3 b5 5. Be2 h6 6. d4 Nf6 7. d5 Be7 8. h3 Bb7 9. e5 Nxd5 10. Nxd5 Bxd5 '
 '11. O-O Nc6 12. c3 c4 13. Nd4 Qc7 14. Bh5 Nxd4 15. cxd4 Bxg2 16. Kxg2 Qc6+ 17. Kg1 d5 18. Qf3 O-O 19. Kh1 b4 '
 '20. Rg1 c3 21. Bxh6 cxb2 22. Qg3 g6 23. Bxg6 bxa1=Q 24. Bh7+ Kxh7 25. Qg7# 1-0')
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge'); p = b.new_page(); errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('https://**', lambda r: r.abort()); p.goto(Path('Alfil.html').resolve().as_uri())
    p.evaluate("Object.assign(RV.S,{depth:12,doubleCheck:false,autoToday:false,live:false,volume:0})")
    p.evaluate("p=>RV.start(p)", PGN); p.wait_for_selector('#startReview', timeout=60000)
    e = p.evaluate("RV.lastGame().results[43].eval"); c = p.evaluate("RV.lastGame().plies.map(x=>x.cls)")
    assert e['type'] == 'mate' and 0 < e['value'] <= 6, e
    assert c[42] == c[44] == 'brilliant' and c[30] == c[48] == 'great', (c[42], c[44], c[30], c[48])
    # Las brillantes explican la idea y cada pieza entregada, con palabras.
    texts = []
    for i in (43, 45):
        p.evaluate("([p,i])=>RV.openAt(p,i)", [PGN, i]); p.wait_for_selector('#runIdea', timeout=15000)
        p.wait_for_timeout(1500); texts.append(p.inner_text('#coach'))
    assert 'Ignoras la amenaza contra tu torre de a1' in texts[0] and 'corona dama' in texts[0] and 'dar mate' in texts[0], texts[0]
    assert 'caballo' not in texts[0], texts[0]
    assert 'Entregas el alfil en g6' in texts[1] and 'captura el alfil en g6' in texts[1] and 'mate en 2' in texts[1], texts[1]
    p.click('#avoidIdea'); p.wait_for_timeout(1500)
    assert p.locator('.more-detail').count() == 0 and 'rechaza el sacrificio' in p.inner_text('.idea-box')
    # Una copia guardada por versiones anteriores se abre como estaba, y solo cambia al volver a analizar.
    old = p.evaluate("""async p=>{const k='c.'+RV.lastGame().key,r=RV.store.get(k);
      r.forEach(x=>delete x.mates);r[43].eval={type:'cp',value:1030};RV.store.set(k,r);await RV.start(p);const a=RV.lastGame().results[43].eval;await RV.start(p,{reanalyse:true});return [a,RV.lastGame().results[43].eval]}""", PGN)
    assert old[0] == {'type': 'cp', 'value': 1030} and old[1]['type'] == 'mate', old
    assert not errors, errors
    b.close()
print('Mates, geniales, brillantes y copia antigua OK')
