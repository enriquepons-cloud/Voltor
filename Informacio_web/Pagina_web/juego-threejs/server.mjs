// =====================================================================
// server.mjs — EL SERVIDOR
//
// Es lo que arranca `npm start`. Hace una sola cosa: cuando el navegador pide
// una dirección (por ejemplo /src/main.js), busca ese archivo en el disco y se lo manda.
// Hace falta porque, abriendo el index.html con doble clic, el navegador no deja
// cargar módulos de JavaScript ni modelos 3D.
//
// Aquí no hay nada de las reglas del juego: para entender el juego te lo puedes saltar.
// =====================================================================
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(root, '../..'); // carpeta Informacio_web
// El juego se sirve en «/». Además se sirven los modelos y la página principal del repositorio.
const mounts = [
  { prefix: '/assets/', folder: resolve(siteRoot, 'assets') },
  { prefix: '/Pagina_web/', folder: resolve(siteRoot, 'Pagina_web') },
  { prefix: '/', folder: root },
];
// Al mandar un archivo hay que decirle al navegador de qué tipo es. Se sabe por la extensión.
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg',
};
// El puerto es el número que va después de los dos puntos en la dirección. Si no se dice otro, 5173.
const port = Number(process.env.PORT ?? 5173);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`PORT no es un puerto válido: ${process.env.PORT}. Prueba: PORT=5174 npm start`);
  process.exit(1);
}

// Se comparan siempre rutas reales, aunque alguna carpeta sea un enlace simbólico.
const realFolders = new Map();
async function realFolder(folder) {
  if (!realFolders.has(folder)) realFolders.set(folder, await realpath(folder));
  return realFolders.get(folder);
}

// Convierte la dirección que pide el navegador en un archivo del disco.
// Los dos `throw` son de seguridad: impiden usar algo como /../../ para leer archivos de fuera del proyecto.
async function findFile(pathname) {
  const mount = mounts.find(({ prefix }) => pathname.startsWith(prefix));
  const base = await realFolder(mount.folder);
  let file = resolve(base, '.' + (mount.prefix === '/' ? pathname : '/' + pathname.slice(mount.prefix.length)));
  if (file !== base && !file.startsWith(base + sep)) throw new Error('Fuera de la carpeta');
  if ((await stat(file)).isDirectory()) {
    // Sin la barra final, las rutas relativas de la página (styles.css, src/...) se romperían.
    if (!pathname.endsWith('/')) return { redirect: pathname + '/' };
    file = resolve(file, 'index.html');
  }
  file = await realpath(file);
  if (!file.startsWith(base + sep)) throw new Error('Fuera de la carpeta');
  return { file };
}

// Esto se ejecuta con cada petición. req = lo que pide el navegador, res = lo que se le contesta.
// Los números son códigos HTTP: 200 = aquí lo tienes, 301 = está en otra dirección,
// 404 = no existe, 405 = eso no está permitido.
const server = createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const { file, redirect } = await findFile(pathname);
    if (redirect) {
      res.writeHead(301, { Location: redirect }).end();
      return;
    }
    const data = await readFile(file);
    const type = types[extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type.startsWith('text/') || type === 'application/json' ? `${type}; charset=utf-8` : type,
      'Content-Length': data.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Archivo no encontrado');
  }
});
server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `El puerto ${port} está ocupado. Prueba: PORT=5174 npm start` : error.message);
  process.exitCode = 1;
});
// Arranca el servidor. 127.0.0.1 es «este mismo ordenador»: desde fuera no puede entrar nadie.
server.listen(port, '127.0.0.1', () => {
  const { port: realPort } = server.address();
  console.log(`V O L T O R · Sector 07 → http://127.0.0.1:${realPort}\nPágina principal → http://127.0.0.1:${realPort}/Pagina_web/\nCtrl+C para detener el servidor.`);
});
