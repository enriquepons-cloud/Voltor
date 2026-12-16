// Sonidos del juego con las clases de audio de Three.js (AudioListener, AudioLoader y Audio).
// Los MP3 del equipo tienen silencios y varios sonidos seguidos, así que de cada archivo
// se reproduce solo el trozo útil: [inicio, duración] en segundos.
import * as THREE from 'three';

const audioURL = new URL('../../../assets/Audios/', import.meta.url);

const SOUNDS = {
  shot: { file: 'Dispar.mp3', parts: [[2.2, 0.6], [5.5, 0.65]], volume: 0.7 }, // dos disparos distintos, se alternan
  reload: { file: 'Recarregar.mp3', parts: [[0.15, 1.5]], volume: 0.7 },
  ammo: { file: 'Agafar municio.mp3', parts: [[1.2, 1.4]], volume: 0.8 },
  health: { file: 'Curació.mp3', parts: [[1.05, 3.7]], volume: 0.6 },
  shield: { file: 'Posar armadura.mp3', parts: [[0.1, 0.95]], volume: 0.8 },
  key: { file: 'Agafar municio.mp3', parts: [[1.2, 1.4]], volume: 0.8 },
  door: { file: 'Obrint porta.mp3', parts: [[2.15, 1.25]], volume: 0.9 }, // el botón abre la salida
  steps: { file: 'Pasos.mp3', loop: [0.2, 4.1], volume: 0.45 }, // se repite mientras el jugador camina
};

const loader = new THREE.AudioLoader();
let listener = null; // se crea al pulsar Jugar: el navegador no permite sonido antes de un gesto del usuario
const buffers = {};
const playing = new Set(); // sonidos cortos que están sonando: { name, audio }
let steps = null; // audio del bucle de pasos
const timesPlayed = {}; // cuántas veces ha sonado cada sonido (para alternar los disparos)

async function loadSound(name) {
  try {
    buffers[name] = await loader.loadAsync(new URL(SOUNDS[name].file, audioURL).href);
  } catch (error) {
    // Sin este sonido el juego sigue funcionando en silencio.
    console.warn(`No se pudo cargar el sonido ${SOUNDS[name].file}.`, error);
  }
}

function createAudio(name) {
  const audio = new THREE.Audio(listener);
  audio.setBuffer(buffers[name]);
  audio.setVolume(SOUNDS[name].volume);
  return audio;
}

function stopEntry(entry) {
  entry.audio.stop();
  entry.audio.disconnect();
  playing.delete(entry);
}

const isRunning = (name) => listener && buffers[name] && listener.context.state === 'running';

export const sound = {
  ready: Promise.resolve([]),
  // Se llama desde el botón Jugar (un gesto del usuario) para crear el audio y cargar los sonidos.
  unlock() {
    if (listener) {
      listener.context.resume();
      return this.ready;
    }
    listener = new THREE.AudioListener();
    listener.context.resume();
    this.ready = Promise.all(Object.keys(SOUNDS).map(loadSound)).then(() => Object.keys(buffers));
    return this.ready;
  },
  // Nombres de los sonidos que ya están cargados.
  get loaded() {
    return Object.keys(buffers);
  },
  // `gain` (0 a 1) baja el volumen de un sonido concreto, por ejemplo el disparo de un enemigo.
  play(name, gain = 1) {
    if (!isRunning(name)) return;
    timesPlayed[name] = (timesPlayed[name] ?? 0) + 1;
    const parts = SOUNDS[name].parts;
    const [offset, duration] = parts[timesPlayed[name] % parts.length];
    const audio = createAudio(name);
    const volume = SOUNDS[name].volume * gain;
    audio.setVolume(volume);
    audio.offset = offset;
    audio.duration = duration;
    // Pequeño fundido final para que el corte no suene a chasquido.
    const now = listener.context.currentTime;
    audio.gain.gain.setValueAtTime(volume, now + duration - 0.05);
    audio.gain.gain.linearRampToValueAtTime(0, now + duration);
    const entry = { name, audio };
    audio.onEnded = function () {
      THREE.Audio.prototype.onEnded.call(this);
      stopEntry(entry);
    };
    playing.add(entry);
    audio.play();
  },
  stop(name) {
    for (const entry of [...playing]) if (entry.name === name) stopEntry(entry);
  },
  // Pasos en bucle: empiezan al caminar y se paran al detenerse; al correr suenan más rápido.
  setSteps(walking, sprinting) {
    if (!walking || !isRunning('steps')) {
      if (steps) { steps.stop(); steps.disconnect(); steps = null; }
      return;
    }
    if (!steps) {
      const [loopStart, loopEnd] = SOUNDS.steps.loop;
      steps = createAudio('steps');
      steps.setLoop(true);
      steps.setLoopStart(loopStart);
      steps.setLoopEnd(loopEnd);
      steps.offset = loopStart;
      steps.play();
    }
    steps.setPlaybackRate(sprinting ? 1.35 : 1);
  },
  // Pausa, victoria o derrota: se silencia todo.
  stopAll() {
    this.setSteps(false);
    for (const entry of [...playing]) stopEntry(entry);
  },
};
