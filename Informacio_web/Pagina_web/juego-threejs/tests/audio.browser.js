import { test, expect } from '@playwright/test';

const SOUNDS = ['ammo', 'health', 'reload', 'shield', 'shot', 'steps'];

async function start(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.evaluate(async () => (await import('/src/audio.js')).sound.ready);
}
// Sustituye las funciones de sonido por otras que anotan las llamadas (el sonido real sigue funcionando).
async function spyOnSound(page) {
  await page.evaluate(async () => {
    const { sound } = await import('/src/audio.js');
    window.__calls = [];
    for (const name of ['play', 'stop', 'setSteps', 'stopAll']) {
      const original = sound[name].bind(sound);
      sound[name] = (...args) => { window.__calls.push([name, ...args]); return original(...args); };
    }
  });
}
const calls = (page) => page.evaluate(() => window.__calls);

test('los seis sonidos del juego cargan al pulsar Jugar, sin errores', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  await start(page);
  expect((await page.evaluate(async () => (await import('/src/audio.js')).sound.loaded)).sort()).toEqual(SOUNDS);
  expect(await page.evaluate(async () => (await (await fetch('/assets/Audios/Dispar.mp3', { method: 'HEAD' })).headers.get('content-type')))).toBe('audio/mpeg');
  expect(errors).toEqual([]);
});

test('disparar, recargar y recoger suministros reproducen su sonido', async ({ page }) => {
  await start(page);
  await spyOnSound(page);
  // Además de anotar las llamadas, se comprueba que el navegador crea fuentes de audio de verdad.
  await page.evaluate(() => {
    window.__sources = [];
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { window.__sources.push(args.slice(1)); return original.apply(this, args); };
  });
  await page.mouse.down(); await page.mouse.up();
  await page.keyboard.press('KeyR');
  // Se reproduce solo el trozo útil de cada MP3: [inicio, duración] en segundos.
  const [shot, reload] = await page.evaluate(() => window.__sources);
  expect([[2.2, 0.6], [5.5, 0.65]]).toContainEqual(shot);
  expect(reload).toEqual([0.15, 1.5]);
  expect((await calls(page)).filter(([name]) => name === 'play')).toEqual([['play', 'shot'], ['play', 'reload']]);
  // Recoger munición durante la recarga la cancela: se reproduce su sonido y se corta el de recarga.
  await page.evaluate(async () => {
    const { game } = await import('/src/main.js');
    game.enemies.forEach((enemy) => { enemy.hp = 0; });
    const ammo = game.pickups.find((item) => item.type === 'ammo');
    Object.assign(game.player, { x: ammo.x, z: ammo.z });
  });
  await expect.poll(async () => (await calls(page)).some(([name, arg]) => name === 'play' && arg === 'ammo')).toBe(true);
  expect((await calls(page)).some(([name, arg]) => name === 'stop' && arg === 'reload')).toBe(true);
  for (const [type, extra] of [['health', { health: 50 }], ['shield', {}]]) {
    await page.evaluate(async ([type, extra]) => {
      const { game } = await import('/src/main.js');
      const item = game.pickups.find((entry) => entry.type === type && entry.active);
      Object.assign(game.player, { x: item.x, z: item.z }, extra);
    }, [type, extra]);
    await expect.poll(async () => (await calls(page)).some(([name, arg]) => name === 'play' && arg === type)).toBe(true);
  }
});

test('los pasos suenan solo al caminar, más rápido al correr, y todo se silencia en pausa', async ({ page }) => {
  await start(page);
  await page.evaluate(async () => {
    const { game } = await import('/src/main.js');
    game.enemies.forEach((enemy) => { enemy.hp = 0; });
  });
  await spyOnSound(page);
  await page.waitForTimeout(150);
  expect((await calls(page)).some(([name, walking]) => name === 'setSteps' && walking)).toBe(false);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(250);
  expect((await calls(page)).some(([name, walking, sprint]) => name === 'setSteps' && walking && !sprint)).toBe(true);
  await page.keyboard.down('ShiftLeft'); await page.waitForTimeout(250);
  expect((await calls(page)).some(([name, walking, sprint]) => name === 'setSteps' && walking && sprint)).toBe(true);
  await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW'); await page.waitForTimeout(250);
  const before = (await calls(page)).length;
  await page.waitForTimeout(150);
  expect((await calls(page)).slice(before).every(([name, walking]) => name !== 'setSteps' || !walking)).toBe(true);
  await page.keyboard.down('KeyW');
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  expect((await calls(page)).some(([name]) => name === 'stopAll')).toBe(true);
  await page.keyboard.up('KeyW');
});

test('si falta un audio, el juego sigue en silencio sin romperse', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/Pasos.mp3', (route) => route.fulfill({ status: 404, body: 'No encontrado' }));
  await start(page);
  expect((await page.evaluate(async () => (await import('/src/audio.js')).sound.loaded)).sort()).toEqual(SOUNDS.filter((name) => name !== 'steps'));
  await page.keyboard.down('KeyW'); await page.waitForTimeout(300); await page.keyboard.up('KeyW');
  await page.mouse.down(); await page.mouse.up();
  await expect(page.locator('#ammo')).toHaveText('04');
  expect(errors).toEqual([]);
});
