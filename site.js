'use strict';

const select = selector => document.querySelector(selector);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function navigation() {
  const header = select('#siteHeader');
  const menu = select('.menu');

  function setMenu(open) {
    header.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
  }

  menu.hidden = false;
  menu.addEventListener('click', () => setMenu(!header.classList.contains('open')));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && header.classList.contains('open')) {
      setMenu(false);
      menu.focus();
    }
  });
  header.addEventListener('focusout', event => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
  });
  matchMedia('(max-width: 760px)').addEventListener('change', () => setMenu(false));

  const update = () => header.classList.toggle('scrolled', scrollY > 40);
  addEventListener('scroll', update, { passive: true });
  update();
}

function listeningLinks() {
  const dialog = select('#listenDialog');
  if (typeof dialog.showModal !== 'function') return;
  const spotify = select('#albumSpotify').href;
  const apple = select('#albumApple').href;

  for (const link of document.querySelectorAll('[data-listen]')) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (!link.hasAttribute('data-listen') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const track = link.dataset.apple;
      select('#listenTitle').textContent = track ? link.querySelector('span').textContent : select('#albumTitle').textContent;
      select('#spotifyLink').href = track ? link.href : spotify;
      select('#appleLink').href = track ? apple + '?i=' + track : apple;
      dialog.showModal();
    });
  }

  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
}

// Keep the artist's intentional capitals. Format lowercase titles for display only.
function releaseTitle(name) {
  const title = name.trim();
  if (title !== title.toLowerCase()) return title;
  return title.replace(/\p{L}[\p{L}\p{M}\p{N}'’]*/gu, (word, offset) => {
    if (offset && offset + word.length < title.length &&
        /^(a|an|and|as|at|but|by|for|from|in|nor|of|on|or|the|to|with)$/.test(word)) return word;
    return word[0].toUpperCase() + word.slice(1);
  });
}

// The markup doubles as a local preview and artwork fallback. A good sync
// replaces the entire list, including any releases Spotify has removed.
async function discography() {
  let releases;
  try {
    const response = await fetch('discography.json', { cache: 'no-cache' });
    if (!response.ok) return;
    releases = await response.json();
  } catch { return; }
  if (!Array.isArray(releases)) return;

  const grid = select('#discoGrid');
  const links = [...grid.querySelectorAll('a')];
  const local = new Map(links.map(link => [link.href, link.querySelector('img').src]));
  const categories = new Map([
    ['album', 'Albums'], ['ep', 'EPs'], ['single', 'Singles'], ['compilation', 'Compilations']
  ]);
  const catalog = new Map();
  for (const release of releases) {
    if (!release || typeof release.name !== 'string' || !release.name.trim() ||
        !categories.has(release.type) ||
        !/^\d{4}$/.test(release.year) ||
        !/^https:\/\/open\.spotify\.com\/album\/[a-z0-9]{22}$/i.test(release.spotifyUrl)) continue;
    if (!catalog.has(release.spotifyUrl)) catalog.set(release.spotifyUrl, release);
  }
  if (!catalog.size) return;

  function artwork(image, release) {
    const backup = local.get(release.spotifyUrl) || 'pwa-512x512.png';
    if (/^https:\/\/[\w.-]+\.(?:scdn\.co|spotifycdn\.com)\//.test(release.artUrl)) {
      image.addEventListener('error', () => { image.src = backup; }, { once: true });
      image.src = release.artUrl;
    } else image.src = backup;
  }

  // The hero always follows the latest release, independent of shelf order.
  const newest = [...catalog.values()].sort((a, b) =>
    String(b.releaseDate || b.year).localeCompare(String(a.releaseDate || a.year)));
  const items = document.createDocumentFragment();
  for (const [type, label] of categories) {
    const releasesOfType = newest.filter(release => release.type === type);
    if (!releasesOfType.length) continue;
    const group = document.createElement('div');
    group.className = 'release-group';
    const heading = document.createElement('h4');
    heading.textContent = label;
    group.append(heading);
    for (const release of releasesOfType) {
      const item = links[0].cloneNode(true);
      item.href = release.spotifyUrl;
      item.querySelector('strong').textContent = releaseTitle(release.name);
      item.querySelector('span').textContent = release.year;
      artwork(item.querySelector('img'), release);
      group.append(item);
    }
    items.append(group);
  }
  grid.replaceChildren(items);

  const latest = newest[0];
  const album = catalog.get(select('#albumSpotify').href);
  const featured = select('.featured');
  featured.querySelector('strong').textContent = releaseTitle(latest.name);
  artwork(featured.querySelector('img'), latest);
  // The Apple link and 12 tracks are specific to the original album.
  if (latest !== album) {
    for (const link of [featured, select('.intro .listen')]) {
      link.removeAttribute('aria-haspopup');
      link.removeAttribute('data-listen');
      link.href = latest.spotifyUrl;
      link.target = '_blank';
      link.rel = 'noopener';
    }
  }
  select('.album').hidden = !album;
  if (album) {
    const title = select('#albumTitle');
    const albumName = releaseTitle(album.name);
    if (albumName !== title.textContent) title.textContent = albumName;
    const cover = select('.album-art img');
    cover.alt = albumName + ' cover';
    cover.parentElement.setAttribute('aria-label', 'Listen to ' + albumName);
    artwork(cover, album);
    artwork(select('#listenDialog img'), album);
    const time = select('.album-info time');
    if (/^\d{4}-\d{2}-\d{2}$/.test(album.releaseDate)) {
      time.dateTime = album.releaseDate;
      time.textContent = new Date(album.releaseDate).toLocaleDateString('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
      });
    }
  }
}

function newsletter() {
  const form = select('#signupForm');
  const note = select('#formNote');
  const button = form.querySelector('button');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const field = form.elements.email;
    const email = field.value.trim();
    if (!email) return;
    button.disabled = true;
    field.readOnly = true;
    note.textContent = 'sending…';
    try {
      // The Apps Script response is opaque. Confirm dispatch only.
      await fetch(form.action, {
        method: 'POST', mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ email }),
      });
      form.reset();
      note.textContent = 'request sent. check your inbox for a welcome email.';
    } catch {
      note.textContent = 'couldn’t send that. please try again.';
    } finally {
      field.readOnly = false;
      button.disabled = false;
    }
  });
}

function gallery() {
  const container = select('.gallery');
  const photo = select('#photo');
  const controls = select('.gallery-controls');
  const rotation = select('#rotation');
  const counter = select('#counter');
  const captions = [
    'jscaylum, head resting on his hand', 'a mirror selfie with a pink phone',
    'jscaylum hiding a smile', 'jscaylum smiling in a blurred close-up',
    'jscaylum making a peace sign'
  ];
  const defaults = captions.map((_, i) => 'gallery/New Project-' + (i + 1) + '.png');
  let photos = defaults;
  let index = 0;
  let playing = !reducedMotion.matches;
  let visible = false;
  let timer;

  function playback() {
    clearInterval(timer);
    rotation.setAttribute('aria-label', playing ? 'Pause slideshow' : 'Start slideshow');
    rotation.classList.toggle('paused', !playing);
    counter.setAttribute('aria-live', playing ? 'off' : 'polite');
    if (visible && playing && !document.hidden && photos.length > 1) {
      timer = setInterval(() => show(index + 1), 5500);
    }
  }

  function show(next) {
    controls.hidden = photos.length < 2;
    container.hidden = !photos.length;
    if (!photos.length) return;
    index = (next + photos.length) % photos.length;
    const src = photos[index];
    if (photo.src !== new URL(src, location.href).href) photo.src = src;
    photo.alt = captions[defaults.indexOf(src)] || 'jscaylum photo ' + (index + 1);
    counter.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(photos.length).padStart(2, '0');
  }

  function advance(direction) {
    playing = false;
    playback();
    show(index + direction);
  }

  select('#next').addEventListener('click', () => advance(1));
  select('#prev').addEventListener('click', () => advance(-1));
  let touchStart;
  photo.addEventListener('touchstart', event => {
    touchStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  photo.addEventListener('touchend', event => {
    if (!touchStart || photos.length < 2) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - touchStart.clientX;
    const dy = end.clientY - touchStart.clientY;
    if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 2)) advance(dx < 0 ? 1 : -1);
    touchStart = null;
  });
  rotation.addEventListener('click', () => { playing = !playing; playback(); });
  reducedMotion.addEventListener('change', () => { playing = !reducedMotion.matches; playback(); });
  document.addEventListener('visibilitychange', playback);
  photo.addEventListener('error', () => {
    photos = photos.filter(src => src !== photos[index]);
    show(index);
    playback();
  });

  let signature = defaults.join('|');
  async function refresh() {
    if (document.hidden) return;
    try {
      const response = await fetch('gallery/gallery.json', { cache: 'no-cache' });
      if (!response.ok) return;
      const { images } = await response.json();
      const paths = images.map(item => typeof item === 'string' ? item : item?.src)
        .filter(src => typeof src === 'string' && src.trim())
        .map(src => src.trim()).map(src => /^(?:https?:|\/|gallery\/)/.test(src) ? src : 'gallery/' + src);
      const next = [...new Set(paths)];
      if (next.join('|') === signature) return;
      signature = next.join('|');
      const current = photos[index];
      photos = next;
      show(Math.max(0, photos.indexOf(current)));
      playback();
    } catch { /* Keep the last working gallery. */ }
  }

  show(0);
  playback();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    playback();
  }).observe(container);
  if (location.protocol !== 'file:') {
    refresh();
    setInterval(refresh, 15000);
  }
}

// Draw the same scattered field at each size. No animation loop.
function starlight() {
  // One small tile gives the page a static photographic grain.
  const grain = document.createElement('canvas');
  grain.width = grain.height = 160;
  const texture = grain.getContext('2d');
  if (texture) {
    const pixels = texture.createImageData(grain.width, grain.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = Math.random() * 255;
      pixels.data.set([value, value, value, 255], i);
    }
    texture.putImageData(pixels, 0, 0);
    document.documentElement.style.setProperty('--grain', 'url(' + grain.toDataURL() + ')');
  }
  const canvas = select('.night canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const paint = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.scale(ratio, ratio);
    let seed = 325;
    function random() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    for (let i = 0; i < w * h / 2600; i++) {
      const x = random() * w;
      const y = random() * h;
      const size = .32 + random() ** 4 * 1.05;
      ctx.fillStyle = i % 3 ? '#fbe6ff' : '#c8c8ff';
      ctx.globalAlpha = .24 + random() * .63;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, 2 * Math.PI);
      ctx.fill();
      if (i % 28 === 0 && y > 100) {
        const r = size * 8;
        ctx.shadowBlur = r;
        ctx.shadowColor = '#f6d4ff';
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x, y, x + r * .8, y);
        ctx.quadraticCurveTo(x, y, x, y + r);
        ctx.quadraticCurveTo(x, y, x - r * .8, y);
        ctx.quadraticCurveTo(x, y, x, y - r);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
  };
  new ResizeObserver(paint).observe(canvas);
}

navigation();
listeningLinks();
newsletter();
if (location.protocol !== 'file:') discography();
gallery();
starlight();
