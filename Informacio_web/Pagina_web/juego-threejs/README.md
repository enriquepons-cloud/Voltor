# Voltor: juego básico con Three.js

Prototipo en primera persona inspirado en Doom. Está hecho con JavaScript y Three.js, con paredes lisas, colores grises y una interfaz sencilla.

La barra inferior tiene paneles de estilo clásico con munición, reserva, vida, escudo, bajas y tiempo de partida (minutos:segundos). El tiempo se detiene al pausar o terminar y vuelve a cero al reiniciar. El retrato central es un dibujo fijo hecho con rectángulos SVG.

## Ejecutarlo en Mac

Necesitas Node.js 20 o superior y Chrome de escritorio.

Desde esta carpeta:

```bash
npm ci
npm start
```

Abre http://127.0.0.1:5173 y pulsa **Jugar**. Deja la Terminal abierta. Para detener el servidor pulsa Ctrl+C.

Si el puerto está ocupado, usa `PORT=5174 npm start` y abre http://127.0.0.1:5174. No abras el HTML con doble clic: el juego necesita un servidor HTTP.

Para ver también la página principal no hace falta nada más: el mismo servidor la sirve en http://127.0.0.1:5173/Pagina_web/ (y los modelos desde `/assets/`). El enlace «Abrir el juego» lleva al prototipo.

## Controles

| Acción | Control |
| --- | --- |
| Moverse | WASD o flechas |
| Mirar | Ratón |
| Disparar | Clic izquierdo |
| Recargar | R |
| Correr | Shift |
| Pausar | Escape |
| Reiniciar | Botón Reiniciar en la pausa |
| Volver a jugar al terminar | Botón o Enter |

## Reglas

- Elimina a los seis enemigos. Cada uno necesita dos impactos.
- Empiezas con 100 de vida, 0 de escudo y un máximo de 15 balas: 5 en el cargador y 10 de reserva. Pulsa R para pasar balas de la reserva al cargador, sin crear munición adicional.
- Hay dos tipos de enemigos:
  - **Perseguidores** (rojos, 2): te siguen por el mapa, rodean muros y muebles y hacen 12 de daño al acercarse.
  - **Tiradores** (azules, 4): se quedan quietos en el sector norte y te disparan cuando te ven, hasta 16 metros y sin muros ni muebles de por medio. Apuntan 0,6 s al verte, disparan cada 1,5 s y quitan 8 de vida (o de escudo). Aciertan menos cuanto más lejos estás: de 6 m, el 71 % de los disparos; a 15 m, el 35 %. Sus disparos se ven como estelas rojas. Ocúltate tras una pared o un mueble para que dejen de dispararte.
  - Ninguno se amontona con otro, y no puedes atravesarlos mientras estén vivos.
- Las paredes impiden pasar y bloquean los disparos.
- Los botiquines blancos con cruz verde curan 25 de vida, hasta un máximo de 100. Las cajas amarillas de munición rellenan el cargador (5) y la reserva (10), incluso durante una recarga. Los escudos azules suman 10 puntos, hasta un máximo de 50.
- Cada disparo muestra brevemente una estela amarilla y un punto de impacto. Se detiene en la primera pared, suelo, techo o enemigo. El daño es instantáneo; la estela es un efecto visual.
- Todos los objetos se recogen automáticamente al pasar por encima, sin pulsar una tecla. Desaparecen al recogerlos y vuelven al reiniciar; si el recurso ya está al máximo, se conservan en el suelo.
- El escudo absorbe el daño antes que la vida. Por ejemplo, con 10 de escudo, un ataque de 12 gasta el escudo y resta solo 2 de vida.
- Al perder vida o escudo la pantalla destella en rojo. Al disparar, la pistola retrocede un poco.
- Pierdes al quedarte sin vida o sin munición cuando ya no quedan cajas.
- Escape libera el ratón y pausa la partida. Cambiar de pestaña también la pausa.

## Archivos

- `index.html`: menú, controles e indicadores de la partida.
- `styles.css`: estilos sencillos en blanco, negro y gris.
- `src/main.js`: teclado, ratón, pausa y bucle de juego.
- `src/audio.js`: sonidos con las clases de audio de Three.js (disparo, recarga, pasos y suministros).
- `src/scene.js`: cámara, paredes, muebles, enemigos, suministros y efectos de disparo con Three.js.
- `src/core.js`: mapa, muebles, colisiones, enemigos, vida y munición.
- `server.mjs`: servidor local del juego, de los modelos GLB y de la página principal del repositorio.
- `tests/`: pruebas de funcionamiento.

El cuerpo del jugador usa cajas 3D. Se muestran dos manos con dedos, pulgares y mangas, hechas también con cajas y dibujadas en una escena aparte para evitar que las paredes las tapen. La pistola del equipo se muestra junto a las manos: se ha exportado `Armes/pistola.blend1` a `Pistola/Pistola.glb`, conservando el archivo original. Las estelas de los disparos salen del cañón; el daño y la puntería siguen la mira central.

El botón Jugar se activa cuando todos los modelos han cargado (o han fallado); si tardan más de 8 segundos se puede jugar igualmente. En pantallas Retina el dibujo se limita a 2 píxeles por punto para mantener los 60 fotogramas, y los saltos enormes de ratón que a veces envía Chrome en Mac al capturarlo se ignoran.

Los enemigos y suministros cargan los modelos `.glb` creados en Blender por el equipo: `Malvats/malvat.glb`, `Farmaciola/Farmaciola.glb`, `Escut/Escut.glb` y `CaixaBales/CaixaBala.glb`. Los enemigos giran para mirar al jugador. Si un modelo no carga, aparece su figura provisional; si falla la pistola, se mantienen las manos y se puede seguir disparando. El servidor local sirve los modelos desde `Informacio_web/assets/Modelos 3D/`; no hace falta copiarlos a otra carpeta. El archivo de la llave no se usa porque el juego aún no tiene mecánica de llaves.

El GLB del enemigo no incluye color, así que se tiñe de rojo apagado para que destaque sobre las paredes grises. Las formas originales de los GLB se conservan. Los materiales se adaptan a los colores de los suministros y a las luces del juego para que el escudo no quede negro. Cada archivo se carga una vez y se comparte entre sus copias; las cajas de las paredes comparten una sola geometría. La caja de impacto del enemigo se ajusta al tamaño del modelo, incluidos sus brazos y pies.

Los disparos usan un Raycaster para detectar el primer obstáculo o enemigo; un cilindro fino y una esfera dibujan la estela y el impacto durante 0,14 segundos. Estos efectos se congelan en pausa y se limpian al reiniciar. El mapa se representa con un array de cadenas: `#` pared, `P` jugador, `E` enemigo, `A` munición, `H` botiquín y `S` escudo. La búsqueda de caminos permite que los enemigos rodeen las paredes.

No hay radar, texturas de paredes, luces de colores ni animaciones decorativas. Los modelos `.glb` locales se cargan durante la partida; instalar dependencias necesita Internet. No incluye controles táctiles, multijugador ni guardado.

## Sonidos

Los audios del equipo están en `Informacio_web/assets/Audios/` y se sirven igual que los modelos. Suenan el disparo (`Dispar.mp3`, con dos disparos que se alternan), la recarga (`Recarregar.mp3`), los pasos en bucle mientras caminas y más rápidos al correr (`Pasos.mp3`) y la recogida de munición, botiquín y escudo (`Agafar municio.mp3`, `Curació.mp3`, `Posar armadura.mp3`). Coger una caja de munición durante una recarga corta el sonido de recarga. Todo se silencia al pausar.

El audio usa `AudioListener`, `AudioLoader` y `Audio` de Three.js, sin librerías añadidas. Los MP3 tienen silencios y varios sonidos seguidos, así que `src/audio.js` reproduce solo el trozo útil de cada uno (`offset` y `duration`, en segundos) y no hace falta recortarlos. El navegador solo permite sonido tras un clic, por eso el audio se crea al pulsar Jugar. Si un archivo falla, el juego sigue en silencio. `Obrint porta.mp3` aún no se usa porque el juego no tiene puertas.

## Muebles

El escenario incluye los modelos del equipo: armarios (`Armari`), sofás y sillones (`Mobles`), mesas con sillas (`Taula`) y los dos libros (`Llibre`). Su lista está en `PLACEMENTS` de `src/core.js`, aparte del mapa: tipo, casilla y giro en cuartos de vuelta. Los armarios y sofás se pegan a la pared de su casilla.

- Armarios, sofás, sillones y mesas son sólidos: el jugador y los enemigos los rodean, y los enemigos no los atraviesan al perseguirte. Tapan la vista, así que un enemigo detrás de un mueble no ataca.
- Los disparos chocan con una caja del tamaño del mueble, no con sus miles de triángulos. A la altura de los ojos (1,6 m) pasan por encima de los muebles bajos, pero si apuntas hacia abajo detrás de ellos se frenan.
- Los libros son decoración baja: no bloquean ni el paso ni los disparos.
- Si un modelo no carga, se ve una caja del tamaño del mueble y la colisión es la misma.
- Las dos mesas llevan un objeto encima (`display` en `PLACEMENTS`): un libro y la maqueta del piso (`Pis`). Son solo decoración: no bloquean el paso ni los disparos.
- `Sofa.glb` pesa 14,5 MB y tiene más de 200.000 triángulos. Funciona a 60 fotogramas, pero convendría simplificarlo en Blender. `Pis.glb` (el piso) y `Clau.glb` aún no se usan.

## Pruebas

```bash
npm test
PLAYWRIGHT_CHANNEL=chrome npm run test:browser
```

El segundo comando usa el Chrome instalado. Si el puerto 5173 está ocupado por otro servidor (por ejemplo, uno antiguo con el código sin actualizar), usa `TEST_PORT=5192 npm run test:browser`. Si prefieres el Chromium de Playwright:

```bash
npx playwright install chromium
npm run test:browser
```

`npm test` ejecuta las pruebas de lógica (`core.test.js`) y del servidor (`server.test.js`: tipos de archivo (incluido el MP3), redirecciones, bloqueo de rutas fuera de las carpetas y puerto inválido). Las pruebas del navegador comprueban movimiento, colisiones, disparos, recarga, suministros, pausa, victoria, derrota y reinicio. También comprueban los GLB cargados, la pistola y sus disparos, los impactos laterales, la visibilidad al recoger y reiniciar, el acceso desde la página principal (servida por el servidor Node), el límite de píxeles en Retina, el destello de daño, el filtro de saltos del ratón, el botón de carga, los sonidos (que se carguen, que suenen al disparar, recargar y recoger objetos, que los pasos sigan al jugador y que todo se silencie en pausa), los muebles (modelos, colisión, disparos) y el funcionamiento si un modelo o un audio falla. Playwright inicia el servidor durante estas pruebas. Los casos de fin de partida preparan un estado cercano al final para comprobar la transición. Las capturas se guardan en `test-results/`, que está ignorado por Git.
