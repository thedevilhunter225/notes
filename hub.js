// Notes home and folder pages: header state, embers, reveal and footer year.
(() => {
  'use strict';

  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const header = document.getElementById('site-header');
  const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const revealer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        revealer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -6% 0px' },
  );
  for (const el of $$('.reveal')) revealer.observe(el);

  const embers = document.querySelector('.embers');
  if (embers && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const rand = (min, max) => min + Math.random() * (max - min);
    for (let i = 0; i < 14; i += 1) {
      const ember = document.createElement('i');
      ember.style.cssText =
        `--x:${rand(2, 98).toFixed(1)}%;--s:${rand(2, 5).toFixed(1)}px;` +
        `--t:${rand(7, 14).toFixed(1)}s;--dl:-${rand(0, 14).toFixed(1)}s;--dx:${rand(-40, 40).toFixed(0)}px`;
      embers.append(ember);
    }
  }

  for (const el of $$('[data-year]')) el.textContent = String(new Date().getFullYear());
  window.__nfReady = true;
})();
