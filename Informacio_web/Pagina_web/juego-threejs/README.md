# Voltor: juego básico con Three.js

Prototipo en primera persona inspirado en Doom. Está hecho con JavaScript y Three.js, con paredes lisas, colores grises y una interfaz sencilla.

La barra inferior tiene paneles de estilo clásico con munición, reserva, vida, escudo, bajas y tiempo de partida (minutos:segundos). El tiempo se detiene al pausar o terminar y vuelve a cero al reiniciar. El retrato central es un dibujo fijo hecho con rectángulos SVG.

## Ejecutarlo en Mac

Necesitas Node.js 20 o superior y Firefox o Chrome de escritorio. Nosotros lo probamos en Firefox.

Desde esta carpeta:

```bash
npm ci
npm start
```

Abre http://127.0.0.1:5173 y pulsa **Jugar**. Deja la Terminal abierta. Para detener el servidor pulsa Ctrl+C.

Si el puerto está ocupado, usa `PORT=5174 npm start` y abre http://127.0.0.1:5174. No abras el HTML con doble clic: el juego necesita un servidor HTTP.

Para ver también la página principal no hace falta nada más: el mismo servidor la sirve en http://127.0.0.1:5173/Pagina_web/ (y los modelos desde `/assets/`). El enlace «Jugar» lleva al prototipo.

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

- Hay cuatro niveles y las bajas no hacen ganar. Para pasar de nivel hace falta la llave de ese nivel: la del anterior se queda en su puerta. Te llevas la vida, el escudo y las balas que tenías.
- Los objetos (llave, munición, botiquines y escudos) se reparten al azar en cada partida, siempre en sitios libres a los que se puede llegar andando. Nunca caen encima del jugador, de un enemigo, del botón ni de un mueble.
- La historia se cuenta jugando: al entrar en cada nivel y al coger su llave sale una frase en pantalla (el casero sube el alquiler 1.000 € y vas a por él). Las frases están en `story` y `keyStory` de cada nivel, en `LEVELS`. Los perseguidores aguantan tres impactos y los tiradores, dos.
  - Nivel 1, el piso (escenario `Pis` de Eric): busca la llave y sal de casa por la puerta de la entrada.
  - Nivel 2, sector 7: coge la llave, pisa el botón del sur para abrir la puerta del este y sal por ella; sin la llave no te deja pasar.
  - Nivel 3, sector 8: la puerta del sur se abre con la llave de este nivel.
  - Nivel 4, la cueva del casero (escenario `SalaBoss` de Eric): pisa el botón rojo de la entrada para activar a los dos tiradores y al casero. El casero aguanta doce impactos, golpea de cerca y alterna una ráfaga de tres maletines con una embestida. Cuando veas el aviso, apártate de la trayectoria. Al derrotarlo, ganas. Aquí la munición vuelve a salir a los 10 segundos.
- Empiezas con 100 de vida, 0 de escudo y un máximo de 15 balas: 5 en el cargador y 10 de reserva. Pulsa R para pasar balas de la reserva al cargador, sin crear munición adicional.
- Los enemigos son de dos tipos: unos te persiguen y otros se quedan quietos y te tiran maletines. No se amontonan entre sí y no puedes atravesarlos mientras estén vivos.
- El perseguidor avisa antes de pegar: echa el cuerpo atrás 0,3 segundos y, si te apartas a tiempo, falla. Cuando le queda un punto de vida se enciende en rojo y corre un 40 % más, aunque sigue siendo más lento que tú.
- Al recibir un disparo, un enemigo destella en rojo y se queda aturdido 0,18 segundos: pierde el golpe o el lanzamiento que preparaba. El casero no se aturde. Los números están en `SETTINGS`.
- Las paredes impiden pasar y bloquean los disparos.
- Los botiquines blancos con cruz verde curan 25 de vida, hasta un máximo de 100. Las cajas amarillas de munición rellenan el cargador (5) y la reserva (10), incluso durante una recarga. Los escudos azules suman 10 puntos, hasta un máximo de 50.
- Cada disparo muestra brevemente una estela amarilla y un punto de impacto. Se detiene en la primera pared, suelo, techo o enemigo. El daño es instantáneo; la estela es un efecto visual.
- Todos los objetos se recogen automáticamente al pasar por encima, sin pulsar una tecla. Desaparecen al recogerlos y vuelven al reiniciar; si el recurso ya está al máximo, se conservan en el suelo.
- El escudo absorbe el daño antes que la vida. Por ejemplo, con 10 de escudo, un ataque de 12 gasta el escudo y resta solo 2 de vida.
- Al perder vida o escudo la pantalla destella en rojo. Al disparar, la pistola retrocede un poco.
- Pierdes al quedarte sin vida. Sin munición no se pierde: todavía puedes correr hasta la puerta.
- Escape libera el ratón y pausa la partida. Cambiar de pestaña también la pausa.

## Archivos

- `index.html`: menú, controles e indicadores de la partida.
- `styles.css`: estilos sencillos en blanco, negro y gris.
- `src/main.js`: teclado, ratón, pausa y bucle de juego.
- `src/audio.js`: sonidos con las clases de audio de Three.js (disparo, recarga, pasos y suministros).
- `src/scene.js`: cámara, paredes, muebles, enemigos, suministros y efectos de disparo con Three.js.
- `src/core.js`: niveles, muebles, colisiones, enemigos, vida y munición.
- `src/escenaris.js`: paredes de los escenarios de Eric (generado, no se edita a mano).
- `server.mjs`: servidor local del juego, de los modelos GLB y de la página principal del repositorio.
- `tests/`: pruebas de funcionamiento.
- `tools/escenaris.mjs`: saca las paredes de los escenarios de Eric y las guarda en `src/escenaris.js`.

El cuerpo del jugador usa cajas 3D. Se muestran dos manos con dedos, pulgares y mangas, hechas también con cajas y dibujadas en una escena aparte para evitar que las paredes las tapen. El jugador y los tiradores de respaldo usan el modelo pintado `Pistola/pistolaAColor.glb`. Las estelas de los disparos salen del cañón; el daño y la puntería siguen la mira central.

Al abrir el juego aparece el menú del sobre de Eric (`assets/Menu`): se abre al pasar el ratón y se cierra al quitarlo. Al hacer clic empieza el vídeo de la intro (`assets/Video Intro/Voltor_intro_video.mp4`), que se puede saltar con «Saltar intro» o con Escape; después queda la pantalla de inicio con el botón Jugar. Lo hace `src/intro.js`. El servidor manda los vídeos a trozos (cabecera `Range`), así se empiezan a ver sin descargarlos enteros.

Al ganar o perder se ve la pantalla final de Eric (`assets/Pantalles finals`): «T'has quedat amb el pis!» o «Game Over». Al hacer clic en el círculo dibujado («Signar» o «Tornar a provar»), o al pulsar Enter, empieza otra partida. Lo hace `updateMenu()` en `src/main.js`; el botón transparente se coloca encima del círculo en `styles.css`.

El botón Jugar se activa cuando todos los modelos han cargado (o han fallado); si tardan más de 8 segundos se puede jugar igualmente. En pantallas Retina el dibujo se limita a 2 píxeles por punto para mantener los 60 fotogramas, y los saltos enormes de ratón que a veces envía Chrome en Mac al capturarlo se ignoran.

Los suministros cargan los modelos `.glb` creados en Blender por el equipo: `Farmaciola/Farmaciola.glb`, `Escut/Escut.glb` y `CaixaBales/CaixaBala.glb`. Los enemigos giran para mirar al jugador. Si un modelo no carga, aparece su figura provisional; si falla la pistola, se mantienen las manos y se puede seguir disparando. El servidor local sirve los modelos desde `Informacio_web/assets/Modelos 3D/`; no hace falta copiarlos a otra carpeta. La llave (`Clau/Clau.glb`) y el botón (`Boto/boto.glb` y `boto_presionat.glb`) abren las puertas. Las puertas usan el modelo `Porta Fusta/porta_fuesta.glb`: el marco queda fijo en el muro y la hoja gira hacia dentro, con luz al fondo del hueco. La del nivel 2 se tiñe de azul, con marco dorado y cerradura. Si el modelo no carga, se ve una puerta hecha con cajas.

Los perseguidores y tiradores usan los dos modelos de Eric de la carpeta `Enemic`. Son figuras rígidas con la textura en una sola cara. Three.js muestra solo la cara ilustrada y la orienta siempre hacia el jugador, también mientras caen. Como no tienen huesos, `loadEnemy` mueve la figura entera: se balancea al andar, coge impulso y embiste al pegar, se inclina al lanzar y cae de espaldas al morir. El casero conserva el esqueleto y las animaciones de Mixamo. Si falla un modelo de Eric se usa el malvado animado y, si falla también el FBX, queda el modelo estático `Malvats/malvat.glb`.

El tirador levanta el maletín de Enrique (`MaletinArrojadizo/Maletin.glb`) al apuntar. El maletín vuela a 12 m/s hacia donde estabas cuando lo lanzaron, así que si te apartas a tiempo no te da. A 6 m tarda medio segundo en llegar. El dado sigue decidiendo si el lanzamiento sale bien (67 % si estás quieto, menos si andas o corres); uno malo sale torcido y pasa de largo. Se para al chocar con una pared o un mueble. Lo lleva `core.js` (`game.briefcases`) y `scene.js` solo lo dibuja con una curva y dando vueltas. Al rato el tirador vuelve a tener otro maletín en la mano. Si el modelo no carga, vuela una caja marrón del mismo tamaño.

El GLB del enemigo no incluye color, así que se tiñe de rojo apagado para que destaque sobre las paredes grises. Las formas originales de los GLB se conservan. Los materiales se adaptan a los colores de los suministros y a las luces del juego para que el escudo no quede negro. Cada archivo se carga una vez y se comparte entre sus copias; las cajas de las paredes comparten una sola geometría. La caja de impacto del enemigo se ajusta al tamaño del modelo, incluidos sus brazos y pies.

Los disparos usan un Raycaster para detectar el primer obstáculo o enemigo; un cilindro fino y una esfera dibujan la estela y el impacto durante 0,14 segundos. Estos efectos se congelan en pausa y se limpian al reiniciar. Los niveles están en `LEVELS` de `src/core.js`. Los sectores 7 y 8 se representan con un array de cadenas: `#` pared, `P` jugador, `E` perseguidor, `T` tirador, `A` munición, `H` botiquín, `S` escudo, `K` llave, `B` botón y `D` puerta. Al pasar de nivel se quita el escenario y se monta el nuevo. La búsqueda de caminos permite que los enemigos rodeen las paredes.

## Escenarios de Eric

El piso (`Pis/Pis.glb`) y la cueva del casero (`SalaBoss/SalaBoss.glb`) se ven tal como Eric los hizo en Blender. Para chocar con sus paredes, `tools/escenaris.mjs` corta cada modelo con planos horizontales y guarda las líneas de pared en `src/escenaris.js`. Si Eric cambia un escenario, hay que volver a generarlas:

```bash
node tools/escenaris.mjs
```

- En `src/escenaris.js` el piso está a escala 1,25 (mide 12 × 12 m) y la cueva, a escala 1.
- Jugador y enemigos chocan con esas líneas; los enemigos buscan el camino por casillas pequeñas (25 cm en el piso, 50 cm en la cueva).
- Las paredes no dejan pasar la vista ni los disparos. Las estalagmitas de la cueva bloquean el paso; las estalactitas del techo, no.
- En estos niveles los muebles se colocan en metros (`x`, `z`), no por casillas.

No hay radar, texturas de paredes, luces de colores ni animaciones decorativas. Los modelos `.glb` y `.fbx` locales se cargan durante la partida; instalar dependencias necesita Internet. No incluye controles táctiles, multijugador ni guardado.

## Sonidos

Los audios del equipo están en `Informacio_web/assets/Audios/` y se sirven igual que los modelos. Suenan el disparo (`Dispar.mp3`, con dos disparos que se alternan), la recarga (`Recarregar.mp3`), los pasos en bucle mientras caminas y más rápidos al correr (`Pasos.mp3`) y la recogida de munición, botiquín y escudo (`Agafar municio.mp3`, `Curació.mp3`, `Posar armadura.mp3`). Coger una caja de munición durante una recarga corta el sonido de recarga. Todo se silencia al pausar.

El audio usa `AudioListener`, `AudioLoader` y `Audio` de Three.js, sin librerías añadidas. Los MP3 tienen silencios y varios sonidos seguidos, así que `src/audio.js` reproduce solo el trozo útil de cada uno (`offset` y `duration`, en segundos) y no hace falta recortarlos. El navegador solo permite sonido tras un clic, por eso el audio se crea al pulsar Jugar. Si un archivo falla, el juego sigue en silencio. `Obrint porta.mp3` suena al abrirse cada puerta.

## Muebles

El escenario incluye los modelos del equipo: armarios (`Armari`), sofás y sillones (`Mobles`, las versiones pintadas de Enrique: el sofá marrón y el sillón), mesas con sillas (`Taula`) y los dos libros (`Llibre`). En los sectores, su lista está en `BLOCK_PLACEMENTS` de `src/core.js`, aparte del mapa: tipo, casilla y giro en cuartos de vuelta. En los escenarios de Eric, cada nivel de `LEVELS` lleva sus muebles en `props`. Los armarios y sofás se pegan a la pared de su casilla.

- Armarios, sofás, sillones y mesas son sólidos: el jugador y los enemigos los rodean, y los enemigos no los atraviesan al perseguirte. Tapan la vista, así que un enemigo detrás de un mueble no ataca.
- Los disparos chocan con una caja del tamaño del mueble, no con sus miles de triángulos. A la altura de los ojos (1,6 m) pasan por encima de los muebles bajos, pero si apuntas hacia abajo detrás de ellos se frenan.
- Los libros son decoración baja: no bloquean ni el paso ni los disparos.
- Si un modelo no carga, se ve una caja del tamaño del mueble y la colisión es la misma.
- Las dos mesas llevan un objeto encima (`display` en `PLACEMENTS`): un libro y la maqueta del piso (`Pis`). Son solo decoración: no bloquean el paso ni los disparos.
- El juego carga `SofaSimplificat.glb`, una versión del sofá de Enrique reducida en Blender al 20 % de los triángulos originales. Ocupa 1,8 MB y tiene unos 42.000 triángulos.
- El sillón (`sillonColoreado.glb`) es negro y se perdía contra el suelo oscuro, así que el juego pinta el asiento de marrón muy oscuro. La pata sigue negra.

## Pruebas

```bash
npm test
```

Solo hacen falta Node.js y Three.js: no se usa ninguna otra librería. `npm test` ejecuta las pruebas de lógica (`core.test.js`) y del servidor (`server.test.js`). Lo que depende del navegador (WebGL, ratón, sonido) se comprueba jugando a mano en Firefox.
