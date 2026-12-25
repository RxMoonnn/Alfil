![Alfil](src-tauri/icons/128x128.png)

# Alfil 1.8.0

Revisa partidas de ajedrez en español con Stockfish local. Importa un PGN o busca una cuenta pública de Chess.com o Lichess. La partida de ejemplo permite probar el análisis sin cuenta.

![Club, Atlas, Cobre y resumen](vista.png)

## Descargar

1. Abre [la última versión](https://github.com/RxMoonnn/Alfil/releases/latest) y descarga el ZIP de Windows. Con el repositorio privado hace falta entrar con una cuenta que tenga acceso.
2. Extrae la carpeta y abre Alfil.exe. No necesita instalación. Usa WebView2, incluido en Windows 11.
3. Si Windows avisa de un editor desconocido, es porque el programa no lleva firma digital.

## Versión, actualizaciones y copia

La versión aparece bajo **Ajustes** en la barra lateral. **Ajustes → Versión y datos** busca versiones nuevas en GitHub, las descarga y reinicia Alfil. Antes de sustituir el programa se comprueba su SHA-256. La búsqueda diaria se puede desactivar. Solo funciona con el repositorio público: con el repositorio privado, el botón **Ver versiones en GitHub** abre la página en el navegador.

**Guardar copia** exporta a un archivo el historial, los ajustes y el progreso. **Restaurar copia** sustituye los datos actuales por los del archivo.

## Estudio de partidas

- **Partidas → Biblioteca** guarda una posición por FEN con carpeta, notas y etiquetas. **Mis brillantes** reúne las del historial. Para recuperar todas las de una revisión antigua, vuelve a abrir la partida. Si borras el historial se vacía la galería, pero las posiciones guardadas permanecen.
- **Jugadas → Variantes** conserva las alternativas jugadas manualmente en cada partida. Pulsa un movimiento de una rama para retomarlo. **Comparar** analiza dos candidatas legales. **Amenazas** simula que el rival tiene el turno, excepto si el rey está en jaque. La hipótesis no implica que la línea sea forzada.
- **Jugadas → Más** permite guardar y exportar la posición como PNG o la última jugada como GIF. Ambos formatos se generan localmente e incluyen los nombres de los jugadores.
- **Resumen → Adivinar jugada / Bajo presión** permite elegir color y punto de inicio. El reloj utiliza los registros del PGN. Sin marcas de tiempo disponibles, utiliza el modo de adivinación.
- **Ajustes → Comprobar las jugadas clave** realiza una segunda pasada sobre un máximo de cinco momentos de la partida, tres niveles por encima de la profundidad inicial, antes de mostrar el resultado. Desactívala si prefieres una revisión más rápida.
- **Resumen → Calibrar** permite registrar manualmente las precisiones de referencia y clasificaciones de jugadas. La calibración es experimental, local y opcional. Requiere al menos tres partidas distintas de la que se revisa. Compara el error medio con y sin ajuste antes de activarla. La corrección máxima de precisión es de seis puntos. Las etiquetas normales solo cambian una categoría si coinciden al menos el 80 % de cinco o más ejemplos comparables. No hay sincronización de revisiones privadas.

Para probar el flujo de estudio, instala Playwright para Python y Pillow, genera Alfil.html y ejecuta `python test_tools.py` con Microsoft Edge instalado.

## Entender una jugada

En la revisión, abre una brillante, genial, complicada u omisión y pasa el cursor sobre las jugadas o casillas subrayadas. Las explicaciones usan las variantes guardadas de Stockfish. Si hay un sacrificio, la aplicación ofrece las respuestas legales disponibles. Al pedir una rama que falta, el motor la calcula localmente con una búsqueda limitada a esas respuestas. **Reproducir línea** muestra la continuación sobre el tablero.

Usa **Jugar desde antes de esta jugada** para intentar otro plan frente a Stockfish con el mismo color. La posición conserva el turno, los derechos de enroque y la posibilidad de captura al paso que indique el FEN.

## Progreso personal

El informe usa las partidas analizadas de la cuenta seleccionada y sus fechas de juego. Compara la precisión por ritmo en periodos consecutivos de 7 y 30 días. El repertorio agrupa las primeras ocho medias jugadas por color y permite ensayar las variantes con más derrotas. El entrenador reúne hasta cinco posiciones de un mismo tipo de error y prioriza los repasos pendientes. Los enlaces a jugadas destacadas se guardan al revisar partidas en esta versión.

## Práctica de aperturas y posiciones

En **Entrenar → Aperturas**, busca una familia como Siciliana o selecciona una línea. Elige tu color.

- **Repetir variante** exige la secuencia seleccionada desde el inicio.
- **Practicar apertura** permite todas las continuaciones de la búsqueda o de la familia seleccionada. Stockfish compara las respuestas de libro. Si solo hay una, Alfil la juega directamente.
- **Stockfish elige** comienza con todo el libro disponible. Puedes pedir una pista, deshacer o continuar contra el motor al salir del libro.

En **Entrenar → Posición personalizada**, elige una pieza y pulsa la casilla de destino. Puedes vaciar el tablero, importar o copiar una FEN y seleccionar por separado el turno y tu color. Desde el explorador también puedes editar la posición actual. Las pistas muestran una continuación calculada con tiempo limitado.

## Partidas de hoy

Busca una vez tu usuario en Partidas. Al abrir Alfil se cargan las partidas estándar del día local y se analizan en segundo plano las pendientes. Si no hay partidas de hoy se muestran hasta cinco recientes. Chess.com ofrece fotos públicas cuando están disponibles. Las iniciales sirven de respaldo. Puedes desactivar el análisis diario en Ajustes.

En la primera apertura de 1.3 se activa el análisis diario también para perfiles anteriores. Las preferencias posteriores se conservan. Las plataformas pueden tardar en actualizar los archivos públicos.

## Ejecutar

Con Python 3, ejecuta `python build_single.py Alfil.html` en la raíz y abre Alfil.html en Edge o Chrome. Para desarrollo web, ejecuta `python -m http.server 8080 --bind 127.0.0.1 --directory ui` y abre http://127.0.0.1:8080.

Elige Club, Atlas o Cobre en Inicio. Ajustes permite cambiar la profundidad de 12 a 18 o 20. La revisión rápida selecciona momentos destacados. Las flechas del teclado recorren la partida. Los porcentajes son estimaciones y pueden variar entre análisis.

## Prueba local

Con Edge y Playwright para Python instalados, genera el HTML y ejecuta `python smoke.py`. La prueba recorre los diseños, analiza el ejemplo, abre la revisión rápida y captura la vista móvil.

## Estructura

- ui contiene la interfaz, las reglas, el clasificador y el motor WASM.
- src-tauri contiene el proyecto de escritorio, compilado en Windows x64.
- build_single.py empaqueta la versión portátil.

Proyecto independiente sin afiliación con las plataformas mencionadas. Consulta [las atribuciones y fuentes](THIRD_PARTY.md).

## Pruebas de revisión y entrenamiento

- `node tests.cjs` comprueba tres motivos tácticos y una posición de control. Complicado es una marca adicional. Sus recuentos se solapan con las notas habituales. Una amenaza puede existir aunque la jugada sea un error.
- `python test_premove.py` comprueba la cola de una jugada en problemas con respuesta automática. Se cancela con Esc y se valida después de la respuesta. La partida de prueba utiliza un perfil temporal de Edge.
- `node calibrar.cjs "ruta/al/informe.txt"` lee un informe Markdown con tablas por partida, evaluaciones en peones y precisiones de ambos jugadores. No se incluye el informe personal. El cálculo parte de +0,25 y conserva la última evaluación cuando falta el signo del mate. Es una aproximación sobre datos de referencia, no una prueba independiente del motor.

## Windows

Con Rust estable, herramientas de compilación MSVC y WebView2, entra en src-tauri y ejecuta `cargo build --release --locked`. El binario se genera en target/release/revisor.exe. Se puede distribuir con el nombre Alfil.exe una vez revisadas las licencias.


## Entrenamiento personalizado

Configura un usuario, analiza sus partidas y entra en Entrenar. El plan agrupa los errores por fase y categoría, prioriza los fallos pendientes y propone hasta cinco posiciones distintas. Los resultados se guardan en el dispositivo. El problema diario permanece fijo hasta la medianoche local.

## Pruebas y licencia

Ejecuta `python test_modes.py` para comprobar la navegación y una sesión con historial ficticio. Las pruebas de interfaz requieren Python, Playwright y Edge. El análisis es una estimación independiente y puede cambiar con la profundidad y el motor.

[GPL v3](LICENSE) · [Créditos y comprobaciones de distribución](THIRD_PARTY.md)

## Cambios de la versión 1.2.0

- Piezas Cburnett y Merida. Si tenías otro conjunto, se mostrará Cburnett.
- Stockfish.js 19.0.1 local con aviso si falla la carga.
- Menor penalización de oscilaciones pequeñas en las mejores jugadas.
- Correcciones de animación de aperturas, repertorio, finales y cambio de tablero durante una partida.

Para ejecutar la prueba de sesiones completas, instala Playwright con `python -m pip install playwright` y ejecuta `python test_complete.py` después de construir Alfil.html. La prueba utiliza un perfil temporal, datos locales y tiempos acelerados. El examen y el bot terminan por rendición en esta prueba. El final usa una posición de mate controlada.

### Clasificación experimental en 1.6.8

El perfil Chess.com utiliza un bosque de 48 árboles de profundidad máxima 8 para ajustar las etiquetas de la revisión completa. El modelo recibe características de las evaluaciones y líneas ya calculadas por Stockfish. Funciona sin red y sin dependencias de Python. Respeta las jugadas ya marcadas como brillantes, geniales, complicadas, de libro, forzadas, omisiones y errores graves. La precisión y la puntuación estimada se calculan antes del ajuste.

En una muestra de 32 partidas de un mismo perfil de alto nivel, se separaron 24 partidas de ajuste y 8 de comprobación. Se probaron 43.776 combinaciones de características, hiperparámetros y umbrales con cuatro grupos de validación por partida. En la comprobación a profundidad 12, las etiquetas internas pasaron de 211 a 249 coincidencias sobre 412 movimientos. Al contar las etiquetas que muestra el resumen, pasaron de 208 a 246. Es una muestra pequeña, utilizada también en evaluaciones de versiones anteriores. No mide el rendimiento en otros niveles ni garantiza coincidencia con el servicio externo.

Ejecuta `node test_reviewmodel.cjs` para comprobar el aislamiento entre perfiles y la conservación de las categorías protegidas. Las partidas personales y los archivos de entrenamiento quedan fuera del repositorio.

### Etiquetas oficiales importadas en 1.7.0

En el resumen, «Etiquetas de Chess.com» permite importar archivos JSON con revisiones ya hechas en Chess.com. Las etiquetas se guardan en el equipo, sustituyen a las de Alfil solo en esas partidas y se señalan como importadas. No son predicciones y no cuentan como acierto del clasificador. La precisión y la puntuación siguen siendo de Alfil.

### Resultados estables en 1.7.5

Al terminar una revisión, Alfil guarda sus etiquetas, precisión y puntuación estimada. Una versión nueva o un cambio de ajustes no las modifica: solo cambian con **Volver a analizar**. Las etiquetas importadas y la calibración, si las activas, se siguen aplicando encima. Las partidas de versiones anteriores conservan su precisión, y sus etiquetas quedan fijadas la primera vez que se abren.

### Búsqueda de partidas en 1.7.4

Si la API pública de Chess.com aún no incluye una partida recién terminada, Alfil la toma de la lista pública del archivo de la web. Es una fuente no documentada: si deja de responder o limita las consultas, Alfil sigue solo con la API. La búsqueda se repite durante unos cinco minutos y también al volver a la ventana.

### Explicación de las brillantes en 1.7.3

La explicación dice primero qué pieza se entrega o qué amenaza se ignora, y qué se consigue. Después cuenta qué pasa si el rival captura cada pieza ofrecida.

### Mates, geniales y brillantes en 1.7.2

Las posiciones con ventaja decisiva se analizan más a fondo, hasta 1,5 segundos cada una, para encontrar mates que la profundidad normal no ve. Las entregas decisivas de material pueden ser brillantes. Recuperar una pieza o dar mate puede ser genial cuando es la única jugada ganadora.

### Ajuste de jugadas secundarias en 1.6.9

En revisiones del perfil Chess.com con Elo del jugador de 1 a 1000 en el PGN, se ajusta la clasificación de candidatas secundarias. Si el motor ya comparó la tercera variante, se utiliza la diferencia de expectativa en esa misma búsqueda. Si no figura entre las tres líneas, se toma la diferencia entre posiciones consecutivas. Se conservan las categorías protegidas y los cálculos de precisión. Este paso no solicita búsquedas nuevas.

La muestra personal solo incluye seis partidas de jugadores alrededor de 600–700 Elo. En las 347 etiquetas legibles se pasó de 221 a 234 coincidencias internas al ajustar y evaluar sobre los mismos datos. Repitiendo la selección de umbrales con cinco partidas y evaluando en la sexta, se obtuvieron 225 coincidencias acumuladas. Los resultados no son una garantía de rendimiento para otras partidas o niveles.

## Publicar una versión

1. Cambia el número en src-tauri/Cargo.toml, src-tauri/Cargo.lock, src-tauri/tauri.conf.json y ui/js/update.js. `python test_update.py` comprueba que coinciden, salvo Cargo.lock.
2. Escribe los cambios en NOVEDADES.md y haz el commit en main.
3. En GitHub, abre **Releases → Draft a new release**, crea una etiqueta con el mismo número, por ejemplo v1.8.0, pega las novedades y publica. También sirve subir la etiqueta con git. GitHub ejecuta las pruebas, compila y añade a esa versión Alfil.exe, el ZIP de Windows y el de fuentes. Tarda unos 15 minutos.
