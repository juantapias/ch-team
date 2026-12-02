import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initJourneys } from './journey.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

gsap.registerPlugin(ScrollTrigger);
const reduced = prefersReducedMotion;

/* ==========================================================================
   Logos: se inyectan los SVG del manual (vectorizados desde el PDF)
   ========================================================================== */
async function injectLogos() {
  const nodes = [...document.querySelectorAll('[data-logo]')];
  const names = [...new Set(nodes.map((n) => n.dataset.logo))];
  const svgs = {};
  await Promise.all(names.map(async (n) => {
    try { svgs[n] = await (await fetch(`/assets/brand/${n}.svg`)).text(); } catch { svgs[n] = ''; }
  }));
  nodes.forEach((n) => { n.innerHTML = svgs[n.dataset.logo]; });
  // Ajusta el viewBox al contenido real (los recortes del PDF traen aire)
  const boxes = {};
  nodes.forEach((n) => {
    const svg = n.querySelector('svg');
    if (!svg) return;
    const name = n.dataset.logo;
    if (!boxes[name]) {
      try {
        const b = svg.getBBox();
        if (b.width > 0) boxes[name] = `${b.x - 1} ${b.y - 1} ${b.width + 2} ${b.height + 2}`;
      } catch { /* oculto */ }
    }
    if (boxes[name]) svg.setAttribute('viewBox', boxes[name]);
  });
  // segunda pasada para los que estaban ocultos al primer intento
  nodes.forEach((n) => {
    const svg = n.querySelector('svg');
    if (svg && boxes[n.dataset.logo]) svg.setAttribute('viewBox', boxes[n.dataset.logo]);
  });
}

/* ==========================================================================
   Smooth scroll
   ========================================================================== */
const lenis = new Lenis({ duration: 1.1, smoothWheel: !reduced });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();

document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    const el = id === '#inicio' ? 0 : document.querySelector(id);
    if (el === null) return;
    e.preventDefault();
    closeMenu();
    lenis.scrollTo(el, { offset: id === '#inicio' ? 0 : -60 });
  });
});

/* ==========================================================================
   Nav + menú
   ========================================================================== */
const nav = document.getElementById('nav');
let lastY = 0;
lenis.on('scroll', ({ scroll }) => {
  nav.classList.toggle('is-solid', scroll > 40);
  nav.classList.toggle('is-hidden', scroll > 400 && scroll > lastY && !menu.classList.contains('is-open'));
  lastY = scroll;
});
const burger = document.getElementById('burger');
const menu = document.getElementById('menu');
function closeMenu() {
  menu.classList.remove('is-open');
  menu.setAttribute('aria-hidden', 'true');
  burger.setAttribute('aria-expanded', 'false');
}
burger.addEventListener('click', () => {
  const open = !menu.classList.contains('is-open');
  menu.classList.toggle('is-open', open);
  menu.setAttribute('aria-hidden', String(!open));
  burger.setAttribute('aria-expanded', String(open));
});

/* ==========================================================================
   Marquee
   ========================================================================== */
const words = ['Básquet', 'Fútbol', 'Matchday', 'Fichajes', 'Resultados', 'Fixtures', 'Coberturas', 'Dossier comercial', 'Escudos', 'Reportajes'];
const track = document.getElementById('marquee');
track.innerHTML = [...words, ...words].map((w) => `<span>${w}</span>`).join('');
const marqueeTween = gsap.to(track, { xPercent: -50, duration: 38, ease: 'none', repeat: -1 });
ScrollTrigger.create({
  onUpdate: (self) => {
    const v = self.getVelocity();
    gsap.to(marqueeTween, { timeScale: gsap.utils.clamp(-4, 4, 1 + v / 400), duration: 0.3, overwrite: true });
    gsap.to(marqueeTween, { timeScale: 1, duration: 1.2, delay: 0.3 });
  },
});

/* ==========================================================================
   Intro: palabra por palabra
   ========================================================================== */
const intro = document.getElementById('introText');
intro.innerHTML = intro.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' ');
gsap.to(intro.querySelectorAll('.w'), {
  opacity: 1,
  stagger: 0.08,
  ease: 'none',
  scrollTrigger: { trigger: intro, start: 'top 80%', end: 'bottom 55%', scrub: true },
});

/* ==========================================================================
   Reveals
   ========================================================================== */
function reveals() {
  gsap.utils.toArray('.sec-head h2, .footer__cta h2').forEach((el) => {
    gsap.from(el, { yPercent: 40, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
  });
  gsap.utils.toArray('.outline-num').forEach((el) => {
    gsap.from(el, { y: 60, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 92%' } });
  });
  ScrollTrigger.batch('.svc', {
    start: 'top 90%',
    once: true,
    onEnter: (b) => gsap.from(b, { y: 50, opacity: 0, stagger: 0.08, duration: 0.9, ease: 'expo.out' }),
  });
  // ficha técnica
  gsap.utils.toArray('.stat').forEach((row) => {
    const bar = row.querySelector('.stat__bar i');
    const num = row.querySelector('[data-count]');
    const o = { v: 0 };
    ScrollTrigger.create({
      trigger: row,
      start: 'top 85%',
      once: true,
      onEnter: () => {
        gsap.to(bar, { scaleX: 1, duration: 1.4, ease: 'expo.out' });
        gsap.to(o, { v: +num.dataset.count, duration: 1.4, ease: 'expo.out', onUpdate: () => (num.textContent = Math.round(o.v)) });
      },
    });
  });
  // comunidad: escudo gira con el scroll
  gsap.to('.community__x', { rotate: 360, ease: 'none', scrollTrigger: { trigger: '.community', start: 'top bottom', end: 'bottom top', scrub: true } });
  // logo del footer
  gsap.from('.footer__logo', { yPercent: 30, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.footer__logo', start: 'top 95%' } });
}

/* ==========================================================================
   Servicios: tilt
   ========================================================================== */
if (matchMedia('(hover: hover)').matches && !reduced) {
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    const rx = gsap.quickTo(card, 'rotationX', { duration: 0.5, ease: 'power3' });
    const ry = gsap.quickTo(card, 'rotationY', { duration: 0.5, ease: 'power3' });
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 10);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 10);
    });
    card.addEventListener('pointerleave', () => { rx(0); ry(0); });
  });
}

/* ==========================================================================
   Matchday studio
   ========================================================================== */
function initStudio() {
  const form = document.getElementById('studioForm');
  const post = document.getElementById('post');
  const field = post.querySelector('.post__field');
  const FIELDS = {
    futbol: `<g fill="none" stroke="currentColor" stroke-width="3">
      <rect x="20" y="20" width="360" height="460"/><line x1="20" y1="250" x2="380" y2="250"/>
      <circle cx="200" cy="250" r="58"/><rect x="100" y="20" width="200" height="86"/><rect x="150" y="20" width="100" height="32"/>
      <rect x="100" y="394" width="200" height="86"/><rect x="150" y="448" width="100" height="32"/>
      <path d="M160 106a50 50 0 0 0 80 0M160 394a50 50 0 0 1 80 0"/></g>`,
    basquet: `<g fill="none" stroke="currentColor" stroke-width="3">
      <rect x="20" y="20" width="360" height="460"/><line x1="20" y1="250" x2="380" y2="250"/><circle cx="200" cy="250" r="46"/>
      <rect x="140" y="20" width="120" height="150"/><circle cx="200" cy="170" r="60"/>
      <path d="M44 20v70a156 156 0 0 0 312 0V20"/><circle cx="200" cy="52" r="10"/>
      <rect x="140" y="330" width="120" height="150"/><path d="M44 480v-70a156 156 0 0 1 312 0v70"/></g>`,
  };
  const state = { type: 'matchday', sport: 'futbol' };
  const set = (id, v) => { document.getElementById(id).textContent = v; };

  function sync() {
    const d = Object.fromEntries(new FormData(form));
    set('pHome', d.home || 'Local'); set('pAway', d.away || 'Visitante');
    set('pHome2', d.home || 'Local'); set('pAway2', d.away || 'Visitante');
    set('pDate', d.date || '—'); set('pTime', d.time || '—');
    set('pSh', d.sh || 0); set('pSa', d.sa || 0);
    set('pPlayer', d.player || 'Jugador/a'); set('pDorsal', d.dorsal || 0); set('pPos', d.pos || '—');
    set('pTop', state.sport === 'futbol' ? 'Fecha 14 · Torneo Apertura' : 'Fecha 9 · Liga Metropolitana');
    post.dataset.type = state.type;
    post.dataset.sport = state.sport;
    field.innerHTML = FIELDS[state.sport];
    document.querySelector('[name="sh"]').previousElementSibling.textContent = state.sport === 'futbol' ? 'Goles local' : 'Puntos local';
    document.querySelector('[name="sa"]').previousElementSibling.textContent = state.sport === 'futbol' ? 'Goles visitante' : 'Puntos visitante';
    form.querySelectorAll('[data-for]').forEach((l) => { l.hidden = !l.dataset.for.split(' ').includes(state.type); });
  }
  const pop = () => gsap.fromTo(post, { scale: 0.97 }, { scale: 1, duration: 0.5, ease: 'back.out(2)' });

  form.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
    form.querySelectorAll('[data-type]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    state.type = b.dataset.type;
    if (state.type === 'resultado' && state.sport === 'basquet') {
      const sh = form.querySelector('[name="sh"]'), sa = form.querySelector('[name="sa"]');
      if (+sh.value < 20) { sh.value = 84; sa.value = 77; }
    }
    sync(); pop();
  }));
  form.querySelectorAll('[data-sport]').forEach((b) => b.addEventListener('click', () => {
    form.querySelectorAll('[data-sport]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    state.sport = b.dataset.sport;
    const sh = form.querySelector('[name="sh"]'), sa = form.querySelector('[name="sa"]');
    if (state.sport === 'basquet' && +sh.value < 20) { sh.value = 84; sa.value = 77; }
    if (state.sport === 'futbol' && +sh.value > 15) { sh.value = 3; sa.value = 1; }
    sync(); pop();
  }));
  form.querySelectorAll('[data-variant]').forEach((b) => b.addEventListener('click', () => {
    form.querySelectorAll('[data-variant]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    post.dataset.variant = b.dataset.variant;
    pop();
  }));
  form.addEventListener('input', sync);
  form.addEventListener('submit', (e) => e.preventDefault());
  sync();
}

/* ==========================================================================
   Loader + hero
   ========================================================================== */
async function boot() {
  const num = document.getElementById('loaderNum');
  const counter = { v: 0 };
  const count = gsap.to(counter, { v: 90, duration: 1.6, ease: 'power2.inOut', onUpdate: () => (num.textContent = String(Math.round(counter.v)).padStart(2, '0')) });

  await injectLogos();
  gsap.from('.loader__logo', { scale: 0.6, opacity: 0, rotate: -8, duration: 0.9, ease: 'back.out(2)' });
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);
  await count;

  initStudio();
  reveals();
  await initJourneys();

  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.to('#loader', { yPercent: -100, duration: 0.9, ease: 'expo.inOut' })
    .add(() => { document.body.classList.remove('is-loading'); lenis.start(); }, '-=0.3')
    .from('.hero__title .line > span', { yPercent: 110, duration: 1.1, stagger: 0.08 }, '-=0.45')
    .from('.hero__kicker, .hero__foot, .hero__ticker', { y: 24, opacity: 0, duration: 0.9, stagger: 0.08 }, '-=0.8')
    .from('.hero__shield svg', { scale: 0.5, opacity: 0, rotate: 12, duration: 1.1, ease: 'back.out(1.6)' }, '-=1')
    .from('.hero__hint', { opacity: 0, duration: 0.6 }, '-=0.4')
    .set('#loader', { display: 'none' });

  ScrollTrigger.refresh();
}

boot();
