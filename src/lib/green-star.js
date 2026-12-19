// @ts-check

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {Point & { dx: number, dy: number }} Spark */
/** @typedef {{ origin: Point, age: number, sparks: Spark[] }} Burst */

const TAU = Math.PI * 2;
const FRAME_MS = 1000 / 60;
const IDLE_MS = 2500;
const AUTO_CLICK_MS = 3200;
const WAVES = [
  { speed: 3, hue: 229, width: 2.5, fade: .022 },
  { speed: 1.8, hue: 190, width: 1.8, fade: .016 },
];

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} radius @param {string | CanvasGradient} fill */
function disk(ctx, x, y, radius, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

/** @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h */
function drawStarField(ctx, w, h) {
  const x = w * .5;
  const y = h * .45;
  const space = ctx.createRadialGradient(x, y, 0, x, y, Math.hypot(x, h - y));
  space.addColorStop(0, '#07180f');
  space.addColorStop(.5, '#030d07');
  space.addColorStop(1, '#000200');
  ctx.fillStyle = space;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.36);
  const length = Math.hypot(w, h);
  const bandWidth = Math.min(w, h) * .21;
  ctx.scale(length / bandWidth, 1);
  const galaxy = ctx.createRadialGradient(0, 0, 0, 0, 0, bandWidth);
  galaxy.addColorStop(0, 'rgba(40,180,100,.11)');
  galaxy.addColorStop(.45, 'rgba(40,180,100,.06)');
  galaxy.addColorStop(1, 'rgba(40,180,100,0)');
  disk(ctx, 0, 0, bandWidth, galaxy);
  ctx.restore();

  for (let i = 0; i < Math.floor(w * h / 5000); i++) {
    const radius = .2 + 1.2 * Math.random() ** 1.8;
    disk(ctx, Math.random() * w, Math.random() * h, radius, `rgba(211,247,224,${.15 + .7 * Math.random()})`);
  }
}

/** @param {CanvasRenderingContext2D} ctx @param {Point} center @param {number} r @param {number} w @param {number} hue @param {number} alpha */
function soft(ctx, { x, y }, r, w, hue, alpha) {
  const edge = r + 1.8 * w;
  const gradient = ctx.createRadialGradient(x, y, r - w, x, y, edge);
  gradient.addColorStop(0, `hsla(${hue},100%,72%,0)`);
  gradient.addColorStop(.357, `hsla(${hue},100%,72%,${alpha})`);
  gradient.addColorStop(1, `hsla(${hue},100%,72%,0)`);
  disk(ctx, x, y, edge, gradient);
}

/** @param {CanvasRenderingContext2D} ctx @param {Point} center @param {number} r @param {number} angle @param {number} size @param {string} color */
function orbit(ctx, center, r, angle, size, color) {
  disk(ctx, center.x + Math.cos(angle) * r, center.y + Math.sin(angle) * r, size, color);
}

/** @param {CanvasRenderingContext2D} ctx @param {Point} center @param {number} r @param {string} rgb @param {number} alpha */
function bloom(ctx, { x, y }, r, rgb, alpha) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  disk(ctx, x, y, r, gradient);
}

/** @param {CanvasRenderingContext2D} ctx @param {Point} center @param {Point} middle @param {number} radius @param {number} s */
function drawOuterStar(ctx, center, middle, radius, s) {
  const { x, y } = center;
  const dx = x - middle.x;
  const dy = y - middle.y;
  const lag = Math.min(70, Math.hypot(dx, dy));
  if (lag > 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.scale(1 + lag * .013, .86);
    bloom(ctx, { x: lag * .23, y: 0 }, 41 * s + 10, '129,103,255', lag / 70 * .32);
    ctx.restore();
  }

  soft(ctx, center, radius * 1.17, 15 * s + 6, 244, .16);
  soft(ctx, center, radius, 8 * s + 4, 227, .28);

  const bodyRadius = radius * .79;
  const body = ctx.createRadialGradient(x, y, 0, x, y, bodyRadius);
  body.addColorStop(0, 'rgba(181,204,255,.72)');
  body.addColorStop(.24, 'rgba(138,156,255,.55)');
  body.addColorStop(.51, 'rgba(106,106,249,.37)');
  body.addColorStop(.78, 'rgba(73,65,205,.20)');
  body.addColorStop(1, 'rgba(73,65,205,0)');
  disk(ctx, x, y, bodyRadius, body);
}

/** @param {CanvasRenderingContext2D} ctx @param {{ position: Point }[]} layers @param {number} s @param {number} time */
function drawStar(ctx, layers, s, time) {
  const [outer, middle, core] = layers.map(layer => layer.position);
  const rA = 20 * s + 6;
  const rB = 9 * s + 3.5;

  drawOuterStar(ctx, outer, middle, rA, s);
  orbit(ctx, outer, rA, time * .0006, 1.5, 'rgba(202,212,255,.62)');
  orbit(ctx, outer, rA, time * .001 + 2.6, 1.2, 'rgba(150,149,255,.54)');

  soft(ctx, middle, rB, 4.5 * s + 2, 209, .29);
  soft(ctx, middle, rB, .8 * s + .55, 190, .94);
  orbit(ctx, middle, rB, time * .002, 1.1, 'rgba(231,249,255,.80)');

  bloom(ctx, core, 12 * s + 5, '125,192,255', .4);
  bloom(ctx, core, 6 * s + 3, '224,242,255', .69);
  // Keep the cool tint at the center when it covers both additive blooms.
  ctx.globalCompositeOperation = 'source-over';
  disk(ctx, core.x, core.y, 2.8 * s + 1.5, 'rgba(245,250,255,.94)');
  ctx.globalCompositeOperation = 'lighter';
}

/** @param {CanvasRenderingContext2D} ctx @param {Burst} burst @param {number} step */
function drawBurst(ctx, { origin, age, sparks }, step) {
  for (const wave of WAVES) {
    const opacity = Math.max(0, .82 - wave.fade * age);
    if (!opacity) continue;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, 6 + wave.speed * age, 0, TAU);
    ctx.strokeStyle = `hsla(${wave.hue},100%,72%,${opacity})`;
    ctx.lineWidth = wave.width * opacity;
    ctx.stroke();
  }

  const opacity = Math.max(0, .74 - .022 * age);
  if (!opacity) return;
  ctx.strokeStyle = `hsla(206,100%,75%,${opacity})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  const drag = .95 ** step;
  for (const spark of sparks) {
    spark.x += spark.dx * step;
    spark.y += spark.dy * step;
    spark.dx *= drag;
    spark.dy *= drag;
    ctx.moveTo(spark.x, spark.y);
    ctx.lineTo(spark.x - spark.dx * 4, spark.y - spark.dy * 4);
  }
  ctx.stroke();
}

/** @param {HTMLCanvasElement} canvas @param {HTMLCanvasElement | null} background */
export function mountGreenStar(canvas, background) {
  const effect = canvas.getContext('2d');
  const field = background?.getContext('2d');
  if (!effect) return;

  const root = document.documentElement;
  const compact = document.querySelector('[data-compact-cursor]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const target = { x: 0, y: 0 };
  const layers = [.055, .12, .3].map(easing => ({ position: { ...target }, easing }));
  /** @type {Burst[]} */
  const bursts = [];
  let width = 0;
  let height = 0;
  let scale = 1;
  let frame = 0;
  let previousTime = 0;
  let lastInput = performance.now();
  let nextAutoClick = Infinity;
  let visible = false;

  const enabled = () => !reduced.matches && !document.hidden && root.dataset.motion !== 'paused';

  const rememberInput = () => {
    lastInput = performance.now();
    nextAutoClick = Infinity;
  };

  const hide = () => {
    visible = false;
    delete root.dataset.greenStarActive;
  };

  const reset = () => {
    hide();
    cancelAnimationFrame(frame);
    frame = previousTime = 0;
    bursts.length = 0;
    effect.clearRect(0, 0, width, height);
    rememberInput();
  };

  /** @param {Point} point */
  const showAt = point => {
    Object.assign(target, point);
    if (!visible) {
      for (const layer of layers) Object.assign(layer.position, target);
    }
    visible = true;
  };

  const resize = () => {
    width = innerWidth;
    height = innerHeight;
    if (!width || !height) return;
    // Keep the archive's small pixel illustrations legible under the cursor.
    scale = Math.min(compact ? .32 : 1, Math.min(width, height) / 640);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    for (const ctx of [field, effect]) {
      if (!ctx) continue;
      ctx.canvas.width = Math.round(width * dpr);
      ctx.canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    effect.globalCompositeOperation = 'lighter';
    if (field) drawStarField(field, width, height);
  };

  /** @param {Point} point */
  const addBurst = point => {
    const sparks = Array.from({ length: 22 }, (_, i) => {
      const angle = i * TAU / 22;
      const speed = 4.5 * (.35 + .65 * Math.random());
      return { ...point, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed };
    });
    if (bursts.length === 12) bursts.shift();
    bursts.push({ origin: { ...point }, age: 0, sparks });
  };

  /** @param {number} now */
  const render = now => {
    frame = 0;
    if (!enabled()) {
      reset();
      return;
    }
    const step = previousTime ? Math.min(3, (now - previousTime) / FRAME_MS) : 1;
    previousTime = now;
    effect.clearRect(0, 0, width, height);

    if (background && now - lastInput >= IDLE_MS) {
      showAt({
        x: width / 2 + Math.cos(now * .0007) * width * .3,
        y: height / 2 + Math.sin(now * .0011) * height * .22,
      });
      if (!Number.isFinite(nextAutoClick)) nextAutoClick = now + AUTO_CLICK_MS;
      if (now >= nextAutoClick) {
        addBurst(target);
        nextAutoClick = now + AUTO_CLICK_MS;
      }
    }

    if (visible) {
      for (const { position, easing } of layers) {
        const mix = 1 - (1 - easing) ** step;
        position.x += (target.x - position.x) * mix;
        position.y += (target.y - position.y) * mix;
      }
      drawStar(effect, layers, scale, now);
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      drawBurst(effect, burst, step);
      burst.age += step;
      if (burst.age >= .82 / .016) bursts.splice(i, 1);
    }

    if (background || visible || bursts.length) frame = requestAnimationFrame(render);
    else previousTime = 0;
  };

  const queue = () => { if (!frame && enabled()) frame = requestAnimationFrame(render); };

  /** @param {PointerEvent} event */
  const track = event => {
    if (!event.isPrimary || !enabled()) return false;
    rememberInput();
    const element = event.target;
    if (!background && element instanceof Element
      && element.closest('input, select, textarea, [contenteditable], iframe')) {
      hide();
      return false;
    }
    showAt({ x: event.clientX, y: event.clientY });
    root.toggleAttribute('data-green-star-active', event.pointerType === 'mouse');
    queue();
    return true;
  };

  window.addEventListener('pointermove', track, { passive: true });
  window.addEventListener('pointerdown', event => {
    if (event.button === 0 && track(event)) addBurst(target);
  }, { passive: true });
  window.addEventListener('pointerup', event => {
    if (event.isPrimary && event.pointerType === 'touch') {
      rememberInput();
      if (!background) hide();
    }
  }, { passive: true });
  window.addEventListener('pointercancel', hide);
  root.addEventListener('pointerleave', hide);
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('blur', reset);
  window.addEventListener('focus', queue);
  window.addEventListener('keydown', event => {
    rememberInput();
    if (event.key === 'Tab') hide();
  });

  const sync = () => {
    reset();
    if (background && enabled()) {
      showAt({ x: width / 2, y: height / 2 });
      queue();
    }
  };
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(root, { attributeFilter: ['data-motion'] });
  resize();
  sync();
}
