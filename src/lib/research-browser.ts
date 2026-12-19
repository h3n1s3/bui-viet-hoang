const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const canPlay = () => motion.matches && document.documentElement.dataset.motion !== 'paused';

// Transform the SVG source once. The icon, the CRT and the touch thumbnail all
// reference the same sprite with <use>, so their movement stays in sync.
function bindSprite(entry: HTMLElement) {
  const scene = entry.dataset.scene!;
  const sprite = document.getElementById(`sprite-${scene}`)!;
  const parts = new Map([...sprite.querySelectorAll<SVGElement>('[data-part]')].map(part => [part.dataset.part, part]));
  let animation = 0;

  function play() {
    if (!canPlay()) return;
    cancelAnimationFrame(animation);
    const start = performance.now();
    function step(time: number) {
      const t = Math.max(0, (time - start) / 1250);
      if (t >= 1 || !canPlay()) {
        sprite.removeAttribute('transform');
        for (const [name, part] of parts) {
          if (name !== 'iris' || !canPlay()) part.removeAttribute('transform');
        }
        return;
      }
      const arc = Math.sin(Math.PI * t);
      switch (scene) {
        case 'cube': {
          const open = 12 * Math.sin(Math.PI * t) ** 2;
          parts.get('lid')!.setAttribute('transform', `translate(0 ${-.7 * open})`);
          parts.get('left')!.setAttribute('transform', `translate(${-open} ${open / 2})`);
          parts.get('right')!.setAttribute('transform', `translate(${open} ${open / 2})`);
          parts.get('core')!.setAttribute('transform', `rotate(${180 * t} 80 44)`);
          break;
        }
        case 'flag': {
          const wind = arc * Math.sin(5 * Math.PI * t);
          sprite.setAttribute('transform', `skewY(${11 * wind}) scale(${1 - .2 * Math.abs(wind)} 1)`);
          break;
        }
        case 'lens': {
          const blink = Math.sin(Math.min(1, t * 4) * Math.PI);
          sprite.setAttribute('transform', `translate(0 45) scale(1 ${1 - .95 * blink}) translate(0 -45)`);
          break;
        }
        case 'trophy':
          sprite.setAttribute('transform', `translate(0 ${-13 * arc}) rotate(${arc * Math.sin(4 * Math.PI * t) * 16} 80 50)`);
          break;
        case 'dusk':
          parts.get('eclipse')!.setAttribute('transform', `translate(${94 * t} 0)`);
          break;
        default:
          sprite.setAttribute('transform', `translate(${9 * arc} 0)`);
      }
      animation = requestAnimationFrame(step);
    }
    animation = requestAnimationFrame(step);
  }
  const iris = parts.get('iris');
  if (iris) {
    entry.addEventListener('pointermove', e => {
      if (!canPlay() || e.pointerType === 'touch') return;
      const rect = entry.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width - .5) * 29;
      const y = ((e.clientY - rect.top) / rect.height - .5) * 9;
      iris.setAttribute('transform', `translate(${x} ${y})`);
    });
    entry.addEventListener('pointerleave', () => iris.removeAttribute('transform'));
  }
  return play;
}

// A small SVG clip-path swaps only the CRT image. Each cell lights up once.
function pixelFrames() {
  const frames = Array<string>(15).fill('');
  const cell = 5;
  for (let x = 0; x < 160; x += cell) {
    for (let y = 0; y < 100; y += cell) {
      const radius = Math.hypot(x + cell / 2 - 80, y + cell / 2 - 50) / 95;
      const step = Math.floor(8 * radius + Math.random() * 7);
      frames[step] += `M${x} ${y}h5v5h-5Z`;
    }
  }
  return frames;
}

function createScreen(preview: HTMLElement) {
  const last = preview.querySelector<SVGUseElement>('[data-screen-last]')!;
  const now = preview.querySelector<SVGUseElement>('[data-screen-now]')!;
  const mask = preview.querySelector<SVGPathElement>('[data-screen-clip]')!;
  const flash = preview.querySelector<SVGPathElement>('[data-screen-flash]')!;
  const frames = pixelFrames();
  let animation = 0;

  return (scene: string) => {
    if (scene === preview.dataset.scene) return;
    cancelAnimationFrame(animation);
    last.setAttribute('href', now.getAttribute('href')!);
    now.setAttribute('href', `#scene-${scene}`);
    preview.dataset.scene = scene;
    const start = performance.now();
    let previous = -1;
    function draw(time: number) {
      // The first rAF timestamp can precede this pointer event within the same frame.
      const step = Math.max(0, Math.floor((time - start) / 23));
      if (step >= frames.length || !canPlay() || !preview.offsetWidth) {
        mask.setAttribute('d', 'M0 0h160v100H0z');
        flash.removeAttribute('d');
        return;
      }
      if (step !== previous) {
        mask.setAttribute('d', frames.slice(0, step + 1).join(''));
        flash.setAttribute('d', frames[step]);
        previous = step;
      }
      animation = requestAnimationFrame(draw);
    }
    draw(start);
  };
}

export function startResearchBrowser(collection: HTMLElement) {
  const preview = collection.querySelector<HTMLAnchorElement>('[data-preview]')!;
  const entries = [...collection.querySelectorAll<HTMLElement>('[data-category]')];
  const showScene = createScreen(preview);
  let current: HTMLElement | undefined;
  function select(entry: HTMLElement) {
    if (entry === current) return;
    current?.removeAttribute('data-current');
    current = entry;
    entry.dataset.current = '';
    const link = entry.querySelector('a')!;
    preview.href = link.href;
    preview.setAttribute('aria-labelledby', link.getAttribute('aria-labelledby')!);
    preview.querySelector('[data-topics]')!.textContent = entry.querySelector('.topics')!.textContent;
    preview.querySelector('[data-description]')!.textContent = entry.querySelector('p')!.textContent;
    showScene(entry.dataset.scene!);
  }
  const players = new Map(entries.map(entry => [entry, bindSprite(entry)]));
  const thumbnails = new IntersectionObserver(records => {
    for (const record of records) {
      if (record.isIntersecting) players.get(record.target.closest<HTMLElement>('[data-scene]')!)?.();
    }
  }, {threshold: .85});
  for (const [entry, play] of players) {
    thumbnails.observe(entry.querySelector('.thumbnail')!);
    entry.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') {
        select(entry);
        play();
      }
    });
    entry.addEventListener('focusin', () => {
      select(entry);
      play();
    });
  }
  const filters = document.querySelector<HTMLElement>('[data-research-filters]')!;
  const buttons = [...filters.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  const reset = document.querySelector<HTMLButtonElement>('[data-reset-filter]')!;
  const status = document.querySelector<HTMLElement>('[data-filter-status]')!;
  function applyFilter() {
    const query = new URLSearchParams(location.search).get('category');
    const category = buttons.find(button => button.dataset.filter === query)?.dataset.filter ?? 'all';
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === category)));
    for (const entry of entries) entry.hidden = category !== 'all' && entry.dataset.category !== category;
    const visible = entries.filter(entry => !entry.hidden);
    collection.hidden = !visible.length;
    document.querySelector<HTMLElement>('[data-no-results]')!.hidden = visible.length > 0;
    status.textContent = `${visible.length} ${category === 'all' ? 'research' : category} ${visible.length === 1 ? 'entry' : 'entries'}`;
    if (visible.length && (!current || current.hidden)) select(visible[0]);
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      const url = new URL(location.href);
      if (button.dataset.filter === 'all') url.searchParams.delete('category');
      else url.searchParams.set('category', button.dataset.filter!);
      history.pushState(null, '', url);
      applyFilter();
    });
  }
  reset.addEventListener('click', () => {
    buttons[0].click();
    buttons[0].focus();
  });
  window.addEventListener('popstate', applyFilter);
  applyFilter();
  collection.dataset.enhanced = '';
  filters.hidden = false;
}
