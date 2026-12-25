/* Versión instalada, actualización desde GitHub y copia de seguridad de los datos. */
(function () {
  const VERSION = '1.8.0';
  const PAGE = 'https://github.com/RxMoonnn/Alfil/releases';
  const DAY = 24 * 60 * 60 * 1000;
  const RV = window.RV, { $, S, save, store, toast } = RV;
  const tauri = window.__TAURI__ && window.__TAURI__.core;
  const say = text => { $('updMsg').textContent = text; };
  let busy = false;

  document.querySelectorAll('[data-version]').forEach(el => { el.textContent = 'v' + VERSION; });
  $('railVersion').onclick = () => { $('settings').showModal(); $('settings').querySelector('[data-pref=about]').click(); };

  /* ---------------- actualización ---------------- */
  function show(info) {
    $('railVersion').classList.toggle('new', info.newer);
    $('updInstall').hidden = !(info.newer && info.installable);
    $('updNotes').hidden = !(info.newer && info.notes);
    $('updNotes').textContent = info.notes;
    if (!info.newer) return say('Tienes la última versión.');
    $('updInstall').textContent = 'Actualizar a la ' + info.latest;
    say('Hay una versión nueva: ' + info.latest + (info.installable ? ` (${(info.size / 1e6).toFixed(1).replace('.', ',')} MB). Alfil se reiniciará y conservará tus datos.` : '. Descárgala desde GitHub.'));
  }
  async function check(quiet) {
    if (busy) return;
    if (!tauri) { if (!quiet) say('En el navegador no se actualiza sola. Descarga la última versión desde GitHub.'); return; }
    busy = true; $('updCheck').disabled = true;
    if (!quiet) say('Buscando…');
    try {
      const info = await tauri.invoke('check_update');
      store.set('updateCheck', Date.now());
      show(info);
      if (quiet && info.newer) toast('Hay una versión nueva de Alfil: ' + info.latest);
    } catch (e) {
      const msg = String(e && e.message || e);
      if (!quiet) say(msg === 'privado' ? 'No hay versiones públicas en GitHub. Si el repositorio es privado, ábrelo en el navegador con tu cuenta.' : msg + '.');
    } finally { busy = false; $('updCheck').disabled = false; }
  }
  $('updCheck').onclick = () => check(false);
  $('updInstall').onclick = async () => {
    if (busy) return;
    busy = true; $('updInstall').disabled = $('updCheck').disabled = true; say('Descargando y comprobando…');
    try { await tauri.invoke('install_update'); say('Actualizado. Reiniciando…'); }
    catch (e) { say(String(e && e.message || e) + '.'); }
    finally { busy = false; $('updInstall').disabled = $('updCheck').disabled = false; }
  };
  $('updPage').onclick = () => { if (tauri) tauri.invoke('open_releases').catch(() => say('Abre ' + PAGE)); else window.open(PAGE, '_blank', 'noopener'); };
  $('setUpdates').checked = S.updates !== false;
  $('setUpdates').onchange = e => { S.updates = e.target.checked; save(); };
  if (tauri && S.updates !== false && Date.now() - store.get('updateCheck', 0) > DAY) setTimeout(() => check(true), 5000);

  /* ---------------- copia de seguridad ---------------- */
  const PRE = 'alfil.';
  const keys = () => Object.keys(localStorage).filter(k => k.startsWith(PRE));
  function backup() {
    return { app: 'Alfil', format: 1, version: VERSION, date: new Date().toISOString(), data: Object.fromEntries(keys().map(k => [k, localStorage.getItem(k)])) };
  }
  function restore(text) {
    let b;
    try { b = JSON.parse(text); } catch { throw new Error('El archivo no es una copia de Alfil'); }
    const rows = b && b.app === 'Alfil' && b.format === 1 && b.data && typeof b.data === 'object' ? Object.entries(b.data) : [];
    const valid = ([k, v]) => { if (!k.startsWith(PRE) || typeof v !== 'string') return false; try { JSON.parse(v); return true; } catch { return false; } };
    if (!rows.length || !rows.every(valid)) throw new Error('El archivo no es una copia de Alfil');
    const before = backup().data;
    const put = data => { keys().forEach(k => localStorage.removeItem(k)); Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v)); };
    try { put(b.data); } catch { put(before); throw new Error('La copia no cabe en el almacenamiento. Tus datos siguen como estaban'); }
    return rows.length;
  }
  $('bakSave').onclick = () => RV.download('Alfil-copia-' + new Date().toISOString().slice(0, 10) + '.json', new Blob([JSON.stringify(backup())], { type: 'application/json' }));
  let pending = null;
  $('bakLoad').onclick = () => $('bakFile').click();
  $('bakFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    pending = await f.text();
    $('bakMsg').textContent = 'Se sustituirán los datos actuales por los de «' + f.name + '».';
    $('bakConfirm').hidden = false;
  };
  $('bakConfirm').onclick = () => {
    try { restore(pending); location.reload(); }
    catch (err) { $('bakMsg').textContent = err.message + '.'; }
    pending = null; $('bakConfirm').hidden = true;
  };
  window.Updates = { VERSION, check, backup, restore };
})();
