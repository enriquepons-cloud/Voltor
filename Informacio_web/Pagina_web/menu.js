const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)],
  R = document.documentElement;
let S;
try {
  S = JSON.parse(localStorage.getItem('voltor.v1'));
} catch (e) {}
S = S || {};
S.rank = S.rank || { c: [], t: [] };
S.ach = S.ach || {};
S.name = S.name || '';
S.snd = S.snd !== false;
if (S.mo === undefined) S.mo = !matchMedia('(prefers-reduced-motion:reduce)').matches;
const save = () => {
  try {
    localStorage.setItem('voltor.v1', JSON.stringify(S));
  } catch (e) {}
};
R.dataset.motion = S.mo ? 'on' : 'off';
let AC;
function bp(f, d = 0.08, t = 'square', v = 0.05, w = 0) {
  if (!S.snd) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(),
      g = AC.createGain(),
      t0 = AC.currentTime + w;
    o.type = t;
    o.frequency.value = f;
    g.gain.setValueAtTime(v, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g);
    g.connect(AC.destination);
    o.start(t0);
    o.stop(t0 + d);
  } catch (e) {}
}
const sfx = {
  ui: () => bp(330, 0.05),
  hit: () => {
    bp(520, 0.07);
    bp(780, 0.09, 'square', 0.05, 0.06);
  },
  bad: () => bp(110, 0.25, 'sawtooth', 0.07),
  lvl: () => [392, 523, 659, 784].forEach((f, i) => bp(f, 0.12, 'triangle', 0.07, i * 0.09)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => bp(f, 0.14, 'triangle', 0.07, i * 0.1)),
  lose: () => [300, 220, 160].forEach((f, i) => bp(f, 0.22, 'sawtooth', 0.06, i * 0.16)),
};
const cv = $('#fx'),
  cx = cv.getContext('2d');
let P = [],
  raf = 0;
const rs = () => {
  cv.width = innerWidth;
  cv.height = innerHeight;
};
addEventListener('resize', rs);
rs();
function burst(x, y, cols, n = 14, sp = 6) {
  if (!S.mo) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28,
      v = 1 + Math.random() * sp;
    P.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 2,
      l: 30 + Math.random() * 25,
      c: cols[(Math.random() * cols.length) | 0],
      s: 3 + Math.random() * 5,
    });
  }
  if (!raf) raf = requestAnimationFrame(lp);
}
function lp() {
  cx.clearRect(0, 0, cv.width, cv.height);
  P = P.filter((p) => p.l-- > 0);
  P.forEach((p) => {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.25;
    cx.globalAlpha = Math.min(1, p.l / 15);
    cx.fillStyle = p.c;
    cx.fillRect(p.x, p.y, p.s, p.s);
  });
  raf = P.length ? requestAnimationFrame(lp) : 0;
  if (!raf) cx.clearRect(0, 0, cv.width, cv.height);
}
const C = ['#F2B705', '#D7263D', '#F1E7D0'];
function go(n) {
  $$('.scr').forEach((e) => e.classList.toggle('on', e.id === 's-' + n));
  setTimeout(() => {
    const f = $('#s-' + n + ' [tabindex="-1"]');
    f && f.focus({ preventScroll: true });
  }, 60);
}
$$('[data-go]').forEach(
  (b) =>
    (b.onclick = () => {
      sfx.ui();
      G = null;
      go(b.dataset.go);
    }),
);
let bi,
  bpv = 0;
const msg = ['Obrint la carta…', 'Canviant els panys…', 'Despertant el voltor…'];
function bt() {
  bpv += 4;
  $('#bf').style.width = bpv + '%';
  $('#bp').setAttribute('aria-valuenow', bpv);
  $('#bt').textContent = msg[Math.min(2, (bpv / 34) | 0)];
  if (bpv >= 100) end();
}
function end() {
  clearInterval(bi);
  go('menu');
}
bi = setInterval(bt, S.mo ? 70 : 5);
$('#skip').onclick = end;
$('#play').onclick = () => {
  sfx.ui();
  go('modes');
};
const AD = {
  first: ['Primera carta', 'Acaba una partida.'],
  combo: ['Pols de ferro', 'Fes un combo de 5.'],
  vei: ['Bon veïnat', 'Guanya sense tocar cap veí.'],
  boss: ['Propietat transferida', 'Derrota el voltor a la campanya.'],
  t500: ['Rellotge de sorra', 'Fes 500 punts al contrarellotge.'],
};
let tt;
function unlock(k) {
  if (S.ach[k]) return;
  S.ach[k] = 1;
  save();
}
const LV = [
  { n: 'El rebedor', q: 8, t: 35, sp: 900, up: 1400, v: 0.15 },
  { n: 'El menjador', q: 12, t: 35, sp: 760, up: 1150, v: 0.2 },
  { n: 'La cuina', q: 16, t: 35, sp: 620, up: 950, v: 0.25 },
  { n: 'El despatx del voltor', q: 4, t: 50, sp: 700, up: 1300, v: 0.2, b: 1 },
];
let G = null;
const bd = $('#bd');
bd.innerHTML = Array.from(
  { length: 9 },
  (_, i) =>
    `<button class="hole" data-i="${i}" aria-label="Finestra ${i + 1}"><kbd>${i + 1}</kbd><span class="pop"></span><i class="sill"></i></button>`,
).join('');
const H = $$('#bd .hole');
H.forEach((h, i) => (h.onclick = () => hit(i)));
$$('[data-m]').forEach(
  (b) =>
    (b.onclick = () => {
      sfx.ui();
      start(b.dataset.m);
    }),
);
function start(m) {
  G = {
    m,
    l: 0,
    score: 0,
    combo: 0,
    maxc: 0,
    tot: 0,
    home: 100,
    vei: true,
    now: 0,
    nx: 0,
    h: Array(9).fill(null),
    run: false,
    pz: false,
    id: Date.now(),
    bonus: 0,
  };
  go('game');
  lvl();
}
const L = () => (G.m === 'c' ? LV[G.l] : { n: 'Contrarellotge', t: 60, q: Infinity });
function lvl() {
  const l = L();
  G.time = l.t;
  G.hits = 0;
  G.nx = G.now + 700;
  G.h.forEach((_, i) => clr(i));
  hud();
  const id = G.id;
  G.run = false;
  banner(G.m === 'c' ? 'Nivell ' + (G.l + 1) : 'Contrarellotge', G.m === 'c' ? l.n : '60 segons', () => {
    if (G && G.id === id) G.run = true;
  });
}
function banner(a, b, cb) {
  $('#bn1').textContent = a;
  $('#bn2').textContent = b;
  $('#bn').classList.add('on');
  setTimeout(
    () => {
      $('#bn').classList.remove('on');
      cb();
    },
    S.mo ? 1400 : 700,
  );
}
function hud() {
  const l = L();
  $('#sc').textContent = G.score;
  $('#cb').textContent = '×' + (1 + ((G.combo / 5) | 0));
  $('#tt').textContent = Math.max(0, Math.ceil(G.time));
  $('#lv').textContent = l.n;
  const p = l.q === Infinity ? 0 : Math.min(100, (G.hits / l.q) * 100);
  $('#pb').style.width = p + '%';
  $('#pbw').setAttribute('aria-valuenow', Math.round(p));
  $('#pbw').parentElement.hidden = l.q === Infinity;
  $('#hb').style.width = Math.max(0, G.home) + '%';
  $('#hbw').setAttribute('aria-valuenow', Math.max(0, G.home));
}
function clr(i) {
  G.h[i] = null;
  H[i].classList.remove('up');
  H[i].firstElementChild.nextElementSibling.innerHTML = '';
}
function spawn() {
  const fr = G.h.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  if (!fr.length) return;
  const i = fr[(Math.random() * fr.length) | 0],
    l = L(),
    r = Math.random();
  let t = 'e';
  if (l.b && !G.h.some((o) => o && o.t === 'b') && r < 0.3) t = 'b';
  else if (r < (l.v || 0.2)) t = 'n';
  const f = 1 - G.time / 60,
    up = l.up || 1250 - 500 * f;
  G.h[i] = { t, hp: t === 'b' ? 3 : 1, ex: G.now + up };
  const h = H[i];
  h.firstElementChild.nextElementSibling.innerHTML = `<svg><use href="#${t}"/></svg>`;
  h.classList.remove('up');
  void h.offsetWidth;
  h.classList.add('up');
}
function fl(i, txt, bad) {
  const h = H[i],
    d = document.createElement('span');
  d.className = 'fl' + (bad ? ' n' : '');
  d.textContent = txt;
  d.style.left = h.offsetLeft + h.offsetWidth / 2 + 'px';
  d.style.top = h.offsetTop + h.offsetHeight / 2 + 'px';
  bd.appendChild(d);
  setTimeout(() => d.remove(), 850);
}
function pos(i) {
  const r = H[i].getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}
function hit(i) {
  if (!G || !G.run || G.pz) return;
  const o = G.h[i],
    [x, y] = pos(i);
  if (!o) {
    G.combo = 0;
    hud();
    return;
  }
  if (o.t === 'n') {
    G.home -= 15;
    G.score = Math.max(0, G.score - 10);
    G.combo = 0;
    G.vei = false;
    H[i].classList.add('bad');
    setTimeout(() => H[i].classList.remove('bad'), 300);
    burst(x, y, ['#D7263D', '#14110F'], 12);
    sfx.bad();
    fl(i, '−10', 1);
    clr(i);
  } else {
    o.hp--;
    if (o.hp > 0) {
      G.score += 10;
      H[i].classList.add('hurt');
      setTimeout(() => H[i].classList.remove('hurt'), 120);
      sfx.hit();
      burst(x, y, C, 6);
      fl(i, '+10');
    } else {
      const m = 1 + ((G.combo / 5) | 0),
        p = (o.t === 'b' ? 50 : 10) * m;
      G.score += p;
      G.combo++;
      G.maxc = Math.max(G.maxc, G.combo);
      if (!L().b || o.t === 'b') G.hits++;
      G.tot++;
      burst(x, y, C, o.t === 'b' ? 40 : 18);
      sfx.hit();
      fl(i, '+' + p);
      clr(i);
      if (G.combo === 5) unlock('combo');
    }
  }
  hud();
  chk();
}
function chk() {
  const l = L();
  if (G.home <= 0) return fin(false);
  if (G.m === 'c' && G.hits >= l.q) {
    const b = Math.ceil(G.time) * 5;
    G.score += b;
    G.bonus += b;
    if (G.l === LV.length - 1) return fin(true);
    G.l++;
    sfx.lvl();
    return lvl();
  }
}
setInterval(() => {
  if (!G || !G.run || G.pz) return;
  G.now += 100;
  G.time -= 0.1;
  const l = L();
  if (G.now >= G.nx) {
    spawn();
    G.nx = G.now + (l.sp || 900 - 450 * (1 - G.time / 60));
  }
  G.h.forEach((o, i) => {
    if (o && G.now >= o.ex) {
      if (o.t !== 'n') {
        G.home -= 8;
        G.combo = 0;
        H[i].classList.add('bad');
        setTimeout(() => H[i].classList.remove('bad'), 300);
        sfx.bad();
      }
      clr(i);
    }
  });
  hud();
  if (!G.run) return;
  if (G.home <= 0) return fin(false);
  if (G.time <= 0) return G.m === 't' ? fin(true) : fin(false);
  chk();
}, 100);
function pz(v) {
  if (!G || !$('#s-game').classList.contains('on')) return;
  G.pz = v;
  $('#ps').classList.toggle('on', v);
  if (v) $('#rs-').focus();
}
$('#pz').onclick = () => pz(true);
$('#rs-').onclick = () => pz(false);
$('#qt').onclick = () => {
  pz(false);
  G = null;
  go('menu');
};
document.onvisibilitychange = () => {
  if (document.hidden && G && G.run) pz(true);
};
addEventListener('keydown', (e) => {
  if (!G || (!G.run && !G.pz)) return;
  if (e.key === 'Escape') {
    pz(!G.pz);
  } else if (/^[1-9]$/.test(e.key) && !G.pz) hit(+e.key - 1);
});
function fin(w) {
  if (!G.run) return;
  G.run = false;
  G.h.forEach((_, i) => clr(i));
  const c = G.m === 'c';
  G.w = w;
  const st = w ? 1 + (G.home >= 60) + G.vei : 0;
  unlock('first');
  if (w && c && G.l === LV.length - 1) unlock('boss');
  if (w && c && G.vei) unlock('vei');
  if (G.m === 't' && G.score >= 500) unlock('t500');
  $('#rm').textContent = c ? 'Campanya' : 'Contrarellotge';
  const t = $('#rt');
  t.textContent = w ? 'Propietat transferida' : 'Desnonat';
  t.className = 'd stamp' + (w ? ' w' : '');
  $('#rst').innerHTML = [0, 1, 2]
    .map(
      (i) =>
        `<svg style="animation-delay:${0.3 + i * 0.2}s;color:${i < st ? 'var(--yel)' : 'var(--mut)'};fill:${i < st ? 'var(--yel)' : 'none'}" aria-hidden="true"><use href="#s"/></svg>`,
    )
    .join('');
  $('#rd').innerHTML =
    `<dt>Punts</dt><dd>${G.score}</dd><dt>Esbirros</dt><dd>${G.tot}</dd><dt>Millor combo</dt><dd>×${G.maxc}</dd><dt>Bonus de temps</dt><dd>${G.bonus}</dd>`;
  $('#nm').value = S.name;
  $('#sv').disabled = false;
  $('#sv').querySelector('span').textContent = 'Guardar';
  go('res');
  (w ? sfx.win : sfx.lose)();
  if (w && S.mo)
    for (let i = 0; i < 7; i++)
      setTimeout(() => burst(innerWidth * (0.1 + i * 0.13), innerHeight * 0.25, C, 30, 8), i * 160);
}
$('#sv').onclick = () => {
  const n = ($('#nm').value.trim() || 'Veí').slice(0, 12);
  S.name = n;
  const k = G.m;
  S.rank[k].push({ n, s: G.score });
  S.rank[k].sort((a, b) => b.s - a.s);
  S.rank[k] = S.rank[k].slice(0, 5);
  save();
  $('#sv').disabled = true;
  $('#sv').querySelector('span').textContent = 'Guardat';
  sfx.ui();
  rnk();
  $('#d-rank').showModal();
};
$('#again').onclick = () => {
  sfx.ui();
  start(G.m);
};
function rnk() {
  ['c', 't'].forEach((k) => {
    $('#rk-' + k).innerHTML = S.rank[k].length
      ? S.rank[k].map((r) => `<li>${r.n.replace(/[<>&]/g, '')} — ${r.s}</li>`).join('')
      : '<li>Encara ningú. Pots ser el primer.</li>';
  });
}
function ach() {
  $('#al').innerHTML = Object.keys(AD)
    .map(
      (k) =>
        `<li class="${S.ach[k] ? 'u' : ''}"><span><b>${AD[k][0]}</b>${AD[k][1]}${S.ach[k] ? '' : ' (bloquejada)'}</span></li>`,
    )
    .join('');
}
$$('[data-d]').forEach(
  (b) =>
    (b.onclick = () => {
      sfx.ui();
      if (b.dataset.d === 'rank') rnk();
      $('#d-' + b.dataset.d).showModal();
    }),
);
$('#demo').onclick = () => {
  $('#dm').textContent = 'Ben fet! Així es dispara.';
  burst(...[innerWidth / 2, innerHeight / 2], C, 16);
  sfx.hit();
};

document.querySelector('#d-intro').addEventListener('close', () => {
  document.querySelector('#d-intro video').pause();
});
