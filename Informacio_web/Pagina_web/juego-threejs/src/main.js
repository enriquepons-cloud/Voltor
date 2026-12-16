import { createGame, updateGame, fire, hitEnemy, startReload } from './core.js';
import { createScene } from './scene.js';
import { sound } from './audio.js';

const canvas = document.querySelector('#viewport');
const overlay = document.querySelector('#overlay');
const playButton = document.querySelector('#play-button');
const restartButton = document.querySelector('#restart-button');
const title = document.querySelector('#screen-title');
const description = document.querySelector('#screen-description');
const hint = document.querySelector('#input-hint');
const damageFlash = document.querySelector('#damage-flash');
// Los elementos del HUD se buscan una sola vez, no en cada fotograma.
const hud = Object.fromEntries(['health', 'shield', 'ammo', 'reserve', 'kill-count', 'time', 'combat-status', 'toast']
  .map((id) => [id, document.querySelector(`#${id}`)]));
const defaultHint = 'Haz clic en Jugar para capturar el ratón.';
const keys = new Set();
export let game = createGame();
export const view = createScene(canvas, game);
let lastTime = performance.now();
let lastStatus = '';
let requestingLock = false;
let contextLost = false;
let lastVitals = 0;

function reset() {
  game = createGame();
  keys.clear();
  view.reset();
  lastVitals = game.player.health + game.player.shield;
}

async function begin() {
  if (requestingLock) return;
  if (!canvas.requestPointerLock) {
    hint.textContent = 'Necesitas un navegador de ordenador que permita capturar el ratón.';
    return;
  }
  requestingLock = true;
  hint.textContent = defaultHint;
  sound.unlock(); // el sonido solo se permite tras un clic o una tecla del usuario
  if (game.status === 'won' || game.status === 'lost') reset();
  try {
    await canvas.requestPointerLock();
  } catch {
    hint.textContent = 'No se pudo capturar el ratón. Pulsa el botón para reintentarlo.';
  } finally {
    requestingLock = false;
  }
}

function pause() {
  keys.clear();
  sound.stopAll();
  if (game.status === 'playing') game.status = 'paused';
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

playButton.addEventListener('click', begin);
restartButton.addEventListener('click', () => { reset(); begin(); });
document.addEventListener('pointerlockchange', () => {
  keys.clear();
  if (document.pointerLockElement === canvas) {
    if (game.status !== 'won' && game.status !== 'lost') game.status = 'playing';
    lastTime = performance.now();
  } else if (game.status === 'playing') game.status = 'paused';
});
document.addEventListener('pointerlockerror', () => {
  requestingLock = false;
  hint.textContent = 'Permite capturar el ratón y vuelve a pulsar el botón.';
});
document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== canvas || game.status !== 'playing') return;
  // Chrome en Mac a veces envía un salto enorme al capturar el ratón: se ignora.
  if (Math.abs(event.movementX) > 300 || Math.abs(event.movementY) > 300) return;
  game.player.yaw -= event.movementX * 0.0022;
  game.player.pitch = Math.max(-1.25, Math.min(1.25, game.player.pitch - event.movementY * 0.0022));
});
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
document.addEventListener('mousedown', (event) => {
  if (event.button !== 0 || document.pointerLockElement !== canvas || !fire(game)) return;
  sound.play('shot');
  const enemyId = view.shoot(game);
  if (enemyId !== null) hitEnemy(game, enemyId);
});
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

function updateMenu() {
  if (game.status === lastStatus) return;
  lastStatus = game.status;
  const playing = game.status === 'playing';
  document.body.classList.toggle('playing', playing);
  overlay.hidden = playing;
  if (playing) return;
  keys.clear();
  restartButton.hidden = game.status !== 'paused';
  if (game.status === 'paused') {
    sound.stopAll(); // al ganar o perder, el último sonido termina solo
    hint.textContent = defaultHint;
    title.textContent = 'Pausa';
    description.textContent = 'Pulsa Continuar para seguir jugando.';
    playButton.textContent = 'Continuar';
  } else if (game.status === 'won' || game.status === 'lost') {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    title.textContent = game.status === 'won' ? 'Has ganado' : 'Has perdido';
    description.textContent = game.result;
    playButton.textContent = 'Volver a jugar';
    hint.textContent = 'Pulsa el botón o Enter para reiniciar.';
  } else {
    // Partida nueva (por ejemplo, si no se pudo capturar el ratón tras reiniciar).
    title.textContent = 'Voltor';
    description.textContent = 'Elimina a los seis enemigos o coge la llave y pulsa el botón para escapar.';
    if (!playButton.disabled) playButton.textContent = 'Jugar'; // mientras carga se lee «Cargando...»
  }
  playButton.focus({ preventScroll: true });
}

// Solo se toca el DOM cuando el texto cambia.
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

const two = (number) => String(number).padStart(2, '0');

function updateHUD() {
  const { player } = game;
  setText(hud.health, String(player.health));
  setText(hud.shield, two(player.shield));
  setText(hud.ammo, two(player.ammo));
  setText(hud.reserve, two(player.reserve));
  setText(hud['kill-count'], `${two(game.kills)} / ${two(game.enemies.length)}`);
  setText(hud.time, `${two(Math.floor(game.elapsed / 60))}:${two(Math.floor(game.elapsed % 60))}`);
  let combat = '';
  if (game.reload > 0) combat = 'Recargando...';
  else if (player.ammo === 0 && player.reserve > 0) combat = 'Sin munición. Pulsa R.';
  else if (player.ammo === 0 && game.pickups.some((item) => item.active && item.type === 'ammo')) combat = 'Sin munición. Busca una caja.';
  else if (player.ammo === 0) combat = player.hasKey ? 'Sin munición. Corre al botón de salida.' : 'Sin munición.';
  setText(hud['combat-status'], combat);
  setText(hud.toast, game.noticeTime > 0 && game.status === 'playing' ? game.notice : '');
  // Destello rojo cuando el jugador pierde vida o escudo.
  const vitals = player.health + player.shield;
  if (vitals < lastVitals) damageFlash.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 350 });
  lastVitals = vitals;
}

function frame(now) {
  if (contextLost) return;
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const input = {
    forward: keys.has('KeyW') || keys.has('ArrowUp'),
    backward: keys.has('KeyS') || keys.has('ArrowDown'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
  updateGame(game, input, dt);
  // Disparos de los tiradores en este fotograma: estela roja y un sonido más suave.
  for (const shot of game.enemyShots.splice(0)) {
    view.enemyShot(game, shot);
    sound.play('shot', 0.5);
  }
  // Sonidos de los suministros que ha recogido el jugador en este fotograma.
  for (const event of game.events.splice(0)) {
    sound.play(event);
    if (event === 'ammo') sound.stop('reload'); // la caja de munición cancela la recarga
  }
  const walking = game.status === 'playing' && (input.forward || input.backward || input.left || input.right);
  sound.setSteps(walking, input.sprint);
  view.render(game, game.status === 'playing' ? dt : 0);
  updateHUD();
  updateMenu();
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
