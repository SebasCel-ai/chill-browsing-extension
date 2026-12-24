(() => {
  if (!document.contentType || !document.contentType.includes('html')) return;

  // Los marcos siguen los ajustes de la página que los contiene.
  const framed = window !== window.top;
  const clean = (h) => h.replace(/^www\./, '');
  const top = location.ancestorOrigins;
  const host = clean(framed && top.length ? new URL(top[top.length - 1]).hostname || location.hostname : location.hostname);
  const lightKey = clean(location.hostname) + (framed ? '#marco' : '');
  const DEFAULTS = { dark: true, sites: {}, light: {} };
  let state = { ...DEFAULTS };

  const cleanTag = makeStyle('chill-clean');

  function makeStyle(id) {
    const el = document.createElement('style');
    el.id = id;
    el.dataset.chillTag = '';
    return el;
  }
  function setStyle(el, css) {
    if (el.textContent !== css) el.textContent = css;
    if (css && !el.isConnected) document.documentElement.append(el);
    if (!css) el.remove();
  }

  const site = () => state.sites[host] || {};
  const rules = REGLAS[Object.keys(REGLAS).find((d) => host === d || host.endsWith('.' + d))];
  const minimalOn = () => !!rules && site().minimal === true;

  function darkOn() {
    // Lo que elegiste para esta página manda sobre el modo automático.
    if (site().dark === 'on') return true;
    if (site().dark === 'off') return false;
    return state.dark && state.light[lightKey] === true;
  }

  function cleanCss() {
    if (!minimalOn()) return '';
    // Una regla por línea: si un selector no es válido, los demás siguen sirviendo.
    return rules.map((r) => `${r} { display: none !important; }`).join('\n');
  }

  function render() {
    Oscuro.set(darkOn());
    setStyle(cleanTag, cleanCss());
  }

  // ¿La página es clara? Se mide el fondo en cinco puntos de la ventana.
  function pageIsLight() {
    const points = [[.5, .5], [.5, .15], [.15, .5], [.85, .5], [.5, .85]];
    let light = 0;
    for (const [x, y] of points) {
      if (luminance(document.elementFromPoint(innerWidth * x, innerHeight * y)) > .5) light++;
    }
    return light >= 3;
  }
  function luminance(el) {
    // <body> va al final: su fondo pinta toda la ventana aunque sea más corto.
    const chain = [];
    for (; el; el = el.parentElement) chain.push(el);
    for (const el of [...chain, document.body]) {
      const m = getComputedStyle(el).backgroundColor.match(/^rgba?\((.+)\)$/)?.[1].split(/[ ,/]+/).map(Number);
      if (m && (m[3] ?? 1) > .5) return (.299 * m[0] + .587 * m[1] + .114 * m[2]) / 255;
    }
    const scheme = getComputedStyle(document.documentElement).colorScheme;
    const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
    return scheme.includes('dark') && (prefersDark || !scheme.includes('light')) ? 0 : 1;
  }
  async function measure() {
    if (!document.body || document.hidden || document.fullscreenElement) return;
    const isLight = Oscuro.without(pageIsLight);
    if (state.light[lightKey] === isLight) return;
    const { light = {} } = await chrome.storage.local.get('light');
    light[lightKey] = isLight;
    state.light = light;
    render();
    chrome.storage.local.set({ light });
  }

  async function updateSite(change) {
    const { sites = {} } = await chrome.storage.local.get('sites');
    sites[host] = { ...sites[host] };
    change(sites[host]);
    await chrome.storage.local.set({ sites });
  }

  // --- Arranque ------------------------------------------------------------
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === 'state') reply({ host, dark: darkOn(), alreadyDark: !darkOn() && state.light[lightKey] === false, minimal: minimalOn(), hasRules: !!rules });
    if (msg.type === 'toggle-dark') updateSite((s) => { s.dark = darkOn() ? 'off' : 'on'; });
    if (msg.type === 'toggle-minimal' && rules) updateSite((s) => { s.minimal = !s.minimal; });
  });
  chrome.storage.onChanged.addListener((changes) => {
    for (const [k, v] of Object.entries(changes)) state[k] = v.newValue ?? DEFAULTS[k];
    render();
  });
  chrome.storage.local.get(DEFAULTS).then((saved) => {
    state = saved;
    render();
    const start = () => { measure(); setTimeout(measure, 1500); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
    addEventListener('load', measure);
    document.addEventListener('visibilitychange', measure);
  });
})();
