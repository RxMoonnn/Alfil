# Cómo clasifica Alfil las jugadas

Las etiquetas son una estimación propia hecha con Stockfish. Aquí se explican los ajustes y lo que miden sus pruebas.

## Mates, geniales y brillantes (1.7.2)

Las posiciones con ventaja decisiva se analizan más a fondo, hasta 1,5 segundos cada una, para encontrar mates que la profundidad normal no ve. Las entregas decisivas de material pueden ser brillantes. Recuperar una pieza o dar mate puede ser genial cuando es la única jugada ganadora.

## Modelo de etiquetas (1.6.8)

El perfil Chess.com utiliza un bosque de 48 árboles de profundidad máxima 8 para ajustar las etiquetas de la revisión completa. El modelo recibe características de las evaluaciones y líneas ya calculadas por Stockfish. Funciona sin red y sin dependencias de Python. Respeta las jugadas ya marcadas como brillantes, geniales, complicadas, de libro, forzadas, omisiones y errores graves. La precisión y la puntuación estimada se calculan antes del ajuste.

En una muestra de 32 partidas de un mismo perfil de alto nivel, se separaron 24 partidas de ajuste y 8 de comprobación. Se probaron 43.776 combinaciones de características, hiperparámetros y umbrales con cuatro grupos de validación por partida. En la comprobación a profundidad 12, las etiquetas internas pasaron de 211 a 249 coincidencias sobre 412 movimientos. Al contar las etiquetas que muestra el resumen, pasaron de 208 a 246. Es una muestra pequeña, utilizada también en evaluaciones de versiones anteriores. No mide el rendimiento en otros niveles ni garantiza coincidencia con el servicio externo.

Ejecuta `node test_reviewmodel.cjs` para comprobar el aislamiento entre perfiles y la conservación de las categorías protegidas. Las partidas personales y los archivos de entrenamiento quedan fuera del repositorio.

## Jugadas secundarias (1.6.9)

En revisiones del perfil Chess.com con Elo del jugador de 1 a 1000 en el PGN, se ajusta la clasificación de candidatas secundarias. Si el motor ya comparó la tercera variante, se utiliza la diferencia de expectativa en esa misma búsqueda. Si no figura entre las tres líneas, se toma la diferencia entre posiciones consecutivas. Se conservan las categorías protegidas y los cálculos de precisión. Este paso no solicita búsquedas nuevas.

La muestra personal solo incluye seis partidas de jugadores alrededor de 600–700 Elo. En las 347 etiquetas legibles se pasó de 221 a 234 coincidencias internas al ajustar y evaluar sobre los mismos datos. Repitiendo la selección de umbrales con cinco partidas y evaluando en la sexta, se obtuvieron 225 coincidencias acumuladas. Los resultados no son una garantía de rendimiento para otras partidas o niveles.
