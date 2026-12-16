// =====================================================================
// tools/escenaris.mjs — SACA LAS PAREDES DE LOS ESCENARIOS DE ERIC
//
// El piso (Pis/Pis.glb) y la sala del jefe (SalaBoss/SalaBoss.glb) son modelos enteros.
// Para chocar con sus paredes, el juego necesita saber dónde están. Este programa corta
// cada modelo con planos horizontales (como un plano de arquitecto) y guarda las líneas
// de corte en src/escenaris.js. Se ejecuta una sola vez, o cuando Eric cambia un escenario:
//
//   node tools/escenaris.mjs
//
// Solo usa Node y Three.js.
// =====================================================================
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';

// GLTFLoader espera un navegador; para leer un .glb desde Node basta con esto.
globalThis.self = globalThis;
globalThis.window = globalThis;
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');

const models = new URL('../../../assets/Modelos 3D/', import.meta.url);

// Cada escenario: su archivo, a qué escala se pone en el juego, qué piezas son paredes u obstáculos
// y a qué alturas se cortan (en metros del modelo). Las estalagmitas son conos: se cortan también
// cerca del suelo, donde son más anchas.
const SCENARIOS = {
  pis: {
    file: 'Pis/Pis.glb',
    scale: 1.25, // el piso de Eric mide 9,8 m de lado y 2 m de alto: un poco más grande para poder moverse
    solid: (name) => name === 'Parets',
    heights: [0.8],
  },
  boss: {
    file: 'SalaBoss/SalaBoss.glb',
    scale: 1,
    solid: (name) => name.startsWith('Paret') || name.startsWith('Estalagmita'),
    heights: [0.2, 1],
    // El hueco de la puerta del este da al vacío: se cierra con una línea (y scene.js lo tapa).
    extra: [[12, -5.8, 12, -2.6]],
  },
};

async function load(file) {
  const data = readFileSync(new URL(file, models));
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(buffer, '', resolve, reject));
  gltf.scene.updateMatrixWorld(true);
  return gltf.scene;
}

const round = (value) => Math.round(value * 1000) / 1000;
const out = {};
for (const [key, info] of Object.entries(SCENARIOS)) {
  const scene = await load(info.file);
  const bounds = new THREE.Box3().setFromObject(scene);
  // En el juego el escenario empieza en (0, 0): las casillas para buscar caminos van de ahí en adelante.
  const offset = [-bounds.min.x * info.scale, -bounds.min.z * info.scale];
  const toGame = (x, z) => [round(x * info.scale + offset[0]), round(z * info.scale + offset[1])];
  const walls = new Set();
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  scene.traverse((part) => {
    if (!part.isMesh || !info.solid(part.name)) return;
    const position = part.geometry.attributes.position;
    const index = part.geometry.index;
    const count = index ? index.count : position.count;
    for (const height of info.heights) {
      for (let i = 0; i < count; i += 3) {
        for (let k = 0; k < 3; k++) corners[k].fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(part.matrixWorld);
        // Donde el triángulo cruza la altura de corte sale un trozo de línea.
        const points = [];
        for (let k = 0; k < 3; k++) {
          const a = corners[k];
          const b = corners[(k + 1) % 3];
          if ((a.y - height) * (b.y - height) < 0) {
            const t = (height - a.y) / (b.y - a.y);
            points.push(toGame(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
          }
        }
        if (points.length !== 2) continue;
        const [[x1, z1], [x2, z2]] = points;
        if (Math.hypot(x2 - x1, z2 - z1) < 0.005) continue;
        walls.add(JSON.stringify(x1 < x2 || (x1 === x2 && z1 <= z2) ? [x1, z1, x2, z2] : [x2, z2, x1, z1]));
      }
    }
  });
  for (const [x1, z1, x2, z2] of info.extra || []) walls.add(JSON.stringify([...toGame(x1, z1), ...toGame(x2, z2)]));
  const size = bounds.getSize(new THREE.Vector3()).multiplyScalar(info.scale);
  out[key] = {
    model: info.file,
    scale: info.scale,
    offset: offset.map(round),
    width: round(size.x),
    depth: round(size.z),
    walls: [...walls].map((wall) => JSON.parse(wall)),
  };
  console.log(`${info.file}: ${out[key].walls.length} líneas, ${out[key].width} × ${out[key].depth} m`);
}

const lines = [
  '// Generado por tools/escenaris.mjs a partir de los modelos de Eric. No se edita a mano:',
  '// si cambia un escenario, vuelve a ejecutar `node tools/escenaris.mjs`.',
  '// walls = líneas de pared vistas desde arriba, en metros del juego: [x1, z1, x2, z2].',
  `export const ESCENARIS = ${JSON.stringify(out)};`,
  '',
];
writeFileSync(new URL('../src/escenaris.js', import.meta.url), lines.join('\n'));
