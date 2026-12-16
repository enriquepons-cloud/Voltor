// =====================================================================
// intro.js — EL MENÚ DEL SOBRE Y EL VÍDEO DE LA INTRO
//
// Lo primero que se ve al abrir el juego es el menú de Eric: un sobre (assets/Menu).
//   - Ratón encima: el sobre se abre (Sobre_hower.mp4) y se queda abierto (Sobre_hower_image.png).
//   - Ratón fuera: se cierra (Sobre_unhower.mp4) y vuelve a Sobre.png.
//   - Clic: hace su animación (Sobre_clicat.mp4) y empieza el vídeo de la intro,
//     que se puede saltar con el botón «Saltar intro» o con Escape.
// Al acabar (o al saltarlo) se quita todo y queda la pantalla de inicio con el botón Jugar.
// Si algún vídeo no carga, se sigue adelante sin él.
// =====================================================================
const menuURL = new URL('../../../assets/Menu/', import.meta.url);
const file = (name) => new URL(name, menuURL).href;
const introURL = new URL('../../../assets/Video%20Intro/Voltor_intro_video.mp4', import.meta.url).href;

const intro = document.querySelector('#intro');
const still = document.querySelector('#intro-still');
const clip = document.querySelector('#intro-clip');
const envelope = document.querySelector('#intro-envelope');
const movie = document.querySelector('#intro-movie');
const skip = document.querySelector('#intro-skip');

// 'cerrado', 'abriendo', 'abierto', 'cerrando', 'clic' (animación del clic), 'video' o 'fin'.
let state = 'cerrado';
// Número de la animación actual. Al empezar otra (o al acabar la intro), los avisos de la
// anterior se ignoran: así una animación cortada no puede lanzar lo que venía después.
let clipNumber = 0;

// Pone una animación corta del sobre encima de la imagen fija y, al acabar, llama a `then` una sola vez.
// La imagen de debajo no cambia hasta que la animación termina, así no hay parpadeos.
// Si el vídeo falla o se queda atascado (las animaciones duran 4 s), se sigue igualmente a los 8 s.
function playClip(name, then) {
  const number = ++clipNumber;
  const end = () => {
    if (number !== clipNumber) return;
    clipNumber++;
    clearTimeout(timer);
    clip.classList.remove('visible');
    then();
  };
  const timer = setTimeout(end, 8000);
  clip.onended = end;
  clip.onerror = end;
  clip.src = file(name);
  clip.play().then(() => { if (number === clipNumber) clip.classList.add('visible'); }).catch(end);
}

function open() {
  if (state !== 'cerrado' && state !== 'cerrando') return;
  state = 'abriendo';
  playClip('Sobre_hower.mp4', () => {
    still.src = file('Sobre_hower_image.png');
    state = 'abierto';
  });
}

function close() {
  if (state !== 'abierto' && state !== 'abriendo') return;
  state = 'cerrando';
  playClip('Sobre_unhower.mp4', () => {
    still.src = file('Sobre.png');
    state = 'cerrado';
  });
}

function startMovie() {
  if (state !== 'clic') return;
  state = 'video';
  intro.classList.add('con-video');
  movie.src = introURL;
  movie.hidden = false;
  // Con sonido si el navegador lo deja (hubo un clic); si no, sin sonido.
  movie.play().catch(() => {
    movie.muted = true;
    movie.play().catch(finish);
  });
}

// Se acabó la intro: se para el vídeo, se deja de descargar y se quita el menú.
function finish() {
  if (state === 'fin') return;
  state = 'fin';
  clipNumber++; // ninguna animación pendiente puede volver a lanzar la intro
  clip.pause();
  movie.pause();
  movie.removeAttribute('src');
  movie.load();
  intro.remove();
  // La pantalla de inicio estaba bloqueada (inert) mientras se veía el sobre: ahora ya se puede usar.
  const overlay = document.querySelector('#overlay');
  if (overlay) overlay.inert = false;
  document.querySelector('#play-button')?.focus({ preventScroll: true });
}

envelope.addEventListener('mouseenter', open);
envelope.addEventListener('focus', open);
envelope.addEventListener('mouseleave', close);
envelope.addEventListener('blur', close);
envelope.addEventListener('click', () => {
  if (state === 'clic' || state === 'video' || state === 'fin') return;
  state = 'clic';
  envelope.disabled = true;
  // Desde el clic ya se puede saltar la intro (también si la animación del sobre tarda).
  skip.hidden = false;
  skip.focus({ preventScroll: true });
  playClip('Sobre_clicat.mp4', startMovie);
});
movie.addEventListener('ended', finish);
movie.addEventListener('error', finish);
skip.addEventListener('click', finish);
document.addEventListener('keydown', (event) => {
  if ((state === 'clic' || state === 'video') && event.code === 'Escape') finish();
});
