// Exam notes pages: question list, search, "Revised" progress, practice papers,
// self-test mode, evidence and pseudocode colouring, and page effects.
(() => {
  'use strict';

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const root = document.documentElement;
  const body = document.body;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const drawerMode = window.matchMedia('(max-width: 1060px)');

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Storage can be blocked (e.g. private mode); progress just won't persist.
      }
    },
  };

  const questions = $$('article.q');
  const parts = $$('section.part');
  const total = questions.length;
  const order = new Map(questions.map((q, i) => [q.id, i]));
  // "Q7" by default; a page can name its cards itself, e.g. data-label="7.2".
  const label = (q) => q.dataset.label || `Q${Number(q.id.slice(1))}`;
  // "q07" and "Q 7" both mean Q7.
  const normalise = (text) => text.toLowerCase().replace(/\s+/g, '').replace(/(^|\D)0+(?=\d)/g, '$1');
  const byLabel = new Map(questions.map((q) => [normalise(label(q)), q]));

  // Built before any buttons are injected, so their labels aren't searchable.
  const index = questions.map((el) => ({
    el,
    text: el.textContent.replace(/\s+/g, ' ').toLowerCase(),
  }));

  function jumpToTop() {
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    root.style.scrollBehavior = '';
  }

  /* ---------- Evidence colouring ---------- */

  const LOG_TOKEN = new RegExp(
    [
      '(^[A-Z][A-Za-z ]*?(?=:))', // field label, e.g. "Source IP"
      '(\\b\\d{2}:\\d{2}(?::\\d{2})?\\b)', // time
      '(\\b\\d{1,3}(?:\\.\\d{1,3}){3}(?::\\d+)?\\b)', // IPv4 address, optional port
      '(->)',
      '(\\b(?:GET|POST)\\b)',
      '(\\b(?:SYN|ACK|RST|PSH|FIN)\\b)',
      '(\\bFailed\\b)',
      '(\\b(?:Accepted|ALLOW)\\b)',
      '(\\b[\\w-]+(?:\\.[\\w-]+)*\\.(?:com|net)\\b)', // domain name
      '(\\b[1-5]\\d{2}\\b(?=[ \\t]*$))', // HTTP status at the end of a line
    ].join('|'),
    'gm',
  );
  const LOG_CLASSES = ['t-key', 't-time', 't-ip', 't-arrow', 't-method', 't-flag', 't-bad', 't-good', 't-domain', 't-status'];

  const ALGO_TOKEN = new RegExp(
    [
      '(//.*$)', // comment
      '(\\b(?:for|to|downto|while|do|if|then|else|return|and|or|not|repeat|until|int|cout)\\b)',
      '(\\b[A-Za-z][\\w-]*(?=\\())', // procedure name, e.g. MERGE-SORT(
      '(\\b\\d+\\b)', // number
    ].join('|'),
    'gm',
  );
  const ALGO_CLASSES = ['t-com', 't-kw', 't-fn', 't-num'];

  function paint(code, pattern, classes) {
    const text = code.textContent;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      if (match.index > last) frag.append(text.slice(last, match.index));
      const kind = classes[match.slice(1).findIndex((group) => group !== undefined)];
      const span = document.createElement('span');
      span.className = kind === 't-status' ? `t-status s${match[0][0]}` : kind;
      span.textContent = match[0];
      frag.append(span);
      last = match.index + match[0].length;
    }
    frag.append(text.slice(last));
    code.replaceChildren(frag);
  }

  for (const code of $$('.term.log code')) paint(code, LOG_TOKEN, LOG_CLASSES);
  for (const code of $$('.term.algo code')) paint(code, ALGO_TOKEN, ALGO_CLASSES);

  /* ---------- Question list ---------- */

  const toc = $('#toc');
  const tocList = $('#toc-list');
  const tocLinks = new Map();
  for (const part of parts) {
    const group = document.createElement('div');
    group.className = 'toc-group';
    const heading = document.createElement('h2');
    heading.textContent = part.dataset.title;
    const list = document.createElement('ol');
    for (const q of $$('article.q', part)) {
      const link = document.createElement('a');
      link.href = `#${q.id}`;
      link.innerHTML =
        '<span class="n"></span><span class="t"></span>' +
        '<span class="tick" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.5 6.3l2.3 2.3 4.7-4.9"/></svg></span>';
      link.querySelector('.n').textContent = label(q);
      link.querySelector('.t').textContent = $('.q-title', q).textContent;
      const item = document.createElement('li');
      item.append(link);
      list.append(item);
      tocLinks.set(q.id, link);
    }
    group.append(heading, list);
    tocList.append(group);
  }

  /* ---------- "Revised" progress ---------- */

  // Each page keeps its own ticks (pages share one origin, and their ids overlap).
  const DONE_KEY = body.dataset.progressKey || 'nf-revised';
  const done = new Set(store.get(DONE_KEY, []));

  for (const q of questions) {
    const tick = document.createElement('label');
    tick.className = 'done';
    tick.innerHTML = '<input type="checkbox"><span>Revised</span>';
    const box = tick.querySelector('input');
    box.setAttribute('aria-label', `Mark ${label(q)} as revised`);
    box.addEventListener('change', () => {
      if (box.checked) done.add(q.id);
      else done.delete(q.id);
      store.set(DONE_KEY, [...done]);
      renderProgress();
    });
    $('.q-head', q).append(tick);
  }

  function renderProgress() {
    let count = 0;
    for (const q of questions) {
      const isDone = done.has(q.id);
      if (isDone) count += 1;
      q.classList.toggle('is-done', isDone);
      $('.done input', q).checked = isDone;
      tocLinks.get(q.id).classList.toggle('done', isDone);
    }
    $('#done-count').textContent = String(count);
    $('#done-bar').style.width = `${(count / total) * 100}%`;
    $('#reset-progress').hidden = count === 0;
  }

  $('#reset-progress').addEventListener('click', () => {
    if (!window.confirm('Clear all "Revised" ticks?')) return;
    done.clear();
    store.set(DONE_KEY, []);
    renderProgress();
  });

  renderProgress();

  /* ---------- Copy buttons ---------- */

  for (const block of $$('.term')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-btn';
    button.textContent = 'Copy';
    button.addEventListener('click', async () => {
      const text = $('code', block).textContent;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        body.append(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      button.textContent = 'Copied';
      button.classList.add('copied');
      setTimeout(() => {
        button.textContent = 'Copy';
        button.classList.remove('copied');
      }, 1600);
    });
    $('.term-bar', block).append(button);
  }

  /* ---------- Search & practice papers ---------- */

  const searchInput = $('#search');
  const results = $('#results');
  const noun = results.dataset.noun || 'questions';
  const empty = $('#empty');
  const practiceBox = $('#practice');
  let practice = null; // ids of the current practice paper, or null

  const canHighlight = 'highlights' in CSS && typeof Highlight === 'function';

  function highlight(terms) {
    if (!canHighlight) return;
    if (!terms.length) {
      CSS.highlights.delete('search');
      return;
    }
    const marks = new Highlight();
    for (const { el } of index) {
      if (el.hidden) continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement.closest('label, button')) continue;
        const text = node.nodeValue.toLowerCase();
        for (const term of terms) {
          for (let i = text.indexOf(term); i !== -1; i = text.indexOf(term, i + term.length)) {
            const range = new Range();
            range.setStart(node, i);
            range.setEnd(node, i + term.length);
            marks.add(range);
          }
        }
      }
    }
    CSS.highlights.set('search', marks);
  }

  function applyFilters() {
    const raw = searchInput.value.trim();
    const query = raw.toLowerCase();
    const jump = byLabel.get(normalise(query)); // "q17" jumps straight to Q17
    const terms = jump ? [] : query.split(/\s+/).filter(Boolean);
    let shown = 0;

    for (const { el, text } of index) {
      let visible = !practice || practice.includes(el.id);
      if (visible && jump) visible = el === jump;
      else if (visible && terms.length) visible = terms.every((term) => text.includes(term));
      el.hidden = !visible;
      tocLinks.get(el.id).parentElement.hidden = !visible;
      if (visible) shown += 1;
    }
    for (const part of parts) part.hidden = $$('article.q', part).every((q) => q.hidden);
    for (const group of $$('.toc-group', tocList)) group.hidden = $$('li', group).every((li) => li.hidden);

    body.classList.toggle('filtering', Boolean(query || practice));
    empty.hidden = shown > 0;
    results.textContent = query ? `showing ${shown} of ${total} ${noun} for “${raw}”` : '';
    highlight(terms);
  }

  searchInput.addEventListener('input', () => {
    if (practice) {
      practice = null;
      renderPractice();
    }
    applyFilters();
    jumpToTop();
  });

  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      const first = questions.find((q) => !q.hidden);
      if (first) {
        searchInput.blur();
        setNav(false);
        first.scrollIntoView({ block: 'start' });
      }
    } else if (event.key === 'Escape') {
      searchInput.value = '';
      applyFilters();
      searchInput.blur();
    }
  });

  function shuffled(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function renderPractice() {
    practiceBox.hidden = !practice;
    $('#practice-chips').replaceChildren(
      ...(practice || []).map((id) => {
        const chip = document.createElement('a');
        chip.className = 'chip';
        chip.href = `#${id}`;
        chip.textContent = label(document.getElementById(id));
        return chip;
      }),
    );
  }

  function startPractice() {
    practice = shuffled(questions.map((q) => q.id))
      .slice(0, 5)
      .sort((a, b) => order.get(a) - order.get(b));
    searchInput.value = '';
    renderPractice();
    applyFilters();
    setNav(false);
    jumpToTop();
  }

  for (const button of $$('[data-action="practice"]')) button.addEventListener('click', startPractice);
  $('#practice-exit').addEventListener('click', () => {
    practice = null;
    renderPractice();
    applyFilters();
    jumpToTop();
  });

  /* ---------- Self-test: hide answers ---------- */

  const quizBtn = $('#quiz-btn');
  const subs = $$('.sub');

  function setQuiz(on) {
    root.classList.toggle('quiz', on);
    quizBtn.setAttribute('aria-pressed', String(on));
    for (const sub of subs) {
      sub.classList.remove('shown');
      if (on) sub.tabIndex = 0;
      else sub.removeAttribute('tabindex');
    }
  }

  function reveal(sub) {
    if (sub && root.classList.contains('quiz')) sub.classList.add('shown');
  }

  quizBtn.addEventListener('click', () => setQuiz(!root.classList.contains('quiz')));
  document.addEventListener('click', (event) => reveal(event.target.closest('.sub')));

  /* ---------- Question list drawer (small screens) ---------- */

  const menuBtn = $('#menu-btn');

  function setNav(open) {
    body.classList.toggle('nav-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close question list' : 'Open question list');
  }

  menuBtn.addEventListener('click', () => setNav(!body.classList.contains('nav-open')));
  toc.addEventListener('click', (event) => {
    if (event.target.closest('a') && body.classList.contains('nav-open')) setNav(false);
  });
  drawerMode.addEventListener('change', (event) => {
    if (!event.matches) setNav(false);
  });

  /* ---------- Keyboard ---------- */

  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const typing = target instanceof Element && target.closest('input, textarea, select, [contenteditable]');
    if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (drawerMode.matches) setNav(true);
      searchInput.focus();
      searchInput.select();
    } else if (event.key === 'Escape' && body.classList.contains('nav-open')) {
      setNav(false);
      menuBtn.focus();
    } else if ((event.key === 'Enter' || event.key === ' ') && target.classList?.contains('sub')) {
      event.preventDefault();
      reveal(target);
    }
  });

  /* ---------- Highlight what is being read ---------- */

  let activeLink = null;

  function keepInView(link) {
    if (drawerMode.matches || toc.scrollHeight <= toc.clientHeight) return;
    const top = link.offsetTop;
    if (top < toc.scrollTop + 48 || top > toc.scrollTop + toc.clientHeight - 48) {
      toc.scrollTo({ top: top - toc.clientHeight / 3, behavior: 'smooth' });
    }
  }

  const readingObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const link = tocLinks.get(entry.target.id);
        if (link === activeLink) continue;
        if (activeLink) {
          activeLink.classList.remove('active');
          activeLink.removeAttribute('aria-current');
        }
        link.classList.add('active');
        link.setAttribute('aria-current', 'location');
        activeLink = link;
        keepInView(link);
      }
    },
    { rootMargin: '-80px 0px -65% 0px' },
  );
  for (const q of questions) readingObserver.observe(q);

  const navLinks = new Map($$('.site-nav a').map((a) => [a.getAttribute('href').slice(1), a]));
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const [id, link] of navLinks) link.classList.toggle('active', id === entry.target.id);
      }
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );
  for (const id of navLinks.keys()) {
    const section = document.getElementById(id);
    if (section) sectionObserver.observe(section);
  }

  /* ---------- Header, reading progress, back-to-top ---------- */

  const header = $('#site-header');
  const progressBar = $('#progress');
  const floatTop = $('#to-top');
  let scrollQueued = false;

  function onScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      const max = root.scrollHeight - window.innerHeight;
      header.classList.toggle('scrolled', y > 8);
      progressBar.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;
      floatTop.classList.toggle('show', y > 900);
      scrollQueued = false;
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  for (const button of $$('[data-to-top]')) {
    button.addEventListener('click', () => window.scrollTo({ top: 0 }));
  }

  /* ---------- Reveal on scroll ---------- */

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
  for (const el of $$('article.q, .reveal')) revealer.observe(el);

  /* ---------- Embers drifting through the title ---------- */

  const embers = $('.embers');
  if (embers && !reduceMotion.matches) {
    const rand = (min, max) => min + Math.random() * (max - min);
    for (let i = 0; i < 14; i += 1) {
      const ember = document.createElement('i');
      ember.style.cssText =
        `--x:${rand(2, 98).toFixed(1)}%;--s:${rand(2, 5).toFixed(1)}px;` +
        `--t:${rand(7, 14).toFixed(1)}s;--dl:-${rand(0, 14).toFixed(1)}s;--dx:${rand(-40, 40).toFixed(0)}px`;
      embers.append(ember);
    }
  }

  /* ---------- Misc ---------- */

  $('#print-btn').addEventListener('click', () => window.print());
  for (const el of $$('[data-year]')) el.textContent = String(new Date().getFullYear());

  // Jump to a linked question once the page is set up.
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target) {
    requestAnimationFrame(() => {
      root.style.scrollBehavior = 'auto';
      target.scrollIntoView();
      root.style.scrollBehavior = '';
    });
  }

  if (searchInput.value) applyFilters();
  window.__nfReady = true;
})();
