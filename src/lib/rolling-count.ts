// A higher place rolls only as the lower ones carry over (09 → 10).
export function digitPosition(value: number, place: number) {
  const turns = Math.floor(value / place);
  const fraction = Math.max(0, value - (turns + 1) * place + 1);
  return { digit: turns % 10, fraction };
}

function roll(number: HTMLElement, delay: number, canAnimate: () => boolean) {
  const total = Number(number.dataset.count);
  const wheels = [...number.children].map((child, index) => ({
    node: child as HTMLElement,
    place: 10 ** (number.childElementCount - index - 1),
  }));
  const duration = Math.min(1800, 1100 + total * 55);
  const start = performance.now() + delay;

  function frame(now: number) {
    const t = canAnimate() ? Math.min(1, Math.max(0, now - start) / duration) : 1;
    // Smooth acceleration with a long coast into the last numeral.
    const value = total * (1 - (1 - t) ** 3 * (1 + 3 * t));
    for (const { node, place } of wheels) {
      const { digit, fraction } = digitPosition(value, place);
      if (node.textContent !== String(digit)) node.textContent = String(digit);
      if (fraction > 0) {
        const next = String((digit + 1) % 10);
        if (node.dataset.next !== next) node.dataset.next = next;
        node.style.transform = `translateY(${-fraction * 100}%)`;
      } else if (node.hasAttribute('data-next')) {
        delete node.dataset.next;
        node.style.removeProperty('transform');
      }
    }
    if (t < 1 && total) requestAnimationFrame(frame);
  }

  if (canAnimate()) {
    number.style.setProperty('--arrival', `${delay}ms`);
    number.classList.add('arriving');
  }
  frame(start);
}

export function observeCounters(overview: HTMLElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canAnimate = () => !reduced.matches && document.documentElement.dataset.motion !== 'paused';
  if (!('IntersectionObserver' in window) || reduced.matches) return;
  const threshold = .75;
  const observer = new IntersectionObserver(entries => {
    let delay = 0;
    for (const { target, intersectionRatio } of entries) {
      if (!(target instanceof HTMLElement)) continue;
      if (canAnimate() && intersectionRatio < threshold) {
        for (const digit of target.children) digit.textContent = '0';
        continue;
      }
      observer.unobserve(target);
      roll(target, delay, canAnimate);
      delay += 95;
    }
  }, { threshold });
  overview.querySelectorAll('[data-count]').forEach(number => observer.observe(number));
}
