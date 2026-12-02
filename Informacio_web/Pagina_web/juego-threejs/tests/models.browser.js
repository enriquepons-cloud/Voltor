import { test, expect } from '@playwright/test';

async function inspectModels(page, modulePath = '/src/main.js') {
  return page.evaluate(async (modulePath) => {
    const { game, view } = await import(modulePath);
    const loaded = await view.modelsReady;
    // Esperar al siguiente dibujo para comprobar también las visibilidades.
    await new Promise(requestAnimationFrame);
    return {
      loaded,
      expected: game.enemies.length + game.pickups.length,
      enemies: game.enemies.map((enemy) => {
        const group = view.scene.getObjectByName(`enemigo:${enemy.id}`);
        return group.visible && group.children[0]?.name === 'modelo:Malvats/malvat.glb';
      }),
      pickups: game.pickups.map((item) => {
        const group = view.scene.getObjectByName(`suministro:${item.id}`);
        return group.children.some((child) => child.visible && child.name.startsWith('modelo:'));
      }),
    };
  }, modulePath);
}

test('carga los GLB reales, recoge sus modelos y los recupera al reiniciar', async ({ page }) => {
  await page.goto('/');
  const models = await inspectModels(page);
  expect(models.loaded).toHaveLength(models.expected);
  expect(models.loaded.every(Boolean)).toBe(true);
  expect(models.enemies.every(Boolean)).toBe(true);
  expect(models.pickups.every(Boolean)).toBe(true);
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.evaluate(async () => {
    const { game } = await import('/src/main.js');
    const item = game.pickups.find((entry) => entry.type === 'health');
    Object.assign(game.player, { x: item.x, z: item.z, health: 50 });
  });
  await expect(page.locator('#health')).toHaveText('75');
  expect(await page.evaluate(async () => {
    const { game, view } = await import('/src/main.js');
    const item = game.pickups.find((entry) => entry.type === 'health');
    return view.scene.getObjectByName(`suministro:${item.id}`).visible;
  })).toBe(false);
  await page.evaluate(() => document.exitPointerLock());
  await page.getByRole('button', { name: 'Reiniciar', exact: true }).click();
  await expect(page.locator('#health')).toHaveText('100');
  expect(await page.evaluate(async () => {
    const { game, view } = await import('/src/main.js');
    return game.pickups.every((item) => view.scene.getObjectByName(`suministro:${item.id}`).visible);
  })).toBe(true);
});

test('los disparos alcanzan los laterales y pies visibles del enemigo GLB', async ({ page }) => {
  await page.goto('/');
  await inspectModels(page);
  const hits = await page.evaluate(async () => {
    const { game, view } = await import('/src/main.js');
    game.enemies.forEach((enemy, index) => { enemy.hp = index === 4 ? 2 : 0; });
    Object.assign(game.enemies[4], { x: 25.5, z: 34.5 });
    return [{ x: 26.02, y: 1.5 }, { x: 25.5, y: 0.05 }].map(({ x, y }) => {
      Object.assign(game.player, { x, z: 37.5, yaw: 0, pitch: Math.atan2(y - 1.6, 3) });
      return view.shoot(game);
    });
  });
  expect(hits).toEqual([4, 4]);
});

test('carga los modelos al entrar desde la página principal con Python', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:5175/Pagina_web/');
  await page.getByRole('link', { name: 'Abrir el juego' }).click();
  await expect(page).toHaveURL('http://127.0.0.1:5175/Pagina_web/juego-threejs/');
  const models = await inspectModels(page, '/Pagina_web/juego-threejs/src/main.js');
  expect(models.loaded.every(Boolean)).toBe(true);
  expect(models.enemies.every(Boolean)).toBe(true);
  expect(models.pickups.every(Boolean)).toBe(true);
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  expect(errors).toEqual([]);
});

test('si falla un GLB conserva la figura provisional y se puede jugar', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/Malvats/malvat.glb', (route) => route.fulfill({ status: 404, body: 'Modelo no encontrado' }));
  await page.goto('/');
  const models = await inspectModels(page);
  expect(models.loaded.filter((loaded) => !loaded)).toHaveLength(6);
  expect(models.enemies.every((loaded) => !loaded)).toBe(true);
  expect(models.pickups.every(Boolean)).toBe(true);
  expect(await page.evaluate(async () => {
    const { view } = await import('/src/main.js');
    return view.scene.children.filter((child) => child.isSprite && child.visible).length;
  })).toBe(6);
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('#ammo')).toHaveText('04');
  expect(await page.evaluate(async () => (await import('/src/main.js')).game.enemies[4].hp)).toBe(1);
  expect(errors).toEqual([]);
});

test('carga la pistola del equipo con las manos y permite disparar', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  expect(await page.evaluate(async () => {
    const { view } = await import('/src/main.js');
    if (!await view.weaponReady) return false;
    const model = view.weapon.getObjectByName('modelo:Pistola/Pistola.glb');
    let meshes = 0;
    model?.traverse((part) => { if (part.isMesh) meshes++; });
    return meshes > 0 && view.weapon.visible && model.visible;
  })).toBe(true);
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('pistola-del-equipo.png') });
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('#ammo')).toHaveText('04');
  expect(await page.evaluate(async () => (await import('/src/main.js')).game.enemies[4].hp)).toBe(1);
  expect(errors).toEqual([]);
});

test('si no carga la pistola, las manos y los disparos siguen funcionando', async ({ page }) => {
  await page.route('**/Pistola/Pistola.glb', (route) => route.fulfill({ status: 404, body: 'Modelo no encontrado' }));
  await page.goto('/');
  expect(await page.evaluate(async () => (await import('/src/main.js')).view.weaponReady)).toBe(false);
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('#ammo')).toHaveText('04');
  expect(await page.evaluate(async () => (await import('/src/main.js')).game.enemies[4].hp)).toBe(1);
});

test('los GLB tienen tamaño razonable, apoyan en el suelo y el enemigo no es blanco liso', async ({ page }) => {
  await page.goto('/');
  const info = await page.evaluate(async () => {
    const { game, view } = await import('/src/main.js');
    await view.modelsReady;
    await view.weaponReady;
    const enemy = view.scene.getObjectByName(`enemigo:${game.enemies[0].id}`).children[0];
    const item = (type) => view.scene.getObjectByName(`suministro:${game.pickups.find((entry) => entry.type === type).id}`).children.find((child) => child.name.startsWith('modelo:'));
    const colors = [];
    enemy.traverse((part) => { if (part.isMesh) colors.push(part.material.color.getHex()); });
    // Caja que envuelve todos los vértices del modelo, ya colocados en el mundo.
    const bounds = (object) => {
      const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
      object.updateWorldMatrix(true, true);
      object.traverse((part) => {
        if (!part.isMesh) return;
        const position = part.geometry.attributes.position;
        for (let i = 0; i < position.count; i++) {
          const e = part.matrixWorld.elements; const x = position.getX(i); const y = position.getY(i); const z = position.getZ(i);
          const world = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
          for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], world[k]); max[k] = Math.max(max[k], world[k]); }
        }
      });
      return { min, max };
    };
    return {
      enemy: bounds(enemy), health: bounds(item('health')), ammo: bounds(item('ammo')), shield: bounds(item('shield')),
      weapon: bounds(view.weapon), colors,
    };
  });
  const finite = (list) => list.every(Number.isFinite);
  for (const name of ['enemy', 'health', 'ammo', 'shield', 'weapon']) {
    expect(finite([...info[name].min, ...info[name].max]), name).toBe(true);
  }
  // Altura de cada modelo en el juego (el grupo está en el suelo en y = 0 o a poca distancia).
  expect(info.enemy.max[1] - info.enemy.min[1]).toBeCloseTo(1.95, 1);
  expect(info.enemy.min[1]).toBeCloseTo(0, 1);
  expect(info.health.max[1] - info.health.min[1]).toBeCloseTo(0.62, 1);
  expect(info.ammo.max[1] - info.ammo.min[1]).toBeCloseTo(0.62, 1);
  expect(info.shield.max[1] - info.shield.min[1]).toBeCloseTo(0.95, 1);
  expect(info.colors.length).toBeGreaterThan(0);
  expect(info.colors.every((color) => color !== 0xffffff)).toBe(true);
});

test('la página principal servida por Node enlaza con el juego y los modelos cargan', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/Pagina_web/');
  await page.getByRole('link', { name: 'Abrir el juego' }).click();
  await expect(page).toHaveURL('/Pagina_web/juego-threejs/');
  const models = await inspectModels(page, '/Pagina_web/juego-threejs/src/main.js');
  expect(models.loaded.every(Boolean)).toBe(true);
  expect(models.enemies.every(Boolean)).toBe(true);
  expect(models.pickups.every(Boolean)).toBe(true);
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  expect(errors).toEqual([]);
});
