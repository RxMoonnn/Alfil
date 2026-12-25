// Actualización desde las versiones publicadas (Releases) del repositorio de Alfil.
// La descarga solo sustituye al programa si su SHA-256 coincide con el que publica GitHub.
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::Manager;

const LATEST: &str = "https://api.github.com/repos/RxMoonnn/Alfil/releases/latest";
const PAGE: &str = "https://github.com/RxMoonnn/Alfil/releases";
const DOWNLOADS: &str = "https://github.com/RxMoonnn/Alfil/releases/download/";
const ASSET: &str = "Alfil.exe";
const MAX_BYTES: u64 = 80 * 1024 * 1024;

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    size: u64,
    browser_download_url: String,
    #[serde(default)]
    digest: Option<String>,
}

#[derive(Serialize)]
pub struct UpdateInfo {
    current: String,
    latest: String,
    newer: bool,
    installable: bool,
    size: u64,
    notes: String,
}

fn parse(v: &str) -> Option<(u32, u32, u32)> {
    let mut n = v.trim().trim_start_matches('v').split('.').map(|x| x.parse().ok());
    let r = (n.next()??, n.next()??, n.next()??);
    n.next().is_none().then_some(r)
}

fn is_newer(latest: &str, current: &str) -> bool {
    matches!((parse(latest), parse(current)), (Some(a), Some(b)) if a > b)
}

// El programa publicado, solo si trae una huella SHA-256 completa y viene de este repositorio.
fn package(r: &Release) -> Option<(&Asset, String)> {
    let a = r.assets.iter().find(|a| a.name == ASSET)?;
    let hash = a.digest.as_deref()?.strip_prefix("sha256:")?.to_ascii_lowercase();
    let valid = hash.len() == 64
        && hash.bytes().all(|b| b.is_ascii_hexdigit())
        && a.browser_download_url.starts_with(DOWNLOADS)
        && a.size <= MAX_BYTES;
    valid.then_some((a, hash))
}

fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

fn agent(seconds: u64) -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(seconds))
        .user_agent(concat!("Alfil/", env!("CARGO_PKG_VERSION")))
        .build()
}

fn latest() -> Result<Release, String> {
    match agent(20).get(LATEST).set("Accept", "application/vnd.github+json").call() {
        Ok(r) => {
            let text = r.into_string().map_err(|e| e.to_string())?;
            serde_json::from_str(&text).map_err(|_| "GitHub dio una respuesta no válida".into())
        }
        // GitHub responde 404 tanto si el repositorio es privado como si no hay versiones.
        Err(ureq::Error::Status(404, _)) => Err("privado".into()),
        Err(ureq::Error::Status(403 | 429, _)) => Err("GitHub limitó las consultas. Prueba más tarde".into()),
        Err(ureq::Error::Status(code, _)) => Err(format!("GitHub respondió con el error {code}")),
        Err(_) => Err("No se pudo conectar con GitHub".into()),
    }
}

fn beside(exe: &Path, suffix: &str) -> PathBuf {
    let mut name = exe.file_name().unwrap_or_default().to_os_string();
    name.push(suffix);
    exe.with_file_name(name)
}

// Windows permite renombrar un programa abierto, pero no sobrescribirlo.
fn swap(exe: &Path, bytes: &[u8]) -> Result<(), String> {
    let (new, old) = (beside(exe, ".nuevo"), beside(exe, ".anterior"));
    let fail = |e: std::io::Error| format!("No se pudo escribir en la carpeta de Alfil: {e}");
    fs::write(&new, bytes).map_err(fail)?;
    let _ = fs::remove_file(&old);
    if let Err(e) = fs::rename(exe, &old) {
        let _ = fs::remove_file(&new);
        return Err(fail(e));
    }
    if let Err(e) = fs::rename(&new, exe) {
        let _ = fs::rename(&old, exe);
        let _ = fs::remove_file(&new);
        return Err(fail(e));
    }
    Ok(())
}

fn install() -> Result<PathBuf, String> {
    let release = latest()?;
    if !is_newer(&release.tag_name, env!("CARGO_PKG_VERSION")) {
        return Err("Ya tienes la última versión".into());
    }
    let (asset, hash) = package(&release).ok_or("Esta versión no se puede instalar desde Alfil. Descárgala desde GitHub")?;
    let response = agent(300)
        .get(&asset.browser_download_url)
        .call()
        .map_err(|_| "No se pudo descargar la actualización")?;
    let mut bytes = Vec::new();
    response
        .into_reader()
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "La descarga se interrumpió")?;
    if sha256(&bytes) != hash {
        return Err("La descarga no coincide con la publicada. No se ha cambiado nada".into());
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    swap(&exe, &bytes)?;
    Ok(exe)
}

#[tauri::command]
pub async fn check_update() -> Result<UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let r = latest()?;
        let current = env!("CARGO_PKG_VERSION");
        let found = package(&r);
        Ok(UpdateInfo {
            current: current.into(),
            newer: is_newer(&r.tag_name, current),
            installable: cfg!(windows) && found.is_some(),
            size: found.map_or(0, |(a, _)| a.size),
            latest: r.tag_name.trim_start_matches('v').into(),
            notes: r.body.clone().unwrap_or_default(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn install_update(app: tauri::AppHandle) -> Result<(), String> {
    let exe = tauri::async_runtime::spawn_blocking(install)
        .await
        .map_err(|e| e.to_string())??;
    Command::new(exe)
        .spawn()
        .map_err(|_| "Actualización instalada. Cierra Alfil y vuelve a abrirlo")?;
    // cerrar la ventana, en vez de terminar el proceso, guarda su posición
    match app.get_webview_window("main") {
        Some(w) => w.close().map_err(|e| e.to_string()),
        None => {
            app.exit(0);
            Ok(())
        }
    }
}

#[tauri::command]
pub fn open_releases() -> Result<(), String> {
    #[cfg(windows)]
    let mut cmd = {
        let mut c = Command::new("rundll32");
        c.args(["url.dll,FileProtocolHandler", PAGE]);
        c
    };
    #[cfg(not(windows))]
    let mut cmd = {
        let mut c = Command::new("xdg-open");
        c.arg(PAGE);
        c
    };
    cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
}

// Borra el programa anterior. Puede seguir abierto unos segundos tras actualizar.
pub fn clean_previous() {
    let Ok(exe) = std::env::current_exe() else { return };
    let old = beside(&exe, ".anterior");
    if !old.exists() {
        return;
    }
    std::thread::spawn(move || {
        for _ in 0..10 {
            if fs::remove_file(&old).is_ok() {
                return;
            }
            std::thread::sleep(Duration::from_secs(1));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(url: &str, digest: Option<&str>) -> Release {
        Release {
            tag_name: "v9.0.0".into(),
            body: None,
            assets: vec![Asset { name: ASSET.into(), size: 10, browser_download_url: url.into(), digest: digest.map(Into::into) }],
        }
    }

    #[test]
    fn compara_versiones() {
        assert!(is_newer("v1.10.0", "1.9.9"));
        assert!(!is_newer("v1.8.0", "1.8.0"));
        assert!(!is_newer("v1.7.4", "1.8.0"));
        assert!(!is_newer("v2.0.0-beta", "1.8.0"));
        assert!(!is_newer("2.0", "1.8.0"));
    }

    #[test]
    fn exige_huella_y_origen() {
        let good = format!("sha256:{}", "a".repeat(64));
        let url = format!("{DOWNLOADS}v9.0.0/Alfil.exe");
        assert!(package(&release(&url, Some(&good))).is_some());
        assert!(package(&release(&url, None)).is_none());
        assert!(package(&release(&url, Some("sha256:abc"))).is_none());
        assert!(package(&release("https://example.com/Alfil.exe", Some(&good))).is_none());
    }

    #[test]
    fn calcula_la_huella() {
        assert_eq!(sha256(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    #[test]
    fn sustituye_el_programa() {
        let dir = std::env::temp_dir().join(format!("alfil-prueba-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("Alfil.exe");
        fs::write(&exe, b"viejo").unwrap();
        swap(&exe, b"nuevo").unwrap();
        assert_eq!(fs::read(&exe).unwrap(), b"nuevo");
        assert_eq!(fs::read(beside(&exe, ".anterior")).unwrap(), b"viejo");
        assert!(!beside(&exe, ".nuevo").exists());
        fs::remove_dir_all(&dir).unwrap();
    }
}
