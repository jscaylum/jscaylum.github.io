'use strict';

(() => {
  const section = document.querySelector('#news');
  if (!section || location.protocol === 'file:') return;
  const feed = 'https://jscaylum-public-news.caylumramparta110896.chatgpt.site/news.json';
  const units = ['days', 'hours', 'minutes', 'seconds'];
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
  });

  function safeLink(value) {
    if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return false;
    try {
      const url = new URL(value);
      return !!url.hostname && !url.username && !url.password;
    } catch { return false; }
  }

  function phase(post, now) {
    if (!post.releaseAt) return 'news';
    if (Date.parse(post.releaseAt) > now) return 'countdown';
    return post.after === 'hide' ? 'hidden' : 'out now';
  }

  function element(tag, name, text) {
    const node = document.createElement(tag);
    node.className = name;
    if (text) node.textContent = text;
    return node;
  }

  function article(post, state) {
    const block = element('article', 'announcement');
    const copy = element('div', 'news-copy');
    const released = state === 'out now';
    copy.append(element('p', 'label', state === 'countdown' ? 'new release' : state),
      element('h2', 'news-title', post.title));
    const message = released ? post.outBody : post.body;
    if (message) copy.append(element('p', 'news-message', message));

    const url = released ? post.listen : post.link;
    if (safeLink(url)) {
      const link = element('a', 'text-link', released ? 'listen now' : (post.label || 'find out more'));
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      copy.append(link);
    }
    block.append(copy);
    if (state === 'countdown') {
      const box = element('div', 'release-clock');
      const time = element('time', '', dateFormat.format(new Date(post.releaseAt)));
      time.dateTime = post.releaseAt;
      const timer = element('div', 'digits');
      timer.setAttribute('role', 'timer');
      timer.setAttribute('aria-label', 'Time until release');
      for (const unit of units) {
        const column = element('span', '', unit);
        column.prepend(element('b', ''));
        timer.append(column);
      }
      box.append(timer, time);
      block.append(box);
    }
    return block;
  }

  // Rebuild only when the list changes or a timer crosses zero. A tick should
  // never move keyboard focus or make screen readers re-read the post.
  function renderer(container, onChange) {
    let posts = [];
    let previous = '';
    let interval;
    function tick() {
      const now = Date.now();
      const states = posts.map(post => phase(post, now));
      const signature = JSON.stringify(states);
      if (previous !== signature) {
        const transition = Boolean(previous);
        previous = signature;
        const blocks = [];
        posts.forEach((post, index) => {
          if (states[index] !== 'hidden') blocks.push(article(post, states[index]));
        });
        container.replaceChildren(...blocks);
        container.hidden = !blocks.length;
        onChange(blocks.length, transition);
        clearInterval(interval);
        if (states.includes('countdown')) interval = setInterval(tick, 1000);
      }
      for (const clock of container.querySelectorAll('.release-clock')) {
        const seconds = Math.max(0, Math.ceil((Date.parse(clock.querySelector('time').dateTime) - now) / 1000));
        const digits = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24,
          Math.floor(seconds / 60) % 60, seconds % 60];
        clock.querySelectorAll('b').forEach((cell, i) => {
          cell.textContent = String(digits[i]).padStart(2, '0');
        });
      }
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
    return items => {
      posts = items;
      previous = '';
      tick();
    };
  }

  function homepage(section) {
    const render = renderer(section, (count, transition) => {
      // Fetch the listening link only when the release goes live.
      if (transition && !document.hidden) setTimeout(refresh, 300);
      document.querySelector('#newsLink').hidden = !count;
      document.querySelector('.scroll').href = count ? '#news' : '#music';
    });
    let last;
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const response = await fetch(feed, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!response.ok) return;
        const text = await response.text();
        if (last === text) return;
        const items = JSON.parse(text);
        if (!Array.isArray(items) || !items.every(post => typeof post?.title === 'string' &&
          post.title.trim() && (!post.releaseAt || Number.isFinite(Date.parse(post.releaseAt))))) return;
        render(items);
        if (last === undefined && location.hash === '#news' && !section.hidden) section.scrollIntoView();
        last = text;
      } catch { /* Keep the last good announcement while offline. */ }
      finally { pending = false; }
    }
    refresh();
    setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
  }

  homepage(section);
})();
