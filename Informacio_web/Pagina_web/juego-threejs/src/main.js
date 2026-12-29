// =====================================================================
// main.js — EL QUE LO JUNTA TODO
//
// Si quieres entender el juego, EMPIEZA POR ESTE ARCHIVO. Hace tres cosas:
//   1. Crea la partida (core.js) y la escena 3D (scene.js).
//   2. Escucha el teclado, el ratón y los botones del menú.
//   3. Arranca un bucle: la función frame(), al final del archivo, que se repite
//      unas 60 veces por segundo. En cada vuelta:
//      lee las teclas -> actualiza la partida -> dibuja -> actualiza los textos.
// =====================================================================
import { createGame, updateGame, fire, hitEnemy, startReload, objective, LEVELS, LEVEL_COUNT } from './core.js';
import { createScene } from './scene.js';
import { sound } from './audio.js';

// Cogemos los elementos del index.html que vamos a usar.
// querySelector('#algo') busca el elemento que tiene id="algo".
const canvas = document.querySelector('#viewport');
const overlay = document.querySelector('#overlay');
const playButton = document.querySelector('#play-button');
const restartButton = document.querySelector('#restart-button');
const title = document.querySelector('#screen-title');
const description = document.querySelector('#screen-description');
const hint = document.querySelector('#input-hint');
const damageFlash = document.querySelector('#damage-flash');
// Pantallas finales de Eric (assets/Pantalles finals): una imagen para ganar y otra para perder.
const final = {
  box: document.querySelector('#final'),
  image: document.querySelector('#final-image'),
  button: document.querySelector('#final-button'),
  result: document.querySelector('#final-result'),
  hint: document.querySelector('#final-hint'),
};
const finalScreens = {
  won: { src: '../../assets/Pantalles%20finals/Pantalla%20has%20guanyat.jpeg', alt: '¡T\'has quedat amb el pis! Herencia del piso a nombre de la inquilina, con el círculo de «Signar».', button: 'Firmar y volver a jugar' },
  lost: { src: '../../assets/Pantalles%20finals/Pantalla%20Game%20Over.jpeg', alt: 'Game Over: contrato de desahucio, con el círculo de «Tornar a provar».', button: 'Volver a intentarlo' },
};
// Precarga las dos imágenes para que salgan al momento al acabar la partida.
for (const { src } of Object.values(finalScreens)) new Image().src = src;
// Los elementos del HUD se buscan una sola vez, no en cada fotograma.
const hud = Object.fromEntries(['health', 'shield', 'ammo', 'reserve', 'kill-count', 'time', 'combat-status', 'toast', 'story']
  .map((id) => [id, document.querySelector(`#${id}`)]));
const defaultHint = 'Haz clic en Jugar para capturar el ratón.';
// Los avisos salen en el menú y, si se está viendo, en la pantalla final.
function setHint(text) {
  hint.textContent = text;
  final.hint.textContent = text;
}
// Las teclas que están pulsadas ahora mismo.
const keys = new Set();
export let game = createGame();
export const view = createScene(canvas, game);
// Momento del fotograma anterior, para saber cuánto tiempo ha pasado entre uno y otro.
let lastTime = performance.now();
// Último estado que pintó el menú, para no repintarlo si no ha cambiado.
let lastStatus = '';
// true mientras esperamos a que el navegador nos deje capturar el ratón.
let requestingLock = false;
// true si el navegador ha perdido la conexión con la gráfica y ya no se puede dibujar.
let contextLost = false;
// Vida + escudo en el fotograma anterior. Si ahora es menos, es que te han dado.
let lastVitals = 0;
// Al ganar, segundos que se espera antes de la pantalla final para ver caer al casero.
const WIN_DELAY = 3.5;
let wonTime = 0;

// Partida nueva desde cero.
function reset() {
  game = createGame();
  keys.clear();
  view.reset();
  lastVitals = game.player.health + game.player.shield;
}

// Lo que pasa al pulsar Jugar.
// «Pointer lock» significa capturar el ratón: desaparece el cursor y, al moverlo,
// gira la cámara, como en cualquier shooter.
async function begin() {
  if (requestingLock) return;
  if (!canvas.requestPointerLock) {
    setHint('Necesitas un navegador de ordenador que permita capturar el ratón.');
    return;
  }
  requestingLock = true;
  setHint(defaultHint);
  sound.unlock(); // el sonido solo se permite tras un clic o una tecla del usuario
  if (game.status === 'won' || game.status === 'lost') reset();
  try {
    await canvas.requestPointerLock();
  } catch {
    setHint('No se pudo capturar el ratón. Pulsa el botón para reintentarlo.');
  } finally {
    requestingLock = false;
  }
}

// Pausa la partida y te devuelve el cursor.
function pause() {
  keys.clear();
  sound.stopAll();
  if (game.status === 'playing') game.status = 'paused';
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

// addEventListener quiere decir: «cuando pase esto, ejecuta esta función».
// De aquí a updateMenu() están todas las cosas a las que reacciona el juego.
playButton.addEventListener('click', begin);
final.button.addEventListener('click', begin);
restartButton.addEventListener('click', () => { reset(); begin(); });
// Ratón capturado = se juega. Ratón suelto (por ejemplo al pulsar Esc) = pausa.
document.addEventListener('pointerlockchange', () => {
  keys.clear();
  if (document.pointerLockElement === canvas) {
    if (game.status !== 'won' && game.status !== 'lost') game.status = 'playing';
    lastTime = performance.now();
  } else if (game.status === 'playing') game.status = 'paused';
});
document.addEventListener('pointerlockerror', () => {
  requestingLock = false;
  setHint('Permite capturar el ratón y vuelve a pulsar el botón.');
});
// Mover el ratón gira la cámara.
//   yaw   = girar a izquierda y derecha
//   pitch = mirar arriba y abajo
// El 0.0022 es la sensibilidad: súbelo y la cámara girará más rápido.
document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== canvas || game.status !== 'playing') return;
  // Chrome en Mac a veces envía un salto enorme al capturar el ratón: se ignora.
  if (Math.abs(event.movementX) > 300 || Math.abs(event.movementY) > 300) return;
  game.player.yaw -= event.movementX * 0.0022;
  // Arriba y abajo tiene un tope (-1.25 y 1.25), para que la cámara no se ponga del revés.
  game.player.pitch = Math.max(-1.25, Math.min(1.25, game.player.pitch - event.movementY * 0.0022));
});
// Al pulsar una tecla se apunta en `keys` y al soltarla se borra.
// Aquí todavía no se mueve nadie: eso se hace en frame(), mirando qué hay en `keys`.
document.addEventListener('keydown', (event) => {
  if (event.code === 'Enter' && (game.status === 'won' || game.status === 'lost') && !event.repeat) {
    event.preventDefault(); begin(); return;
  }
  if (game.status !== 'playing') return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  if (event.code === 'KeyR' && !event.repeat && startReload(game)) sound.play('reload');
});
document.addEventListener('keyup', (event) => keys.delete(event.code));
// Clic izquierdo = disparar. Son tres pasos:
//   1. fire()       mira si puedes disparar y gasta la bala      (core.js)
//   2. view.shoot() calcula a qué le has dado                    (scene.js)
//   3. hitEnemy()   si era un enemigo, le quita vida             (core.js)
document.addEventListener('mousedown', (event) => {
  if (event.button !== 0 || document.pointerLockElement !== canvas || !fire(game)) return;
  sound.play('shot');
  const enemyId = view.shoot(game);
  if (enemyId !== null) hitEnemy(game, enemyId);
});
// Si te vas a otra ventana o a otra pestaña, el juego se pausa solo.
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('resize', view.resize);
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault(); pause(); contextLost = true; updateMenu();
  title.textContent = 'Error gráfico';
  description.textContent = 'Recarga la página para volver a iniciar el juego.';
  playButton.hidden = true; restartButton.hidden = true;
});

// Enseña o esconde el menú y le pone los textos que tocan: inicio, pausa, victoria o derrota.
function updateMenu() {
  if (game.status === lastStatus) return;
  if (game.status === 'won' && lastStatus === 'playing' && wonTime < WIN_DELAY) return;
  lastStatus = game.status;
  const playing = game.status === 'playing';
  document.body.classList.toggle('playing', playing);
  overlay.hidden = playing;
  const ended = game.status === 'won' || game.status === 'lost';
  overlay.classList.toggle('final', ended);
  overlay.classList.toggle('won', game.status === 'won');
  overlay.classList.toggle('lost', game.status === 'lost');
  final.box.hidden = !ended;
  if (playing) return;
  keys.clear();
  restartButton.hidden = game.status !== 'paused';
  if (game.status === 'paused') {
    sound.stopAll(); // al ganar o perder, el último sonido termina solo
    setHint(defaultHint);
    title.textContent = 'Pausa';
    description.textContent = 'Pulsa Continuar para seguir jugando.';
    playButton.textContent = 'Continuar';
  } else if (game.status === 'won' || game.status === 'lost') {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    title.textContent = game.status === 'won' ? 'Has ganado' : 'Has perdido';
    description.textContent = game.result;
    playButton.textContent = 'Volver a jugar';
    const screen = finalScreens[game.status];
    final.image.src = screen.src;
    final.image.alt = screen.alt;
    final.button.setAttribute('aria-label', screen.button);
    final.result.textContent = game.result;
    setHint(game.status === 'won' ? 'Haz clic en «Signar» o pulsa Enter para volver a jugar.' : 'Haz clic en «Tornar a provar» o pulsa Enter para reintentarlo.');
    final.button.focus({ preventScroll: true });
    return;
  } else {
    // Partida nueva (por ejemplo, si no se pudo capturar el ratón tras reiniciar).
    title.textContent = 'Voltor';
    description.textContent = 'En cada nivel busca la llave para abrir la puerta (en el sector 7, pulsa también el botón) y pisa el botón de la cueva para luchar contra el casero. Los objetos cambian de sitio en cada partida.';
    if (!playButton.disabled) playButton.textContent = 'Jugar'; // mientras carga se lee «Cargando...»
  }
  playButton.focus({ preventScroll: true });
}

// Solo se toca el DOM cuando el texto cambia.
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

// Pone un cero delante de los números de una cifra: 7 -> "07".
const two = (number) => String(number).padStart(2, '0');

// El HUD es la información de la pantalla: vida, escudo, balas, bajas y tiempo.
// Aquí se copian a la página los números que hay en `game`.
function updateHUD() {
  const { player } = game;
  setText(hud.health, String(player.health));
  setText(hud.shield, two(player.shield));
  setText(hud.ammo, two(player.ammo));
  setText(hud.reserve, two(player.reserve));
  setText(hud['kill-count'], `${two(game.kills)} / ${two(game.enemies.length)}`);
  setText(hud.time, `${two(Math.floor(game.elapsed / 60))}:${two(Math.floor(game.elapsed % 60))}`);
  // Si no hay nada más que avisar, se ve en qué nivel estás.
  let combat = `Nivel ${game.level + 1} de ${LEVEL_COUNT}: ${LEVELS[game.level].name}`;
  if (game.reload > 0) combat = 'Recargando...';
  else if (player.ammo === 0 && player.reserve > 0) combat = 'Sin munición. Pulsa R.';
  else if (player.ammo === 0 && game.pickups.some((item) => item.active && item.type === 'ammo')) combat = 'Sin munición. Busca una caja.';
  else if (player.ammo === 0) combat = `Sin munición: ${objective(game)}.`;
  setText(hud['combat-status'], combat);
  setText(hud.toast, game.noticeTime > 0 && game.status === 'playing' ? game.notice : '');
  setText(hud.story, game.storyTime > 0 && game.status === 'playing' ? game.story : '');
  // Destello rojo cuando el jugador pierde vida o escudo.
  const vitals = player.health + player.shield;
  if (vitals < lastVitals) damageFlash.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 350 });
  lastVitals = vitals;
}

// ★ EL BUCLE DEL JUEGO ★
// Todo lo que ves moverse pasa por esta función, unas 60 veces por segundo.
function frame(now) {
  if (contextLost) return;
  // 1) Cuántos segundos han pasado desde el fotograma anterior (dt = «delta time»).
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  // 2) Qué quiere hacer el jugador, según las teclas pulsadas.
  const input = {
    forward: keys.has('KeyW') || keys.has('ArrowUp'),
    backward: keys.has('KeyS') || keys.has('ArrowDown'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
  // 3) core.js mueve al jugador y a los enemigos y aplica las reglas.
  updateGame(game, input, dt);
  // 4) core.js ha dejado apuntado lo que ha pasado. splice(0) lee esa lista y la vacía.
  // Maletines que acaban de lanzar los tiradores: scene.js los saca de su mano, y suena un golpe más suave.
  const heard = new Set();
  for (const shot of game.enemyShots.splice(0)) {
    view.enemyShot(game, shot);
    if (!heard.has(shot.id)) sound.play('shot', 0.5);
    heard.add(shot.id);
  }
  // Sonidos de los suministros que ha recogido el jugador en este fotograma.
  for (const event of game.events.splice(0)) {
    sound.play(event);
    if (event === 'ammo') sound.stop('reload'); // la caja de munición cancela la recarga
  }
  const walking = game.status === 'playing' && (input.forward || input.backward || input.left || input.right);
  sound.setSteps(walking, input.sprint);
  // 5) scene.js dibuja la imagen y aquí se actualizan los textos.
  // Solo se congela en pausa: al terminar, scene.js deja acabar lo que está en el aire.
  view.render(game, game.status === 'paused' ? 0 : dt);
  updateHUD();
  wonTime = game.status === 'won' ? wonTime + dt : 0;
  updateMenu();
  // 6) Le pedimos al navegador que vuelva a llamar a frame(). Esto es lo que lo convierte en un bucle.
  requestAnimationFrame(frame);
}

// El botón se activa cuando los modelos ya han cargado (o han fallado y se usan figuras provisionales).
// Si tardaran demasiado, se puede jugar igualmente a los 8 segundos.
const waitForModels = Promise.race([view.modelsReady, new Promise((resolve) => setTimeout(resolve, 8000))]);
waitForModels.finally(() => {
  playButton.disabled = false;
  playButton.textContent = 'Jugar';
});
requestAnimationFrame(frame);
