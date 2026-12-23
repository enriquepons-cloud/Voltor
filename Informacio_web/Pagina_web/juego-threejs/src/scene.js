// =====================================================================
// scene.js — LO QUE SE VE
//
// Dibuja el juego en 3D con Three.js. No decide ninguna regla: mira el objeto
// `game` de core.js y pone cada cosa en su sitio.
//
// Palabras de Three.js que salen todo el rato:
//   scene    -> el escenario, donde se meten todos los objetos
//   camera   -> desde dónde se mira (aquí, tus ojos)
//   renderer -> el que convierte escena + cámara en la imagen que ves
//   geometry -> la forma de un objeto (caja, cilindro...)
//   material -> su color y cómo le da la luz
//   mesh     -> forma + material = un objeto que se puede dibujar
//   group    -> como una carpeta de objetos que se mueven juntos
//   .glb     -> un modelo 3D exportado desde Blender
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { MAP, TILE, SETTINGS, PROPS, PROP_TYPES, DOOR_WIDTH, LEVELS, center } from './core.js';
import { ESCENARIS } from './escenaris.js';

const modelLoader = new GLTFLoader();
// Modelos que ya se han pedido, para no descargar dos veces el mismo archivo.
const modelCache = new Map();
const modelsURL = new URL('../../../assets/Modelos%203D/', import.meta.url);
// En pantallas Retina más de 2 píxeles por punto apenas se nota y cuesta mucho.
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

// loadModel devuelve una «promesa»: el modelo tarda en descargarse, y con .then()
// se dice qué hay que hacer cuando llegue (y con .catch(), qué hacer si falla).
//   path = archivo, height = cuántos metros de alto debe medir, palette = de qué color teñirlo
// Ajusta los modelos de Blender al tamaño del juego y los apoya en el suelo.
function loadModel(path, height, palette, maxWidth = Infinity) {
  const cacheKey = `${path}:${height}:${palette || ''}:${maxWidth}`;
  if (!modelCache.has(cacheKey)) {
    const pending = modelLoader.loadAsync(new URL(path, modelsURL).href).then(({ scene: model }) => {
      const bounds = new THREE.Box3().setFromObject(model);
      // Cada modelo viene de Blender con un tamaño distinto. Se mide la caja que lo envuelve
      // y se calcula por cuánto multiplicarlo para que mida lo que queremos.
      const size = bounds.getSize(new THREE.Vector3());
      const middle = bounds.getCenter(new THREE.Vector3());
      const scale = Math.min(height / Math.max(size.y, 0.001), maxWidth / Math.max(size.x, size.z, 0.001));
      model.scale.setScalar(scale);
      model.position.set(-middle.x * scale, -bounds.min.y * scale, -middle.z * scale);
      const adjustedMaterials = new Set();
      // traverse = pasar por todas las piezas del modelo, una a una, para retocar sus colores.
      model.traverse((part) => {
        if (!part.isMesh) return;
        part.castShadow = false;
        part.receiveShadow = false;
        if (!part.material) return;
        const materials = Array.isArray(part.material) ? part.material : [part.material];
        for (const material of materials) {
          if (!material.color || adjustedMaterials.has(material)) continue;
          adjustedMaterials.add(material);
          // Sin mapa de entorno, el metal puro de Blender se vería casi negro.
          material.metalness = Math.min(material.metalness ?? 0, 0.15);
          material.roughness = Math.max(material.roughness ?? 1, 0.65);
          const color = material.color;
          if (palette === 'health' && color.r > color.g * 1.4 && color.r > color.b * 1.4) color.set(0x278b45);
          if (palette === 'shield') color.set(color.r + color.g + color.b > 1.2 ? 0x388bea : 0x123c83);
          if (palette === 'ammo') color.set(0xb08a35);
          // La llave no trae color: dorada para que se vea desde lejos.
          if (palette === 'key') color.set(0xd9a93a);
          // El GLB del enemigo no trae color: se tiñe para que destaque sobre las paredes grises.
          if (palette === 'enemy') color.set(0xb0584a);
          // Los tiradores (quietos) se tiñen de azul para distinguirlos de los perseguidores rojos.
          if (palette === 'shooter') color.set(0x5a6bb0);
          // El sillón de Enrique es negro y se perdía contra el suelo oscuro: el asiento pasa a piel marrón muy oscura (la pata sigue negra).
          if (palette === 'sillon' && material.name === 'Material') color.set(0x4a2f22);
        }
      });
      model.name = `modelo:${path}`;
      return model;
    }).catch((error) => {
      console.warn(`No se pudo cargar ${path}; se usará su figura provisional.`, error);
      throw error;
    });
    modelCache.set(cacheKey, pending);
  }
  return modelCache.get(cacheKey).then((model) => model.clone(true));
}

// Escenario entero de Eric (el piso o la cueva). Se coloca con la misma escala y el mismo
// desplazamiento con los que tools/escenaris.mjs sacó sus paredes, así lo que ves coincide con lo que choca.
const scenarioCache = new Map();
function loadScenario(key) {
  const { model: path, scale, offset } = ESCENARIS[key];
  if (!scenarioCache.has(key)) {
    scenarioCache.set(key, modelLoader.loadAsync(new URL(path, modelsURL).href).then(({ scene: model }) => {
      const holder = new THREE.Group();
      holder.name = `escenario:${path}`;
      model.traverse((part) => {
        if (!part.isMesh) return;
        for (const material of [].concat(part.material || [])) {
          // Igual que con los demás modelos: sin metal puro, que sin reflejos se vería negro.
          material.metalness = Math.min(material.metalness ?? 0, 0.15);
          material.roughness = Math.max(material.roughness ?? 1, 0.65);
        }
      });
      holder.add(model);
      holder.scale.setScalar(scale);
      holder.position.set(offset[0], 0, offset[1]);
      return holder;
    }).catch((error) => {
      console.warn(`No se pudo cargar ${path}; se usarán paredes provisionales.`, error);
      throw error;
    }));
  }
  return scenarioCache.get(key).then((model) => model.clone(true));
}

// ----- ANIMACIONES -----
// Un modelo animado tiene huesos por dentro (el esqueleto) y un «clip»: la grabación de cómo
// se mueven esos huesos. El «mixer» es el reproductor: cada mixer.update(dt) avanza la animación.
// Malo animado (Mixamo, archivos FBX de Enrique). El idle es la base: trae la malla, la piel (skinning)
// y el esqueleto. Los demás FBX solo traen movimiento y se aplican sobre ese mismo esqueleto.
const fbxLoader = new FBXLoader();
const mutantURL = new URL('AnimacionsMalvat/', modelsURL);
const MUTANT_BASE = 'Malvat IDLE/Breathing Idle (1).fbx';
const MUTANT_CLIPS = {
  idle: 'AnimacionsMalvat/mutant breathing idle.fbx',
  run: 'AnimacionsMalvat/mutant run.fbx',
  attack: 'AnimacionsMalvat/mutant swiping.fbx',
  death: 'AnimacionsMalvat/mutant dying.fbx',
  throw: 'AnimacióLlençamentObjecte/Goalie Throw.fbx', // ataque a distancia de los tiradores
};
// El lanzamiento suelta el objeto a los 1,63 s del clip; se reproduce al doble de velocidad
// para que quepa entre disparo y disparo, y empieza antes del disparo para soltar justo a tiempo.
const THROW_SPEED = 2;
const THROW_LEAD = 1.63 / THROW_SPEED;
const WINDUP = SETTINGS.chaserWindup;
// Cada tipo de enemigo tiene su color, con el mismo acabado que los modelos GLB.
const mutantSkins = new Map();
const mutantSkin = (color) => {
  if (!mutantSkins.has(color)) mutantSkins.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.15 }));
  return mutantSkins.get(color);
};
const isMutantSkin = (material) => [...mutantSkins.values()].includes(material);
let mutantData;
const enemyModels = {
  shooter: 'Enemic/Enemic que dispara/Enemic que dispara.glb',
  chaser: 'Enemic/Enemic que persegueix/EnemicQuePersegeuix.glb',
};

async function loadEnemy(type, height, color) {
  if (!enemyModels[type]) return loadMutant(height, color);
  const mesh = await loadModel(enemyModels[type], height).catch(() => null);
  if (!mesh) return loadMutant(height, color);

  // La cara pintada mira a +X en Blender. El juego apunta a +Z.
  const model = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.y = -Math.PI / 2;
  const skins = [];
  // Dejar solo la cara ilustrada. El canto y la trasera son blancos.
  mesh.traverse((part) => {
    if (!part.isMesh) return;
    if (!part.material.map) { part.visible = false; return; }
    // Material propio para cada enemigo: así el destello del impacto solo se ve en el que lo recibe.
    part.material = part.material.clone();
    part.material.emissive.set(0xff2010);
    part.material.emissiveIntensity = 0;
    skins.push(part.material);
  });
  body.add(mesh);
  model.add(body);

  // Son figuras rígidas. El pivote está en los pies y el asa se mueve con el tirador.
  const hand = new THREE.Group();
  hand.name = 'asa';
  hand.position.set(-0.67, 1.12, 0.21);
  model.add(hand);
  const mixer = new THREE.AnimationMixer(model);
  const track = (path, times, values) => new THREE.NumberKeyframeTrack(path, times, values);
  const action = (name, ...tracks) => mixer.clipAction(new THREE.AnimationClip(name, -1, tracks));
  const actions = {
    idle: action('idle', track('.rotation[z]', [0, 1, 2], [0, 0.025, 0])),
    // Anda a zancadas: un salto por pie, balanceándose a los lados y con el cuerpo echado hacia delante.
    run: action('run',
      track('.position[y]', [0, 0.15, 0.3, 0.45, 0.6], [0, 0.08, 0, 0.08, 0]),
      track('.rotation[z]', [0, 0.15, 0.45, 0.6], [0, 0.09, -0.09, 0]),
      track('.rotation[x]', [0, 0.6], [0.1, 0.1])),
    // Coge impulso hacia atrás mientras dura el aviso (chaserWindup) y embiste justo cuando core.js da el golpe.
    attack: action('attack',
      track('.position[z]', [0, WINDUP - 0.05, WINDUP + 0.05, WINDUP + 0.35], [0, -0.2, 0.05, 0]),
      track('.rotation[x]', [0, WINDUP - 0.05, WINDUP + 0.05, WINDUP + 0.35], [0, -0.3, 0.08, 0])),
    // Cae de espaldas, rebota un poco y se hunde en el suelo.
    death: action('death',
      track('.rotation[x]', [0, 0.45, 0.55, 0.65, 2], [0, -1.5, -1.38, -1.5, -1.5]),
      track('.position[y]', [0, 0.45, 1.4, 2], [0, 0.06, 0.06, -0.3])),
    throw: action('throw',
      track('.rotation[x]', [0, THROW_LEAD - 0.12, THROW_LEAD, 1.1], [0, -0.2, 0.16, 0]),
      track('asa.position[y]', [0, THROW_LEAD, 1.1], [1.12, 1.8, 1.12]),
      track('asa.position[z]', [0, THROW_LEAD, 1.1], [0.21, 0.6, 0.21])),
  };
  actions.death.setLoop(THREE.LoopOnce, 1);
  actions.death.clampWhenFinished = true;
  actions.attack.setLoop(THREE.LoopOnce, 1);
  actions.throw.setLoop(THREE.LoopOnce, 1);
  actions.idle.play();
  return { model, mixer, actions, hand, skins, strideSpeed: 2 };
}

function loadMutant(height, color) {
  const load = (file) => fbxLoader.loadAsync(new URL(file, mutantURL).href);
  mutantData ??= Promise.all([load(MUTANT_BASE), ...Object.values(MUTANT_CLIPS).map(load)]).then(([model, ...sources]) => {
    // El FBX trae la luz y la cámara de la escena de Blender (una luz de intensidad 1000 que lo dejaba todo blanco): fuera.
    const extras = [];
    model.traverse((part) => { if (part.isLight || part.isCamera) extras.push(part); });
    extras.forEach((part) => part.removeFromParent());
    const clips = {};
    let runTravel = 0;
    Object.keys(MUTANT_CLIPS).forEach((name, index) => {
      const clip = sources[index].animations[0];
      clip.name = name;
      // El juego mueve al enemigo: la cadera se fija en horizontal (x, z) para que la animación no lo desplace.
      const hips = clip.tracks.find((track) => /Hips\.position$/.test(track.name));
      if (hips) {
        const values = hips.values;
        if (name === 'run') runTravel = Math.abs(values[values.length - 1] - values[2]);
        for (let i = 0; i < values.length; i += 3) {
          values[i] = values[0];
          values[i + 2] = values[2];
        }
      }
      clips[name] = clip;
    });
    // Se mide de pie (primer fotograma del reposo), no con los brazos en cruz del archivo base.
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(clips.idle).play();
    mixer.update(0);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model, true);
    const scale = height / Math.max(bounds.max.y - bounds.min.y, 0.001);
    // Metros que avanza la carrera por segundo, para mover las piernas al ritmo real del enemigo.
    const strideSpeed = runTravel ? runTravel * scale / clips.run.duration : 1;
    model.traverse((part) => {
      if (part.isSkinnedMesh) part.frustumCulled = false;
    });
    return { model, clips, scale, strideSpeed, footY: bounds.min.y };
  });
  return mutantData.then(({ model, clips, scale, strideSpeed, footY }) => {
    const body = cloneSkinned(model);
    // El FBX trae un material Phong que con las luces del juego se ve blanco: se usa el acabado de los GLB.
    body.traverse((part) => { if (part.isMesh) part.material = mutantSkin(color); });
    const holder = new THREE.Group();
    body.scale.multiplyScalar(scale);
    body.position.y = -footY * scale;
    holder.add(body);
    const mixer = new THREE.AnimationMixer(body);
    const actions = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, mixer.clipAction(clip)]));
    actions.death.setLoop(THREE.LoopOnce, 1);
    actions.death.clampWhenFinished = true;
    actions.throw.setLoop(THREE.LoopOnce, 1);
    actions.throw.timeScale = THROW_SPEED;
    actions.idle.play();
    mixer.update(0);
    // De la mano derecha sale la estela del disparo de los tiradores.
    return { model: holder, mixer, strideSpeed, actions, hand: body.getObjectByName('mixamorigRightHand') };
  });
}

// Archivo de cada mueble. `yaw` gira el modelo para que su frente mire hacia +z, como espera el juego.
const PROP_MODELS = {
  armario: { path: 'Armari/Armari.glb', yaw: 0 },
  sofa: { path: 'Mobles/SofaSimplificat.glb', yaw: -Math.PI / 2 },
  sillon: { path: 'Mobles/sillonColoreado.glb', yaw: -Math.PI / 2, palette: 'sillon' },
  mesa: { path: 'Taula/taula.glb', yaw: 0 },
  libro: { path: 'Llibre/llibre.glb', yaw: 0 },
  libroFeminista: { path: 'Llibre/llibreFeminista.glb', yaw: 0 },
};

// Un dibujo pequeño para los enemigos. El fondo queda transparente.
function createEnemyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  // Se pinta a mano con rectángulos: cabeza, cuerpo, brazos, piernas y ojos.
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#bbbbbb';
  ctx.fillRect(11, 2, 10, 9);
  ctx.fillStyle = '#555555';
  ctx.fillRect(9, 11, 14, 12);
  ctx.fillRect(5, 12, 4, 13);
  ctx.fillRect(23, 12, 4, 13);
  ctx.fillStyle = '#333333';
  ctx.fillRect(10, 23, 5, 9);
  ctx.fillRect(18, 23, 5, 9);
  ctx.fillStyle = '#111111';
  ctx.fillRect(13, 5, 2, 2);
  ctx.fillRect(18, 5, 2, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

// Monta todo el escenario una sola vez, al abrir la página. Al final devuelve
// las funciones que usa main.js: render() para dibujar, shoot() para disparar...
export function createScene(canvas, game) {
  // ----- LO BÁSICO: renderer, escena, cámara y luces -----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // Usar la resolución real, también en las pantallas Retina del Mac.
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth, innerHeight);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x555555);
  // 75 = grados de visión. 0.05 y 100 = distancia mínima y máxima a la que se dibuja, en metros.
  const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 100);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  // AmbientLight ilumina todo por igual. DirectionalLight es como el sol: viene de un lado y da volumen.
  scene.add(new THREE.AmbientLight(0xffffff, 1.5));
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(10, 20, 5);
  scene.add(light);

  // Los colores. 0x999999 es lo mismo que #999999 en CSS.
  const wallMaterial = new THREE.MeshLambertMaterial({ color: 0x999999 });
  const darkMaterial = new THREE.MeshLambertMaterial({ color: 0x444444 });
  const whiteMaterial = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
  const shieldMaterial = new THREE.MeshLambertMaterial({ color: 0x1852b4 });
  const shieldFaceMaterial = new THREE.MeshLambertMaterial({ color: 0x388bea, side: THREE.DoubleSide });
  const shieldMarkMaterial = new THREE.MeshBasicMaterial({ color: 0xd5edff });
  const healthMaterial = new THREE.MeshLambertMaterial({ color: 0x278b45 });
  const healthLidMaterial = new THREE.MeshLambertMaterial({ color: 0x42b567 });
  const brassMaterial = new THREE.MeshLambertMaterial({ color: 0xcba43f });
  const copperMaterial = new THREE.MeshLambertMaterial({ color: 0x946433 });
  // Las cajas del mismo tamaño comparten geometría (las paredes son más de cien).
  const boxGeometries = new Map();
  // Atajo: crea una caja de ese tamaño, la pone en (x, y, z) y la mete dentro de `parent`.
  function box(parent, width, height, depth, x, y, z, material) {
    const key = `${width}x${height}x${depth}`;
    if (!boxGeometries.has(key)) boxGeometries.set(key, new THREE.BoxGeometry(width, height, depth));
    const mesh = new THREE.Mesh(boxGeometries.get(key), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  // ----- EL NIVEL: suelo, paredes, enemigos, objetos, botón, puerta y muebles -----
  // Todo va dentro de un grupo. Al pasar de nivel o reiniciar, se quita el grupo y se monta otro.
  const texture = createEnemyTexture();
  const exitMaterial = new THREE.MeshBasicMaterial({ color: 0xf3ecd2 });
  const tunnelMaterial = new THREE.MeshBasicMaterial({ color: 0x050505 });
  // Caja de 1 × 1 × 1 que se estira: las paredes de los escenarios tienen largos distintos.
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const frameMaterial = new THREE.MeshLambertMaterial({ color: 0x3a3f45 });
  const woodMaterial = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
  const steelMaterial = new THREE.MeshLambertMaterial({ color: 0x2e4a6b });
  // Maletín de Enrique (46 cm de ancho): lo que lanzan los tiradores. Si no carga, lanzan la estela de siempre.
  const briefcaseReady = loadModel('MaletinArrojadizo/Maletin.glb', 0.4).catch(() => null);
  // Sus piezas las comparten todos los maletines de todos los niveles: al cambiar de nivel no se borran.
  const briefcaseParts = new Set();
  briefcaseReady.then((model) => model?.traverse((part) => {
    if (part.geometry) briefcaseParts.add(part.geometry);
    for (const material of [].concat(part.material || [])) briefcaseParts.add(material);
  }));
  function buildLevel(game) {
    const levelGroup = new THREE.Group();
    levelGroup.name = `nivel:${game.level + 1}`;
    const loads = [];
    const info = LEVELS[game.level];
    const walls = [];
    let floor;
    let ceiling;
    if (info.scenario) {
      // ----- ESCENARIO DE ERIC (el piso o la cueva) -----
      // Se ve su modelo. Debajo hay, invisibles, el suelo, el techo y una pared fina por cada línea de
      // src/escenaris.js: son las que paran los disparos (igual que en core.js) y las que se ven si el modelo no carga.
      const { width, depth, walls: lines } = ESCENARIS[info.scenario];
      const provisional = [];
      floor = box(levelGroup, width, 0.2, depth, width / 2, -0.1, depth / 2, darkMaterial);
      ceiling = box(levelGroup, width, 0.2, depth, width / 2, info.height + 0.1, depth / 2, darkMaterial);
      provisional.push(floor, ceiling);
      for (const [x1, z1, x2, z2] of lines) {
        const wall = new THREE.Mesh(unitBox, wallMaterial);
        wall.position.set((x1 + x2) / 2, info.height / 2, (z1 + z2) / 2);
        wall.scale.set(Math.hypot(x2 - x1, z2 - z1), info.height, 0.04);
        wall.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        levelGroup.add(wall);
        walls.push(wall);
        provisional.push(wall);
      }
      // La cueva tiene un hueco en la pared del este (por donde entras): se tapa con negro, como si fuera un túnel.
      if (info.gap) {
        const { x, z, sizeX, sizeZ, height } = info.gap;
        box(levelGroup, sizeX, height, sizeZ, x, height / 2, z, tunnelMaterial);
      }
      loads.push(loadScenario(info.scenario).then((model) => {
        levelGroup.add(model);
        provisional.forEach((part) => { part.visible = false; }); // siguen ahí para los disparos
        return true;
      }).catch(() => false));
    } else {
      // ----- SUELO, TECHO Y PAREDES: se recorre el MAP y por cada '#' se pone un bloque -----
      const sizeX = MAP[0].length * TILE;
      const sizeZ = MAP.length * TILE;
      floor = box(levelGroup, sizeX, 0.2, sizeZ, sizeX / 2, -0.1, sizeZ / 2, darkMaterial);
      ceiling = box(levelGroup, sizeX, 0.2, sizeZ, sizeX / 2, 3.9, sizeZ / 2, darkMaterial);
      // Suelo, techo y paredes no se mueven: no hace falta recalcular sus matrices.
      for (const fixed of [floor, ceiling]) { fixed.matrixAutoUpdate = false; fixed.updateMatrix(); }
      for (let row = 0; row < MAP.length; row++) {
        for (let col = 0; col < MAP[row].length; col++) {
          if (MAP[row][col] !== '#') continue;
          const position = center(col, row);
          const wall = box(levelGroup, TILE, 3.8, TILE, position.x, 1.9, position.z, wallMaterial);
          wall.matrixAutoUpdate = false;
          wall.updateMatrix();
          walls.push(wall);
        }
      }
    }

    // ----- ENEMIGOS -----
    // Cada enemigo son tres cosas:
    //   sprite     -> un dibujo plano, por si el modelo 3D no ha cargado todavía
    //   modelGroup -> el modelo 3D, que es lo que ves
    //   hitbox     -> una caja invisible, que es a lo que le dan tus balas
    const enemies = game.enemies.map((enemy) => {
      // El sprite sirve de respaldo mientras carga el modelo de Blender.
      // El casero mide 3,1 m; los demás, 1,95 m. Cada tipo tiene su color.
      const height = enemy.type === 'boss' ? 3.1 : 1.95;
      const grow = height / 1.95;
      const color = { chaser: 0xb0584a, shooter: 0x5a6bb0, boss: 0x4b2a5e }[enemy.type];
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, alphaTest: 0.1 }));
      sprite.scale.set(1.65 * grow, 2.15 * grow, 1);
      levelGroup.add(sprite);
      const modelGroup = new THREE.Group();
      modelGroup.name = `enemigo:${enemy.id}`;
      levelGroup.add(modelGroup);
      // Sombra redonda bajo los pies: sin ella las figuras parecen flotar.
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45 * grow, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      levelGroup.add(shadow);
      const hitbox = box(levelGroup, 0.85, 1.95, 0.55, enemy.x, 1.08, enemy.z, darkMaterial);
      hitbox.visible = false;
      hitbox.userData.enemyId = enemy.id;
      const visual = { sprite, modelGroup, hitbox, shadow, skins: [], hitboxY: 1.08, muzzle: null, mixer: null, actions: null, current: 'idle', strideSpeed: 1, lastX: enemy.x, lastZ: enemy.z };
      // Cuando llega el modelo: se ajusta la caja invisible a su tamaño, se añade y se quita el dibujo plano.
      const placeModel = (model) => {
        // Caja de disparo ajustada al cuerpo (no a los brazos extendidos de la pose base).
        const size = new THREE.Box3().setFromObject(model, true).getSize(new THREE.Vector3());
        hitbox.scale.set(Math.min(size.x, 1.1 * grow) / 0.85, size.y / 1.95, THREE.MathUtils.clamp(size.z, 0.55, 0.8 * grow) / 0.55);
        visual.hitboxY = size.y / 2;
        modelGroup.add(model);
        sprite.visible = false;
      };
      const staticModel = () => loadModel('Malvats/malvat.glb', height, enemy.type === 'shooter' ? 'shooter' : 'enemy').then((model) => {
        placeModel(model);
        // Los tiradores llevan pistola; si ella falla, el enemigo se ve igualmente.
        return enemy.type === 'shooter' ? addEnemyGun(visual).then(() => true) : true;
      });
      const load = loadEnemy(enemy.type, height, color).then(({ model, mixer, strideSpeed, actions, hand, skins = [] }) => {
        placeModel(model);
        visual.skins = skins;
        visual.mixer = mixer;
        visual.actions = actions;
        visual.strideSpeed = strideSpeed;
        if (enemy.type === 'shooter') {
          visual.muzzle = hand;
          holdBriefcase(visual, model, hand);
        }
        return true;
      }).catch(() => staticModel());
      loads.push(load.catch(() => false));
      return visual;
    });

    // El tirador animado lleva el maletín de Enrique en la mano derecha hasta que lo lanza.
    // La mano es un hueso del modelo escalado: el maletín se encoge al revés para que mida lo mismo.
    // Se coloca con el malo en reposo: el asa a la altura de la mano, la caja colgando recta hacia el suelo
    // y de canto hacia delante, como se lleva un maletín. Luego se mueve con la mano en cada animación.
    function holdBriefcase(visual, model, hand) {
      if (!hand) return;
      briefcaseReady.then((briefcase) => {
        if (!briefcase) return;
        model.updateMatrixWorld(true);
        // Una caja aparte para el maletín: el modelo guarda dentro su propio centrado, que no hay que pisar.
        const held = new THREE.Group();
        held.name = 'maletin-en-mano';
        held.add(briefcase.clone(true));
        // De canto respecto al cuerpo del malo (el malo puede estar girado hacia el jugador).
        held.quaternion.copy(model.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
        held.position.copy(hand.getWorldPosition(new THREE.Vector3())).y -= 0.43; // 40 cm de maletín y 3 de asa
        // Pasar de las medidas del malo a las del hueso de la mano (que está girado y escalado).
        hand.attach(held);
        visual.held = held;
      });
    }

    // Pistola en la mano de un tirador (el mismo modelo que lleva el jugador). Se mueve y gira con el enemigo.
    function addEnemyGun(visual) {
      return loadModel('Pistola/pistolaAColor.glb', 0.3).then((model) => {
        const bounds = new THREE.Box3().setFromObject(model);
        const gun = new THREE.Group();
        gun.name = 'pistola-enemigo';
        gun.add(model);
        gun.rotation.y = -Math.PI / 2; // el cañón del modelo apunta a +X y el enemigo mira hacia +Z
        gun.position.set(0.28, 1.15, 0.3);
        // Punta del cañón: de aquí sale la estela de sus disparos.
        const muzzle = new THREE.Object3D();
        muzzle.position.set(bounds.max.x + 0.01, bounds.max.y - 0.04, (bounds.min.z + bounds.max.z) / 2);
        gun.add(muzzle);
        visual.modelGroup.add(gun);
        visual.muzzle = muzzle;
      }).catch(() => {});
    }

    // ----- OBJETOS PARA RECOGER -----
    // De cada uno se monta primero una versión sencilla con cajas y cilindros (fallback)
    // y se pide su modelo 3D. Cuando el modelo llega, se esconde la versión sencilla.
    const pickups = game.pickups.map((item) => {
      const group = new THREE.Group();
      group.name = `suministro:${item.id}`;
      const fallback = new THREE.Group();
      group.add(fallback);
      let modelPath;
      let modelHeight;
      let groundOffset;
      let modelWidth = Infinity;
      if (item.type === 'key') {
        // Llave dorada provisional: anilla y paletón.
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16), brassMaterial);
        ring.position.y = 0.16;
        fallback.add(ring);
        box(fallback, 0.04, 0.26, 0.04, 0, -0.06, 0, brassMaterial);
        box(fallback, 0.08, 0.04, 0.04, 0.04, -0.15, 0, brassMaterial);
        // El modelo viene tumbado: se limita su largo a 45 cm y se pone de pie al cargar.
        modelPath = 'Clau/Clau.glb'; modelHeight = 10; modelWidth = 0.45; groundOffset = 0.75;
      } else if (item.type === 'shield') {
        // Borde azul oscuro e interior azul claro en las dos caras.
        const shape = new THREE.Shape();
        shape.moveTo(-0.3, 0.3);
        shape.lineTo(0.3, 0.3);
        shape.lineTo(0.26, -0.15);
        shape.lineTo(0, -0.4);
        shape.lineTo(-0.26, -0.15);
        shape.closePath();
        const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, steps: 1 });
        fallback.add(new THREE.Mesh(geometry, shieldMaterial));
        for (const z of [-0.03, 0.15]) {
          const face = new THREE.Mesh(new THREE.ShapeGeometry(shape), shieldFaceMaterial);
          face.scale.setScalar(0.8);
          face.position.z = z;
          fallback.add(face);
          box(fallback, 0.065, 0.37, 0.018, 0, -0.005, z, shieldMarkMaterial);
          box(fallback, 0.3, 0.065, 0.018, 0, 0.06, z, shieldMarkMaterial);
        }
        fallback.position.y = 0.5;
        modelPath = 'Escut/Escut.glb'; modelHeight = 0.95; groundOffset = 0.05;
      } else if (item.type === 'health') {
        // Maletín verde con tapa, asa y una cruz blanca a cada lado.
        box(fallback, 0.76, 0.45, 0.4, 0, 0, 0, healthMaterial);
        box(fallback, 0.8, 0.08, 0.44, 0, 0.2, 0, healthLidMaterial);
        box(fallback, 0.06, 0.14, 0.08, -0.14, 0.31, 0, healthMaterial);
        box(fallback, 0.06, 0.14, 0.08, 0.14, 0.31, 0, healthMaterial);
        box(fallback, 0.34, 0.06, 0.08, 0, 0.4, 0, healthLidMaterial);
        for (const z of [-0.21, 0.21]) {
          box(fallback, 0.3, 0.08, 0.025, 0, -0.02, z, whiteMaterial);
          box(fallback, 0.08, 0.28, 0.025, 0, -0.02, z, whiteMaterial);
        }
        fallback.position.y = 0.3;
        modelPath = 'Farmaciola/Farmaciola.glb'; modelHeight = 0.62; groundOffset = 0.02;
      } else {
        // Bala vertical: casquillo amarillo latón y punta marrón cobriza.
        const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 16), brassMaterial);
        casing.position.y = 0.27;
        fallback.add(casing);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 16), brassMaterial);
        base.position.y = 0.04;
        fallback.add(base);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.08, 16), brassMaterial);
        neck.position.y = 0.52;
        fallback.add(neck);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 16), copperMaterial);
        tip.position.y = 0.67;
        fallback.add(tip);
        fallback.position.y = 0.015;
        modelPath = 'CaixaBales/CaixaBala.glb'; modelHeight = 0.62; groundOffset = 0.02;
      }
      group.position.set(item.x, groundOffset, item.z);
      loads.push(loadModel(modelPath, modelHeight, item.type, modelWidth).then((model) => {
        fallback.visible = false;
        if (item.type === 'key') {
          // De pie y centrada, para que gire sobre sí misma flotando.
          model.rotation.x = Math.PI / 2;
          model.position.sub(new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()));
        }
        group.add(model);
        return true;
      }).catch(() => false));
      levelGroup.add(group);
      return group;
    });

    const keyPickups = pickups.filter((group, index) => game.pickups[index].type === 'key');

    // ----- BOTÓN DE SALIDA -----
    // Botón de salida: suelto y pulsado son dos modelos del equipo; se ve uno u otro.
    const button = new THREE.Group();
    button.name = 'boton-salida';
    const buttonUp = new THREE.Group();
    const buttonDown = new THREE.Group();
    buttonDown.visible = false;
    button.add(buttonUp, buttonDown);
    if (game.button) {
      button.position.set(game.button.x, 0, game.button.z);
      // Figuras provisionales: base gris y pulsador rojo (más bajo cuando está pulsado).
      const buttonBaseMaterial = new THREE.MeshLambertMaterial({ color: 0x5c6167 });
      const buttonTopMaterial = new THREE.MeshLambertMaterial({ color: 0xc23b30 });
      for (const [holder, top] of [[buttonUp, 0.16], [buttonDown, 0.06]]) {
        const fallback = new THREE.Group();
        box(fallback, 0.8, 0.12, 0.8, 0, 0.06, 0, buttonBaseMaterial);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, top, 20), buttonTopMaterial);
        cap.position.y = 0.12 + top / 2;
        fallback.add(cap);
        holder.add(fallback);
      }
      // Los dos modelos miden lo mismo de ancho: se escalan por el ancho para que encajen igual.
      for (const [holder, path] of [[buttonUp, 'Boto/boto.glb'], [buttonDown, 'Boto/boto_presionat.glb']]) {
        loads.push(loadModel(path, 10, null, 0.8).then((model) => {
          holder.clear();
          holder.add(model);
          return true;
        }).catch(() => false));
      }
      levelGroup.add(button);
    }

    // ----- PUERTA -----
    // La casilla de la puerta es un muro con un hueco: al fondo del hueco hay luz y delante, la puerta de madera
    // de Eric (Porta Fusta), cuya hoja gira hacia dentro al abrirse. La del último nivel se pinta azul, con
    // marco dorado y cerradura. Mientras carga el modelo (o si falla) se ve una puerta hecha con cajas.
    // El grupo se coloca en la cara del muro que da a la sala: su eje +z apunta hacia la sala.
    let doorPivot = null;
    if (game.door && info.scenario) {
      // Puerta de un escenario (la del piso): la de madera de Eric, cerrada y apoyada en la pared.
      // Al llegar a ella se pasa de nivel, así que no hace falta abrir un hueco.
      const { fx, fz, nx, nz } = game.door;
      const doorGroup = new THREE.Group();
      doorGroup.name = 'puerta';
      doorGroup.position.set(fx + nx * 0.07, 0, fz + nz * 0.07);
      doorGroup.rotation.y = Math.atan2(nx, nz);
      levelGroup.add(doorGroup);
      const fallback = box(doorGroup, game.door.width, info.height - 0.25, 0.06, 0, (info.height - 0.25) / 2, 0, woodMaterial);
      loads.push(loadModel('Porta Fusta/porta_fuesta.glb', info.height - 0.2).then((model) => {
        doorGroup.add(model);
        fallback.visible = false;
        return true;
      }).catch(() => false));
    } else if (game.door) {
      const { x, z, nx, nz } = game.door;
      const locked = !game.button; // la del último nivel se abre con la llave
      const doorGroup = new THREE.Group();
      doorGroup.name = 'puerta';
      doorGroup.position.set(x + nx * TILE / 2, 0, z + nz * TILE / 2);
      doorGroup.rotation.y = Math.atan2(nx, nz);
      levelGroup.add(doorGroup);
      // Medidas del hueco, las de la hoja del modelo una vez escalado a 2,6 m de alto (con su marco).
      const width = DOOR_WIDTH;
      const height = 2.52;
      const side = (TILE - width) / 2;
      for (const sign of [-1, 1]) walls.push(box(doorGroup, side, 3.8, TILE, sign * (width + side) / 2, 1.9, -TILE / 2, wallMaterial));
      walls.push(box(doorGroup, width, 3.8 - height, TILE, 0, (3.8 + height) / 2, -TILE / 2, wallMaterial));
      box(doorGroup, width, height, 0.1, 0, height / 2, -TILE + 0.05, exitMaterial);
      // Figura provisional: marco y hoja de cajas.
      const fallback = [];
      const trim = locked ? brassMaterial : frameMaterial;
      for (const sign of [-1, 1]) fallback.push(box(doorGroup, 0.12, height, 0.1, sign * (width / 2 + 0.06), height / 2, 0.05, trim));
      fallback.push(box(doorGroup, width + 0.24, 0.12, 0.1, 0, height + 0.06, 0.05, trim));
      // La hoja gira sobre la bisagra de la izquierda.
      doorPivot = new THREE.Group();
      doorPivot.position.set(-width / 2, 0, 0);
      doorGroup.add(doorPivot);
      // La hoja de cajas se queda (invisible si carga el modelo) porque es la que para los disparos.
      const leaf = box(doorPivot, width - 0.02, height - 0.02, 0.06, width / 2, height / 2, 0, locked ? steelMaterial : woodMaterial);
      walls.push(leaf);
      fallback.push(leaf, box(doorPivot, 0.06, 0.2, 0.06, width - 0.15, 1.05, 0.06, brassMaterial)); // pomo
      if (locked) {
        // Cerradura: una placa dorada con el ojo de la llave, encima de la manilla.
        box(doorPivot, 0.14, 0.26, 0.03, width - 0.16, 1.35, 0.05, brassMaterial);
        box(doorPivot, 0.04, 0.1, 0.035, width - 0.16, 1.35, 0.055, darkMaterial);
      }
      // El modelo trae cuatro piezas: hoja, panel, marco y manilla, con textura de madera.
      // La del nivel 1 se queda tal cual; la del último nivel se tiñe de azul con el marco dorado.
      const colors = locked ? { fusta_porta: 0x8fb4e0, fusta_panell: 0x9fc2ea, fusta_marc: 0xf0c24a } : {};
      loads.push(loadModel('Porta Fusta/porta_fuesta.glb', 2.6).then((model) => {
        // Cada copia necesita sus propios materiales: el modelo guardado los comparte entre copias.
        model.traverse((part) => {
          if (!part.isMesh) return;
          part.material = part.material.clone();
          if (colors[part.material.name]) part.material.color.set(colors[part.material.name]);
        });
        // El marco se queda quieto en el muro; la hoja, el panel y la manilla van en la bisagra.
        const frame = model.clone(true);
        frame.traverse((part) => { if (part.isMesh) part.visible = part.material.name === 'fusta_marc'; });
        model.traverse((part) => { if (part.isMesh) part.visible = part.material.name !== 'fusta_marc'; });
        model.position.sub(doorPivot.position);
        doorGroup.add(frame);
        doorPivot.add(model);
        fallback.forEach((part) => { part.visible = false; });
        return true;
      }).catch(() => false));
    }

    // ----- MUEBLES -----
    // Muebles: el modelo del equipo, más una caja del tamaño del mueble que sirve de figura provisional
    // y de superficie de impacto (los disparos usan la caja y no los miles de triángulos del modelo).
    const propColliders = [];
    for (const prop of PROPS) {
      const info = PROP_TYPES[prop.type];
      const group = new THREE.Group();
      group.name = `mueble:${prop.type}:${prop.col},${prop.row}`;
      group.position.set(prop.x, 0, prop.z);
      group.rotation.y = prop.turn * Math.PI / 2 + PROP_MODELS[prop.type].yaw;
      levelGroup.add(group);
      let placeholder = null;
      if (info.solid) {
        placeholder = box(levelGroup, prop.halfX * 2, info.height, prop.halfZ * 2, prop.x, info.height / 2, prop.z, darkMaterial);
        propColliders.push(placeholder);
      }
      loads.push(loadModel(PROP_MODELS[prop.type].path, info.height, PROP_MODELS[prop.type].palette).then((model) => {
        group.add(model);
        if (placeholder) placeholder.visible = false; // sigue existiendo para los disparos
        return true;
      }).catch(() => false));
      // Objeto pequeño sobre la mesa (un libro, la maqueta del piso...). Si falla, la mesa se queda sola.
      if (prop.display) {
        const { model: path, height, width } = prop.display;
        loads.push(loadModel(path, height, undefined, width).then((model) => {
          model.position.y += info.height * info.top;
          group.add(model);
          return true;
        }).catch(() => false));
      }
    }

    scene.add(levelGroup);
    return { group: levelGroup, game, levelIndex: game.level, walls, floor, ceiling, enemies, pickups, keyPickups, buttonUp, buttonDown, propColliders, doorPivot, loads };
  }
  let level = buildLevel(game);
  const firstLoads = [...level.loads, briefcaseReady];
  // Si la partida es otra (reinicio) o ha cambiado de nivel, se vuelve a montar el escenario.
  // Lo que comparten todos los niveles (cajas, colores y piel de los enemigos) no se borra al cambiar.
  const sharedMaterials = new Set([wallMaterial, darkMaterial, whiteMaterial, shieldMaterial, shieldFaceMaterial, shieldMarkMaterial, healthMaterial, healthLidMaterial, brassMaterial, copperMaterial, exitMaterial, frameMaterial, woodMaterial, steelMaterial, tunnelMaterial]);
  // Three.js no libera la memoria de la tarjeta gráfica al quitar algo de la escena: hay que hacerlo a mano.
  // (Si una geometría o un material de un modelo guardado se vuelve a usar, Three.js lo sube otra vez sin problema.)
  function disposeLevel(old) {
    old.enemies.forEach((visual) => { visual.mixer?.stopAllAction(); visual.mixer?.uncacheRoot(visual.mixer.getRoot()); });
    old.group.traverse((part) => {
      if (part.isSkinnedMesh) part.skeleton.dispose();
      if (part.geometry && !shared(part.geometry) && !briefcaseParts.has(part.geometry)) part.geometry.dispose();
      for (const material of [].concat(part.material || [])) {
        if (!sharedMaterials.has(material) && !isMutantSkin(material) && !briefcaseParts.has(material)) material.dispose();
      }
    });
  }
  const shared = (geometry) => geometry === unitBox || [...boxGeometries.values()].includes(geometry);
  function ensureLevel(state) {
    if (level.game === state && level.levelIndex === state.level) return;
    scene.remove(level.group);
    disposeLevel(level);
    clearShots();
    level = buildLevel(state);
  }

  // Cuerpo provisional con un torso y dos piernas.
  const body = new THREE.Group();
  box(body, 0.5, 0.65, 0.3, 0, 1, 0.15, darkMaterial);
  box(body, 0.2, 0.6, 0.25, -0.15, 0.3, 0.15, darkMaterial);
  box(body, 0.2, 0.6, 0.25, 0.15, 0.3, 0.15, darkMaterial);
  scene.add(body);

  // ----- MANOS Y PISTOLA -----
  // Tienen su propia escena y su propia cámara, y se dibujan encima de todo lo demás.
  // Si estuvieran en la escena normal, al pegarte a una pared la pistola se metería dentro.
  // Las manos se dibujan aparte para que no se recorten contra las paredes.
  const handsScene = new THREE.Scene();
  const handsCamera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.01, 5);
  handsScene.add(new THREE.AmbientLight(0xffffff, 1.5));
  const handsLight = new THREE.DirectionalLight(0xffffff, 2);
  handsLight.position.set(-2, 3, 1);
  handsScene.add(handsLight);
  const skinMaterial = new THREE.MeshLambertMaterial({ color: 0xc39a72 });
  const sleeveMaterial = new THREE.MeshLambertMaterial({ color: 0x50534d });
  const cuffMaterial = new THREE.MeshLambertMaterial({ color: 0x30332f });
  // Se repite dos veces: side = -1 es la mano izquierda y side = 1, la derecha.
  for (const side of [-1, 1]) {
    const hand = new THREE.Group();
    // Postura de sujeción: mano derecha atrás y mano izquierda de apoyo delante.
    hand.position.set(side === 1 ? 0.23 : 0.08, side === 1 ? -0.19 : -0.22, side === 1 ? -0.58 : -0.75);
    hand.rotation.set(0, side === 1 ? 0.05 : -0.55, side === 1 ? -0.12 : 0.3);
    hand.scale.setScalar(0.85);
    // Manga, puño y muñeca.
    const sleeve = box(hand, 0.15, 0.14, 0.38, side * 0.025, -0.075, 0.28, sleeveMaterial);
    sleeve.rotation.x = -0.25;
    box(hand, 0.14, 0.13, 0.065, 0, -0.02, 0.1, cuffMaterial);
    box(hand, 0.1, 0.095, 0.08, 0, -0.005, 0.05, skinMaterial);
    // Palma, cuatro dedos doblados y pulgar hacia el centro de la pantalla.
    box(hand, 0.13, 0.11, 0.14, 0, 0, -0.04, skinMaterial);
    for (let finger = 0; finger < 4; finger++) {
      box(hand, 0.027, 0.085, 0.065, -0.048 + finger * 0.032, 0.01, -0.13, skinMaterial);
    }
    const thumb = box(hand, 0.05, 0.07, 0.09, -side * 0.075, -0.015, -0.04, skinMaterial);
    thumb.rotation.z = side * 0.35;
    handsScene.add(hand);
  }

  // La pistola del equipo se dibuja con las manos para que las paredes no la recorten.
  const weapon = new THREE.Group();
  weapon.name = 'pistola';
  const weaponRestZ = -0.78;
  let recoil = 0;
  weapon.position.set(0.21, -0.27, weaponRestZ);
  weapon.rotation.y = Math.PI / 2 + 0.12;
  handsScene.add(weapon);
  const shotOrigin = new THREE.Vector3(0.16, -0.14, -0.3);
  const weaponReady = loadModel('Pistola/pistolaAColor.glb', 0.24).then((model) => {
    const bounds = new THREE.Box3().setFromObject(model);
    weapon.add(model);
    weapon.updateMatrixWorld(true);
    // El modelo original tiene el cañón orientado hacia su eje X positivo.
    shotOrigin.set(bounds.max.x + 0.01, bounds.max.y - 0.05, (bounds.min.z + bounds.max.z) / 2);
    weapon.localToWorld(shotOrigin);
    return true;
  }).catch(() => false);

  // ----- DISPAROS -----
  // Un Raycaster es un rayo invisible: lo lanzas en una dirección y te dice con qué choca primero.
  // Así se sabe a qué le has dado. Se usa en shoot(), más abajo.
  const raycaster = new THREE.Raycaster();
  // Estelas cortas desde la punta del arma hasta el primer impacto.
  const shotEffects = new THREE.Group();
  shotEffects.name = 'disparos';
  scene.add(shotEffects);
  const tracerGeometry = new THREE.CylinderGeometry(0.012, 0.012, 1, 6);
  const tracerMaterial = new THREE.MeshBasicMaterial({ color: 0xffdc80 });
  const impactGeometry = new THREE.SphereGeometry(0.065, 8, 6);
  const impactMaterial = new THREE.MeshBasicMaterial({ color: 0xfff1bd });
  const shots = [];
  // Maletines en el aire. core.js decide dónde está cada uno (game.briefcases); aquí se dibujan con una curva y dando vueltas.
  // `flying` guarda el dibujo de cada maletín por su id, y desde dónde sale (la mano del tirador).
  const flying = new Map();
  let briefcase = null;
  briefcaseReady.then((model) => { briefcase = model; });
  // Si el modelo no carga, se ve una caja marrón del mismo tamaño.
  const briefcaseBox = new THREE.BoxGeometry(0.46, 0.4, 0.14);

  // Dibuja tu disparo: una línea amarilla desde la punta de la pistola hasta el punto `end`.
  function showShot(end) {
    const start = shotOrigin.clone();
    if (weapon.children.length > 0) {
      // Ambas cámaras tienen distinto campo de visión: alinear el disparo con el cañón.
      const ratio = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(handsCamera.fov / 2));
      start.x *= ratio;
      start.y *= ratio;
    }
    start.applyQuaternion(camera.quaternion).add(camera.position);
    addTracer(start, end, tracerMaterial, impactMaterial, 1, 0.14);
    recoil = 1;
  }

  // Estela y punto de impacto de un disparo (del jugador o de un tirador).
  function addTracer(start, end, lineMaterial, pointMaterial, thickness, duration) {
    const direction = end.clone().sub(start);
    const effect = new THREE.Group();
    // La línea es un cilindro de 1 metro: se pone a mitad de camino, se estira hasta
    // el largo del disparo y se gira para que apunte hacia donde va.
    const tracer = new THREE.Mesh(tracerGeometry, lineMaterial);
    tracer.position.copy(start).lerp(end, 0.5);
    tracer.scale.set(thickness, direction.length(), thickness);
    tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    effect.add(tracer);
    const impact = new THREE.Mesh(impactGeometry, pointMaterial);
    impact.position.copy(end);
    effect.add(impact);
    shotEffects.add(effect);
    shots.push({ effect, remaining: duration });
  }

  // Disparo de un tirador: llega hasta el jugador si acierta y pasa de largo, a un lado, si falla.
  // Un tirador acaba de lanzar: el maletín sale de su mano y deja de verse en ella un momento.
  function showEnemyShot(state, { id, projectile }) {
    const visual = level.enemies[id];
    const item = state.briefcases.find((entry) => entry.id === projectile);
    if (!visual || !item) return;
    const hand = new THREE.Vector3(state.enemies[id].x, 1.35, state.enemies[id].z);
    if (visual.muzzle) {
      visual.modelGroup.updateWorldMatrix(true, true);
      visual.muzzle.getWorldPosition(hand);
    }
    // Igual que en la mano: el modelo va dentro de un grupo para no perder su centrado al moverlo.
    const mesh = new THREE.Group();
    mesh.add(briefcase ? briefcase.clone(true) : new THREE.Mesh(briefcaseBox, woodMaterial));
    mesh.name = 'maletin';
    shotEffects.add(mesh);
    flying.set(item.id, { mesh, offset: hand.sub(new THREE.Vector3(item.x, 1.35, item.z)) });
    if (visual.held) visual.held.visible = false;
    visual.heldTimer = 0.8;
  }


  // Borra los disparos que queden dibujados (se usa al reiniciar la partida).
  function clearShots() {
    shotEffects.clear();
    shots.length = 0;
    flying.clear();
    recoil = 0;
  }

  // Copia la partida a la escena 3D: la cámara donde estás tú, cada enemigo donde dice core.js
  // y los objetos ya recogidos, escondidos.
  function sync(state) {
    ensureLevel(state);
    const { enemies, pickups, buttonUp, buttonDown } = level;
    camera.position.set(state.player.x, SETTINGS.eyeHeight, state.player.z);
    camera.rotation.set(state.player.pitch, state.player.yaw, 0, 'YXZ');
    body.position.set(state.player.x, 0, state.player.z);
    body.rotation.y = state.player.yaw;
    state.enemies.forEach((enemy, index) => {
      const visual = enemies[index];
      visual.sprite.visible = enemy.hp > 0 && visual.modelGroup.children.length === 0;
      // Mantener el modelo visible hasta que termine la animación de muerte.
      visual.modelGroup.visible = (enemy.hp > 0 || Boolean(visual.actions)) && visual.modelGroup.children.length > 0;
      enemies[index].sprite.position.set(enemy.x, visual.sprite.scale.y / 2, enemy.z);
      visual.modelGroup.position.set(enemy.x, 0, enemy.z);
      visual.shadow.visible = enemy.hp > 0;
      visual.shadow.position.set(enemy.x, 0.02, enemy.z);
      // Destello rojo al recibir un disparo; el perseguidor enfadado se queda un poco encendido.
      // En el que cae se apaga en tres décimas.
      const fading = Math.max(0, 1 - (visual.actions?.death?.time || 0) / 0.3);
      const glow = enemy.hp <= 0 ? 0.45 * fading : enemy.hurt > 0 ? 0.45 : enemy.enraged ? 0.12 : 0;
      for (const skin of visual.skins) skin.emissiveIntensity = glow;
      // Las figuras de Eric miran a la cámara incluso mientras caen: así nunca se les ve el canto.
      if (enemy.hp > 0 || enemyModels[enemy.type]) {
        visual.modelGroup.rotation.y = Math.atan2(camera.position.x - enemy.x, camera.position.z - enemy.z);
      }
      if (enemy.hp <= 0 && visual.actions?.death?.paused && enemyModels[enemy.type]) visual.modelGroup.visible = false;
      visual.hitbox.position.set(enemy.x, visual.hitboxY, enemy.z);
      visual.hitbox.rotation.y = visual.modelGroup.rotation.y;
    });
    state.pickups.forEach((item, index) => { pickups[index].visible = item.active; });
    if (state.button) {
      buttonUp.visible = !state.button.pressed;
      buttonDown.visible = state.button.pressed;
    }
    scene.updateMatrixWorld();
  }

  // ----- LO QUE main.js PUEDE USAR DESDE FUERA -----
  return {
    renderer, shotEffects, scene, weapon, weaponReady,
    modelsReady: Promise.all(firstLoads),
    reset: clearShots,
    enemyShot: showEnemyShot,
    // Se llama al hacer clic. Lanza un rayo desde el centro de la pantalla (la mira) y devuelve
    // el número del enemigo alcanzado, o null si le has dado a otra cosa.
    shoot(state) {
      sync(state);
      const { enemies, walls, floor, ceiling, propColliders } = level;
      raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      const targets = enemies.filter((enemy, index) => state.enemies[index].hp > 0).map((enemy) => enemy.hitbox);
      // El [0] es lo primero que toca el rayo: si hay una pared entre tú y el enemigo, gana la pared.
      const hit = raycaster.intersectObjects([...walls, floor, ceiling, ...propColliders, ...targets], false)[0];
      const end = hit ? hit.point : raycaster.ray.at(60, new THREE.Vector3());
      showShot(end);
      return hit?.object.userData.enemyId ?? null;
    },
    // Se llama en cada fotograma: coloca todo, avanza las animaciones y dibuja la imagen.
    // dt solo vale 0 en pausa. Al perder, los disparos y los maletines que van por el aire terminan su vuelo,
    // pero los enemigos se quedan quietos (live = 0); al ganar siguen, para que se vea caer al último.
    render(state, dt = 0) {
      sync(state);
      const live = state.status === 'playing' || state.status === 'won' ? dt : 0;
      const { enemies, keyPickups, doorPivot } = level;
      // Los disparos se ven solo unas décimas de segundo. La lista se recorre al revés
      // porque se van borrando elementos mientras se recorre.
      for (let i = shots.length - 1; i >= 0; i--) {
        shots[i].remaining -= dt;
        if (shots[i].remaining <= 0) {
          shotEffects.remove(shots[i].effect);
          shots.splice(i, 1);
        }
      }
      // Cada maletín, donde dice core.js. Sale de la mano, sube un poco y baja hacia el punto al que apuntaba.
      // Pegado a la cara taparía media pantalla: a menos de 80 cm de los ojos ya no se dibuja (el golpe lo marca el destello rojo de main.js).
      for (const item of state.briefcases) {
        const entry = flying.get(item.id);
        if (!entry) continue;
        const t = item.travelled / Math.max(item.distance, 0.1);
        const height = 1.35 + Math.sin(Math.PI * Math.min(t, 1)) * Math.min(0.6, item.distance * 0.05) - Math.max(0, t - 1) * 0.8;
        entry.mesh.position.set(item.x, Math.max(0.2, height), item.z).addScaledVector(entry.offset, Math.max(0, 1 - item.travelled / 1.5));
        entry.mesh.rotation.set(item.travelled * 0.75, item.travelled * 0.33, 0);
        entry.mesh.visible = entry.mesh.position.distanceTo(camera.position) > 0.8;
      }
      for (const [id, entry] of flying) {
        if (state.briefcases.some((item) => item.id === id)) continue;
        shotEffects.remove(entry.mesh);
        flying.delete(id);
      }
      // El malo animado elige su animación. Perseguidor: morir, zarpazo si está pegado al jugador, correr o reposo.
      // Tirador: morir, lanzar (empieza justo antes de su disparo para soltar a tiempo) o reposo.
      if (live > 0) {
        state.enemies.forEach((enemy, index) => {
          const visual = enemies[index];
          // El maletín vuelve a la mano un rato después de lanzarlo. Al morir, el tirador ya no lo lleva.
          if (visual.held) {
            visual.heldTimer = Math.max(0, (visual.heldTimer || 0) - dt);
            visual.held.visible = enemy.hp > 0 && visual.heldTimer === 0;
          }
          const speed = Math.hypot(enemy.x - visual.lastX, enemy.z - visual.lastZ) / dt;
          visual.lastX = enemy.x; visual.lastZ = enemy.z;
          if (!visual.actions) return;
          const distance = Math.hypot(state.player.x - enemy.x, state.player.z - enemy.z);
          let next = enemy.hp <= 0 ? 'death' : enemy.type === 'boss' && distance < enemy.reach ? 'attack' : speed > 0.05 ? 'run' : 'idle';
          if (enemy.hp > 0 && enemy.special?.type === 'volley') next = 'throw';
          if (enemy.hp > 0 && enemy.special?.type === 'charge') next = enemy.special.time > 0 ? 'attack' : 'run';
          let restart = false;
          // El perseguidor empieza el golpe con el aviso y lo termina aunque ya te hayas apartado.
          if (enemy.type === 'chaser' && enemy.hp > 0) {
            restart = enemy.windup > 0 && !visual.windingUp;
            visual.windingUp = enemy.windup > 0;
            const striking = visual.current === 'attack' && enemy.cooldown > 0.1 && enemy.hurt === 0;
            if (enemy.windup > 0 || striking) next = 'attack';
          }
          if (enemy.type === 'shooter' && enemy.hp > 0) {
            // El tirador ve al jugador si está apuntando; su disparo llega cuando acaba de apuntar y de recargar.
            const toShot = enemy.aim > 0 ? Math.max(SETTINGS.shooterAim - enemy.aim, enemy.cooldown) : Infinity;
            restart = toShot <= THROW_LEAD && !visual.throwStarted;
            visual.throwStarted = toShot <= THROW_LEAD;
            next = restart || (visual.current === 'throw' && visual.actions.throw.isRunning()) ? 'throw' : 'idle';
          }
          if (next !== visual.current || restart) {
            const to = visual.actions[next];
            to.reset().play();
            if (next !== visual.current) to.crossFadeFrom(visual.actions[visual.current], 0.15, false);
            visual.current = next;
          }
          if (next === 'run') visual.actions.run.timeScale = Math.min(speed / visual.strideSpeed, 2);
          visual.mixer.update(dt);
        });
      }
      // La hoja de la puerta gira poco a poco hasta quedar abierta (hacia dentro del hueco).
      if (doorPivot) {
        const target = state.door.open ? Math.PI / 2 * 0.92 : 0;
        doorPivot.rotation.y += (target - doorPivot.rotation.y) * Math.min(1, live * 3);
      }
      // La llave gira despacio para llamar la atención.
      for (const key of keyPickups) key.rotation.y += live * 1.6;
      // La pistola retrocede un poco al disparar y vuelve a su sitio.
      recoil = Math.max(0, recoil - dt * 8);
      weapon.position.z = weaponRestZ + recoil * 0.04;
      // Se dibuja en dos pasadas: primero el mundo y luego, encima, las manos con la pistola.
      renderer.autoClear = true;
      renderer.render(scene, camera);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(handsScene, handsCamera);
    },
    // Si cambias el tamaño de la ventana hay que avisar a las cámaras, o la imagen se deformaría.
    resize() {
      camera.aspect = handsCamera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      handsCamera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelRatio());
      renderer.setSize(innerWidth, innerHeight);
    },
  };
}
