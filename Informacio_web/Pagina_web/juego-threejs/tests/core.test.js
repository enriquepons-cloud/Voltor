import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, TILE, SETTINGS, PROPS, PROP_TYPES, LEVEL_COUNT, LEVELS, center, dice, createGame, nextLevel, canOccupy, moveBody, findPath, lineOfSight, fire, hitEnemy, damagePlayer, startReload, updateGame } from '../src/core.js';
import { ESCENARIS } from '../src/escenaris.js';

// Los objetos se reparten al azar; en las pruebas, siempre igual para que den el mismo resultado.
dice.spot = () => 0.37;
// Casi todas las pruebas usan el primer nivel de bloques (el 1; el 0 es el piso de Eric).
const activeGame = () => { const game = createGame(1); game.status = 'playing'; return game; };
// Los seis enemigos: cuatro tiradores (ids 0 a 3) y dos perseguidores (ids 4 y 5).
const chaserOf = (game) => game.enemies.find((enemy) => enemy.type === 'chaser');
const shooterOf = (game) => game.enemies.find((enemy) => enemy.type === 'shooter');
const tick = (game, seconds, input = {}) => { for (let i = 0; i < Math.ceil(seconds / 0.05); i++) updateGame(game, input, 0.05); };

test('mapa rectangular, cerrado y con rutas desde todos los enemigos y suministros', () => {
  const game = createGame(1);
  assert.equal(game.enemies.length, 6);
  const closed = (cell) => cell === '#' || cell === 'D'; // el borde es pared o la puerta de salida
  assert.ok(MAP.every((row) => row.length === MAP[0].length && closed(row[0]) && closed(row.at(-1))));
  assert.ok([...MAP[0], ...MAP.at(-1)].every(closed));
  for (const object of [...game.enemies, ...game.pickups]) {
    assert.ok(canOccupy(object.x, object.z));
    assert.ok(findPath(object, game.player).length > 0);
  }
});

test('colisión circular: bloquea un desplazamiento grande y permite deslizarse por la pared', () => {
  const body = center(1, 1);
  moveBody(body, -30, 0);
  assert.ok(body.x >= TILE + SETTINGS.radius);
  assert.ok(canOccupy(body.x, body.z));
  const beforeZ = body.z;
  moveBody(body, -1, 2);
  assert.ok(body.z > beforeZ + 1.9);
  assert.equal(canOccupy(-10, -10), false);
});

test('WASD normaliza la diagonal y respeta la orientación de la cámara', () => {
  const straight = activeGame(); const diagonal = activeGame(); const rotated = activeGame();
  const spawn = { ...straight.player };
  updateGame(straight, { forward: true }, 0.05);
  updateGame(diagonal, { forward: true, right: true }, 0.05);
  const distance = (game) => Math.hypot(game.player.x - spawn.x, game.player.z - spawn.z);
  assert.ok(Math.abs(distance(straight) - distance(diagonal)) < 1e-8);
  rotated.player.yaw = Math.PI / 2;
  updateGame(rotated, { forward: true }, 0.05);
  assert.ok(rotated.player.x < spawn.x);
});

test('disparo: cadencia, consumo de munición y bloqueo durante pausa/recarga', () => {
  const game = activeGame();
  assert.equal(fire(game), true); assert.equal(game.player.ammo, 4);
  assert.equal(fire(game), false);
  tick(game, 0.3); assert.equal(startReload(game), true);
  assert.equal(fire(game), false);
  game.status = 'paused'; assert.equal(fire(game), false);
});

test('recarga transfiere únicamente las células disponibles y conserva el total', () => {
  const game = activeGame(); game.player.ammo = 1; game.player.reserve = 3;
  assert.equal(startReload(game), true);
  tick(game, 1.4);
  assert.equal(game.player.ammo, 4); assert.equal(game.player.reserve, 0);
  assert.equal(startReload(game), false);
});

test('máximo de 15 balas en total y recargas de un cargador de 5', () => {
  const game = activeGame();
  game.enemies = [];
  assert.equal(game.player.ammo, 5);
  assert.equal(game.player.reserve, 10);
  for (let magazine = 0; magazine < 3; magazine++) {
    for (let shot = 0; shot < 5; shot++) {
      assert.equal(fire(game), true);
      tick(game, 0.3);
      assert.ok(game.player.ammo + game.player.reserve <= 15);
    }
    assert.equal(game.player.ammo, 0);
    assert.equal(fire(game), false);
    if (magazine < 2) {
      const total = game.player.reserve;
      assert.equal(startReload(game), true);
      tick(game, 1.4);
      assert.equal(game.player.ammo, 5);
      assert.equal(game.player.ammo + game.player.reserve, total);
    }
  }
  assert.equal(game.player.reserve, 0);
  assert.equal(startReload(game), false);
});

test('pausa congela tiempo, movimiento, daño y recarga', () => {
  const game = activeGame(); game.player.ammo = 0; startReload(game); game.status = 'paused';
  const before = structuredClone(game);
  tick(game, 3, { forward: true });
  assert.deepEqual(game, before);
});

test('botiquines automáticos: curan 25, máximo 100 y no se consumen con vida completa', () => {
  const game = activeGame();
  const health = game.pickups.find((item) => item.type === 'health');
  Object.assign(game.player, { x: health.x, z: health.z });
  tick(game, 0.05); assert.equal(health.active, true);
  game.player.health = 50; tick(game, 0.05);
  assert.equal(game.player.health, 75); assert.equal(health.active, false);
  tick(game, 0.05); assert.equal(game.player.health, 75);
  const next = game.pickups.find((item) => item.type === 'health' && item.active);
  Object.assign(game.player, { x: next.x, z: next.z, health: 90 });
  tick(game, 0.05); assert.equal(game.player.health, 100);
  assert.equal(next.active, false);
});

test('munición automática: rellena cargador y reserva, también durante una recarga', () => {
  const game = activeGame();
  const ammo = game.pickups.find((item) => item.type === 'ammo');
  Object.assign(game.player, { x: ammo.x, z: ammo.z, ammo: 1, reserve: 3 });
  startReload(game);
  tick(game, 0.05);
  assert.equal(game.player.ammo, SETTINGS.magazine);
  assert.equal(game.player.reserve, SETTINGS.maxReserve);
  assert.equal(game.reload, 0); assert.equal(ammo.active, false);
  tick(game, 1.4);
  assert.equal(game.player.reserve, SETTINGS.maxReserve);
  const next = game.pickups.find((item) => item.type === 'ammo' && item.active);
  Object.assign(game.player, { x: next.x, z: next.z });
  tick(game, 0.05); assert.equal(next.active, true);
  game.player.ammo = 0;
  tick(game, 0.05);
  assert.equal(game.player.ammo, SETTINGS.magazine); assert.equal(next.active, false);
});

test('escudos automáticos: suman 10 hasta 50 y se conservan al llegar al máximo', () => {
  const game = activeGame();
  const shields = game.pickups.filter((item) => item.type === 'shield');
  assert.ok(shields.length >= 6);
  assert.equal(game.player.shield, 0);
  for (let i = 0; i < 5; i++) {
    Object.assign(game.player, { x: shields[i].x, z: shields[i].z });
    tick(game, 0.05);
    assert.equal(game.player.shield, (i + 1) * 10);
    assert.equal(shields[i].active, false);
  }
  Object.assign(game.player, { x: shields[5].x, z: shields[5].z });
  tick(game, 0.05);
  assert.equal(game.player.shield, 50); assert.equal(shields[5].active, true);
  game.player.shield = 47;
  tick(game, 0.05);
  assert.equal(game.player.shield, 50); assert.equal(shields[5].active, false);
});

test('el escudo absorbe primero el daño y el sobrante reduce la vida', () => {
  const game = activeGame();
  game.player.shield = 20;
  damagePlayer(game, 12);
  assert.equal(game.player.shield, 8); assert.equal(game.player.health, 100);
  damagePlayer(game, 12);
  assert.equal(game.player.shield, 0); assert.equal(game.player.health, 96);
  damagePlayer(game, 12);
  assert.equal(game.player.health, 84);
});

test('los suministros solo se recogen al acercarse durante la partida', () => {
  const game = activeGame();
  game.player.health = 50;
  tick(game, 0.05);
  assert.equal(game.player.health, 50); assert.equal(game.player.shield, 0);
  assert.ok(game.pickups.every((item) => item.active));
  const health = game.pickups.find((item) => item.type === 'health');
  Object.assign(game.player, { x: health.x, z: health.z });
  game.status = 'paused'; tick(game, 0.05);
  assert.equal(health.active, true); assert.equal(game.player.health, 50);
});

test('perseguidores aguantan tres impactos, tiradores dos, y la victoria llega al eliminar a todos', () => {
  const game = activeGame();
  for (const enemy of game.enemies) {
    const impacts = enemy.type === 'chaser' ? 3 : 2;
    assert.equal(enemy.hp, impacts);
    for (let i = 1; i < impacts; i++) {
      hitEnemy(game, enemy.id); assert.equal(enemy.hp, impacts - i);
      assert.equal(game.status, 'playing');
    }
    hitEnemy(game, enemy.id); assert.equal(enemy.hp, 0);
    assert.equal(hitEnemy(game, enemy.id), false);
  }
  // Las bajas no hacen ganar: hay que salir por la puerta.
  assert.equal(game.kills, 6); assert.equal(game.status, 'playing');
});

test('los perseguidores respetan muros y llegan al jugador desde todas las zonas', () => {
  for (const id of createGame(1).enemies.filter((enemy) => enemy.type === 'chaser').map((enemy) => enemy.id)) {
    const game = activeGame();
    game.enemies = [game.enemies[id]];
    const enemy = game.enemies[0];
    for (let i = 0; i < 1000 && game.player.health === 100; i++) {
      updateGame(game, {}, 0.05);
      assert.ok(canOccupy(enemy.x, enemy.z, 0.32));
    }
    assert.ok(game.player.health < 100, `El enemigo ${id} debe alcanzar y atacar al jugador`);
  }
});

test('un muro bloquea la línea de visión y los ataques cuerpo a cuerpo', () => {
  const from = center(7, 14); const to = center(9, 14);
  assert.equal(lineOfSight(from, to), false);
  const game = activeGame(); Object.assign(game.player, from);
  game.enemies = [{ ...chaserOf(game), ...to }];
  tick(game, 1); assert.equal(game.player.health, 100);
});

test('derrota por vida cero; quedarse sin munición no hace perder', () => {
  const game = activeGame(); damagePlayer(game, 1000);
  assert.equal(game.player.health, 0); assert.equal(game.status, 'lost');
  damagePlayer(game, 100); assert.equal(game.player.health, 0);
  const empty = activeGame(); empty.enemies = []; empty.player.ammo = empty.player.reserve = 0;
  empty.pickups.forEach((item) => { item.active = false; });
  tick(empty, 0.5); assert.equal(empty.status, 'playing');
  // El aviso dice lo que falta para salir: la llave, luego el botón y luego la puerta.
  assert.equal(fire(empty), false); assert.match(empty.notice, /llave/);
  empty.player.hasKey = true; empty.fireCooldown = 0; fire(empty); assert.match(empty.notice, /botón/);
  empty.button.pressed = true; fire(empty); assert.match(empty.notice, /puerta/);
});

test('una nueva partida restaura los recursos y no comparte objetos con la anterior', () => {
  const old = activeGame(); damagePlayer(old, 99); old.enemies[0].hp = 0; old.pickups[0].active = false;
  const fresh = createGame(1);
  assert.equal(fresh.player.health, 100); assert.equal(fresh.player.ammo, 5);
  assert.equal(fresh.player.reserve, 10);
  assert.equal(fresh.player.shield, 0);
  assert.ok(fresh.enemies.every((enemy) => enemy.hp === (enemy.type === 'chaser' ? 3 : 2)));
  assert.ok(fresh.pickups.every((item) => item.active)); assert.equal(fresh.status, 'ready');
});

test('los enemigos no se amontonan en el mismo punto', () => {
  const game = activeGame();
  const [first, second] = game.enemies.filter((enemy) => enemy.type === 'chaser');
  const spot = center(5, 13);
  Object.assign(first, spot);
  Object.assign(second, spot);
  game.enemies = [first, second];
  game.player.x = center(14, 15).x; game.player.z = center(14, 15).z;
  tick(game, 0.1);
  assert.ok(Math.hypot(first.x - second.x, first.z - second.z) >= SETTINGS.enemyRadius * 2 - 0.01);
  assert.ok(canOccupy(first.x, first.z, SETTINGS.enemyRadius) && canOccupy(second.x, second.z, SETTINGS.enemyRadius));
});

test('el jugador no atraviesa a un enemigo vivo, pero sí puede pasar por uno eliminado', () => {
  const game = activeGame();
  const enemy = chaserOf(game);
  game.enemies = [enemy];
  Object.assign(game.player, center(4, 13), { yaw: 0 });
  Object.assign(enemy, { x: game.player.x, z: game.player.z - 1.2, cooldown: 99 });
  for (let i = 0; i < 20; i++) updateGame(game, { forward: true }, 0.05);
  const minimum = SETTINGS.radius + SETTINGS.enemyRadius;
  assert.ok(Math.hypot(game.player.x - enemy.x, game.player.z - enemy.z) >= minimum - 0.01);
  assert.ok(canOccupy(enemy.x, enemy.z, SETTINGS.enemyRadius));
  enemy.hp = 0;
  const before = { ...enemy };
  tick(game, 0.2, { forward: true });
  assert.deepEqual({ x: enemy.x, z: enemy.z }, { x: before.x, z: before.z });
});

test('un enemigo pegado al jugador ataca con su cadencia: 15 de daño cada 0,8 s', () => {
  const game = activeGame();
  const enemy = chaserOf(game);
  game.enemies = [enemy];
  Object.assign(game.player, center(4, 13));
  Object.assign(enemy, { x: game.player.x, z: game.player.z - 1, cooldown: 0 });
  const damage = SETTINGS.enemyDamage;
  // Primero avisa y después pega; el ritmo entre golpes no cambia.
  updateGame(game, {}, 0.05);
  assert.ok(enemy.windup > 0);
  assert.equal(game.player.health, 100);
  tick(game, SETTINGS.chaserWindup);
  assert.equal(damage, 15);
  assert.equal(game.player.health, 100 - damage);
  tick(game, SETTINGS.attackDelay - 0.1);
  assert.equal(game.player.health, 100 - damage);
  tick(game, 0.1);
  assert.equal(game.player.health, 100 - 2 * damage);
});

test('si te apartas durante el aviso, el perseguidor falla', () => {
  const game = activeGame();
  const enemy = chaserOf(game);
  game.enemies = [enemy];
  Object.assign(game.player, center(4, 13));
  Object.assign(enemy, { x: game.player.x, z: game.player.z - 1, cooldown: 0 });
  updateGame(game, {}, 0.05);
  assert.ok(enemy.windup > 0);
  tick(game, SETTINGS.chaserWindup, { backward: true });
  assert.equal(enemy.windup, 0);
  assert.equal(game.player.health, 100);
});

test('un disparo aturde un momento: corta el golpe del perseguidor y la puntería del tirador', () => {
  const game = activeGame();
  const enemy = chaserOf(game);
  const shooter = shooterOf(game);
  Object.assign(game.player, center(4, 13));
  Object.assign(enemy, { x: game.player.x, z: game.player.z - 1, cooldown: 0 });
  game.enemies = [enemy];
  updateGame(game, {}, 0.05);
  hitEnemy(game, enemy.id);
  assert.equal(enemy.windup, 0);
  tick(game, SETTINGS.staggerSeconds);
  assert.equal(game.player.health, 100);
  tick(game, SETTINGS.chaserWindup + 0.1);
  assert.equal(game.player.health, 100 - SETTINGS.enemyDamage);
  game.enemies = [shooter];
  shooter.aim = 0.5;
  hitEnemy(game, shooter.id);
  assert.equal(shooter.aim, 0);
});

test('el perseguidor se enfada con un punto de vida y corre más, pero menos que el jugador', () => {
  const travelled = (hits) => {
    const game = activeGame();
    const enemy = chaserOf(game);
    game.enemies = [enemy];
    Object.assign(game.player, center(4, 13));
    Object.assign(enemy, center(4, 9));
    for (let i = 0; i < hits; i++) hitEnemy(game, enemy.id);
    enemy.hurt = 0;
    const from = { x: enemy.x, z: enemy.z };
    tick(game, 1);
    assert.equal(enemy.enraged, hits === 2);
    return Math.hypot(enemy.x - from.x, enemy.z - from.z);
  };
  assert.ok(travelled(2) > travelled(1) * 1.3);
  assert.ok(SETTINGS.enemySpeed * SETTINGS.rageSpeed < SETTINGS.speed);
});

test('sin balas, el aviso depende de si queda reserva o hay que buscar una caja', () => {
  const game = activeGame();
  game.player.ammo = 0;
  assert.equal(fire(game), false);
  assert.equal(game.notice, 'Pulsa R para recargar');
  game.player.reserve = 0;
  assert.equal(fire(game), false);
  assert.equal(game.notice, 'Busca una caja de munición');
  assert.equal(game.player.ammo, 0);
});

test('golpear un enemigo inexistente o fuera de partida no cambia nada', () => {
  const game = activeGame();
  assert.equal(hitEnemy(game, 99), false);
  game.status = 'paused';
  assert.equal(hitEnemy(game, 0), false);
  assert.equal(game.enemies[0].hp, game.enemies[0].type === 'chaser' ? 3 : 2);
});

test('con la partida terminada, el tiempo, el movimiento y la munición se congelan', () => {
  for (const status of ['won', 'lost']) {
    const game = activeGame();
    game.status = status;
    const before = structuredClone(game);
    tick(game, 2, { forward: true });
    assert.equal(fire(game), false);
    assert.equal(startReload(game), false);
    assert.deepEqual(game, before);
  }
});

test('los muebles están dentro del mapa, sobre casillas libres y sin tapar enemigos ni suministros', () => {
  const game = createGame(1);
  assert.ok(PROPS.length >= 8);
  for (const prop of PROPS) {
    assert.ok(PROP_TYPES[prop.type], `tipo desconocido: ${prop.type}`);
    assert.equal(MAP[prop.row][prop.col], '.', `${prop.type} (${prop.col},${prop.row}) debe estar sobre una casilla libre`);
    // El rectángulo del mueble no se sale de su casilla.
    assert.ok(prop.x - prop.halfX >= prop.col * TILE - 1e-6 && prop.x + prop.halfX <= (prop.col + 1) * TILE + 1e-6);
    assert.ok(prop.z - prop.halfZ >= prop.row * TILE - 1e-6 && prop.z + prop.halfZ <= (prop.row + 1) * TILE + 1e-6);
  }
  const keys = PROPS.map((prop) => `${prop.col},${prop.row}`);
  assert.equal(new Set(keys).size, keys.length, 'dos muebles en la misma casilla');
  for (const object of [...game.enemies, ...game.pickups, game.player]) {
    assert.ok(!keys.includes(`${Math.floor(object.x / TILE)},${Math.floor(object.z / TILE)}`));
  }
});

test('los muebles sólidos bloquean a jugador y enemigos; los libros no', () => {
  const sofa = PROPS.find((prop) => prop.type === 'sofa');
  const book = PROPS.find((prop) => prop.type === 'libro');
  assert.equal(canOccupy(sofa.x, sofa.z), false);
  assert.equal(canOccupy(sofa.x, sofa.z, SETTINGS.enemyRadius), false);
  assert.equal(canOccupy(book.x, book.z), true);
  // El hueco libre entre el mueble y la pared se puede cruzar, y el mueble no es una pared.
  const body = { x: sofa.x + sofa.halfX + 1, z: sofa.z };
  moveBody(body, -3, 0);
  assert.ok(body.x >= sofa.x + sofa.halfX + SETTINGS.radius - 1e-6, 'el jugador no atraviesa el sofá');
});

test('el armario se pega a la pared del fondo y deja libre el resto de la casilla', () => {
  const wardrobe = PROPS.find((prop) => prop.type === 'armario' && prop.row === 1);
  assert.ok(Math.abs(wardrobe.z - wardrobe.halfZ - wardrobe.row * TILE) < 1e-9);
  assert.equal(canOccupy(wardrobe.x, wardrobe.row * TILE + 1.6), true);
});

test('los muebles sólidos tapan la vista y los enemigos los rodean para llegar al jugador', () => {
  const table = PROPS.find((prop) => prop.type === 'mesa' && prop.row === 5);
  const from = { x: table.x - 2, z: table.z };
  const to = { x: table.x + 2, z: table.z };
  assert.equal(lineOfSight(from, to), false);
  const path = findPath(from, to);
  assert.ok(path.length > 0);
  assert.ok(path.every((step) => step.x !== table.x || step.z !== table.z), 'el camino no pasa por la casilla del mueble');
  const game = activeGame();
  game.enemies = [chaserOf(game)];
  Object.assign(game.enemies[0], from, { cooldown: 99 });
  Object.assign(game.player, to);
  for (let i = 0; i < 600 && Math.hypot(game.enemies[0].x - to.x, game.enemies[0].z - to.z) > 1.1; i++) updateGame(game, {}, 0.05);
  assert.ok(Math.hypot(game.enemies[0].x - to.x, game.enemies[0].z - to.z) <= 1.1, 'el enemigo llega hasta el jugador tras rodear la mesa');
});

test('recoger suministros anota un suceso para el sonido y no lo repite', () => {
  const game = activeGame();
  assert.deepEqual(game.events, []);
  game.player.health = 50;
  const health = game.pickups.find((item) => item.type === 'health');
  Object.assign(game.player, { x: health.x, z: health.z });
  tick(game, 0.05);
  assert.deepEqual(game.events, ['health']);
  game.events.length = 0;
  tick(game, 0.05);
  assert.deepEqual(game.events, []);
  const ammo = game.pickups.find((item) => item.type === 'ammo');
  const shield = game.pickups.find((item) => item.type === 'shield');
  game.player.ammo = 0;
  Object.assign(game.player, { x: ammo.x, z: ammo.z });
  tick(game, 0.05);
  Object.assign(game.player, { x: shield.x, z: shield.z });
  tick(game, 0.05);
  assert.deepEqual(game.events, ['ammo', 'shield']);
  // Un suministro que se conserva por estar al máximo no suena.
  const second = game.pickups.find((item) => item.type === 'shield' && item.active);
  game.player.shield = 50; game.events.length = 0;
  Object.assign(game.player, { x: second.x, z: second.z });
  tick(game, 0.05);
  assert.deepEqual(game.events, []);
});

test('los enemigos encuentran ruta hasta una casilla con mueble sólido y no se quedan quietos', () => {
  const game = createGame(1);
  const enemy = game.enemies[0];
  for (const prop of PROPS.filter((entry) => PROP_TYPES[entry.type].solid)) {
    // Un punto libre de la casilla del mueble, por ejemplo junto a su borde.
    const { x, z } = center(prop.col, prop.row);
    const free = [[x - 1.3, z], [x + 1.3, z], [x, z - 1.3], [x, z + 1.3]].find(([px, pz]) => canOccupy(px, pz) && Math.floor(px / TILE) === prop.col && Math.floor(pz / TILE) === prop.row);
    if (!free) continue;
    assert.ok(findPath(enemy, { x: free[0], z: free[1] }).length > 0, `sin ruta a la casilla de ${prop.type} ${prop.col},${prop.row}`);
  }
});

test('hay cuatro tiradores quietos y dos perseguidores, y el mapa no cambia de tamaño', () => {
  const game = createGame(1);
  assert.equal(game.enemies.length, 6);
  assert.equal(game.enemies.filter((enemy) => enemy.type === 'shooter').length, 4);
  assert.equal(game.enemies.filter((enemy) => enemy.type === 'chaser').length, 2);
  assert.ok(game.enemies.every((enemy) => canOccupy(enemy.x, enemy.z, SETTINGS.enemyRadius)));
});

// Pasillo despejado de la fila 9: el tirador en la casilla (1, 9) y el jugador en (1 + n, 9) se ven sin obstáculos (la casilla 4 tiene un escudo: se evita).
function shooterDuel(cells) {
  const game = activeGame();
  const shooter = shooterOf(game);
  game.enemies = [shooter];
  game.pickups = []; // que ningún botiquín o escudo caiga justo donde está el jugador
  Object.assign(shooter, center(1, 9), { cooldown: 0, aim: 0 });
  Object.assign(game.player, center(1 + cells, 9));
  return { game, shooter };
}
const withDice = (value, action) => {
  const roll = dice.roll;
  dice.roll = () => value;
  try { action(); } finally { dice.roll = roll; }
};

test('un tirador no se mueve: ni persigue al jugador ni cede si el jugador lo empuja', () => {
  const { game, shooter } = shooterDuel(2);
  withDice(0.999, () => { // falla siempre: así solo se mide el movimiento
    const start = { x: shooter.x, z: shooter.z };
    tick(game, 5);
    assert.deepEqual({ x: shooter.x, z: shooter.z }, start);
    // El jugador camina contra él: el tirador se queda donde está.
    Object.assign(game.player, { x: shooter.x + 1.5, z: shooter.z, yaw: Math.PI / 2 });
    for (let i = 0; i < 20; i++) updateGame(game, { forward: true }, 0.05);
    assert.deepEqual({ x: shooter.x, z: shooter.z }, start);
  });
});

// A 6 m, el maletín tarda medio segundo en llegar (12 m/s).
test('un tirador con visión apunta un momento y lanza un maletín cada 1,5 s para 8 de daño', () => {
  const { game, shooter } = shooterDuel(2);
  assert.ok(lineOfSight(shooter, game.player));
  withDice(0, () => { // acierta siempre
    tick(game, 0.5); // todavía apunta
    assert.equal(game.enemyShots.length, 0);
    tick(game, 0.2); // ya lo ha lanzado, pero aún vuela
    assert.deepEqual(game.enemyShots, [{ id: shooter.id, hit: true, projectile: 0 }]);
    assert.equal(game.briefcases.length, 1);
    assert.equal(game.player.health, 100);
    tick(game, 0.5);
    assert.equal(game.player.health, 92);
    assert.equal(game.briefcases.length, 0);
    tick(game, 1.2); assert.equal(game.player.health, 92);
    tick(game, 0.4); assert.equal(game.player.health, 84);
  });
});

test('si te apartas cuando el maletín ya vuela, no te da', () => {
  const { game } = shooterDuel(2);
  withDice(0, () => {
    tick(game, 0.7);
    assert.equal(game.briefcases.length, 1);
    game.player.z -= 1.5; // un paso largo hacia el pasillo del norte
    tick(game, 0.6);
  });
  assert.equal(game.player.health, 100);
});

test('el maletín se para al chocar con una pared', () => {
  const { game, shooter } = shooterDuel(2);
  shooter.hp = 0; // que no lance más
  // Un maletín que sale hacia el oeste: la pared de la columna 0 está a 1,5 m.
  const item = { id: 0, from: shooter.id, x: shooter.x, z: shooter.z, dx: -1, dz: 0, aimed: true, distance: 6, travelled: 0 };
  game.briefcases.push(item);
  tick(game, 0.1);
  assert.equal(game.briefcases.length, 1);
  tick(game, 0.1);
  assert.equal(game.briefcases.length, 0);
  assert.ok(item.x > TILE - 0.1, 'no atraviesa la pared');
});

test('el escudo absorbe el disparo de un tirador antes que la vida', () => {
  const { game } = shooterDuel(2);
  game.player.shield = 5;
  withDice(0, () => { tick(game, 1.3); });
  assert.equal(game.player.shield, 0);
  assert.equal(game.player.health, 97);
});

test('un tirador puede fallar: el disparo se anota pero no hace daño', () => {
  const { game } = shooterDuel(2);
  withDice(0.999, () => {
    tick(game, 2);
    assert.equal(game.player.health, 100);
    assert.ok(game.enemyShots.length > 0 && game.enemyShots.every((shot) => shot.hit === false));
  });
});

// El jugador camina hacia el tirador (a la izquierda): así sigue a la vista y no pasa por el escudo de la casilla 4.
test('la puntería del tirador es del 67 % con el jugador quieto y baja si camina o corre', () => {
  const still = shooterDuel(2);
  const walking = shooterDuel(2);
  const sprinting = shooterDuel(2);
  // Tirada de 0,6: acierta quieto (0,67), falla caminando (0,335) y corriendo (0,2345).
  withDice(0.6, () => {
    tick(still.game, 1.3);
    tick(walking.game, 1.3, { left: true });
    tick(sprinting.game, 1.3, { left: true, sprint: true });
  });
  assert.equal(still.game.player.health, 92);
  assert.equal(walking.game.player.health, 100);
  assert.equal(sprinting.game.player.health, 100);
  // Tirada de 0,3: ahora también acierta caminando, pero sigue fallando al correr.
  const walking2 = shooterDuel(2);
  const sprinting2 = shooterDuel(2);
  withDice(0.3, () => {
    tick(walking2.game, 1.3, { left: true });
    tick(sprinting2.game, 1.3, { left: true, sprint: true });
  });
  assert.equal(walking2.game.player.health, 92);
  assert.equal(sprinting2.game.player.health, 100);
});

test('la puntería no depende de la distancia: con el jugador quieto es del 67 % de cerca y de lejos', () => {
  const near = shooterDuel(2);
  const far = shooterDuel(5);
  // A 15 m el maletín tarda 1,25 s: se mira a los 2 s, antes del segundo lanzamiento.
  withDice(0.66, () => { tick(near.game, 2); tick(far.game, 2); });
  assert.equal(near.game.player.health, 92);
  assert.equal(far.game.player.health, 92);
  const missNear = shooterDuel(2);
  const missFar = shooterDuel(5);
  withDice(0.68, () => { tick(missNear.game, 2); tick(missFar.game, 2); });
  assert.equal(missNear.game.player.health, 100);
  assert.equal(missFar.game.player.health, 100);
});

test('a la larga el tirador acierta cerca del 67 % de sus disparos', () => {
  let shots = 0; let hits = 0;
  for (let i = 0; i < 400; i++) {
    const { game } = shooterDuel(2);
    tick(game, 0.8);
    for (const shot of game.enemyShots) { shots++; if (shot.hit) hits++; }
  }
  assert.equal(shots, 400);
  assert.ok(Math.abs(hits / shots - 0.67) < 0.08, `acierta el ${(100 * hits / shots).toFixed(1)} %`);
});

test('un tirador no dispara sin línea de visión, fuera de alcance ni estando muerto', () => {
  withDice(0, () => {
    // Sala contigua, con un muro entre los dos.
    const walled = shooterDuel(0);
    Object.assign(walled.game.player, center(1, 7));
    assert.equal(lineOfSight(walled.shooter, walled.game.player), false);
    tick(walled.game, 4);
    assert.equal(walled.game.player.health, 100);
    // Con visión pero fuera de alcance (13 casillas = 39 m).
    const far = shooterDuel(13);
    assert.ok(lineOfSight(far.shooter, far.game.player));
    tick(far.game, 4);
    assert.equal(far.game.player.health, 100);
    // Un tirador eliminado no dispara.
    const dead = shooterDuel(2);
    dead.shooter.hp = 0;
    tick(dead.game, 4);
    assert.equal(dead.game.player.health, 100);
    assert.equal(dead.game.enemyShots.length, 0);
  });
});

test('un tirador pierde la puntería al perder de vista al jugador y vuelve a apuntar al verlo', () => {
  const { game, shooter } = shooterDuel(2);
  withDice(0, () => {
    tick(game, 0.5);
    assert.ok(shooter.aim > 0);
    Object.assign(game.player, center(1, 7)); // se esconde tras el muro
    tick(game, 0.1);
    assert.equal(shooter.aim, 0);
    Object.assign(game.player, center(3, 9)); // vuelve a la vista
    tick(game, 0.5);
    assert.equal(game.player.health, 100, 'tarda otra vez en apuntar');
  });
});

test('un jugador abatido por un tirador pierde la partida', () => {
  const { game } = shooterDuel(2);
  game.player.health = 8;
  withDice(0, () => { tick(game, 1.5); });
  assert.equal(game.player.health, 0);
  assert.equal(game.status, 'lost');
});

test('la llave se recoge al pasar por encima, una sola vez, y anota su sonido', () => {
  const game = activeGame();
  const key = game.pickups.find((item) => item.type === 'key');
  assert.ok(key && game.button, 'el mapa tiene una llave y un botón');
  assert.ok(findPath(game.button, game.player).length > 0);
  assert.equal(game.player.hasKey, false);
  game.enemies.forEach((enemy) => { enemy.hp = 0; });
  Object.assign(game.player, { x: key.x, z: key.z });
  updateGame(game, {}, 0.05);
  assert.equal(game.player.hasKey, true);
  assert.equal(key.active, false);
  assert.deepEqual(game.events, ['key']);
  updateGame(game, {}, 0.05);
  assert.deepEqual(game.events, ['key']);
});

// Pone al jugador delante de la puerta, pegado a ella.
const atDoor = (game) => Object.assign(game.player, { x: game.door.x + game.door.nx * (TILE / 2 + SETTINGS.radius + 0.05), z: game.door.z + game.door.nz * (TILE / 2 + SETTINGS.radius + 0.05) });

test('el botón abre la puerta del sector 7 aunque no tengas la llave', () => {
  const game = activeGame(); game.enemies = [];
  assert.ok(game.door && game.button && game.door.open === false);
  Object.assign(game.player, { x: game.button.x, z: game.button.z });
  updateGame(game, {}, 0.05);
  assert.equal(game.button.pressed, true); assert.equal(game.door.open, true);
  assert.ok(game.events.includes('door'));
  assert.equal(game.status, 'playing');
});

test('puerta del sector 7: cerrada avisa del botón y abierta sin llave no deja pasar', () => {
  const game = activeGame(); game.enemies = [];
  assert.ok(findPath(game.player, { x: game.door.x + game.door.nx * TILE, z: game.door.z + game.door.nz * TILE }).length > 0);
  atDoor(game); updateGame(game, {}, 0.05);
  assert.equal(game.level, 1); assert.match(game.notice, /botón/);
  game.button.pressed = game.door.open = true;
  updateGame(game, {}, 0.05);
  assert.equal(game.level, 1); assert.match(game.notice, /llave/);
});

test('con la puerta abierta y la llave se pasa al sector 8 conservando vida y balas, pero no la llave', () => {
  const game = activeGame(); game.enemies = [];
  Object.assign(game.player, { hasKey: true, health: 60, shield: 20, ammo: 2, reserve: 7 });
  game.button.pressed = game.door.open = true; game.kills = 3;
  atDoor(game); updateGame(game, {}, 0.05);
  assert.equal(game.level, 2); assert.equal(game.status, 'playing');
  assert.equal(game.button, null); assert.equal(game.door.open, false);
  assert.deepEqual([game.player.health, game.player.shield, game.player.ammo, game.player.reserve, game.player.hasKey], [60, 20, 2, 7, false]);
  assert.equal(game.kills, 0);
  assert.ok(game.enemies.length > 0 && game.enemies.every((enemy) => enemy.hp > 0));
  assert.ok(canOccupy(game.player.x, game.player.z));
});

test('coger la llave después del botón te manda a la puerta', () => {
  const game = activeGame(); game.enemies = [];
  Object.assign(game.player, { x: game.button.x, z: game.button.z }); updateGame(game, {}, 0.05);
  const key = game.pickups.find((item) => item.type === 'key');
  Object.assign(game.player, { x: key.x, z: key.z }); updateGame(game, {}, 0.05);
  assert.match(game.notice, /puerta/); assert.doesNotMatch(game.notice, /botón/);
});

test('una recarga empezada antes de la puerta termina en el nivel siguiente', () => {
  const game = activeGame(); game.enemies = [];
  Object.assign(game.player, { hasKey: true, ammo: 0, reserve: 7 });
  game.button.pressed = game.door.open = true;
  assert.equal(startReload(game), true);
  atDoor(game); updateGame(game, {}, 0.05);
  assert.equal(game.level, 2); assert.ok(game.reload > 0);
  game.enemies = [];
  tick(game, SETTINGS.reloadSeconds);
  assert.equal(game.player.ammo, 5); assert.equal(game.player.reserve, 2);
  createGame(1);
});

test('desde el muro de al lado del hueco no se cruza la puerta (en los dos sectores)', () => {
  for (const level of [1, 2]) {
    const game = activeGame(); if (level === 2) nextLevel(game);
    game.enemies = []; game.player.hasKey = true;
    if (game.button) game.button.pressed = game.door.open = true;
    const { door } = game;
    // Pegado al muro pero 0,8 m a un lado del centro del hueco.
    const front = TILE / 2 + SETTINGS.radius + 0.05;
    Object.assign(game.player, { x: door.x + door.nx * front + door.nz * 0.8, z: door.z + door.nz * front - door.nx * 0.8 });
    updateGame(game, {}, 0.05);
    assert.equal(game.level, level); assert.equal(game.status, 'playing');
    atDoor(game); updateGame(game, {}, 0.05);
    assert.equal(game.level, level + 1);
  }
  createGame(1);
});

test('el sector 8 es cerrado, con su llave y sin botón, con rutas a todo y muebles sobre suelo libre', () => {
  const game = createGame(1); nextLevel(game);
  assert.equal(LEVEL_COUNT, 4);
  const closed = (cell) => cell === '#' || cell === 'D';
  assert.ok(MAP.every((row) => row.length === MAP[0].length && closed(row[0]) && closed(row.at(-1))));
  assert.ok([...MAP[0], ...MAP.at(-1)].every(closed));
  assert.equal(game.pickups.filter((item) => item.type === 'key').length, 1);
  for (const object of [...game.enemies, ...game.pickups, { x: game.door.x + game.door.nx * TILE, z: game.door.z + game.door.nz * TILE }]) {
    assert.ok(canOccupy(object.x, object.z));
    assert.ok(findPath(object, game.player).length > 0);
  }
  for (const prop of PROPS) assert.equal(MAP[prop.row][prop.col], '.', `${prop.type} (${prop.col},${prop.row})`);
  createGame(1); // deja el sector 7 para las demás pruebas
});

test('en el sector 8 la llave abre la puerta y lleva a la cueva del casero; sin llave solo avisa', () => {
  const game = activeGame(); nextLevel(game); game.enemies = [];
  atDoor(game); updateGame(game, {}, 0.05);
  assert.equal(game.status, 'playing'); assert.equal(game.level, 2); assert.match(game.notice, /llave/);
  game.player.hasKey = true;
  updateGame(game, {}, 0.05);
  assert.equal(game.level, 3); assert.equal(game.status, 'playing');
  assert.ok(game.events.includes('door')); assert.match(game.story, /casero/);
  createGame(1);
});

test('una partida nueva devuelve la llave a su sitio y el botón sin pulsar', () => {
  const game = activeGame();
  game.player.hasKey = true; game.button.pressed = true;
  game.pickups.find((item) => item.type === 'key').active = false;
  nextLevel(game);
  const fresh = createGame(1);
  assert.equal(fresh.level, 1);
  assert.equal(fresh.player.hasKey, false);
  assert.equal(fresh.button.pressed, false);
  assert.equal(fresh.door.open, false);
  assert.ok(fresh.pickups.find((item) => item.type === 'key').active);
});

// ----- ESCENARIOS DE ERIC: el piso (nivel 1) y la cueva del casero (último nivel) -----
test('el juego empieza en el piso de Eric y termina en la cueva del casero', () => {
  assert.deepEqual(LEVELS.map((level) => level.scenario || 'bloques'), ['pis', 'bloques', 'bloques', 'boss']);
  const game = createGame();
  assert.equal(game.level, 0); assert.equal(game.player.hasKey, false);
  assert.equal(game.door.kind, 'key'); assert.equal(game.button, null);
  assert.equal(game.pickups.filter((item) => item.type === 'key').length, 1);
  createGame(1);
});

test('en los escenarios todo cabe y se llega a todo andando, y los muebles no se meten en las paredes', () => {
  for (const level of [0, 3]) {
    const game = createGame(level);
    assert.ok(canOccupy(game.player.x, game.player.z), `inicio del nivel ${level}`);
    for (const enemy of game.enemies) {
      assert.ok(canOccupy(enemy.x, enemy.z, SETTINGS.enemyRadius), `${enemy.type} del nivel ${level}`);
      assert.ok(findPath(enemy, game.player).length > 0, `camino del ${enemy.type} del nivel ${level}`);
    }
    for (const item of game.pickups) {
      assert.ok(canOccupy(item.x, item.z), `${item.type} del nivel ${level}`);
      assert.ok(findPath(item, game.player).length > 0, `camino al ${item.type} del nivel ${level}`);
    }
    // Ninguna pared cruza el rectángulo de un mueble (ni por los bordes ni por dentro).
    const { walls } = ESCENARIS[LEVELS[level].scenario];
    const inside = (prop, x, z) => Math.abs(x - prop.x) <= prop.halfX && Math.abs(z - prop.z) <= prop.halfZ;
    for (const prop of PROPS) {
      for (const [x1, z1, x2, z2] of walls) {
        for (let t = 0; t <= 1; t += 0.05) assert.ok(!inside(prop, x1 + (x2 - x1) * t, z1 + (z2 - z1) * t), `${prop.type} del nivel ${level}`);
      }
    }
  }
  createGame(1);
});

test('las paredes del piso paran al jugador y tapan la vista', () => {
  const game = createGame(0);
  const start = { x: game.player.x, z: game.player.z };
  // Hacia el oeste hay una pared a menos de 3 m: andar 6 m no la atraviesa.
  moveBody(game.player, -6, 0);
  assert.ok(game.player.x > 0.3 && game.player.x < start.x);
  assert.ok(!canOccupy(game.player.x - 0.2, game.player.z));
  // El tirador del despacho no ve el punto de inicio: hay tabiques en medio.
  const shooter = game.enemies.find((enemy) => enemy.type === 'shooter');
  assert.equal(lineOfSight(shooter, start), false);
  createGame(1);
});

test('la puerta del piso pide la llave y con ella lleva al sector 7', () => {
  const game = createGame(0); game.status = 'playing'; game.enemies = [];
  const { door } = game;
  Object.assign(game.player, { x: door.fx + door.nx * (SETTINGS.radius + 0.1), z: door.fz + door.nz * (SETTINGS.radius + 0.1) });
  assert.ok(canOccupy(game.player.x, game.player.z));
  updateGame(game, {}, 0.05);
  assert.equal(game.level, 0); assert.match(game.notice, /llave/);
  game.player.hasKey = true;
  updateGame(game, {}, 0.05);
  assert.equal(game.level, 1); assert.equal(game.status, 'playing');
  assert.equal(game.player.hasKey, false);
  assert.ok(game.button && game.door.kind === 'button');
  createGame(1);
});

test('el casero aguanta doce impactos, pega más fuerte y al caer se gana la partida', () => {
  const game = createGame(3); game.status = 'playing';
  Object.assign(game.player, { x: game.button.x, z: game.button.z });
  updateGame(game, {}, 0.05);
  const boss = game.enemies.find((enemy) => enemy.type === 'boss');
  assert.equal(game.door, null);
  assert.equal(boss.hp, SETTINGS.bossHealth);
  assert.ok(boss.damage > SETTINGS.enemyDamage && boss.reach > 1.3);
  for (let i = 0; i < SETTINGS.bossHealth - 1; i++) hitEnemy(game, boss.id);
  assert.equal(game.status, 'playing');
  hitEnemy(game, boss.id);
  assert.equal(game.status, 'won'); assert.match(game.result, /casero/);
  createGame(1);
});

test('las estalagmitas de la cueva bloquean el paso y el hueco de la entrada no deja salir', () => {
  const game = createGame(3);
  // Rincón noroeste: lleno de estalagmitas.
  assert.equal(canOccupy(2.5, 2.5), false);
  // Centro de la cueva: libre.
  assert.ok(canOccupy(12.6, 7.6));
  // Andar hacia el este por el hueco de la entrada no saca al jugador de la cueva.
  moveBody(game.player, 5, 0);
  assert.ok(game.player.x < 24.6);
  createGame(1);
});

test('en el piso, cada perseguidor llega a pegar al jugador aunque esté junto a un objeto (no se atasca)', () => {
  // (6.5, 5.27): al otro lado de un tabique fino, a menos de un metro del perseguidor.
  for (const [x, z] of [[6.1, 0.9], [8.35, 9], [5.76, 4.25], [2.35, 3.1], [5.76, 11.6], [6.5, 5.27]]) {
    for (const id of createGame(0).enemies.filter((enemy) => enemy.type === 'chaser').map((enemy) => enemy.id)) {
      const game = createGame(0); game.status = 'playing';
      game.enemies = game.enemies.filter((enemy) => enemy.id === id);
      Object.assign(game.player, { x, z });
      let hit = false;
      for (let t = 0; t < 30 && !hit; t += 1 / 60) {
        updateGame(game, {}, 1 / 60);
        hit = game.player.health < SETTINGS.maxHealth;
        Object.assign(game.player, { x, z, health: SETTINGS.maxHealth });
      }
      assert.ok(hit, `el perseguidor ${id} no llega a (${x}, ${z})`);
    }
  }
  createGame(1);
});

test('en la cueva la munición vuelve a salir: sin balas aún se puede vencer al casero', () => {
  const game = createGame(3); game.status = 'playing'; game.enemies = [];
  Object.assign(game.player, { ammo: 0, reserve: 0 });
  const box = game.pickups.find((item) => item.type === 'ammo');
  Object.assign(game.player, { x: box.x, z: box.z }); updateGame(game, {}, 0.05);
  assert.equal(box.active, false); assert.equal(game.player.ammo, SETTINGS.magazine);
  Object.assign(game.player, { ammo: 0, reserve: 0, x: 12.6, z: 7.6 });
  tick(game, box.respawn + 0.1);
  assert.equal(box.active, true);
  Object.assign(game.player, { x: box.x, z: box.z }); updateGame(game, {}, 0.05);
  assert.equal(game.player.ammo, SETTINGS.magazine);
  createGame(1);
});

test('los objetos cambian de sitio en cada partida y siempre caen en un sitio libre y alcanzable', () => {
  const saved = dice.spot;
  try {
    for (const level of [0, 1, 2, 3]) {
      const places = new Set();
      for (const value of [0, 0.13, 0.5, 0.77, 0.999]) {
        dice.spot = () => value;
        const game = createGame(level);
        const taken = [game.player, ...game.enemies, ...(game.button ? [game.button] : [])];
        for (const item of game.pickups) {
          assert.ok(canOccupy(item.x, item.z), `${item.type} del nivel ${level}`);
          assert.ok(findPath(item, game.player).length > 0, `camino al ${item.type} del nivel ${level}`);
          assert.ok(taken.every((other) => Math.hypot(item.x - other.x, item.z - other.z) > 1.2), `${item.type} del nivel ${level} encima de algo`);
          for (const other of game.pickups) if (other !== item) assert.ok(Math.hypot(item.x - other.x, item.z - other.z) > 1.2);
        }
        places.add(JSON.stringify(game.pickups.map((item) => [item.x, item.z])));
      }
      assert.ok(places.size > 1, `en el nivel ${level} los objetos no cambian de sitio`);
    }
  } finally { dice.spot = saved; createGame(1); }
});

test('cada nivel con puerta tiene exactamente una llave', () => {
  for (const level of [0, 1, 2]) assert.equal(createGame(level).pickups.filter((item) => item.type === 'key').length, 1, `nivel ${level}`);
  assert.equal(createGame(3).pickups.filter((item) => item.type === 'key').length, 0);
  createGame(1);
});

test('ningún objeto cae encima de un mueble, tampoco de los libros del suelo (valores de prueba 0,71 y 0,745)', () => {
  const saved = dice.spot;
  try {
    for (const level of [0, 1, 2, 3]) {
      for (let value = 0; value < 1; value += 0.005) {
        dice.spot = () => value;
        const game = createGame(level);
        for (const item of game.pickups) {
          for (const prop of PROPS) assert.ok(Math.abs(item.x - prop.x) > prop.halfX + 0.3 || Math.abs(item.z - prop.z) > prop.halfZ + 0.3, `${item.type} sobre ${prop.type} (nivel ${level}, ${value})`);
        }
      }
    }
  } finally { dice.spot = saved; createGame(1); }
});

test('la historia se cuenta arriba de la pantalla: al empezar cada nivel, al coger la llave y al final', () => {
  const game = createGame(0);
  assert.match(game.story, /alquiler/); assert.match(game.story, /llave/);
  game.status = 'playing'; game.enemies = [];
  const key = game.pickups.find((item) => item.type === 'key');
  Object.assign(game.player, { x: key.x, z: key.z }); updateGame(game, {}, 0.05);
  assert.match(game.story, /casero/); assert.match(game.notice, /llave/);
  for (const level of [1, 2, 3]) {
    nextLevel(game);
    assert.equal(game.noticeTime, 0); // no queda el aviso «Tienes la llave» del nivel anterior
    assert.equal(game.story, `${LEVELS[level].story} Objetivo: ${level === 3 ? 'pisa el botón rojo para empezar el combate' : 'busca la llave'}.`);
  }
  Object.assign(game.player, { x: game.button.x, z: game.button.z });
  updateGame(game, {}, 0.05);
  const boss = game.enemies.find((enemy) => enemy.type === 'boss');
  for (let i = 0; i < SETTINGS.bossHealth; i++) hitEnemy(game, boss.id);
  assert.match(game.result, /piso/);
  createGame(1);
});

test('un objeto no se recoge a través de una pared (llave del piso con 0,01)', () => {
  const saved = dice.spot;
  try {
    dice.spot = () => 0.01;
    const game = createGame(0); game.status = 'playing'; game.enemies = [];
    const key = game.pickups.find((item) => item.type === 'key');
    // Al otro lado del tabique, a menos de 1 m.
    const behind = [[0.98, 0], [-0.98, 0], [0, 0.98], [0, -0.98]].map(([dx, dz]) => ({ x: key.x + dx, z: key.z + dz }))
      .find((spot) => canOccupy(spot.x, spot.z) && !lineOfSight(spot, key));
    assert.ok(behind, 'hay un sitio al otro lado de la pared');
    Object.assign(game.player, behind); updateGame(game, {}, 0.01);
    assert.equal(game.player.hasKey, false); assert.equal(key.active, true);
    Object.assign(game.player, { x: key.x, z: key.z }); updateGame(game, {}, 0.01);
    assert.equal(game.player.hasKey, true);
  } finally { dice.spot = saved; createGame(1); }
});

test('el botón de la cueva activa la pelea y el casero alterna ráfaga y embestida', () => {
  const game = createGame(3);
  game.status = 'playing';
  const boss = game.enemies[0];
  const start = boss.x;
  tick(game, 4);
  assert.equal(boss.x, start);
  assert.equal(game.thrown, 0);
  assert.equal(hitEnemy(game, boss.id), false);
  assert.ok(findPath(game.player, game.button).length);
  game.enemies = [boss];
  Object.assign(game.player, { x: game.button.x, z: game.button.z });
  tick(game, 1);
  assert.ok(game.button.pressed);
  assert.equal(boss.special.type, 'volley');
  tick(game, 0.65);
  assert.equal(game.briefcases.length, 3);
  assert.deepEqual(game.enemyShots.map(s => s.projectile), game.briefcases.map(b => b.id));
  tick(game, 2.4);
  assert.equal(boss.special.type, 'charge');
  const before = boss.x;
  tick(game, 1.4);
  assert.ok(boss.x > before + 4);
  createGame(1);
});
