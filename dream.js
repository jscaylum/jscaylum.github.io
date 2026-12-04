(() => {
  const root = document.documentElement;
  const site = document.getElementById('dreamSite');
  const signal = document.getElementById('dreamSignal');
  const scene = document.getElementById('dreamScene');
  const heading = document.getElementById('dreamHeading');
  const returnButton = document.getElementById('dreamReturn');
  if (!site || !signal || !scene || !heading || !returnButton) return;

  const duration = getComputedStyle(root).getPropertyValue('--dream-duration').trim();
  if (!duration) {
    delete root.dataset.dream;
    return;
  }

  const storageKey = 'jsc-dream-scroll';
  const unlockChance = 1 / 24;
  const { protocol, hostname, search } = window.location;
  const isLocal = protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  const preview = isLocal && new URLSearchParams(search).toString() === 'dream=preview';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (preview) document.getElementById('promoOverlay')?.setAttribute('hidden', '');

  let firingTimer;
  let savedScroll = 0;
  let sky;

  function preloadSky() {
    if (sky) return;
    sky = new Image();
    sky.src = 'dream-sky.jpg';
  }

  function afterTransition(finish) {
    const value = parseFloat(duration);
    const milliseconds = Number.isFinite(value) ? (duration.endsWith('ms') ? value : value * 1000) : 3000;
    window.setTimeout(finish, reducedMotion.matches ? 0 : milliseconds);
  }

  function showScene(state) {
    root.style.setProperty('--dream-scroll', `${savedScroll}px`);
    site.inert = true;
    scene.inert = true;
    scene.hidden = false;
    root.dataset.dream = state;
    site.scrollTop = savedScroll;
  }

  function enterDream() {
    savedScroll = Math.max(0, window.scrollY);
    try {
      window.sessionStorage.setItem(storageKey, String(savedScroll));
    } catch {
      // The scene still works if this browser has disabled tab storage.
    }

    showScene('entering');
    afterTransition(() => {
      root.dataset.dream = 'open';
      scene.inert = false;
      heading.focus({ preventScroll: true });
    });
  }

  function leaveDream() {
    scene.inert = true;
    root.dataset.dream = 'returning';
    site.scrollTop = savedScroll;
    afterTransition(() => {
      scene.hidden = true;
      site.inert = false;
      delete root.dataset.dream;
      root.style.removeProperty('--dream-scroll');
      window.scrollTo({ top: savedScroll, behavior: 'instant' });
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        if (!root.dataset.dream) signal.focus({ preventScroll: true });
      }));
    });
  }

  function closeDream() {
    if (root.dataset.dream !== 'open') return;

    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      // A return in this tab does not depend on storage.
    }
    leaveDream();
  }

  signal.addEventListener('click', () => {
    if (root.dataset.dream) return;

    preloadSky();
    window.clearTimeout(firingTimer);
    signal.classList.remove('is-firing');
    // Restart the animation even when the previous burst is still visible.
    void signal.offsetWidth;
    signal.classList.add('is-firing');
    firingTimer = window.setTimeout(() => signal.classList.remove('is-firing'), 700);

    if (preview || Math.random() < unlockChance) enterDream();
  });

  signal.addEventListener('keydown', event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  returnButton.addEventListener('click', closeDream);
  document.addEventListener('keydown', event => {
    if (root.dataset.dream !== 'open') return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeDream();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      returnButton.focus({ preventScroll: true });
    }
  }, { capture: true });
  signal.hidden = false;

  if (root.dataset.dream === 'rewind-pending') {
    savedScroll = window.dreamRewindScroll;
    delete window.dreamRewindScroll;
    preloadSky();
    showScene('rewind-pending');
    window.requestAnimationFrame(() => window.requestAnimationFrame(leaveDream));
  }
})();
