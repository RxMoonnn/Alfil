# Desarrollo de Alfil

Cómo ejecutar, probar, compilar y publicar el proyecto.

## Ejecutar

Con Python 3, ejecuta `python build_single.py Alfil.html` en la raíz y abre Alfil.html en Edge o Chrome. Para desarrollo web, ejecuta `python -m http.server 8080 --bind 127.0.0.1 --directory ui` y abre http://127.0.0.1:8080.

Elige Club, Atlas o Cobre en Inicio. Ajustes permite cambiar la profundidad de 12 a 18 o 20. La revisión rápida selecciona momentos destacados. Las flechas del teclado recorren la partida. Los porcentajes son estimaciones y pueden variar entre análisis.

## Estructura

- ui contiene la interfaz, las reglas, el clasificador y el motor WASM.
- src-tauri contiene el proyecto de escritorio, compilado en Windows x64.
- build_single.py empaqueta la versión portátil.

Proyecto independiente sin afiliación con las plataformas mencionadas. Consulta [las atribuciones y fuentes](../THIRD_PARTY.md).

## Compilar para Windows

Con Rust estable, herramientas de compilación MSVC y WebView2, entra en src-tauri y ejecuta `cargo build --release --locked`. El binario se genera en target/release/revisor.exe. Se puede distribuir con el nombre Alfil.exe una vez revisadas las licencias.

## Prueba local

Con Edge y Playwright para Python instalados, genera el HTML y ejecuta `python smoke.py`. La prueba recorre los diseños, analiza el ejemplo, abre la revisión rápida y captura la vista móvil.

## Pruebas de revisión y entrenamiento

- `node tests.cjs` comprueba tres motivos tácticos y una posición de control. Complicado es una marca adicional. Sus recuentos se solapan con las notas habituales. Una amenaza puede existir aunque la jugada sea un error.
- `python test_premove.py` comprueba la cola de una jugada en problemas con respuesta automática. Se cancela con Esc y se valida después de la respuesta. La partida de prueba utiliza un perfil temporal de Edge.
- `node calibrar.cjs "ruta/al/informe.txt"` lee un informe Markdown con tablas por partida, evaluaciones en peones y precisiones de ambos jugadores. No se incluye el informe personal. El cálculo parte de +0,25 y conserva la última evaluación cuando falta el signo del mate. Es una aproximación sobre datos de referencia, no una prueba independiente del motor.

## Pruebas de interfaz

Ejecuta `python test_modes.py` para comprobar la navegación y una sesión con historial ficticio. Las pruebas de interfaz requieren Python, Playwright y Edge. El análisis es una estimación independiente y puede cambiar con la profundidad y el motor.

[GPL v3](../LICENSE) · [Créditos y comprobaciones de distribución](../THIRD_PARTY.md)

## Cambios de la versión 1.2.0

- Piezas Cburnett y Merida. Si tenías otro conjunto, se mostrará Cburnett.
- Stockfish.js 19.0.1 local con aviso si falla la carga.
- Menor penalización de oscilaciones pequeñas en las mejores jugadas.
- Correcciones de animación de aperturas, repertorio, finales y cambio de tablero durante una partida.

Para ejecutar la prueba de sesiones completas, instala Playwright con `python -m pip install playwright` y ejecuta `python test_complete.py` después de construir Alfil.html. La prueba utiliza un perfil temporal, datos locales y tiempos acelerados. El examen y el bot terminan por rendición en esta prueba. El final usa una posición de mate controlada.

## Publicar una versión

1. Cambia el número en src-tauri/Cargo.toml, src-tauri/Cargo.lock, src-tauri/tauri.conf.json y ui/js/update.js. `python test_update.py` comprueba que coinciden, salvo Cargo.lock.
2. Escribe los cambios en NOVEDADES.md y haz el commit en main.
3. En GitHub, abre **Releases → Draft a new release**, crea una etiqueta con el mismo número, por ejemplo v1.8.0, pega las novedades y publica. También sirve subir la etiqueta con git. GitHub ejecuta las pruebas, compila y añade a esa versión Alfil.exe, el ZIP de Windows y el de fuentes. Tarda unos 15 minutos.
