type Dot = { x: number; y: number; radius: number };
type Sample = { x: number; y: number; lightness: number; opacity: number };

function keepMainSilhouette(interior: Uint8Array, width: number) {
  const labels = new Uint32Array(interior.length);
  const queue = new Uint32Array(interior.length);
  const offsets = [-1, 1, -width, width, -width - 1, -width + 1, width - 1, width + 1];
  let label = 0;
  let largestLabel = 0;
  let largestSize = 0;
  for (let p = 0; p < interior.length; p++) {
    if (!interior[p] || labels[p]) continue;
    labels[p] = ++label;
    queue[0] = p;
    let size = 1;
    for (let index = 0; index < size; index++) {
      for (const offset of offsets) {
        const next = queue[index] + offset;
        if (!interior[next] || labels[next]) continue;
        labels[next] = label;
        queue[size++] = next;
      }
    }
    if (size > largestSize) {
      largestSize = size;
      largestLabel = label;
    }
  }
  for (let p = 0; p < interior.length; p++) {
    if (labels[p] !== largestLabel) interior[p] = 0;
  }
}

function cleanMatte({ data, width, height }: ImageData, radius: number) {
  const interior = new Uint8Array(width * height);
  const solid = new Uint8Array(interior.length);
  const vertical = radius * width;
  const diagonal = Math.max(1, Math.floor(radius * .7));
  const topLeft = diagonal * (width + 1);
  const topRight = diagonal * (width - 1);

  for (let p = 0; p < solid.length; p++) {
    const i = p * 4;
    const brightness = Math.max(data[i], data[i + 1], data[i + 2]);
    // Feather the black matte while retaining the dark tones in the artwork.
    data[i + 3] *= Math.max(0, Math.min(1, (brightness - 11) / 21));
    solid[p] = Number(data[i + 3] >= 144);
  }

  // Opening removes thin strands and isolated flecks, then restores the wider shapes.
  for (let row = radius; row < height - radius; row++) {
    for (let col = radius; col < width - radius; col++) {
      const p = row * width + col;
      interior[p] = solid[p] & solid[p - radius] & solid[p + radius]
        & solid[p - vertical] & solid[p + vertical]
        & solid[p - topLeft] & solid[p + topLeft] & solid[p - topRight] & solid[p + topRight];
    }
  }
  keepMainSilhouette(interior, width);

  // Keep the original feather on the surviving edge, without adding any pixels.
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const p = row * width + col;
      if (!data[p * 4 + 3]) continue;
      const survives = interior[p] || interior[p - vertical] || interior[p + vertical]
        || (col >= radius && interior[p - radius]) || (col + radius < width && interior[p + radius])
        || (col >= diagonal && (interior[p - topLeft] || interior[p + topRight]))
        || (col + diagonal < width && (interior[p + topLeft] || interior[p - topRight]));
      if (!survives) data[p * 4 + 3] = 0;
    }
  }
}

/** A Canvas 2D interpretation of the React Bits Halftone Reveal interaction. */
export function mountHalftone(portrait: HTMLElement) {
  const source = portrait.querySelector('img');
  const canvas = portrait.querySelector('canvas');
  const output = canvas?.getContext('2d');
  const dotLayer = document.createElement('canvas').getContext('2d');
  const colorLayer = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const revealLayer = document.createElement('canvas').getContext('2d');
  if (!source || !output || !dotLayer || !colorLayer || !revealLayer) return;
  const [image, context, base, color, reveal] = [source, output, dotLayer, colorLayer, revealLayer] as const;

  const root = document.documentElement;
  const pointer = matchMedia('(any-pointer: fine) and (prefers-reduced-motion: no-preference)');
  let samples: Sample[] = [];
  let dots: Dot[] = [];
  let width = 0;
  let height = 0;
  let spacing = 4.15;
  let x = 0;
  let y = 0;
  let strength = 0;
  let target = 0;
  let frame = 0;
  let lastFrame = 0;

  function ink() {
    return root.dataset.theme === 'light' ? '#43405d' : '#d6d0ef';
  }

  function clipToPortrait(layer: CanvasRenderingContext2D) {
    layer.globalCompositeOperation = 'destination-in';
    layer.drawImage(color.canvas, 0, 0, width, height);
    layer.globalCompositeOperation = 'source-over';
  }

  function paintBase() {
    const lightTheme = root.dataset.theme === 'light';
    dots = [];
    for (const { x, y, lightness, opacity } of samples) {
      const density = lightTheme ? 1 - lightness : lightness;
      const radius = Math.pow(density, .64) * opacity * spacing * .51;
      if (radius > .22) dots.push({ x, y, radius });
    }

    base.clearRect(0, 0, width, height);
    base.fillStyle = ink();
    base.beginPath();
    for (const dot of dots) {
      base.moveTo(dot.x + dot.radius, dot.y);
      base.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
    }
    base.fill();
    clipToPortrait(base);
  }

  function paint() {
    context.clearRect(0, 0, width, height);
    if (!strength) {
      context.drawImage(base.canvas, 0, 0, width, height);
      return;
    }

    const radius = Math.min(width * .37, 175) * strength;
    const edge = radius * 1.15;
    context.fillStyle = ink();
    context.beginPath();
    for (const dot of dots) {
      const dx = dot.x - x;
      const dy = dot.y - y;
      if (Math.abs(dx) > edge || Math.abs(dy) > edge) continue;
      const swell = Math.max(0, 1 - Math.hypot(dx, dy) / edge);
      if (!swell) continue;
      const size = dot.radius * (1 + swell * 1.5);
      context.moveTo(dot.x + size, dot.y);
      context.arc(dot.x, dot.y, size, 0, Math.PI * 2);
    }
    context.fill();
    clipToPortrait(context);
    context.globalCompositeOperation = 'destination-over';
    context.drawImage(base.canvas, 0, 0, width, height);
    context.globalCompositeOperation = 'source-over';

    const mask = reveal.createRadialGradient(x, y, radius * .48, x, y, radius);
    mask.addColorStop(0, '#fff');
    mask.addColorStop(1, 'transparent');
    reveal.clearRect(0, 0, width, height);
    reveal.fillStyle = mask;
    reveal.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    reveal.globalCompositeOperation = 'source-in';
    reveal.drawImage(color.canvas, 0, 0, width, height);
    reveal.globalCompositeOperation = 'source-over';
    context.drawImage(reveal.canvas, 0, 0, width, height);
  }

  function prepare() {
    if (!image.naturalWidth) return;
    width = portrait.clientWidth;
    height = portrait.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 1.75);
    for (const layer of [context, base, color, reveal]) {
      layer.canvas.width = Math.ceil(width * scale);
      layer.canvas.height = Math.ceil(height * scale);
      layer.setTransform(scale, 0, 0, scale, 0, 0);
    }

    color.drawImage(image, 0, 0, width, height);
    const pixels = color.getImageData(0, 0, color.canvas.width, color.canvas.height);
    cleanMatte(pixels, Math.max(2, Math.round(width * .0054 * scale)));
    const { data, width: stride } = pixels;
    color.putImageData(pixels, 0, 0);

    spacing = width < 370 ? 3.4 : 4.15;
    samples = [];
    for (let y = spacing / 2; y < height; y += spacing) {
      for (let x = spacing / 2; x < width; x += spacing) {
        const i = (Math.floor(y * scale) * stride + Math.floor(x * scale)) * 4;
        if (!data[i + 3]) continue;
        const lightness = (data[i] * .2126 + data[i + 1] * .7152 + data[i + 2] * .0722) / 255;
        samples.push({ x, y, lightness, opacity: data[i + 3] / 255 });
      }
    }

    paintBase();
    paint();
    context.canvas.hidden = false;
    portrait.dataset.ready = '';
  }

  function animate(now: number) {
    frame = 0;
    const elapsed = lastFrame ? Math.min(now - lastFrame, 40) : 16;
    lastFrame = now;
    strength += (target - strength) * (1 - Math.exp(-elapsed / 66));
    if (Math.abs(target - strength) < .012) strength = target;
    paint();
    if (strength !== target) queuePaint();
    else lastFrame = 0;
  }

  function queuePaint() {
    if (!frame) frame = requestAnimationFrame(animate);
  }

  portrait.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || !pointer.matches || root.dataset.motion === 'paused') return;
    const bounds = portrait.getBoundingClientRect();
    x = event.clientX - bounds.left;
    y = event.clientY - bounds.top;
    target = 1;
    queuePaint();
  });
  portrait.addEventListener('pointerleave', () => {
    target = 0;
    if (strength) queuePaint();
  });

  function resetReveal() {
    cancelAnimationFrame(frame);
    frame = lastFrame = strength = target = 0;
    if (width && height) paint();
  }

  pointer.addEventListener('change', resetReveal);
  new MutationObserver(records => {
    if (records.some(record => record.attributeName === 'data-theme') && width && height) {
      paintBase();
      paint();
    }
    if (root.dataset.motion === 'paused') resetReveal();
  }).observe(root, { attributeFilter: ['data-theme', 'data-motion'] });
  new ResizeObserver(prepare).observe(portrait);
  image.addEventListener('load', prepare);
}
