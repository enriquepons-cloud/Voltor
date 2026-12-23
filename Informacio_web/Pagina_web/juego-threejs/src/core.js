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
import { ESCENARIS } from './escenaris.js';
// Metros que mide de lado una casilla. En los niveles de bloques son 3 m; en los escenarios de Eric,
// las casillas son pequeñas (solo sirven para que los enemigos busquen el camino). Cambia con el nivel.
export let TILE = 3;
// Cada nivel, dibujado con letras. Cada línea es una fila y cada letra, una casilla.
// Si cambias una letra, cambias el nivel:
//   #  pared                        .  suelo libre
//   P  donde empiezas               E  enemigo que te persigue
//   T  enemigo quieto que dispara   A  munición
//   H  botiquín                     S  escudo
//   K  llave                        B  botón que abre la puerta
//   D  puerta de salida (en la pared de fuera)   J  el casero (el jefe final)
const LEVEL_MAPS = [
  // Nivel 2: coge la llave, pulsa el botón y sal por la puerta que se abre.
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
  // Nivel 3: la puerta del sur se abre con la llave de este nivel y lleva a la cueva del casero.
  [
    '#################',
    '#P..#.....A..#..#',
    '#...#..T.....#..#',
    '#...#....##.....#',
    '#.S.....###..E..#',
    '#...#....#......#',
    '##.##..A.#.T..H.#',
    '#.......##.###.##',
    '#..E..K.#.......#',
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
// Ancho del hueco de las puertas de los niveles de bloques, en metros (scene.js dibuja el hueco con esta medida).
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
const BLOCK_PLACEMENTS = [[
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

// ----- LOS NIVELES -----
// Hay dos clases de nivel:
//   - de bloques: un mapa de letras (LEVEL_MAPS) con casillas de 3 m;
//   - escenario: un modelo de Eric (Pis o SalaBoss). Sus paredes vienen de src/escenaris.js y las cosas
//     se colocan en metros (x, z). `symbol` usa las mismas letras que los mapas.
// door.kind: 'button' (la abre el botón y además hace falta la llave) o 'key' (la abre la llave).
// Cada nivel con puerta tiene su propia llave: la del nivel anterior se gasta al abrir su puerta.
// Los objetos (A, H, S, K) no se quedan donde están escritos: cada partida se reparten al azar (ver scatter).
// En la cueva no hay puerta: se gana al derrotar al casero.
// Los muebles de un escenario llevan x, z en metros (no se pegan solos a la pared).
export const LEVELS = Object.freeze([
  {
    name: 'El piso',
    // La historia: lo que se lee al entrar en el nivel y al coger su llave.
    story: 'Carta del casero: el alquiler sube 1.000 €. No pienso irme de mi piso.',
    keyStory: 'Las llaves de casa. Es hora de hacerle una visita al casero.',
    scenario: 'pis', cell: 0.25, height: 2.5,
    spawn: { x: 2.35, z: 3.1 }, yaw: -Math.PI / 2,
    things: [
      { symbol: 'E', x: 5.4, z: 9.3 }, { symbol: 'E', x: 9.4, z: 5.4 }, { symbol: 'T', x: 10.5, z: 1.5 },
      { symbol: 'A', x: 5.76, z: 4.25 }, { symbol: 'H', x: 6.1, z: 0.9 }, { symbol: 'S', x: 8.35, z: 9 },
      { symbol: 'K', x: 9.2, z: 9.5 },
    ],
    // La puerta de la entrada: en la pared del sur del recibidor, mirando hacia dentro (-z). Se abre con la llave.
    door: { fx: 5.76, fz: 12.18, nx: 0, nz: -1, width: 0.9, kind: 'key' },
    props: [
      { type: 'armario', x: 2.35, z: 0.5, turn: 0 },
      { type: 'sofa', x: 0.65, z: 7.6, turn: 1 },
      { type: 'mesa', x: 3.4, z: 7.6, turn: 0, display: { model: 'Llibre/llibre.glb', height: 0.09, width: 0.45 } },
      { type: 'sillon', x: 8.3, z: 1.1, turn: 0 },
      { type: 'libroFeminista', x: 9.2, z: 3.1, turn: 2 },
    ],
  },
  {
    name: 'Sector 7', map: LEVEL_MAPS[0], placements: BLOCK_PLACEMENTS[0], yaw: 0, door: 'button',
    story: 'Sector 7: los matones del casero vigilan sus pisos vacíos.',
    keyStory: 'Una llave con el sello del casero.',
  },
  {
    name: 'Sector 8', map: LEVEL_MAPS[1], placements: BLOCK_PLACEMENTS[1], yaw: Math.PI, door: 'key',
    story: 'Sector 8: el casero se esconde debajo de este edificio.',
    keyStory: 'La llave de la cueva del casero.',
  },
  {
    name: 'La cueva del casero',
    story: 'La cueva del casero. Ha venido a cobrar: o él o mi piso.',
    scenario: 'boss', cell: 0.5, height: 9,
    // Entras por el hueco del este y miras hacia el oeste, donde espera el casero.
    spawn: { x: 23.4, z: 4.9 }, yaw: Math.PI / 2,
    things: [
      { symbol: 'B', x: 19.8, z: 4.9 },
      { symbol: 'J', x: 5.5, z: 7.6 }, { symbol: 'T', x: 12.6, z: 1.4 }, { symbol: 'T', x: 12.6, z: 13.8 },
      // La munición de la cueva vuelve a salir a los 10 s: sin balas no se podría vencer al casero.
      { symbol: 'A', x: 18, z: 1.6, respawn: 10 }, { symbol: 'A', x: 18, z: 13.6, respawn: 10 }, { symbol: 'H', x: 7, z: 2 },
      { symbol: 'H', x: 7, z: 13.2 }, { symbol: 'S', x: 15, z: 7.6 },
    ],
    door: null,
    // Hueco de la pared del este por donde se entra (scene.js lo tapa de negro, como un túnel).
    gap: { x: 25, z: 3.4, sizeX: 0.4, sizeZ: 3.3, height: 4.3 },
    props: [],
  },
]);
export const LEVEL_COUNT = LEVELS.length;
// El mapa del nivel que se está jugando. Cambia al pasar de nivel (con useLevel, más abajo).
// En un escenario, MAP se calcula: '#' donde no cabe un enemigo y '.' donde sí (para buscar caminos).
export let MAP = LEVEL_MAPS[0];
// Paredes del escenario actual (líneas [x1, z1, x2, z2]); null en los niveles de bloques.
let WALLS = null;
// Tamaño del escenario actual en metros (fuera de él no se puede estar).
let AREA = null;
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
  // El perseguidor avisa antes de pegar: echa el cuerpo atrás `chaserWindup` segundos. Si te apartas a tiempo, falla.
  // Con un solo punto de vida se enfada y corre más: su velocidad se multiplica por `rageSpeed`.
  chaserWindup: 0.3, rageSpeed: 1.4,
  // Al recibir un disparo, perseguidores y tiradores se quedan aturdidos este rato. El casero no se inmuta.
  staggerSeconds: 0.18,
  // El casero: grande, lento, pega fuerte pero despacio, llega más lejos y aguanta doce impactos.
  bossHealth: 12, bossSpeed: 2.1, bossDamage: 20, bossReach: 1.9, bossAttackDelay: 1.3,
  // Tiradores: no se mueven; te lanzan un maletín si te ven, con un retraso al verte.
  // Puntería: 67 % con el jugador quieto; caminando acierta la mitad y corriendo, mucho menos.
  shooterRange: 16, shooterAim: 0.6, shooterDelay: 1.5, shooterDamage: 8,
  shooterAccuracy: 0.67, shooterVsWalking: 0.5, shooterVsSprinting: 0.35,
  // El maletín vuela a 12 m/s hacia donde estabas al lanzarlo: si te apartas a tiempo, no te da.
  // Te da si pasa a menos de `briefcaseRadius` de tu cuerpo. Se para al chocar con una pared o un mueble.
  briefcaseSpeed: 12, briefcaseRadius: 0.25,
});
// Dado de la puntería de los tiradores. Está fuera de `game` para que el estado siga siendo copiable; las pruebas lo sustituyen.
// `spot` sortea dónde aparecen los objetos de cada nivel (las pruebas también pueden sustituirlo).
export const dice = { roll: Math.random, spot: Math.random };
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
  const sideways = placement.turn % 2 === 1;
  const half = { halfX: (sideways ? info.size[1] : info.size[0]) / 2, halfZ: (sideways ? info.size[0] : info.size[1]) / 2 };
  // En un escenario el mueble ya viene en metros: se pone tal cual.
  if (placement.x !== undefined) return Object.freeze({ ...placement, ...cellAt(placement.x, placement.z), ...half });
  const { x, z } = center(placement.col, placement.row);
  // Los ángulos van en radianes: Math.PI / 2 es un cuarto de vuelta, o sea 90 grados.
  const yaw = placement.turn * Math.PI / 2;
  // Si está girado 90 o 270 grados, su ancho pasa a ser su fondo y al revés.
  const push = info.wall ? info.size[1] / 2 - TILE / 2 : 0; // hacia la pared de atrás
  return Object.freeze({
    ...placement,
    x: x + Math.round(Math.sin(yaw)) * push,
    z: z + Math.round(Math.cos(yaw)) * push,
    // Se guarda la mitad del ancho y la mitad del fondo: así es fácil saber si un punto está dentro.
    ...half,
  });
}));
// Los muebles del nivel actual y, de ellos, solo los que chocan (los libros del suelo no).
export let PROPS = [];
let SOLID_PROPS = [];
// Cambia de nivel: a partir de aquí, TILE, MAP, PROPS y las paredes son los del nivel `index`
// (solo hay una partida a la vez).
function useLevel(index) {
  const level = LEVELS[index];
  if (level.scenario) {
    const scenario = ESCENARIS[level.scenario];
    TILE = level.cell;
    WALLS = scenario.walls;
    AREA = { width: scenario.width, depth: scenario.depth };
    PROPS = placeProps(level.props);
    SOLID_PROPS = PROPS.filter((prop) => PROP_TYPES[prop.type].solid);
    // Casillas para buscar caminos: libres solo si un enemigo cabe en su centro sin tocar nada.
    MAP = [];
    for (let row = 0; row < Math.ceil(AREA.depth / TILE); row++) {
      let line = '';
      for (let col = 0; col < Math.ceil(AREA.width / TILE); col++) {
        const { x, z } = center(col, row);
        line += canOccupy(x, z, SETTINGS.enemyRadius) ? '.' : '#';
      }
      MAP.push(line);
    }
  } else {
    TILE = 3;
    WALLS = null;
    AREA = null;
    MAP = level.map;
    PROPS = placeProps(level.placements);
    SOLID_PROPS = PROPS.filter((prop) => PROP_TYPES[prop.type].solid);
  }
}
// ¿El segmento de pared [x1, z1, x2, z2] está a menos de `radius` del punto (x, z)?
function touchesWall([x1, z1, x2, z2], x, z, radius) {
  // Descarte rápido: el punto está lejos de la caja que envuelve la línea.
  if (x < Math.min(x1, x2) - radius || x > Math.max(x1, x2) + radius || z < Math.min(z1, z2) - radius || z > Math.max(z1, z2) + radius) return false;
  // Punto de la línea más cercano al centro del círculo (t va de 0 a 1 a lo largo de la línea).
  const dx = x2 - x1;
  const dz = z2 - z1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)));
  return (x - (x1 + dx * t)) ** 2 + (z - (z1 + dz * t)) ** 2 < radius ** 2;
}
// ¿Se cruzan las líneas a-b y c-d? (Producto vectorial: cada línea deja los extremos de la otra a lados distintos.)
function crosses(ax, az, bx, bz, [cx, cz, dx, dz]) {
  const side = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  const d1 = side(cx, cz, dx, dz, ax, az);
  const d2 = side(cx, cz, dx, dz, bx, bz);
  const d3 = side(ax, az, bx, bz, cx, cz);
  const d4 = side(ax, az, bx, bz, dx, dz);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
useLevel(0);
// ¿El punto (x, z) está dentro de algún mueble sólido?
const insideProp = (x, z) => SOLID_PROPS.some((prop) => Math.abs(x - prop.x) < prop.halfX && Math.abs(z - prop.z) < prop.halfZ);
// Para buscar caminos: una casilla con un mueble sólido se rodea.
const blockedAt = (col, row) => wallAt(col, row) || SOLID_PROPS.some((prop) => prop.col === col && prop.row === row);

// ¿Se puede estar en el punto (x, z) sin chocar? Esto son las COLISIONES.
// Visto desde arriba, el jugador y los enemigos son un círculo,
// y las paredes y los muebles son rectángulos.
export function canOccupy(x, z, radius = SETTINGS.radius) {
  if (WALLS) {
    // Escenario de Eric: dentro de su área y sin tocar ninguna línea de pared.
    if (x < radius || z < radius || x > AREA.width - radius || z > AREA.depth - radius) return false;
    if (WALLS.some((wall) => touchesWall(wall, x, z, radius))) return false;
  } else for (let row = Math.floor((z - radius) / TILE); row <= Math.floor((z + radius) / TILE); row++) {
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
  // Escenario: no se ve si la línea cruza alguna pared (los muebles se miran igual que en los bloques).
  if (WALLS && WALLS.some((wall) => crosses(from.x, from.z, to.x, to.z, wall))) return false;
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 0.15));
  for (let i = 0; i <= steps; i++) {
    // i / steps va de 0 (principio de la línea) a 1 (final de la línea).
    const x = from.x + (to.x - from.x) * i / steps;
    const z = from.z + (to.z - from.z) * i / steps;
    const { col, row } = cellAt(x, z);
    if ((!WALLS && wallAt(col, row)) || insideProp(x, z)) return false;
  }
  return true;
}

// ¿Un enemigo puede ir en línea recta de `from` a `to` sin rozar nada? Se mira su círculo cada 10 cm.
// (Los demás enemigos no cuentan: a esos se les empuja.)
function clearWalk(from, to, radius = SETTINGS.enemyRadius) {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 0.1));
  for (let i = 1; i < steps; i++) {
    if (!canOccupy(from.x + (to.x - from.x) * i / steps, from.z + (to.z - from.z) * i / steps, radius)) return false;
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
      pushApart(alive[i], alive[j], (alive[i].body + alive[j].body) * 1.1, share);
    }
    // El jugador es el cuerpo `a`: con share 0 solo se mueve el enemigo; un tirador no se mueve, así que cede el jugador.
    pushApart(game.player, alive[i], SETTINGS.radius + alive[i].body, alive[i].type === 'shooter' ? 1 : 0);
  }
}

// Un enemigo nuevo según su letra: E = perseguidor, T = tirador quieto, J = el casero (jefe final).
// speed, damage y reach: lo rápido que va, lo que pega y desde qué distancia pega. body: lo «gordo» que es
// para no dejar que el jugador se le meta dentro (el casero es enorme).
function makeEnemy(id, symbol, position) {
  const kind = { E: 'chaser', T: 'shooter', J: 'boss' }[symbol];
  const hp = { chaser: SETTINGS.chaserHealth, shooter: SETTINGS.shooterHealth, boss: SETTINGS.bossHealth }[kind];
  const boss = kind === 'boss';
  return {
    id, type: kind, ...position, hp, cooldown: 0.8, aim: 0, path: [], pathTimer: 0,
    windup: 0, hurt: 0, enraged: false,
    speed: boss ? SETTINGS.bossSpeed : SETTINGS.enemySpeed,
    damage: boss ? SETTINGS.bossDamage : SETTINGS.enemyDamage,
    reach: boss ? SETTINGS.bossReach : 1.3,
    attackDelay: boss ? SETTINGS.bossAttackDelay : SETTINGS.attackDelay,
    ...(boss ? { specialTimer: 0.6, nextAttack: 'volley' } : {}),
    body: boss ? 0.7 : SETTINGS.enemyRadius,
  };
}

// Reparte los objetos al azar por sitios libres a los que se puede llegar andando desde el inicio.
// Ni encima del jugador, ni de un enemigo, ni del botón, ni pegados a otro objeto.
function scatter(pickups, spawn, taken) {
  const scenario = Boolean(WALLS);
  // Casillas a las que se llega desde el inicio (la misma «mancha de agua» que findPath).
  const start = cellAt(spawn.x, spawn.z);
  const seen = new Set([`${start.col},${start.row}`]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { col: queue[i].col + dx, row: queue[i].row + dz };
      if (blockedAt(next.col, next.row) || seen.has(`${next.col},${next.row}`)) continue;
      seen.add(`${next.col},${next.row}`);
      queue.push(next);
    }
  }
  // Separación mínima, en metros: del inicio, de lo que ya hay y entre objetos.
  const fromSpawn = scenario ? 2.5 : TILE * 2;
  const apart = scenario ? 1.6 : TILE;
  const used = [...taken];
  // Tampoco encima de un mueble, aunque sea de los que no chocan (los libros del suelo).
  const clearOfProps = (x, z) => PROPS.every((prop) => Math.abs(x - prop.x) > prop.halfX + 0.5 || Math.abs(z - prop.z) > prop.halfZ + 0.5);
  const spots = queue.map(({ col, row }) => center(col, row)).filter(({ x, z }) =>
    canOccupy(x, z, SETTINGS.radius + 0.15) && clearOfProps(x, z) && Math.hypot(x - spawn.x, z - spawn.z) >= fromSpawn);
  for (const item of pickups) {
    const free = spots.filter(({ x, z }) => used.every((other) => Math.hypot(x - other.x, z - other.z) >= apart));
    if (!free.length) continue; // no debería pasar: entonces se queda donde estaba escrito
    const spot = free[Math.min(free.length - 1, Math.floor(dice.spot() * free.length))];
    Object.assign(item, { x: spot.x, z: spot.z });
    used.push(spot);
  }
}

// Prepara el nivel número `level`: el jugador, los enemigos, los objetos, el botón y la puerta.
// En los niveles de bloques se lee el MAP letra a letra; en los escenarios, la lista `things`.
function readLevel(level) {
  useLevel(level);
  const info = LEVELS[level];
  const enemies = [];
  const pickups = [];
  let spawn = info.spawn;
  let button = null;
  let door = null;
  const place = (symbol, position, extra = {}) => {
    if (symbol === 'P') spawn = position;
    if (symbol === 'E' || symbol === 'T' || symbol === 'J') enemies.push(makeEnemy(enemies.length, symbol, position));
    // B = botón de la puerta o del combate final.
    if (symbol === 'B') button = { ...position, pressed: false };
    // K = llave. A = munición, H = botiquín, S = escudo.
    const pickupTypes = { A: 'ammo', H: 'health', S: 'shield', K: 'key' };
    if (pickupTypes[symbol]) pickups.push({ id: pickups.length, ...position, type: pickupTypes[symbol], active: true, respawn: extra.respawn || 0, timer: 0 });
  };
  if (info.scenario) {
    info.things.forEach(({ symbol, x, z, respawn }) => place(symbol, { x, z }, { respawn }));
    // (fx, fz) = centro de la puerta en la cara de la pared; (nx, nz) = hacia dónde mira (hacia la sala).
    if (info.door) door = { ...info.door, open: false };
  } else {
    MAP.forEach((line, row) => [...line].forEach((symbol, col) => {
      const position = center(col, row);
      place(symbol, position);
      // D = puerta. (nx, nz) apunta hacia la casilla libre que tiene delante: por ahí se llega a ella.
      if (symbol === 'D') {
        const [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => !wallAt(col + dx, row + dz));
        door = { ...position, col, row, nx, nz, fx: position.x + nx * TILE / 2, fz: position.z + nz * TILE / 2, width: DOOR_WIDTH, kind: info.door, open: false };
      }
    }));
  }
  // Los sitios ocupados: enemigos, botón y la entrada de la puerta.
  const taken = [...enemies, ...(button ? [button] : []), ...(door ? [{ x: door.fx + door.nx * 0.6, z: door.fz + door.nz * 0.6 }] : [])];
  scatter(pickups, spawn, taken);
  return { spawn, enemies, pickups, button, door };
}

// Crea una partida nueva. Reiniciar el juego es simplemente volver a llamar a esta función.
// `level` sirve para las pruebas (empezar en otro nivel); el juego empieza siempre en el 0 (el piso).
export function createGame(level = 0) {
  const { spawn, enemies, pickups, button, door } = readLevel(level);
  // Esto es `game`, todo lo que hay que recordar de una partida. status puede valer:
  // 'ready' (sin empezar), 'playing' (jugando), 'paused' (en pausa), 'won' (ganada) o 'lost' (perdida).
  // level empieza en 0 (el nivel 1).
  const game = { status: 'ready', level, player: { ...spawn, yaw: LEVELS[level].yaw, pitch: 0, health: SETTINGS.maxHealth, shield: 0, ammo: SETTINGS.magazine, reserve: SETTINGS.reserve, hasKey: false }, enemies, pickups, button, door, kills: 0, elapsed: 0, reload: 0, fireCooldown: 0, notice: '', noticeTime: 0, story: '', storyTime: 0, result: '', events: [], enemyShots: [], briefcases: [], thrown: 0 };
  // Al empezar se cuenta la historia del nivel (se ve arriba en cuanto se pulsa Jugar).
  tell(game, levelStory(game), 7);
  return game;
}

// La frase de la historia del nivel y, detrás, lo que hay que hacer.
function levelStory(game) {
  const goal = objective(game);
  return `${LEVELS[game.level].story} Objetivo: ${goal}.`;
}

// Pasa al nivel siguiente. Te llevas la vida, el escudo y las balas; el mapa, los enemigos y la llave son nuevos
// (la llave del nivel anterior se ha quedado en su puerta).
export function nextLevel(game) {
  const level = game.level + 1;
  const { spawn, enemies, pickups, button, door } = readLevel(level);
  // Si estabas recargando, la recarga sigue en el nivel nuevo.
  Object.assign(game, { level, enemies, pickups, button, door, kills: 0 });
  Object.assign(game.player, { ...spawn, yaw: LEVELS[level].yaw, pitch: 0, hasKey: false });
  game.enemyShots.length = 0;
  game.briefcases.length = 0;
  // Los avisos del nivel anterior (por ejemplo, «Tienes la llave») ya no valen.
  announce(game, '', 0);
  tell(game, levelStory(game), 7);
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

// Cuenta un trozo de la historia: se ve arriba de la pantalla, en grande, aparte de los avisos.
export function tell(game, message, duration = 6) {
  game.story = message;
  game.storyTime = duration;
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
  if (!game.door) return game.button?.pressed ? 'derrota al casero' : 'pisa el botón rojo para empezar el combate';
  if (!game.player.hasKey) return 'busca la llave';
  if (game.button && !game.button.pressed) return 'pulsa el botón';
  return game.door.kind === 'key' ? 'abre la puerta con la llave' : 'corre a la puerta';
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
  if (waitingForBoss(game)) {
    announce(game, 'Pisa el botón rojo para empezar el combate');
    return false;
  }
  enemy.hp--;
  // El impacto le corta lo que estuviera haciendo: el golpe del perseguidor o la puntería del tirador.
  enemy.hurt = SETTINGS.staggerSeconds;
  enemy.windup = 0;
  enemy.aim = 0;
  enemy.enraged = enemy.type === 'chaser' && enemy.hp === 1;
  if (!enemy.hp) {
    game.kills++;
    announce(game, `Enemigo eliminado: ${game.kills} de ${game.enemies.length}`);
    // El casero es el último enemigo del juego: al derrotarlo, se gana.
    if (enemy.type === 'boss') {
      game.status = 'won';
      game.result = 'Has derrotado al casero: el alquiler se queda como estaba y el piso sigue siendo tuyo.';
    }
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
    game.result = 'Te has quedado sin vida y el casero se sale con la suya. Puedes volver a intentarlo.';
  }
}

// Si estás a menos de 1 metro de un objeto, lo recoges.
// Si no lo necesitas (un botiquín con la vida llena, por ejemplo), se queda en el suelo.
function collect(game, dt) {
  for (const item of game.pickups) {
    // Un objeto que vuelve: cuando se acaba su espera, reaparece.
    if (!item.active && item.timer > 0) {
      item.timer -= dt;
      if (item.timer <= 0) item.active = true;
    }
    // Hay que estar a menos de 1 m y sin pared en medio (los tabiques del piso son finos).
    if (!item.active || Math.hypot(item.x - game.player.x, item.z - game.player.z) > 1 || !lineOfSight(game.player, item)) continue;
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
      tell(game, LEVELS[game.level].keyStory, 5);
      announce(game, `Tienes la llave. Ahora, ${objective(game)}.`, 4);
      emit(game, 'key');
    }
    // Ya está recogido: desaparece del nivel. Si es de los que vuelven (la munición de la cueva), vuelve al rato.
    item.active = false;
    if (item.respawn) item.timer = item.respawn;
  }
}

// Al pisar el botón se abre la puerta del nivel 1 (no hace falta la llave para pulsarlo).
function pressButton(game) {
  const { button, door, player } = game;
  if (!button || button.pressed || Math.hypot(button.x - player.x, button.z - player.z) > 1.1) return;
  button.pressed = true;
  if (!door) {
    emit(game, 'door');
    tell(game, 'Derrota al casero. Esquiva los maletines y sus embestidas.', 2);
    return;
  }
  door.open = true;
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
  const dx = player.x - door.fx;
  const dz = player.z - door.fz;
  const front = dx * door.nx + dz * door.nz;
  const side = Math.abs(dx * door.nz - dz * door.nx);
  if (front > SETTINGS.radius + 0.3 || side > door.width / 2) return;
  if (door.kind === 'button' && !door.open) return announce(game, 'La puerta está cerrada: busca el botón', 1);
  if (!player.hasKey) return announce(game, door.kind === 'key' ? 'Esta puerta se abre con la llave: búscala' : 'Te falta la llave de este nivel', 1);
  door.open = true;
  emit(game, 'door');
  nextLevel(game);
}

// El golpe de un perseguidor: primero avisa (windup) y, cuando se acaba el aviso, pega si sigues a su alcance.
// Devuelve true mientras avisa: entonces no anda.
function chaserAttack(game, enemy, dt, distance, sees) {
  if (enemy.windup > 0) {
    // Restar decimales deja restos minúsculos: por debajo de una millonésima ya cuenta como cero.
    enemy.windup = enemy.windup - dt < 1e-6 ? 0 : enemy.windup - dt;
    if (enemy.windup > 0) return true;
    // Desde que empieza un aviso hasta que empieza el siguiente pasan `attackDelay` segundos.
    enemy.cooldown = enemy.attackDelay - SETTINGS.chaserWindup;
    if (distance < enemy.reach && sees) damagePlayer(game, enemy.damage);
    return true;
  }
  if (distance >= enemy.reach || enemy.cooldown > 1e-6 || !sees) return false;
  enemy.windup = SETTINGS.chaserWindup;
  return true;
}

// Un tirador espera quieto. Si ve al jugador, apunta un momento y lanza un maletín cada `shooterDelay` segundos.
// El dado decide si el lanzamiento va bien (67 % con el jugador quieto, mucho menos si se mueve).
// Uno bueno va hacia donde está el jugador en ese momento; uno malo pasa de largo y no hace daño.
// Cada lanzamiento se anota en `game.enemyShots` (para la animación y el sonido) y el maletín, en `game.briefcases`.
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
  const angle = Math.atan2(game.player.x - enemy.x, game.player.z - enemy.z);
  launchBriefcase(game, enemy, angle + (hit ? 0 : (Math.random() < 0.5 ? -0.2 : 0.2)), distance, hit);
}

function launchBriefcase(game, enemy, angle, distance, hit) {
  game.enemyShots.push({ id: enemy.id, hit, projectile: game.thrown });
  game.briefcases.push({
    id: game.thrown++, from: enemy.id, x: enemy.x, z: enemy.z, dx: Math.sin(angle), dz: Math.cos(angle),
    // aimed: puede darte. distance: hasta dónde apuntaba (scene.js lo usa para dibujar la curva). travelled: lo que lleva.
    aimed: hit, distance: distance, travelled: 0,
  });
}

// Los maletines avanzan en línea recta, de 10 en 10 cm para no atravesar al jugador ni las paredes finas.
// Desaparecen al darte, al chocar con algo o cuando ya han pasado de largo.
function moveBriefcases(game, dt) {
  game.briefcases = game.briefcases.filter((item) => {
    const steps = Math.max(1, Math.ceil(SETTINGS.briefcaseSpeed * dt / 0.1));
    for (let i = 0; i < steps; i++) {
      const step = SETTINGS.briefcaseSpeed * dt / steps;
      item.x += item.dx * step;
      item.z += item.dz * step;
      item.travelled += step;
      if (item.aimed && Math.hypot(game.player.x - item.x, game.player.z - item.z) < SETTINGS.radius + SETTINGS.briefcaseRadius) {
        damagePlayer(game, SETTINGS.shooterDamage);
        return false;
      }
      if (!canOccupy(item.x, item.z, 0.05) || item.travelled > SETTINGS.shooterRange + 4) return false;
    }
    return true;
  });
}

function waitingForBoss(game) {
  return !game.door && game.button && !game.button.pressed;
}

// Durante el aviso se fija la dirección. El jugador puede apartarse antes del golpe.
// Devuelve true cuando el ataque sustituye al movimiento normal de este fotograma.
function bossTurn(game, boss, dt) {
  const dx = game.player.x - boss.x;
  const dz = game.player.z - boss.z;
  const distance = Math.hypot(dx, dz);
  if (!boss.special) {
    boss.specialTimer -= dt;
    if (boss.specialTimer > 0 || distance < boss.reach || !lineOfSight(boss, game.player)) return false;
    const type = boss.nextAttack;
    boss.special = { type, angle: Math.atan2(dx, dz), distance, time: 0.85 };
    tell(game, type === 'volley' ? '¡Tres maletines! Busca un hueco.' : '¡Embestida! Muévete a un lado.', 1.4);
    return true;
  }
  const attack = boss.special;
  attack.time -= dt;
  if (attack.time > 0) return true;
  if (attack.type === 'volley') {
    for (const offset of [-0.22, 0, 0.22]) {
      launchBriefcase(game, boss, attack.angle + offset, attack.distance, true);
    }
    boss.nextAttack = 'charge';
  } else {
    const step = 10 * dt;
    moveBody(boss, Math.sin(attack.angle) * step, Math.cos(attack.angle) * step, SETTINGS.enemyRadius);
    const hit = Math.hypot(game.player.x - boss.x, game.player.z - boss.z) < 1.25 && lineOfSight(boss, game.player);
    if (!hit && attack.time > -0.8) return true;
    if (hit) damagePlayer(game, boss.damage + 5);
    boss.nextAttack = 'volley';
    boss.pathTimer = 0;
  }
  boss.special = null;
  boss.specialTimer = 2.2;
  boss.cooldown = boss.attackDelay;
  return true;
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
  game.storyTime = Math.max(0, game.storyTime - dt);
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
  // 4) ¿Te da algún maletín? ¿Has recogido algo? ¿Has pisado el botón? ¿Has llegado a la puerta?
  moveBriefcases(game, dt);
  if (game.status !== 'playing') return;
  collect(game, dt);
  pressButton(game);
  reachDoor(game);
  if (game.status !== 'playing') return;
  if (waitingForBoss(game)) return;
  // 5) Le toca a cada enemigo que siga vivo. Los tiradores disparan; los perseguidores andan y pegan.
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0) continue;
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);
    // Aturdido por un disparo: pierde el turno (el casero, no: en él solo se ve el destello).
    if (enemy.hurt > 0) {
      enemy.hurt = Math.max(0, enemy.hurt - dt);
      if (enemy.type !== 'boss') continue;
    }
    if (enemy.type === 'boss' && bossTurn(game, enemy, dt)) {
      if (game.status !== 'playing') break;
      continue;
    }
    if (enemy.type === 'shooter') {
      shooterTurn(game, enemy, dt, input);
      if (game.status !== 'playing') break;
      continue;
    }
    // De aquí al final del bucle, solo llegan los perseguidores y el casero.
    enemy.pathTimer -= dt;
    const distance = Math.hypot(game.player.x - enemy.x, game.player.z - enemy.z);
    // Si está a punto de pegarte pero hay una pared en medio (los tabiques del piso son finos), sigue andando.
    const sees = lineOfSight(enemy, game.player);
    if (enemy.type === 'chaser' && chaserAttack(game, enemy, dt, distance, sees)) {
      if (game.status !== 'playing') break;
      continue;
    }
    if (distance > enemy.reach - 0.25 || !sees) {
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
      // «Directo» solo si su cuerpo entero cabe por todo el camino (si no, se quedaría atascado en una esquina).
      if ((sameCell && sees) || (distance < 4 && sees && clearWalk(enemy, game.player))) target = game.player;
      // Da un paso hacia su objetivo.
      if (target) {
        const dx = target.x - enemy.x;
        const dz = target.z - enemy.z;
        const norm = Math.hypot(dx, dz) || 1;
        const step = Math.min(norm, enemy.speed * (enemy.enraged ? SETTINGS.rageSpeed : 1) * dt);
        moveBody(enemy, dx / norm * step, dz / norm * step, SETTINGS.enemyRadius);
      }
    }
    // El casero pega sin avisar si estás cerca, te ve y ya ha pasado la espera desde su último golpe.
    if (enemy.type === 'boss' && distance < enemy.reach && enemy.cooldown <= 0 && sees) {
      damagePlayer(game, enemy.damage);
      enemy.cooldown = enemy.attackDelay;
      if (game.status !== 'playing') break;
    }
  }
  // 6) Que nadie se quede metido dentro de otro.
  separateBodies(game);
}
