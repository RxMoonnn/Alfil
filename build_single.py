#!/usr/bin/env python3
"""Genera revisor.html: la app completa en un solo archivo (abre con doble clic, sin servidor)."""
import base64, pathlib, re, sys
ui = pathlib.Path(__file__).parent / 'ui'
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'revisor.html')
html = (ui / 'index.html').read_text(encoding='utf-8')
for css in re.findall(r'<link rel="stylesheet" href="(css/[\w.-]+)">', html):
    if not (ui / css).exists() and out.parent.name=='private': continue
    html = html.replace(f'<link rel="stylesheet" href="{css}">', '<style>' + (ui / css).read_text(encoding='utf-8') + '</style>')
icon = base64.b64encode((ui / 'icon.svg').read_bytes()).decode()
html = html.replace('src="icon.svg"', f'src="data:image/svg+xml;base64,{icon}"')
html = html.replace('href="icon.svg"', f'href="data:image/svg+xml;base64,{icon}"')
html = re.sub(r'\s*<link rel="manifest"[^>]*>', '', html)
wasm = base64.b64encode((ui / 'engine/stockfish.wasm').read_bytes()).decode()
js = base64.b64encode((ui / 'engine/stockfish.js').read_bytes()).decode()
boot = ("<script id=\"sfwasm\" type=\"text/plain\">" + wasm + "</script><script id=\"sfjs\" type=\"text/plain\">" + js + "</script>"
  "<script>(function(){var w=document.getElementById('sfwasm').textContent,j=document.getElementById('sfjs').textContent;"
  "document.getElementById('sfwasm').textContent='';"
  "var pre=\"var __b=atob('\"+w+\"'),__a=new Uint8Array(__b.length);for(var __i=0;__i<__b.length;__i++)__a[__i]=__b.charCodeAt(__i);__b=null;var __f=self.fetch;self.fetch=function(u,o){if(String(u&&u.url||u).indexOf('.wasm')>=0)return Promise.resolve(new Response(__a,{headers:{'Content-Type':'application/wasm'}}));return __f.apply(self,arguments)};\";"
  "var bin=atob(j),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);"
  "window.ENGINE_URL=URL.createObjectURL(new Blob([pre,new TextDecoder().decode(a)],{type:'text/javascript'}))+'#stockfish.wasm';})()</script>")
html = html.replace('<script src="js/chess.js"></script>', boot + '\n<script src="js/chess.js"></script>')
for name in re.findall(r'<script src="js/([\w-]+)\.js"></script>', html):
    if not (ui / f'js/{name}.js').exists() and out.parent.name=='private': continue
    src = (ui / f'js/{name}.js').read_text(encoding='utf-8').replace('</script', '<\\/script')
    html = html.replace(f'<script src="js/{name}.js"></script>', '<script>' + src + '</script>')
html = re.sub(r"<script>\s*if \('serviceWorker'.*?</script>", '', html, flags=re.S)
out.write_text(html, encoding='utf-8')
print(out, round(out.stat().st_size / 1e6, 2), 'MB')
