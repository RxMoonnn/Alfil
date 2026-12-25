// Alfil: envoltorio de escritorio en Rust (Tauri 2).
// La interfaz y Stockfish (WASM) corren en el WebView; Rust descarga las partidas
// de Chess.com y Lichess sin restricciones CORS.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod update;

use std::time::Duration;

use tauri::{Manager, PhysicalPosition, PhysicalSize, WindowEvent};

const ALLOWED_HOSTS: [&str; 4] = [
    "https://api.chess.com/",
    "https://lichess.org/",
    // lista pública de partidas recientes y jugadas de una partida terminada
    "https://www.chess.com/callback/games/extended-archive?",
    "https://www.chess.com/callback/live/game/",
];

#[tauri::command]
async fn fetch_text(url: String, accept: Option<String>) -> Result<String, String> {
    if !ALLOWED_HOSTS.iter().any(|h| url.starts_with(h)) {
        return Err("Dirección no permitida".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let agent = ureq::AgentBuilder::new()
            .timeout(Duration::from_secs(25))
            .user_agent("Alfil/1.0 (visor de partidas personal)")
            .build();
        let mut req = agent.get(&url);
        if let Some(a) = accept {
            req = req.set("Accept", &a);
        }
        match req.call() {
            Ok(resp) => resp.into_string().map_err(|e| e.to_string()),
            Err(ureq::Error::Status(404, _)) => Err("Usuario no encontrado".into()),
            Err(ureq::Error::Status(code, _)) => Err(format!("Error {code}")),
            Err(e) => Err(format!("Sin conexión: {e}")),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// La ventana recuerda su posición, tamaño y si estaba maximizada (archivo ventana.txt
// en %APPDATA%\com.rxmoon.alfil). Formato: "x y ancho alto maximizada".
fn state_file(app: &tauri::AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("ventana.txt"))
}

fn read_state(app: &tauri::AppHandle) -> Option<Vec<i64>> {
    let s = std::fs::read_to_string(state_file(app)?).ok()?;
    let v: Vec<i64> = s.split_whitespace().filter_map(|x| x.parse().ok()).collect();
    (v.len() == 5 && v[2] >= 400 && v[3] >= 400).then_some(v)
}

fn restore_window(w: &tauri::WebviewWindow) {
    if let Some(v) = read_state(w.app_handle()) {
        // solo si la esquina superior cae dentro de alguna pantalla conectada
        let visible = w
            .available_monitors()
            .map(|ms| {
                ms.iter().any(|m| {
                    let (p, s) = (m.position(), m.size());
                    v[0] + 120 > p.x as i64
                        && v[0] < p.x as i64 + s.width as i64 - 120
                        && v[1] >= p.y as i64 - 8
                        && v[1] < p.y as i64 + s.height as i64 - 60
                })
            })
            .unwrap_or(false);
        if visible {
            let _ = w.set_size(PhysicalSize::new(v[2] as u32, v[3] as u32));
            let _ = w.set_position(PhysicalPosition::new(v[0] as i32, v[1] as i32));
        }
        if v[4] == 1 {
            let _ = w.maximize();
        }
    }
    let _ = w.show();
    let _ = w.set_focus();
}

fn save_window(w: &tauri::Window) {
    let app = w.app_handle();
    let Some(file) = state_file(app) else { return };
    if w.is_minimized().unwrap_or(false) {
        return;
    }
    let max = w.is_maximized().unwrap_or(false);
    let geom = if max {
        // maximizada: conserva el tamaño normal que ya estaba guardado
        read_state(app).map(|v| [v[0], v[1], v[2], v[3]])
    } else {
        match (w.outer_position(), w.inner_size()) {
            (Ok(p), Ok(s)) => Some([p.x as i64, p.y as i64, s.width as i64, s.height as i64]),
            _ => None,
        }
    };
    let [x, y, ww, hh] = geom.unwrap_or([-1, -1, 1280, 820]);
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let _ = std::fs::write(file, format!("{x} {y} {ww} {hh} {}", max as u8));
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            fetch_text,
            update::check_update,
            update::install_update,
            update::open_releases
        ])
        .setup(|app| {
            update::clean_previous();
            if let Some(w) = app.get_webview_window("main") {
                restore_window(&w);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                save_window(window);
            }
        })
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Alfil");
}
