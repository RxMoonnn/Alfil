from pathlib import Path
import subprocess,hashlib,tomllib,collections
root=Path.home()/'.cargo/registry/src'
active=set(subprocess.check_output(['cargo','tree','--locked','--offline','--prefix','none','--format','{p}'],cwd='src-tauri',text=True).replace(' (*)','').splitlines())
groups=collections.defaultdict(list)
missing=[]
for dep in sorted(active):
 name,version,*_=dep.split()
 if name=='revisor': continue
 base=next(root.glob('*/'+name+'-'+version[1:]))
 lic=tomllib.loads((base/'Cargo.toml').read_text('utf8'))['package'].get('license','')
 files=[f for f in base.iterdir() if f.is_file() and f.name.lower().startswith(('license','notice','copying','copyright'))]
 if not files:missing.append((name,lic))
 for f in files:
  groups[f.read_text('utf8',errors='replace').strip()].append(dep)
Path('RUST-NOTICES.txt').write_text('\n\n'.join(', '.join(names)+'\n\n'+body for body,names in groups.items()),'utf8')
print(len(active),len(groups),missing)
