# Guía de Alfil

Detalles de cada sección. Para empezar, basta con el [README](../README.md).

## Entender una jugada

En la revisión, abre una brillante, genial, complicada u omisión y pasa el cursor sobre las jugadas o casillas subrayadas. Las explicaciones usan las variantes guardadas de Stockfish. Si hay un sacrificio, la aplicación ofrece las respuestas legales disponibles. Al pedir una rama que falta, el motor la calcula localmente con una búsqueda limitada a esas respuestas. **Reproducir línea** muestra la continuación sobre el tablero.

Usa **Jugar desde antes de esta jugada** para intentar otro plan frente a Stockfish con el mismo color. La posición conserva el turno, los derechos de enroque y la posibilidad de captura al paso que indique el FEN.

## Partidas ya revisadas

Al terminar una revisión, Alfil guarda sus etiquetas, precisión y puntuación estimada. Una versión nueva o un cambio de ajustes no las modifica: solo cambian con **Volver a analizar**. Las etiquetas importadas y la calibración, si las activas, se siguen aplicando encima. Las partidas de versiones anteriores conservan su precisión, y sus etiquetas quedan fijadas la primera vez que se abren.

## Explicación de las brillantes

La explicación dice primero qué pieza se entrega o qué amenaza se ignora, y qué se consigue. Después cuenta qué pasa si el rival captura cada pieza ofrecida.

## Estudio de partidas

- **Partidas → Biblioteca** guarda una posición por FEN con carpeta, notas y etiquetas. **Mis brillantes** reúne las del historial. Para recuperar todas las de una revisión antigua, vuelve a abrir la partida. Si borras el historial se vacía la galería, pero las posiciones guardadas permanecen.
- **Jugadas → Variantes** conserva las alternativas jugadas manualmente en cada partida. Pulsa un movimiento de una rama para retomarlo. **Comparar** analiza dos candidatas legales. **Amenazas** simula que el rival tiene el turno, excepto si el rey está en jaque. La hipótesis no implica que la línea sea forzada.
- **Jugadas → Más** permite guardar y exportar la posición como PNG o la última jugada como GIF. Ambos formatos se generan localmente e incluyen los nombres de los jugadores.
- **Resumen → Adivinar jugada / Bajo presión** permite elegir color y punto de inicio. El reloj utiliza los registros del PGN. Sin marcas de tiempo disponibles, utiliza el modo de adivinación.
- **Ajustes → Comprobar las jugadas clave** realiza una segunda pasada sobre un máximo de cinco momentos de la partida, tres niveles por encima de la profundidad inicial, antes de mostrar el resultado. Desactívala si prefieres una revisión más rápida.
- **Resumen → Calibrar** permite registrar manualmente las precisiones de referencia y clasificaciones de jugadas. La calibración es experimental, local y opcional. Requiere al menos tres partidas distintas de la que se revisa. Compara el error medio con y sin ajuste antes de activarla. La corrección máxima de precisión es de seis puntos. Las etiquetas normales solo cambian una categoría si coinciden al menos el 80 % de cinco o más ejemplos comparables. No hay sincronización de revisiones privadas.

## Partidas de hoy

Busca una vez tu usuario en Partidas. Al abrir Alfil se cargan las partidas estándar del día local y se analizan en segundo plano las pendientes. Si no hay partidas de hoy se muestran hasta cinco recientes. Chess.com ofrece fotos públicas cuando están disponibles. Las iniciales sirven de respaldo. Puedes desactivar el análisis diario en Ajustes.

En la primera apertura de 1.3 se activa el análisis diario también para perfiles anteriores. Las preferencias posteriores se conservan. Las plataformas pueden tardar en actualizar los archivos públicos.

## Partidas recién terminadas

Si la API pública de Chess.com aún no incluye una partida recién terminada, Alfil la toma de la lista pública del archivo de la web. Es una fuente no documentada: si deja de responder o limita las consultas, Alfil sigue solo con la API. La búsqueda se repite durante unos cinco minutos y también al volver a la ventana.

## Progreso personal

El informe usa las partidas analizadas de la cuenta seleccionada y sus fechas de juego. Compara la precisión por ritmo en periodos consecutivos de 7 y 30 días. El repertorio agrupa las primeras ocho medias jugadas por color y permite ensayar las variantes con más derrotas. El entrenador reúne hasta cinco posiciones de un mismo tipo de error y prioriza los repasos pendientes. Los enlaces a jugadas destacadas se guardan al revisar partidas en esta versión.

## Entrenamiento personalizado

Configura un usuario, analiza sus partidas y entra en Entrenar. El plan agrupa los errores por fase y categoría, prioriza los fallos pendientes y propone hasta cinco posiciones distintas. Los resultados se guardan en el dispositivo. El problema diario permanece fijo hasta la medianoche local.

## Práctica de aperturas y posiciones

En **Entrenar → Aperturas**, busca una familia como Siciliana o selecciona una línea. Elige tu color.

- **Repetir variante** exige la secuencia seleccionada desde el inicio.
- **Practicar apertura** permite todas las continuaciones de la búsqueda o de la familia seleccionada. Stockfish compara las respuestas de libro. Si solo hay una, Alfil la juega directamente.
- **Stockfish elige** comienza con todo el libro disponible. Puedes pedir una pista, deshacer o continuar contra el motor al salir del libro.

En **Entrenar → Posición personalizada**, elige una pieza y pulsa la casilla de destino. Puedes vaciar el tablero, importar o copiar una FEN y seleccionar por separado el turno y tu color. Desde el explorador también puedes editar la posición actual. Las pistas muestran una continuación calculada con tiempo limitado.

## Importar etiquetas de Chess.com

En el resumen, «Etiquetas de Chess.com» permite importar archivos JSON con revisiones ya hechas en Chess.com. Las etiquetas se guardan en el equipo, sustituyen a las de Alfil solo en esas partidas y se señalan como importadas. No son predicciones y no cuentan como acierto del clasificador. La precisión y la puntuación siguen siendo de Alfil.

## Versión, actualizaciones y copia

La versión aparece bajo **Ajustes** en la barra lateral. **Ajustes → Versión y datos** busca versiones nuevas en GitHub, las descarga y reinicia Alfil. Antes de sustituir el programa se comprueba su SHA-256. La búsqueda diaria se puede desactivar. Si no puede consultar GitHub, **Ver versiones en GitHub** abre la página en el navegador.

**Guardar copia** exporta a un archivo el historial, los ajustes y el progreso. **Restaurar copia** sustituye los datos actuales por los del archivo.
