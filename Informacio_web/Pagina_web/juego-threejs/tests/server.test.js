import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

// Arranca el servidor real en un puerto libre (PORT=0) y devuelve su dirección.
function startServer(env = {}) {
  const child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '0', ...env } });
  const ready = new Promise((resolve, reject) => {
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) resolve(`http://127.0.0.1:${match[1]}`);
    });
    child.on('exit', (code) => reject(new Error(`El servidor terminó con código ${code}`)));
  });
  return { child, ready };
}

test('el servidor sirve el juego, los modelos y la página principal, y bloquea rutas peligrosas', async () => {
  const { child, ready } = startServer();
  try {
    const base = await ready;
    const get = (path, options) => fetch(base + path, { redirect: 'manual', ...options });
    const page = await get('/');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /^text\/html/);
    assert.equal((await get('/src/main.js')).headers.get('content-type').split(';')[0], 'text/javascript');
    const model = await get('/assets/Modelos%203D/Malvats/malvat.glb');
    assert.equal(model.status, 200);
    assert.equal(model.headers.get('content-type'), 'model/gltf-binary');
    assert.equal((await model.arrayBuffer()).byteLength, Number(model.headers.get('content-length')));
    assert.equal((await get('/assets/Audios/Dispar.mp3')).headers.get('content-type'), 'audio/mpeg');
    assert.equal((await get('/Pagina_web/')).status, 200);
    const folder = await get('/Pagina_web/juego-threejs');
    assert.equal(folder.status, 301);
    assert.equal(folder.headers.get('location'), '/Pagina_web/juego-threejs/');
    assert.equal((await get('/Pagina_web/juego-threejs/')).status, 200);
    assert.equal((await get('/no-existe')).status, 404);
    assert.equal((await get('/%2e%2e/%2e%2e/%2e%2e/etc/passwd')).status, 404);
    // «%2f» llega sin normalizar y, ya decodificado, intentaría salir de la carpeta montada.
    assert.equal((await get('/assets/..%2f..%2fPagina_web/index.html')).status, 404);
    assert.equal((await get('/Pagina_web/..%2f..%2fREADME.md')).status, 404);
    assert.equal((await get('/%00')).status, 404);
    assert.equal((await get('/%E0%A4%A')).status, 404);
    assert.equal((await get('/', { method: 'POST' })).status, 405);
    const head = await get('/', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
  } finally {
    child.kill();
  }
});

test('un PORT inválido termina con un mensaje claro, sin volcar un error interno', async () => {
  const { child, ready } = startServer({ PORT: 'abc' });
  const errors = [];
  child.stderr.on('data', (chunk) => errors.push(String(chunk)));
  await assert.rejects(ready, /código 1/);
  assert.match(errors.join(''), /PORT no es un puerto válido/);
  assert.doesNotMatch(errors.join(''), /at /);
});
