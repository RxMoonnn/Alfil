<div align="center">

<img src="src-tauri/icons/128x128.png" width="96" alt="">

# Alfil

**Revisa tus partidas de ajedrez en español y entrena con tus propios fallos.**

Gratis, sin crear cuenta y con Stockfish en tu propio PC.

### [Descargar para Windows](https://github.com/RxMoonnn/Alfil/releases/latest)

</div>

![Alfil explica por qué Db8+ es una jugada brillante](docs/img/jugada.png)

## Qué puedes hacer

- **Entender cada jugada.** Alfil marca brillantes, errores y omisiones, explica el motivo y te deja reproducir la línea sobre el tablero.
- **Traer tus partidas.** Escribe tu usuario de Chess.com o Lichess, o pega un PGN.
- **Practicar tus errores.** Las posiciones donde fallaste se convierten en ejercicios y vuelven para que las repases.
- **Entrenar.** Táctica por nivel, aperturas, finales, visión de tablero, exámenes de Elo y un problema diario.
- **Jugar contra Stockfish**, también desde cualquier momento de una partida tuya.
- **Ver tu progreso.** Precisión por ritmo, aperturas con más derrotas y errores que se repiten.

| Resumen de la partida | Entrenamiento |
|---|---|
| ![Precisión de los dos jugadores y gráfica de la ventaja](docs/img/resumen.png) | ![Modos de entrenamiento de Alfil](docs/img/entrenar.png) |

## Instalar

1. Abre la [última versión](https://github.com/RxMoonnn/Alfil/releases/latest) y descarga el archivo que termina en **-Windows.zip**.
2. Extrae la carpeta donde quieras.
3. Abre **Alfil.exe**. No hay instalador.

Necesitas Windows de 64 bits y [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/), que ya viene con Windows 11.

**¿Windows avisa de un editor desconocido?** Alfil no lleva firma digital, que es de pago. El código está aquí y GitHub compila cada versión a partir de él. Descárgala solo desde esta página.

## Tu primera revisión

1. Entra en **Partidas** y escribe tu usuario, o elige **Partida de la Ópera** en Inicio para probar sin cuenta.
2. Abre una partida y espera a que termine el análisis.
3. Pulsa **Revisión rápida** para ir a los momentos que decidieron la partida.
4. Después, en **Entrenar → Tus errores**, repite las posiciones donde fallaste.

## Preguntas frecuentes

**¿Las etiquetas coinciden con las de Chess.com?**
No siempre. Alfil usa su propio clasificador y otro motor, así que habrá diferencias en etiquetas y precisión. Puedes ver [cómo clasifica y qué miden sus pruebas](docs/CLASIFICACION.md).

**¿Cambia una partida que ya revisé?**
No. Conserva sus etiquetas y su precisión hasta que pulses **Volver a analizar**.

**¿Se envían mis datos a algún sitio?**
El análisis se hace en tu PC, y tu historial y tu progreso se guardan ahí. Alfil se conecta a Chess.com y Lichess para buscar partidas y perfiles, y a GitHub para buscar versiones nuevas. No tiene servidor propio.

**¿Cómo se actualiza?**
En **Ajustes → Versión y datos**. Alfil descarga la versión nueva, comprueba que no esté alterada y se reinicia. Tus datos se conservan.

**¿Puedo llevar mis datos a otro PC?**
Sí. En **Ajustes → Versión y datos**, usa **Guardar copia** y, en el otro equipo, **Restaurar copia**.

## Más información

- [Guía de uso](docs/GUIA.md)
- [Cómo clasifica las jugadas](docs/CLASIFICACION.md)
- [Compilar, probar y publicar](docs/DESARROLLO.md)
- [Avisar de un fallo o proponer una mejora](https://github.com/RxMoonnn/Alfil/issues)

## Licencia y créditos

Alfil es software libre con licencia [GPL v3](LICENSE). Usa [Stockfish](https://stockfishchess.org), parte del clasificador de [WintrChess](https://github.com/WintrCat/wintrchess), y piezas, aperturas y problemas de [Lichess](https://lichess.org). Todos los detalles están en [créditos y fuentes](THIRD_PARTY.md).

Proyecto independiente, sin afiliación con Chess.com, Lichess ni Stockfish.
