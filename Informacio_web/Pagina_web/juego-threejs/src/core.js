// Reglas y colisiones independientes de WebGL, comprobables con node:test.
export const TILE = 3;
export const MAP = [
  '#################',
  '#...TS..#...A...#',
  '#.K.....#.......#',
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
];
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
const PLACEMENTS = [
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
];
export const SETTINGS = Object.freeze({
  radius: 0.3, eyeHeight: 1.6, speed: 4.8, sprint: 6.8,
  magazine: 5, reserve: 10, maxReserve: 10,
  maxHealth: 100, healthPickup: 25, maxShield: 50, shieldPickup: 10,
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
export const center = (col, row) => ({ x: (col + 0.5) * TILE, z: (row + 0.5) * TILE });
export const cellAt = (x, z) => ({ col: Math.floor(x / TILE), row: Math.floor(z / TILE) });
export const wallAt = (col, row) => !MAP[row]?.[col] || MAP[row][col] === '#';

// Posición y rectángulo de suelo de cada mueble (ya girado y pegado a su pared si corresponde).
export const PROPS = Object.freeze(PLACEMENTS.map((placement) => {
  const info = PROP_TYPES[placement.type];
  const { x, z } = center(placement.col, placement.row);
  const yaw = placement.turn * Math.PI / 2;
  const sideways = placement.turn % 2 === 1;
  const push = info.wall ? info.size[1] / 2 - TILE / 2 : 0; // hacia la pared de atrás
  return Object.freeze({
    ...placement,
    x: x + Math.round(Math.sin(yaw)) * push,
    z: z + Math.round(Math.cos(yaw)) * push,
    halfX: (sideways ? info.size[1] : info.size[0]) / 2,
    halfZ: (sideways ? info.size[0] : info.size[1]) / 2,
  });
}));
const SOLID_PROPS = PROPS.filter((prop) => PROP_TYPES[prop.type].solid);
const insideProp = (x, z) => SOLID_PROPS.some((prop) => Math.abs(x - prop.x) < prop.halfX && Math.abs(z - prop.z) < prop.halfZ);
// Para buscar caminos: una casilla con un mueble sólido se rodea.
const blockedAt = (col, row) => wallAt(col, row) || SOLID_PROPS.some((prop) => prop.col === col && prop.row === row);

export function canOccupy(x, z, radius = SETTINGS.radius) {
  for (let row = Math.floor((z - radius) / TILE); row <= Math.floor((z + radius) / TILE); row++) {
    for (let col = Math.floor((x - radius) / TILE); col <= Math.floor((x + radius) / TILE); col++) {
      if (!wallAt(col, row)) continue;
      const nearX = Math.max(col * TILE, Math.min(x, (col + 1) * TILE));
      const nearZ = Math.max(row * TILE, Math.min(z, (row + 1) * TILE));
      if ((x - nearX) ** 2 + (z - nearZ) ** 2 < radius ** 2) return false;
    }
  }
  for (const prop of SOLID_PROPS) {
    const nearX = Math.max(prop.x - prop.halfX, Math.min(x, prop.x + prop.halfX));
    const nearZ = Math.max(prop.z - prop.halfZ, Math.min(z, prop.z + prop.halfZ));
    if ((x - nearX) ** 2 + (z - nearZ) ** 2 < radius ** 2) return false;
  }
  return true;
}

// Subpasos impiden atravesar paredes incluso tras una caída de FPS.
export function moveBody(body, dx, dz, radius = SETTINGS.radius) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.5)));
  for (let step = 0; step < steps; step++) {
    if (canOccupy(body.x + dx / steps, body.z, radius)) body.x += dx / steps;
    if (canOccupy(body.x, body.z + dz / steps, radius)) body.z += dz / steps;
  }
}

export function lineOfSight(from, to) {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 0.15));
  for (let i = 0; i <= steps; i++) {
    const x = from.x + (to.x - from.x) * i / steps;
    const z = from.z + (to.z - from.z) * i / steps;
    const { col, row } = cellAt(x, z);
    if (wallAt(col, row) || insideProp(x, z)) return false;
  }
  return true;
}

// Búsqueda en anchura: todos los enemigos pueden rodear los muros y los muebles del sector.
export function findPath(from, to) {
  const start = cellAt(from.x, from.z);
  const goal = cellAt(to.x, to.z);
  const key = ({ col, row }) => `${col},${row}`;
  const queue = [start];
  const parents = new Map([[key(start), null]]);
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    if (key(current) === key(goal)) {
      const path = [];
      for (let node = current; parents.get(key(node)); node = parents.get(key(node))) path.unshift(center(node.col, node.row));
      return path;
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { col: current.col + dx, row: current.row + dz };
      // La casilla del jugador cuenta como alcanzable aunque tenga un mueble: él puede estar en el hueco libre.
      if ((!blockedAt(next.col, next.row) || key(next) === key(goal)) && !parents.has(key(next))) {
        parents.set(key(next), current);
        queue.push(next);
      }
    }
  }
  return [];
}

// Empuja el cuerpo `b` lejos de `a` si están más cerca de `minDistance`.
// Si ambos son enemigos se reparten el empuje; `share` es la parte que mueve `a`.
function pushApart(a, b, minDistance, share) {
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= minDistance) return;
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

export function createGame() {
  const enemies = [];
  const pickups = [];
  let spawn;
  let button = null;
  MAP.forEach((line, row) => [...line].forEach((symbol, col) => {
    const position = center(col, row);
    if (symbol === 'P') spawn = position;
    // E = perseguidor cuerpo a cuerpo, T = tirador que no se mueve.
    if (symbol === 'E' || symbol === 'T') enemies.push({ id: enemies.length, type: symbol === 'T' ? 'shooter' : 'chaser', ...position, hp: symbol === 'T' ? SETTINGS.shooterHealth : SETTINGS.chaserHealth, cooldown: 0.8, aim: 0, path: [], pathTimer: 0 });
    // B = botón de salida: con la llave se escapa del nivel.
    if (symbol === 'B') button = { ...position, pressed: false };
    // K = llave que abre la salida.
    const pickupTypes = { A: 'ammo', H: 'health', S: 'shield', K: 'key' };
    if (pickupTypes[symbol]) pickups.push({ id: pickups.length, ...position, type: pickupTypes[symbol], active: true });
  }));
  return { status: 'ready', player: { ...spawn, yaw: 0, pitch: 0, health: SETTINGS.maxHealth, shield: 0, ammo: SETTINGS.magazine, reserve: SETTINGS.reserve, hasKey: false }, enemies, pickups, button, kills: 0, elapsed: 0, reload: 0, fireCooldown: 0, notice: '', noticeTime: 0, result: '', events: [], enemyShots: [] };
}

// Sucesos que la interfaz puede reproducir (sonidos): 'health', 'ammo', 'shield', 'key' y 'door'.
function emit(game, name) {
  game.events.push(name);
}

export function announce(game, message, duration = 2) {
  game.notice = message;
  game.noticeTime = duration;
}

export function startReload(game) {
  if (game.status !== 'playing' || game.reload > 0 || game.player.ammo === SETTINGS.magazine || game.player.reserve === 0) return false;
  game.reload = SETTINGS.reloadSeconds;
  announce(game, 'Recargando...', SETTINGS.reloadSeconds);
  return true;
}

export function fire(game) {
  if (game.status !== 'playing' || game.reload > 0 || game.fireCooldown > 0) return false;
  if (game.player.ammo <= 0) {
    const boxesLeft = game.pickups.some((item) => item.active && item.type === 'ammo');
    announce(game, game.player.reserve ? 'Pulsa R para recargar' : boxesLeft ? 'Busca una caja de munición' : 'Corre al botón de salida');
    return false;
  }
  game.player.ammo--;
  game.fireCooldown = SETTINGS.fireDelay;
  return true;
}

export function hitEnemy(game, id) {
  const enemy = game.enemies.find((entry) => entry.id === id);
  if (game.status !== 'playing' || !enemy || enemy.hp <= 0) return false;
  enemy.hp--;
  if (!enemy.hp) {
    game.kills++;
    announce(game, `Enemigo eliminado: ${game.kills} de ${game.enemies.length}`);
    if (game.kills === game.enemies.length) {
      game.status = 'won';
      game.result = 'Has eliminado a todos los enemigos.';
    }
  }
  return true;
}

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
      announce(game, 'Tienes la llave: busca el botón de salida', 3);
      emit(game, 'key');
    }
    item.active = false;
  }
}

// Al llegar al botón con la llave se abre la salida y se gana; sin ella solo sale un aviso.
function pressButton(game) {
  const { button, player } = game;
  if (!button || button.pressed || Math.hypot(button.x - player.x, button.z - player.z) > 1.1) return;
  if (!player.hasKey) {
    announce(game, 'Necesitas la llave para activar el botón', 1);
    return;
  }
  button.pressed = true;
  emit(game, 'door');
  game.status = 'won';
  game.result = 'Has activado el botón con la llave y has escapado.';
}

// Un tirador espera quieto. Si ve al jugador, apunta un momento y dispara cada `shooterDelay` segundos.
// Acierta el 67 % de las veces si el jugador está quieto; moverse lo hace mucho más difícil.
// Cada disparo se anota en `game.enemyShots` para dibujarlo.
function shooterTurn(game, enemy, dt, input) {
  const distance = Math.hypot(game.player.x - enemy.x, game.player.z - enemy.z);
  if (distance > SETTINGS.shooterRange || !lineOfSight(enemy, game.player)) { enemy.aim = 0; return; }
  enemy.aim += dt;
  if (enemy.aim < SETTINGS.shooterAim || enemy.cooldown > 0) return;
  enemy.cooldown = SETTINGS.shooterDelay;
  const moving = Boolean(input.forward || input.backward || input.left || input.right);
  const movement = !moving ? 1 : input.sprint ? SETTINGS.shooterVsSprinting : SETTINGS.shooterVsWalking;
  const hit = dice.roll() < SETTINGS.shooterAccuracy * movement;
  game.enemyShots.push({ id: enemy.id, hit });
  if (hit) damagePlayer(game, SETTINGS.shooterDamage);
}

export function updateGame(game, input, dt) {
  if (game.status !== 'playing') return;
  dt = Math.max(0, Math.min(dt, 0.05));
  game.elapsed += dt;
  game.fireCooldown = Math.max(0, game.fireCooldown - dt);
  game.noticeTime = Math.max(0, game.noticeTime - dt);
  if (game.reload > 0) {
    game.reload = Math.max(0, game.reload - dt);
    if (game.reload === 0) {
      const amount = Math.min(SETTINGS.magazine - game.player.ammo, game.player.reserve);
      game.player.ammo += amount;
      game.player.reserve -= amount;
      announce(game, 'Arma recargada', 0.6);
    }
  }
  const forward = Number(input.forward || false) - Number(input.backward || false);
  const sideways = Number(input.right || false) - Number(input.left || false);
  const length = Math.hypot(forward, sideways) || 1;
  const speed = (input.sprint ? SETTINGS.sprint : SETTINGS.speed) * dt / length;
  const { yaw } = game.player;
  moveBody(game.player, (-Math.sin(yaw) * forward + Math.cos(yaw) * sideways) * speed, (-Math.cos(yaw) * forward - Math.sin(yaw) * sideways) * speed);
  collect(game);
  pressButton(game);
  if (game.status !== 'playing') return;
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0) continue;
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);
    if (enemy.type === 'shooter') {
      shooterTurn(game, enemy, dt, input);
      if (game.status !== 'playing') break;
      continue;
    }
    enemy.pathTimer -= dt;
    const distance = Math.hypot(game.player.x - enemy.x, game.player.z - enemy.z);
    if (distance > 1.05) {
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
      const sameCell = cellAt(enemy.x, enemy.z).col === cellAt(game.player.x, game.player.z).col && cellAt(enemy.x, enemy.z).row === cellAt(game.player.x, game.player.z).row;
      if (sameCell || (distance < 4 && lineOfSight(enemy, game.player))) target = game.player;
      if (target) {
        const dx = target.x - enemy.x;
        const dz = target.z - enemy.z;
        const norm = Math.hypot(dx, dz) || 1;
        const step = Math.min(norm, SETTINGS.enemySpeed * dt);
        moveBody(enemy, dx / norm * step, dz / norm * step, SETTINGS.enemyRadius);
      }
    }
    if (distance < 1.3 && enemy.cooldown <= 0 && lineOfSight(enemy, game.player)) {
      damagePlayer(game, SETTINGS.enemyDamage);
      enemy.cooldown = SETTINGS.attackDelay;
      if (game.status !== 'playing') break;
    }
  }
  separateBodies(game);
  // Menos si tienes la llave, porque todavía puedes ir hasta el botón y escapar.
  if (game.status === 'playing' && !game.player.hasKey && !game.player.ammo && !game.player.reserve && !game.pickups.some((item) => item.active && item.type === 'ammo')) {
    game.status = 'lost';
    game.result = 'No queda munición. Los perseguidores aguantan tres impactos y los tiradores, dos.';
  }
}
