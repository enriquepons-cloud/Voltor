// =====================================================================
// core.js — LAS REGLAS DEL JUEGO
//
// Aquí se decide todo lo que pasa: cómo te mueves, qué hacen los enemigos,
// cuándo ganas y cuándo pierdes.
// Este archivo NO dibuja nada ni hace sonar nada. Solo cambia los datos de un
// objeto llamado `game`. Después scene.js mira ese objeto y lo dibuja en 3D.
//
// Para orientarte:
//   - El suelo es una cuadrícula de casillas de 3 x 3 metros.
//   - x es izquierda/derecha y z es delante/detrás (la y sería la altura).
//   - col es la columna de la cuadrícula (va con la x) y row es la fila (va con la z).
// =====================================================================
// Reglas y colisiones independientes de WebGL, comprobables con node:test.
// Metros que mide de lado una casilla.
export const TILE = 3;
// Cada nivel, dibujado con letras. Cada línea es una fila y cada letra, una casilla.
// Si cambias una letra, cambias el nivel:
//   #  pared                        .  suelo libre
//   P  donde empiezas               E  enemigo que te persigue
//   T  enemigo quieto que dispara   A  munición
//   H  botiquín                     S  escudo
//   K  llave                        B  botón que abre la puerta
//   D  puerta de salida (en la pared de fuera)
const LEVEL_MAPS = [
  // Nivel 1: coge la llave, pulsa el botón y sal por la puerta que se abre.
  [
    '#################',
    '#...TS..#...A...#',
    '#.K.....#.......D',
    '#..##.....S.##..#',
    '#..##...T...##..#',
    '#.......#.......#',
    '#A..T...#.S.T.H.#',
    '#.......#.......#',
    '###..#######..###',
    '#...S...........#',
    '#..##.......##..#',
    '#..##...E...##..#',
    '#......S........#',
    '#H......P......A#',
    '#.......#.......#',
    '#...A.S.#.B.E...#',
    '#################',
  ],
  // Nivel 2: la puerta del sur se abre con la llave del nivel 1.
  [
    '#################',
    '#P..#.....A..#..#',
    '#...#..T.....#..#',
    '#...#....##.....#',
    '#.S.....###..E..#',
    '#...#....#......#',
    '##.##..A.#.T..H.#',
    '#.......##.###.##',
    '#..E....#.......#',
    '#.###...#..S....#',
    '#...#.....T.....#',
    '#.A.#..##...##..#',
    '#...#..##.E.##..#',
    '#H.....#........#',
    '#####..#..###..##',
    '#S........A.T...#',
    '##########D######',
  ],
];
// Hacia dónde miras al empezar cada nivel (0 = hacia arriba del mapa, Math.PI = hacia abajo).
const LEVEL_YAW = [0, Math.PI];
// El mapa del nivel que se está jugando. Cambia al pasar de nivel (con useLevel, más abajo).
export let MAP = LEVEL_MAPS[0];
export const LEVEL_COUNT = LEVEL_MAPS.length;
// Ancho del hueco de la puerta, en metros (scene.js dibuja el hueco con esta medida).
export const DOOR_WIDTH = 1.02;
// Muebles y objetos de decoración (modelos del equipo). El mapa de cadenas no cambia: los muebles van aparte.
// `size` = hueco en el suelo (ancho × fondo, en metros) con el mueble mirando hacia +z.
// `height` = altura. `solid` = bloquea el paso. `wall` = se pega a la pared del fondo de su casilla.
export const PROP_TYPES = Object.freeze({
  armario: { size: [2.1, 0.6], height: 2, solid: true, wall: true },
  sofa: { size: [2.2, 0.9], height: 0.9, solid: true, wall: true },
  sillon: { size: [0.95, 1], height: 1, solid: true, wall: false },
  mesa: { size: [1.75, 1.8], height: 1, solid: true, wall: false, top: 0.91 }, // top = altura del tablero (fracción de height)
  libro: { size: [0.65, 0.9], height: 0.13, solid: false, wall: false },
  libroFeminista: { size: [0.65, 0.9], height: 0.13, solid: false, wall: false },
});
// `display` (opcional) es un objeto pequeño que se coloca sobre el tablero de la mesa.
// `turn` gira el mueble en cuartos de vuelta: 0 mira hacia +z, 1 hacia +x, 2 hacia -z y 3 hacia -x.
const LEVEL_PLACEMENTS = [[
  { type: 'armario', col: 7, row: 1, turn: 0 },
  { type: 'sillon', col: 14, row: 1, turn: 3 },
  { type: 'libro', col: 10, row: 2, turn: 1 },
  { type: 'sofa', col: 1, row: 3, turn: 1 },
  { type: 'mesa', col: 10, row: 5, turn: 0, display: { model: 'Llibre/llibre.glb', height: 0.09, width: 0.45 } },
  { type: 'libroFeminista', col: 15, row: 5, turn: 2 },
  { type: 'sofa', col: 15, row: 9, turn: 3 },
  { type: 'mesa', col: 6, row: 14, turn: 0, display: { model: 'Pis/Pis.glb', height: 0.55, width: 1.15 } },
  { type: 'sillon', col: 1, row: 15, turn: 1 },
  { type: 'armario', col: 15, row: 15, turn: 2 },
], [
  { type: 'armario', col: 5, row: 1, turn: 0 },
  { type: 'sillon', col: 3, row: 10, turn: 3 },
  { type: 'sofa', col: 15, row: 9, turn: 3 },
  { type: 'mesa', col: 5, row: 13, turn: 0, display: { model: 'Llibre/llibre.glb', height: 0.09, width: 0.45 } },
  { type: 'libro', col: 14, row: 13, turn: 0 },
]];
// Los números del juego, todos juntos. Si lo quieres más fácil o más difícil, es aquí.
// Object.freeze = congelado: estos valores no se pueden cambiar mientras se juega.
export const SETTINGS = Object.freeze({
  // Tu cuerpo: grosor, altura de los ojos (metros) y velocidad andando y corriendo (metros por segundo).
  radius: 0.3, eyeHeight: 1.6, speed: 4.8, sprint: 6.8,
  // Balas: cuántas caben en la pistola, con cuántas de reserva empiezas y el máximo de reserva.
  magazine: 5, reserve: 10, maxReserve: 10,
  // Vida y escudo: el máximo de cada uno y cuánto te da un botiquín o un escudo.
  maxHealth: 100, healthPickup: 25, maxShield: 50, shieldPickup: 10,
  // Segundos que tardas en recargar y segundos que hay que esperar entre un disparo y otro.
  reloadSeconds: 1.25, fireDelay: 0.24,
  // Perseguidores: más rápidos, pegan más fuerte y aguantan tres impactos (los tiradores, dos).
  enemySpeed: 2.4, enemyDamage: 15, attackDelay: 0.8, chaserHealth: 3, shooterHealth: 2,
  enemyRadius: 0.32,
  // Tiradores: no se mueven; disparan si ven al jugador, con un retraso al verlo.
  // Puntería: 67 % con el jugador quieto; caminando acierta la mitad y corriendo, mucho menos.
  shooterRange: 16, shooterAim: 0.6, shooterDelay: 1.5, shooterDamage: 8,
  shooterAccuracy: 0.67, shooterVsWalking: 0.5, shooterVsSprinting: 0.35,
});
// Dado de la puntería de los tiradores. Está fuera de `game` para que el estado siga siendo copiable; las pruebas lo sustituyen.
export const dice = { roll: Math.random };
// Tres ayudas que se usan todo el rato:
//   center(col, row) -> el punto (x, z) que está en medio de esa casilla
//   cellAt(x, z)     -> en qué casilla cae ese punto
//   wallAt(col, row) -> ¿hay pared ahí? (salirse del mapa también cuenta como pared)
export const center = (col, row) => ({ x: (col + 0.5) * TILE, z: (row + 0.5) * TILE });
export const cellAt = (x, z) => ({ col: Math.floor(x / TILE), row: Math.floor(z / TILE) });
// La puerta cuenta como pared: no se cruza andando, se llega hasta ella (ver reachDoor).
export const wallAt = (col, row) => !MAP[row]?.[col] || MAP[row][col] === '#' || MAP[row][col] === 'D';

// Posición y rectángulo de suelo de cada mueble (ya girado y pegado a su pared si corresponde).
const placeProps = (placements) => Object.freeze(placements.map((placement) => {
  const info = PROP_TYPES[placement.type];
  const { x, z } = center(placement.col, placement.row);
  // Los ángulos van en radianes: Math.PI / 2 es un cuarto de vuelta, o sea 90 grados.
  const yaw = placement.turn * Math.PI / 2;
  // Si está girado 90 o 270 grados, su ancho pasa a ser su fondo y al revés.
  const sideways = placement.turn % 2 === 1;
  const push = info.wall ? info.size[1] / 2 - TILE / 2 : 0; // hacia la pared de atrás
  return Object.freeze({
    ...placement,
    x: x + Math.round(Math.sin(yaw)) * push,
    z: z + Math.round(Math.cos(yaw)) * push,
    // Se guarda la mitad del ancho y la mitad del fondo: así es fácil saber si un punto está dentro.
    halfX: (sideways ? info.size[1] : info.size[0]) / 2,
    halfZ: (sideways ? info.size[0] : info.size[1]) / 2,
  });
}));
// Los muebles del nivel actual y, de ellos, solo los que chocan (los libros del suelo no).
export let PROPS = placeProps(LEVEL_PLACEMENTS[0]);
let SOLID_PROPS = PROPS.filter((prop) => PROP_TYPES[prop.type].solid);
// Cambia de nivel: a partir de aquí, MAP y PROPS son los del nivel `index` (solo hay una partida a la vez).
function useLevel(index) {
  MAP = LEVEL_MAPS[index];
  PROPS = placeProps(LEVEL_PLACEMENTS[index]);
  SOLID_PROPS = PROPS.filter((prop) => PROP_TYPES[prop.type].solid);
}
// ¿El punto (x, z) está dentro de algún mueble sólido?
const insideProp = (x, z) => SOLID_PROPS.some((prop) => Math.abs(x - prop.x) < prop.halfX && Math.abs(z - prop.z) < prop.halfZ);
// Para buscar caminos: una casilla con un mueble sólido se rodea.
const blockedAt = (col, row) => wallAt(col, row) || SOLID_PROPS.some((prop) => prop.col === col && prop.row === row);

// ¿Se puede estar en el punto (x, z) sin chocar? Esto son las COLISIONES.
// Visto desde arriba, el jugador y los enemigos son un círculo,
// y las paredes y los muebles son rectángulos.
export function canOccupy(x, z, radius = SETTINGS.radius) {
  for (let row = Math.floor((z - radius) / TILE); row <= Math.floor((z + radius) / TILE); row++) {
    for (let col = Math.floor((x - radius) / TILE); col <= Math.floor((x + radius) / TILE); col++) {
      if (!wallAt(col, row)) continue;
      // Buscamos el punto de esta pared que está más cerca del centro del círculo...
      const nearX = Math.max(col * TILE, Math.min(x, (col + 1) * TILE));
      const nearZ = Math.max(row * TILE, Math.min(z, (row + 1) * TILE));
      // ...y si está a menos distancia que el radio, se están tocando. (Es Pitágoras: a² + b² < c².)
      if ((x - nearX) ** 2 + (z - nearZ) ** 2 < radius ** 2) return false;
    }
  }
  // Lo mismo, pero con los muebles.
  for (const prop of SOLID_PROPS) {
    const nearX = Math.max(prop.x - prop.halfX, Math.min(x, prop.x + prop.halfX));
    const nearZ = Math.max(prop.z - prop.halfZ, Math.min(z, prop.z + prop.halfZ));
    if ((x - nearX) ** 2 + (z - nearZ) ** 2 < radius ** 2) return false;
  }
  return true;
}

// Mueve a alguien (jugador o enemigo) dx metros en x y dz metros en z, hasta donde pueda.
// Parte el movimiento en trocitos y comprueba cada uno. Si lo hiciera de un salto,
// en un fotograma lento se podría aparecer al otro lado de una pared.
// Subpasos impiden atravesar paredes incluso tras una caída de FPS.
export function moveBody(body, dx, dz, radius = SETTINGS.radius) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.5)));
  for (let step = 0; step < steps; step++) {
    // La x y la z se prueban por separado: así, si vas en diagonal contra una pared, resbalas por ella.
    if (canOccupy(body.x + dx / steps, body.z, radius)) body.x += dx / steps;
    if (canOccupy(body.x, body.z + dz / steps, radius)) body.z += dz / steps;
  }
}

// ¿Desde `from` se ve a `to`? Recorre la línea recta que los une, de 15 en 15 cm.
// Si por el camino hay una pared o un mueble, la respuesta es no.
// Lo usan los enemigos para saber si te pueden atacar.
export function lineOfSight(from, to) {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 0.15));
  for (let i = 0; i <= steps; i++) {
    // i / steps va de 0 (principio de la línea) a 1 (final de la línea).
    const x = from.x + (to.x - from.x) * i / steps;
    const z = from.z + (to.z - from.z) * i / steps;
    const { col, row } = cellAt(x, z);
    if (wallAt(col, row) || insideProp(x, z)) return false;
  }
  return true;
}

// Busca el camino más corto de `from` a `to` esquivando paredes y muebles.
// El algoritmo se llama BFS y funciona como una mancha de agua: mira las casillas de al lado,
// luego las de al lado de esas, y así hasta llegar. De cada casilla apunta desde cuál ha llegado,
// y al final sigue esas pistas hacia atrás para montar el camino.
// Búsqueda en anchura: todos los enemigos pueden rodear los muros y los muebles del sector.
export function findPath(from, to) {
  const start = cellAt(from.x, from.z);
  const goal = cellAt(to.x, to.z);
  const key = ({ col, row }) => `${col},${row}`;
  // queue = casillas que faltan por mirar.
  const queue = [start];
  // parents = para cada casilla ya vista, desde qué casilla se llegó a ella.
  const parents = new Map([[key(start), null]]);
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    // ¡Hemos llegado! Se va hacia atrás, de casilla en casilla, hasta el principio.
    if (key(current) === key(goal)) {
      const path = [];
      for (let node = current; parents.get(key(node)); node = parents.get(key(node))) path.unshift(center(node.col, node.row));
      return path;
    }
    // Si no hemos llegado, apuntamos sus cuatro vecinas: derecha, izquierda, abajo y arriba.
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { col: current.col + dx, row: current.row + dz };
      // La casilla del jugador cuenta como alcanzable aunque tenga un mueble: él puede estar en el hueco libre.
      if ((!blockedAt(next.col, next.row) || key(next) === key(goal)) && !parents.has(key(next))) {
        parents.set(key(next), current);
        queue.push(next);
      }
    }
  }
  // Se han mirado todas las casillas y no hay forma de llegar: camino vacío.
  return [];
}

// Empuja el cuerpo `b` lejos de `a` si están más cerca de `minDistance`.
// Si ambos son enemigos se reparten el empuje; `share` es la parte que mueve `a`.
function pushApart(a, b, minDistance, share) {
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  const distance = Math.hypot(dx, dz);
  // Si ya están bastante separados, no hay nada que hacer.
  if (distance >= minDistance) return;
  // (dx, dz) pasa a ser una dirección de largo 1. Si están justo en el mismo punto, se elige una cualquiera.
  if (distance < 0.001) { dx = 1; dz = 0; } else { dx /= distance; dz /= distance; }
  const overlap = minDistance - distance;
  moveBody(a, -dx * overlap * share, -dz * overlap * share, SETTINGS.enemyRadius);
  moveBody(b, dx * overlap * (1 - share), dz * overlap * (1 - share), SETTINGS.enemyRadius);
}

// Los enemigos no se amontonan en un mismo punto y el jugador no los atraviesa.
function separateBodies(game) {
  const alive = game.enemies.filter((enemy) => enemy.hp > 0);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const share = alive[i].type === 'shooter' ? 0 : alive[j].type === 'shooter' ? 1 : 0.5;
      pushApart(alive[i], alive[j], SETTINGS.enemyRadius * 2.2, share);
    }
    // El jugador es el cuerpo `a`: con share 0 solo se mueve el enemigo; un tirador no se mueve, así que cede el jugador.
    pushApart(game.player, alive[i], SETTINGS.radius + SETTINGS.enemyRadius, alive[i].type === 'shooter' ? 1 : 0);
  }
}

// Lee el MAP del nivel letra a letra y, según la letra, pone ahí al jugador,
// un enemigo, un objeto, el botón o la puerta.
function readLevel(level) {
  useLevel(level);
  const enemies = [];
  const pickups = [];
  let spawn;
  let button = null;
  let door = null;
  MAP.forEach((line, row) => [...line].forEach((symbol, col) => {
    const position = center(col, row);
    if (symbol === 'P') spawn = position;
    // E = perseguidor cuerpo a cuerpo, T = tirador que no se mueve.
    if (symbol === 'E' || symbol === 'T') enemies.push({ id: enemies.length, type: symbol === 'T' ? 'shooter' : 'chaser', ...position, hp: symbol === 'T' ? SETTINGS.shooterHealth : SETTINGS.chaserHealth, cooldown: 0.8, aim: 0, path: [], pathTimer: 0 });
    // B = botón que abre la puerta del nivel 1.
    if (symbol === 'B') button = { ...position, pressed: false };
    // D = puerta. (nx, nz) apunta hacia la casilla libre que tiene delante: por ahí se llega a ella.
    if (symbol === 'D') {
      const [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => !wallAt(col + dx, row + dz));
      // Con botón, la abre el botón; sin botón, la abre la llave.
      door = { ...position, col, row, nx, nz, open: false };
    }
    // K = llave: abre la puerta del último nivel.
    const pickupTypes = { A: 'ammo', H: 'health', S: 'shield', K: 'key' };
    if (pickupTypes[symbol]) pickups.push({ id: pickups.length, ...position, type: pickupTypes[symbol], active: true });
  }));
  return { spawn, enemies, pickups, button, door };
}

// Crea una partida nueva, en el nivel 1. Reiniciar el juego es simplemente volver a llamar a esta función.
export function createGame() {
  const { spawn, enemies, pickups, button, door } = readLevel(0);
  // Esto es `game`, todo lo que hay que recordar de una partida. status puede valer:
  // 'ready' (sin empezar), 'playing' (jugando), 'paused' (en pausa), 'won' (ganada) o 'lost' (perdida).
  // level empieza en 0 (el nivel 1).
  return { status: 'ready', level: 0, player: { ...spawn, yaw: LEVEL_YAW[0], pitch: 0, health: SETTINGS.maxHealth, shield: 0, ammo: SETTINGS.magazine, reserve: SETTINGS.reserve, hasKey: false }, enemies, pickups, button, door, kills: 0, elapsed: 0, reload: 0, fireCooldown: 0, notice: '', noticeTime: 0, result: '', events: [], enemyShots: [] };
}

// Pasa al nivel siguiente. Te llevas la vida, el escudo, las balas y la llave; el mapa y los enemigos son nuevos.
export function nextLevel(game) {
  const level = game.level + 1;
  const { spawn, enemies, pickups, button, door } = readLevel(level);
  // Si estabas recargando, la recarga sigue en el nivel nuevo.
  Object.assign(game, { level, enemies, pickups, button, door, kills: 0 });
  Object.assign(game.player, { ...spawn, yaw: LEVEL_YAW[level], pitch: 0 });
  game.enemyShots.length = 0;
  announce(game, `Nivel ${level + 1}: abre la puerta con la llave`, 3);
}

// core.js no sabe nada de sonidos: solo apunta en una lista lo que ha pasado, y main.js pone el sonido.
// Sucesos que la interfaz puede reproducir (sonidos): 'health', 'ammo', 'shield', 'key' y 'door'.
function emit(game, name) {
  game.events.push(name);
}

// Enseña un mensaje en pantalla durante `duration` segundos.
export function announce(game, message, duration = 2) {
  game.notice = message;
  game.noticeTime = duration;
}

// Empieza a recargar. Devuelve false si no se puede: no estás jugando, ya estás recargando,
// la pistola está llena o no queda reserva. Las balas se meten después, en updateGame.
export function startReload(game) {
  if (game.status !== 'playing' || game.reload > 0 || game.player.ammo === SETTINGS.magazine || game.player.reserve === 0) return false;
  game.reload = SETTINGS.reloadSeconds;
  announce(game, 'Recargando...', SETTINGS.reloadSeconds);
  return true;
}

// Lo que te falta para salir, en pocas palabras: lo usan los avisos de «sin munición».
export function objective(game) {
  if (game.level === 0 && !game.player.hasKey) return 'busca la llave';
  if (game.button && !game.button.pressed) return 'pulsa el botón';
  return 'corre a la puerta';
}

// Intenta gastar una bala. Devuelve true si el disparo sale.
// Aquí no se mira si le has dado a alguien: eso lo calcula scene.js, en shoot().
export function fire(game) {
  if (game.status !== 'playing' || game.reload > 0 || game.fireCooldown > 0) return false;
  if (game.player.ammo <= 0) {
    const boxesLeft = game.pickups.some((item) => item.active && item.type === 'ammo');
    announce(game, game.player.reserve ? 'Pulsa R para recargar' : boxesLeft ? 'Busca una caja de munición' : `Sin munición: ${objective(game)}`);
    return false;
  }
  game.player.ammo--;
  game.fireCooldown = SETTINGS.fireDelay;
  return true;
}

// Le quita un punto de vida al enemigo número `id`. Las bajas no hacen ganar: se gana saliendo por la puerta.
export function hitEnemy(game, id) {
  const enemy = game.enemies.find((entry) => entry.id === id);
  if (game.status !== 'playing' || !enemy || enemy.hp <= 0) return false;
  enemy.hp--;
  if (!enemy.hp) {
    game.kills++;
    announce(game, `Enemigo eliminado: ${game.kills} de ${game.enemies.length}`);
  }
  return true;
}

// Te hacen `amount` de daño. Primero se lo come el escudo y lo que sobre te quita vida.
// Ejemplo: tienes 10 de escudo y te hacen 15 -> pierdes los 10 de escudo y 5 de vida.
export function damagePlayer(game, amount) {
  if (game.status !== 'playing') return;
  const absorbed = Math.min(game.player.shield, amount);
  game.player.shield -= absorbed;
  game.player.health = Math.max(0, game.player.health - (amount - absorbed));
  if (!game.player.health) {
    game.status = 'lost';
    game.result = 'Te has quedado sin vida. Puedes volver a intentarlo.';
  }
}

// Si estás a menos de 1 metro de un objeto, lo recoges.
// Si no lo necesitas (un botiquín con la vida llena, por ejemplo), se queda en el suelo.
function collect(game) {
  for (const item of game.pickups) {
    if (!item.active || Math.hypot(item.x - game.player.x, item.z - game.player.z) > 1) continue;
    if (item.type === 'health') {
      if (game.player.health >= SETTINGS.maxHealth) continue;
      const restored = Math.min(SETTINGS.healthPickup, SETTINGS.maxHealth - game.player.health);
      game.player.health += restored;
      announce(game, `Botiquín: +${restored} de vida`);
      emit(game, 'health');
    } else if (item.type === 'ammo') {
      if (game.player.ammo === SETTINGS.magazine && game.player.reserve === SETTINGS.maxReserve) continue;
      game.player.ammo = SETTINGS.magazine;
      game.player.reserve = SETTINGS.maxReserve;
      game.reload = 0;
      announce(game, 'Munición completa');
      emit(game, 'ammo');
    } else if (item.type === 'shield') {
      if (game.player.shield >= SETTINGS.maxShield) continue;
      const restored = Math.min(SETTINGS.shieldPickup, SETTINGS.maxShield - game.player.shield);
      game.player.shield += restored;
      announce(game, `Escudo: +${restored}`);
      emit(game, 'shield');
    } else if (item.type === 'key') {
      game.player.hasKey = true;
      announce(game, `Tienes la llave: ${objective(game)}`, 3);
      emit(game, 'key');
    }
    // Ya está recogido: desaparece del nivel.
    item.active = false;
  }
}

// Al pisar el botón se abre la puerta del nivel 1 (no hace falta la llave para pulsarlo).
function pressButton(game) {
  const { button, door, player } = game;
  if (!button || button.pressed || Math.hypot(button.x - player.x, button.z - player.z) > 1.1) return;
  button.pressed = true;
  if (door) door.open = true;
  emit(game, 'door');
  announce(game, player.hasKey ? 'Se ha abierto la puerta: ¡búscala!' : 'Se ha abierto la puerta, pero te falta la llave', 3);
}

// Al llegar delante de la puerta:
//   - nivel con botón: si está abierta y tienes la llave, pasas al siguiente nivel;
//   - último nivel: la llave la abre y escapas.
// La puerta está en una casilla de pared. «Delante» quiere decir pegado al muro (front)
// y sin salirse del ancho del hueco (side): desde el muro de al lado no se entra.
function reachDoor(game) {
  const { door, player } = game;
  if (!door) return;
  const dx = player.x - (door.x + door.nx * TILE / 2);
  const dz = player.z - (door.z + door.nz * TILE / 2);
  const front = dx * door.nx + dz * door.nz;
  const side = Math.abs(dx * door.nz - dz * door.nx);
  if (front > SETTINGS.radius + 0.3 || side > DOOR_WIDTH / 2) return;
  const last = game.level === LEVEL_COUNT - 1;
  if (!last && !door.open) return announce(game, 'La puerta está cerrada: busca el botón', 1);
  if (!player.hasKey) return announce(game, last ? 'Esta puerta se abre con la llave' : 'Te falta la llave: la necesitarás en el siguiente nivel', 1);
  if (!last) return nextLevel(game);
  door.open = true;
  emit(game, 'door');
  game.status = 'won';
  game.result = 'Has abierto la última puerta con la llave y has escapado.';
}

// Un tirador espera quieto. Si ve al jugador, apunta un momento y dispara cada `shooterDelay` segundos.
// Acierta el 67 % de las veces si el jugador está quieto; moverse lo hace mucho más difícil.
// Cada disparo se anota en `game.enemyShots` para dibujarlo.
function shooterTurn(game, enemy, dt, input) {
  const distance = Math.hypot(game.player.x - enemy.x, game.player.z - enemy.z);
  if (distance > SETTINGS.shooterRange || !lineOfSight(enemy, game.player)) { enemy.aim = 0; return; }
  // aim = cuántos segundos lleva viéndote. No dispara hasta que ha apuntado un rato.
  enemy.aim += dt;
  if (enemy.aim < SETTINGS.shooterAim || enemy.cooldown > 0) return;
  enemy.cooldown = SETTINGS.shooterDelay;
  const moving = Boolean(input.forward || input.backward || input.left || input.right);
  // Por cuánto se multiplica su puntería: por 1 si estás quieto, por menos si andas y por menos aún si corres.
  const movement = !moving ? 1 : input.sprint ? SETTINGS.shooterVsSprinting : SETTINGS.shooterVsWalking;
  // roll() da un número al azar entre 0 y 1. Si sale por debajo de la probabilidad, te da.
  const hit = dice.roll() < SETTINGS.shooterAccuracy * movement;
  game.enemyShots.push({ id: enemy.id, hit });
  if (hit) damagePlayer(game, SETTINGS.shooterDamage);
}

// ★ LA FUNCIÓN MÁS IMPORTANTE ★
// main.js la llama en cada fotograma y ella hace avanzar la partida un poquito.
//   input = qué teclas están pulsadas
//   dt    = segundos desde el fotograma anterior (unos 0.016)
// Las velocidades se multiplican por dt para que el juego vaya igual de rápido
// en un ordenador lento que en uno rápido.
export function updateGame(game, input, dt) {
  if (game.status !== 'playing') return;
  // Nunca se cuentan más de 0.05 s de golpe, por si el navegador se ha quedado colgado un momento.
  dt = Math.max(0, Math.min(dt, 0.05));
  // 1) Los relojes: tiempo de partida, espera para volver a disparar y tiempo que le queda al mensaje.
  game.elapsed += dt;
  game.fireCooldown = Math.max(0, game.fireCooldown - dt);
  game.noticeTime = Math.max(0, game.noticeTime - dt);
  // 2) Si estás recargando y se acaba el tiempo, pasan balas de la reserva a la pistola.
  if (game.reload > 0) {
    game.reload = Math.max(0, game.reload - dt);
    if (game.reload === 0) {
      const amount = Math.min(SETTINGS.magazine - game.player.ammo, game.player.reserve);
      game.player.ammo += amount;
      game.player.reserve -= amount;
      announce(game, 'Arma recargada', 0.6);
    }
  }
  // 3) Te mueves tú.
  // forward vale 1 si vas hacia delante, -1 hacia atrás y 0 si nada. sideways, igual con derecha e izquierda.
  const forward = Number(input.forward || false) - Number(input.backward || false);
  const sideways = Number(input.right || false) - Number(input.left || false);
  // Se divide por length para que en diagonal (W + D) no vayas más rápido.
  const length = Math.hypot(forward, sideways) || 1;
  const speed = (input.sprint ? SETTINGS.sprint : SETTINGS.speed) * dt / length;
  const { yaw } = game.player;
  // yaw es hacia dónde miras. El seno y el coseno convierten «hacia delante» en metros de x y de z.
  moveBody(game.player, (-Math.sin(yaw) * forward + Math.cos(yaw) * sideways) * speed, (-Math.cos(yaw) * forward - Math.sin(yaw) * sideways) * speed);
  // 4) ¿Has recogido algo? ¿Has pisado el botón? ¿Has llegado a la puerta?
  collect(game);
  pressButton(game);
  reachDoor(game);
  if (game.status !== 'playing') return;
  // 5) Le toca a cada enemigo que siga vivo. Los tiradores disparan; los perseguidores andan y pegan.
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0) continue;
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);
    if (enemy.type === 'shooter') {
      shooterTurn(game, enemy, dt, input);
      if (game.status !== 'playing') break;
      continue;
    }
    // De aquí al final del bucle, solo llegan los perseguidores.
    enemy.pathTimer -= dt;
    const distance = Math.hypot(game.player.x - enemy.x, game.player.z - enemy.z);
    if (distance > 1.05) {
      // Calcular el camino cuesta, así que solo se recalcula cada 0.6 segundos.
      if (enemy.pathTimer <= 0) {
        enemy.path = findPath(enemy, game.player);
        enemy.pathTimer = 0.6;
      }
      // Seguir centros de casilla evita cortar esquinas en las colisiones.
      let target = enemy.path[0];
      if (target && Math.hypot(target.x - enemy.x, target.z - enemy.z) < 0.12) {
        enemy.path.shift();
        target = enemy.path[0];
      }
      // Si está en tu casilla, o cerca y te ve, se olvida del camino y va directo a por ti.
      const sameCell = cellAt(enemy.x, enemy.z).col === cellAt(game.player.x, game.player.z).col && cellAt(enemy.x, enemy.z).row === cellAt(game.player.x, game.player.z).row;
      if (sameCell || (distance < 4 && lineOfSight(enemy, game.player))) target = game.player;
      // Da un paso hacia su objetivo.
      if (target) {
        const dx = target.x - enemy.x;
        const dz = target.z - enemy.z;
        const norm = Math.hypot(dx, dz) || 1;
        const step = Math.min(norm, SETTINGS.enemySpeed * dt);
        moveBody(enemy, dx / norm * step, dz / norm * step, SETTINGS.enemyRadius);
      }
    }
    // Te pega si está cerca, te ve y ya ha pasado la espera desde su último golpe.
    if (distance < 1.3 && enemy.cooldown <= 0 && lineOfSight(enemy, game.player)) {
      damagePlayer(game, SETTINGS.enemyDamage);
      enemy.cooldown = SETTINGS.attackDelay;
      if (game.status !== 'playing') break;
    }
  }
  // 6) Que nadie se quede metido dentro de otro.
  separateBodies(game);
}
