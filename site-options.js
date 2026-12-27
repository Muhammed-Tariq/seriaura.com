/* Device-local preferences, loaded before the page's animation scripts. */
(() => {
  const root = new URL('.', document.currentScript.src),
    key = 'seriaura-options-v1';
  const layoutKey = 'seriaura-layouts-v1';
  const layoutDefaults = {
    footer: 'balanced',
    lifeYears: 85,
  };
  const layoutChoices = {
    footer: ['balanced', 'split', 'quiet'],
  };
  function validateLayout(input) {
    const result = { ...layoutDefaults };
    for (const [name, choices] of Object.entries(layoutChoices)) {
      if (choices.includes(input?.[name])) result[name] = input[name];
    }
    if (Number.isFinite(input?.lifeYears)) result.lifeYears = Math.max(50, Math.min(120, input.lifeYears));
    return result;
  }
  function readLayout() {
    try {
      return validateLayout(JSON.parse(localStorage.getItem(layoutKey)));
    } catch {
      return { ...layoutDefaults };
    }
  }
  let layouts = readLayout();
  function applyLayout() {
    document.documentElement.dataset.footerLayout = layouts.footer;
    window.dispatchEvent(new Event('layoutchoiceschange'));
  }
  function setLayout(patch) {
    layouts = validateLayout({ ...layouts, ...patch });
    let saved = true;
    try {
      localStorage.setItem(layoutKey, JSON.stringify(layouts));
    } catch {
      saved = false;
    }
    applyLayout();
    return saved;
  }
  window.LayoutChoices = {
    get: () => ({ ...layouts }),
    defaults: { ...layoutDefaults },
    choices: layoutChoices,
    set: setLayout,
  };
  window.addEventListener('storage', (event) => {
    if (event.key === layoutKey || event.key === null) {
      layouts = readLayout();
      applyLayout();
    }
  });
  applyLayout();
  const defaults = Object.freeze({
    radius: 22,
    strength: 15,
    core: '#f5f5f5',
    inner: '#e7e7e7',
    outer: '#d8d8d8',
    edge: '#c9c9c9',
    spread: 48,
    feather: 1,
    ribbonSpeed: 1,
    backgroundOpacity: 5,
    backgroundColor: '#eeece6',
    headingSpeed: 1,
  });
  const glowKeys = ['radius', 'strength', 'core', 'inner', 'outer', 'edge', 'spread', 'feather'];
  const amber = {
    radius: 22,
    strength: 85,
    core: '#ffd089',
    inner: '#ff961f',
    outer: '#ff6510',
    edge: '#f24700',
    spread: 48,
    feather: 1,
  };
  const limits = {
    radius: [8, 38],
    strength: [0, 100],
    spread: [20, 75],
    feather: [0.4, 2.5],
    ribbonSpeed: [0, 10],
    backgroundOpacity: [0, 100],
    headingSpeed: [0, 10],
  };
  const colors = ['core', 'inner', 'outer', 'edge'];
  function validate(input) {
    const result = { ...defaults };
    if (!input || typeof input !== 'object') return result;
    for (const name of Object.keys(defaults)) {
      const value = input[name];
      if (colors.includes(name) || name === 'backgroundColor') {
        if (typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value)) result[name] = value.toLowerCase();
      } else if (typeof value === 'number' && Number.isFinite(value))
        result[name] = Math.max(limits[name][0], Math.min(limits[name][1], value));
    }
    return result;
  }
  let values = { ...defaults },
    saved = true;
  function readPreferences(raw) {
    const stored = JSON.parse(raw),
      input = { ...stored?.values };
    // Earlier percentages only dimmed the already faint texture. Keep those
    // saved appearances when upgrading to the full brightness range.
    if (stored && (!stored.version || stored.version < 2) && typeof input.backgroundOpacity === 'number')
      input.backgroundOpacity /= 20;
    // Move the unchanged former Soft white preset to its new default intensity.
    if (
      stored &&
      (!stored.version || stored.version < 3) &&
      glowKeys.every((name) => input[name] === (name === 'strength' ? 22 : defaults[name]))
    )
      input.strength = 15;
    return validate(input);
  }
  try {
    values = readPreferences(localStorage.getItem(key));
  } catch (_) {}
  const rgba = (hex, alpha) =>
    `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
  function stops() {
    const middle = values.spread / 100;
    return [
      [0, values.core],
      [(middle * 22) / 48, values.inner],
      [middle, rgba(values.outer, 0.66 ** values.feather)],
      [middle + ((1 - middle) * 24) / 52, rgba(values.edge, 0.2 ** values.feather)],
      [1, rgba(values.edge, 0)],
    ];
  }
  function apply() {
    document.documentElement.style.setProperty('--text-glow-opacity', values.strength / 100);
    document.documentElement.style.setProperty(
      '--text-background-opacity',
      Math.min(1, values.backgroundOpacity / 5)
    );
  }
  function update(patch, persist = true) {
    const next = validate({ ...values, ...patch }),
      keys = Object.keys(defaults).filter((k) => next[k] !== values[k]);
    values = next;
    apply();
    if (persist) {
      try {
        localStorage.setItem(key, JSON.stringify({ version: 3, values }));
        saved = true;
      } catch (_) {
        saved = false;
      }
    }
    if (keys.length) window.dispatchEvent(new CustomEvent('siteoptionschange', { detail: { keys } }));
    return saved;
  }
  window.SiteOptions = {
    get: () => ({ ...values }),
    defaults: () => ({ ...defaults }),
    set: update,
    reset: (name) => update(name ? { [name]: defaults[name] } : defaults),
    gradientStops: stops,
  };
  apply();
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) {
      try {
        update(readPreferences(event.newValue), false);
      } catch (_) {
        update(defaults, false);
      }
    }
  });
  function mount() {
    const footer = document.querySelector('.footer-bottom');
    if (!footer) return;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'footer-options';
    trigger.textContent = 'Options';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'site-options');
    const links = document.createElement('div');
    links.className = 'footer-utilities';
    const credits = footer.querySelector('.footer-credits');
    links.append(trigger);
    if (credits) links.append(credits);
    footer.append(links);
    trigger.setAttribute('aria-expanded', 'false');
    // Warm just the editor code near the footer. Construct the dialog and
    // attach its observers only when someone actually asks for it.
    let loading,
      editor,
      wanted = false;
    function load() {
      if (loading) return loading;
      const style = document.createElement('link');
      style.rel = 'stylesheet';
      style.href = new URL('site-options.css', root);
      const ready = new Promise((resolve, reject) => {
        style.onload = resolve;
        style.onerror = reject;
      });
      document.head.append(style);
      loading = Promise.all([import(new URL('options-window.js', root)), ready])
        .then(([module]) => module)
        .catch((error) => {
          loading = null;
          style.remove();
          throw error;
        });
      return loading;
    }
    const warm = () => load().catch(() => {});
    trigger.addEventListener('pointerenter', warm, { once: true });
    trigger.addEventListener('focus', warm, { once: true });
    if ('IntersectionObserver' in window && !navigator.connection?.saveData) {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            warm();
          }
        },
        { rootMargin: '500px' }
      );
      observer.observe(trigger);
    }
    async function open() {
      if (editor) return editor.open();
      wanted = true;
      trigger.setAttribute('aria-busy', 'true');
      try {
        const module = await load();
        if (!wanted || editor) return;
        editor = module.createWindow(trigger, { key, amber, colors, glowKeys });
        editor.open();
      } catch (error) {
        console.error('Options could not be opened', error);
        trigger.textContent = 'Retry options';
      } finally {
        wanted = false;
        trigger.removeAttribute('aria-busy');
      }
    }
    const close = () => {
      wanted = false;
      editor?.close();
    };
    window.SiteOptions.open = open;
    window.SiteOptions.close = close;
    trigger.addEventListener('click', () => {
      if (editor) editor.toggle();
      else if (wanted) close();
      else open();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
