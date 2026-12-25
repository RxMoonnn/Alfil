# Alfil 1.8.0 · Créditos y fuentes

Alfil se distribuye bajo [GPL v3](LICENSE). Los componentes de terceros conservan sus términos. El código modificado incluye el clasificador, la interfaz y los modos de entrenamiento.

## Motor

Se incluyen los archivos binarios originales stockfish-19-lite-single.js y stockfish-19-lite-single.wasm de [stockfish 19.0.1](https://registry.npmjs.org/stockfish/-/stockfish-19.0.1.tgz), renombrados stockfish.js y stockfish.wasm. Se comprobó el SHA-512 del paquete contra npm. Stockfish.js © Chess.com, LLC, basado en Stockfish de T. Romstad, M. Costalba, J. Kiiski, G. Linscott y colaboradores. Red de Chris Bao. GPL v3.

[Código fuente correspondiente y compilación](https://github.com/nmrugg/stockfish.js/tree/0d5dd7944f88c817c07a26bc4fb1905d5f9c46d6) · [Archivo fuente](https://github.com/nmrugg/stockfish.js/archive/0d5dd7944f88c817c07a26bc4fb1905d5f9c46d6.zip) · [Red neuronal](https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d)

Usa Emscripten 6.0.9 y Node según el README de v19.0.1. Ejecuta ./build.js --all y toma la variante lite-single. Los hashes SHA-256 de los archivos que se distribuyen son

- JS ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a
- WASM ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de

## Ajedrez

- [WintrChess](https://github.com/WintrCat/wintrchess/blob/master/LICENSE), GPL v3. Clasificador adaptado al cálculo de precisión y detección de sacrificios de Alfil.
- [chess.js](https://github.com/jhlywa/chess.js), Jeff Hlywa. El código contiene el aviso BSD completo. Se reproduce en licenses/chess-js.txt.
- [Piezas de Lichess](https://github.com/lichess-org/lila/blob/master/COPYING.md). Cburnett de Colin M. L. Burnett y Merida de Armando Hernandez Marroquin, GPL v2 o posterior. Los 24 SVG se codifican en base64 sin modificar en ui/css/pieces.css.
- [Aperturas](https://github.com/lichess-org/chess-openings) y [base de problemas de Lichess](https://database.lichess.org/#puzzles), CC0. Los 916 ejercicios puntuados conservan sus identificadores lc-. Los 63 ejercicios de maestros contienen posiciones y líneas de partidas históricas. El proyecto heredado no incluye un manifiesto de extracción para certificar la procedencia individual de cada registro.

## Windows

[RUST-NOTICES.txt](RUST-NOTICES.txt) agrupa avisos de los paquetes de la compilación de Windows. Los avisos complementarios están en licenses. Las versiones se fijan en src-tauri/Cargo.lock. El cargador x64 de webview2-com-sys 0.39.1 coincide con el de [Microsoft.Web.WebView2 1.0.3800.47](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47). Se distribuyen los términos de Microsoft y los de webview2-rs por separado. El código de selectors se obtiene de [Servo](https://github.com/servo/stylo/tree/572ecba2d1600e7c3d490586692a209faf703baa/selectors).

Para publicar la versión de Windows, conserva los avisos y ofrece el ZIP del código fuente junto al binario. Mantén disponibles las fuentes correspondientes y los enlaces a las dependencias.
