// Modo oscuro: lee los estilos de la página y agrega al final una copia con
// solo los colores, ya convertidos. No usa filtros ni toca fotos o videos.
const Oscuro = (() => {
  const ROLES = {
    'color': 'fg', 'caret-color': 'fg', 'fill': 'fg', 'stroke': 'fg',
    '-webkit-text-fill-color': 'fg', 'text-decoration-color': 'fg',
    'background-color': 'bg', 'background-image': 'bg', 'box-shadow': 'bg',
    'border-top-color': 'bd', 'border-right-color': 'bd', 'border-bottom-color': 'bd', 'border-left-color': 'bd',
    'outline-color': 'bd', 'column-rule-color': 'bd',
  };
  // Con var() adentro, el navegador solo entrega la forma corta.
  const SHORTHANDS = {
    'background': 'bg', 'border': 'bd', 'border-color': 'bd', 'outline': 'bd',
    'border-top': 'bd', 'border-right': 'bd', 'border-bottom': 'bd', 'border-left': 'bd',
  };
  const INLINE = Object.keys(ROLES);
  const SURFACE = ['background-color', 'background-image', 'box-shadow', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'];
  const BASE = `
    html { color-scheme: dark !important; }
    :where(html) { color: rgb(232, 232, 232); }
    :where(svg:not([fill])) { fill: rgb(232, 232, 232); }
    svg [fill="#000" i], svg [fill="#000000" i], svg [fill="black" i] { fill: rgb(232, 232, 232); }
    [data-chill-surface~="self-fill"] { fill: var(--chill-s-self-fill) !important; }
    ${['self', 'before', 'after'].map((k) => SURFACE.map((p) => `[data-chill-surface~="${k}-${p}"]${k === 'self' ? '' : '::' + k} { ${p}: var(--chill-s-${k}-${p}) !important; }`).join('\n')).join('\n')}
    [data-chill-focus] { background-color: rgb(68, 68, 74) !important; }
    ${INLINE.map((p) => `[data-chill~="${p}"] { ${p}: var(--chill-i-${p}) !important; }`).join('\n')}
  `;
  // Mientras cargan los estilos de la página, para que no haya destello blanco.
  const EARLY = 'html, body { background: rgb(40, 40, 42) !important; }';

  const roots = new Map(); // documento o shadow root -> { tag, observer }
  let parsed = new WeakMap(); // hoja -> { count, css }
  const drawn = new Set(); // selectores de ::before y ::after, que pueden dibujar una esquina
  const remote = new Map(); // dirección -> hoja descargada
  let active = false;
  let extra = ''; // retoques de este sitio, de ajustes.js
  let timer = 0;

  // --- Convertir hojas de estilo ---------------------------------------------
  function declarations(style, base, all) {
    let out = '';
    const add = (name, value, prop) => {
      out += `${name}: ${value}${all || style.getPropertyPriority(prop) ? ' !important' : ''}; `;
    };
    // Una máscara con imagen es un ícono; con degradado es solo un recorte.
    const masked = ['mask-image', '-webkit-mask-image', 'mask', '-webkit-mask']
      .some((p) => /url\(|var\(/.test(style.getPropertyValue(p)));
    for (const p in SHORTHANDS) {
      const v = style.getPropertyValue(p);
      if (v.includes('var(')) add(p, Color.convertValue(v, masked && p === 'background' ? 'fg' : SHORTHANDS[p], base), p);
    }
    for (const p of style) {
      if (p.startsWith('--')) {
        const v = style.getPropertyValue(p).trim();
        if (!v || v.length > 400 || p.startsWith('--chill-')) continue;
        for (const role of ['bg', 'fg', 'bd']) {
          const next = Color.convertTriplet(v, role) ?? Color.convertValue(v, role, base);
          if (next !== v) add(`--chill-${role}${p}`, next, p);
        }
      } else if (ROLES[p]) {
        const v = style.getPropertyValue(p);
        // Un fondo con máscara es en realidad un ícono.
        if (v) add(p, Color.convertValue(v, masked && p === 'background-color' ? 'fg' : ROLES[p], base), p);
      }
    }
    return out;
  }

  function convertRules(rules, base, all) {
    let out = '';
    for (const rule of rules) {
      if (rule instanceof CSSImportRule) {
        const inner = rule.styleSheet && convertSheet(rule.styleSheet, all);
        if (inner) out += rule.media.mediaText ? `@media ${rule.media.mediaText} {${inner}}` : inner;
      } else if (rule instanceof CSSKeyframesRule) {
        out += convertKeyframes(rule, base);
      } else if (rule.style && (rule.selectorText || rule.constructor.name === 'CSSNestedDeclarations')) {
        for (const part of (rule.selectorText || '').split(/,(?![^(]*\))/)) {
          if (/::?(before|after)\s*$/.test(part)) drawn.add(part.trim());
        }
        const body = declarations(rule.style, base, all) + (rule.cssRules?.length ? convertRules(rule.cssRules, base, all) : '');
        if (body) out += rule.selectorText ? `${rule.selectorText} { ${body}}\n` : body;
      } else if (rule.cssRules) {
        const body = convertRules(rule.cssRules, base, all);
        if (body) out += `${rule.cssText.slice(0, rule.cssText.indexOf('{'))}{\n${body}}\n`;
      }
    }
    return out;
  }
  function convertKeyframes(rule, base) {
    let changed = false;
    const frames = [...rule.cssRules].map((frame) => {
      const body = [...frame.style].map((p) => {
        const v = frame.style.getPropertyValue(p);
        if (ROLES[p]) changed = true;
        return `${p}: ${ROLES[p] ? Color.convertValue(v, ROLES[p], base) : v};`;
      }).join(' ');
      return `${frame.keyText} { ${body} }`;
    });
    return changed ? `@keyframes ${CSS.escape(rule.name)} { ${frames.join(' ')} }\n` : '';
  }

  function convertSheet(sheet, all) {
    let rules;
    try { rules = sheet.cssRules; } catch { rules = null; }
    if (!rules) {
      const copy = download(sheet.href);
      if (!copy) return '';
      rules = copy.cssRules;
    }
    const saved = parsed.get(sheet);
    if (saved && saved.count === rules.length && saved.all === all) return saved.css;
    const css = convertRules(rules, sheet.href || document.baseURI, all);
    parsed.set(sheet, { count: rules.length, all, css });
    return css;
  }

  // Las hojas de otro dominio no se pueden leer desde la página: las trae
  // background.js y se convierten cuando llegan.
  function download(href) {
    if (!href) return null;
    if (!remote.has(href)) {
      remote.set(href, null);
      chrome.runtime.sendMessage({ type: 'css', href }).then((text) => {
        if (!text) return;
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(text);
        remote.set(href, sheet);
        schedule();
      }).catch(() => {});
    }
    return remote.get(href);
  }

  // --- Aplicar ---------------------------------------------------------------
  function build(root) {
    const { tag } = roots.get(root);
    const adopted = root.adoptedStyleSheets || [];
    const all = adopted.length > 0; // estas hojas van después de cualquier <style>
    let css = BASE;
    for (const sheet of [...root.styleSheets, ...adopted]) {
      if (sheet.disabled || sheet.ownerNode?.dataset?.chillTag !== undefined) continue;
      const body = convertSheet(sheet, all);
      const media = sheet.media?.mediaText;
      if (body) css += media ? `@media ${media} {\n${body}}\n` : body;
    }
    if (root === document && document.readyState === 'loading' && !document.body?.children.length) css += EARLY;
    if (root === document) css += extra;
    if (tag.textContent !== css) tag.textContent = css;
    const parent = root === document ? document.documentElement : root;
    if (parent && (tag.parentNode !== parent || (root === document && document.body && tag.nextElementSibling === document.body))) parent.append(tag);
  }

  function inline(el) {
    if (!el.style || !el.style.length) {
      if (el.dataset?.chill) delete el.dataset.chill;
      return;
    }
    const used = [];
    const set = (name, value) => { if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value); };
    for (const p of [...el.style]) {
      if (p.startsWith('--') && !p.startsWith('--chill-')) {
        const v = el.style.getPropertyValue(p).trim();
        for (const role of ['bg', 'fg', 'bd']) {
          const next = Color.convertTriplet(v, role) ?? Color.convertValue(v, role);
          if (next !== v) set(`--chill-${role}${p}`, next);
        }
      }
    }
    for (const p of INLINE) {
      let v = el.style.getPropertyValue(p);
      if (!v && p === 'background-color') {
        const short = el.style.getPropertyValue('background');
        if (/^var\([^()]*\)$/.test(short)) v = short;
      }
      if (!v || v === 'none' || v === 'initial') continue;
      used.push(p);
      set(`--chill-i-${p}`, Color.convertValue(v, ROLES[p]));
    }
    const value = used.join(' ');
    if ((el.dataset.chill || '') !== value) {
      if (value) el.dataset.chill = value; else delete el.dataset.chill;
    }
  }

  function scan(node) {
    if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
    if (node.nodeType === 1 && node.hasAttribute('style')) inline(node);
    for (const el of node.querySelectorAll('[style]')) inline(el);
    const custom = node.nodeType === 1 ? [node, ...node.querySelectorAll('*')] : node.querySelectorAll('*');
    for (const el of custom) {
      const shadow = el.shadowRoot;
      if (shadow && !roots.has(shadow)) watch(shadow);
    }
  }

  // Algunas páginas dibujan esquinas redondeadas con una figura del mismo color
  // del fondo, que el modo oscuro puede tomar por un ícono y dejar clara. Si al
  // oscurecer su color da justo el fondo de al lado, es parte de ese fondo.
  let shapesTimer = 0;
  function checkShapes() {
    if (shapesTimer) return;
    shapesTimer = setTimeout(() => {
      shapesTimer = 0;
      if (!active) return;
      for (const root of roots.keys()) {
        for (const el of root.querySelectorAll('svg :is(path, rect, circle, polygon, use), body :empty:not(svg *, script, style, link, img, input, br)')) {
          if (el.ownerSVGElement) blend(el, 'self', ['fill']);
          else blend(el, 'self', SURFACE);
        }
        for (const selector of drawn) {
          const [, host, kind] = selector.match(/^(.*?)::?(before|after)$/s) || [];
          if (!kind) continue;
          let found = [];
          try { found = root.querySelectorAll(host.trim() || '*'); } catch { continue; }
          for (const el of found) blend(el, kind, SURFACE);
        }
      }
    }, 400);
  }

  const LIGHT = /rgba?\([^()]+\)|(?:#|%23)[\da-f]{6}\b/gi;
  function blend(el, kind, props) {
    const style = getComputedStyle(el, kind === 'self' ? null : '::' + kind);
    if (kind !== 'self' && style.content === 'none') return;
    let around = null;
    for (const p of props) {
      const value = style.getPropertyValue(p);
      if (value === 'none') continue;
      if (p.startsWith('border-') && style.getPropertyValue(p.replace('color', 'width')) === '0px') continue;
      const next = value.replace(LIGHT, (token) => {
        const color = token.replace('%23', '#');
        const c = Color.parse(color);
        // El blanco puro se deja: casi siempre es un ícono sobre una foto o un botón.
        if (!c || c[3] < .9 || Math.min(c[0], c[1], c[2]) < 235 || Math.min(c[0], c[1], c[2]) === 255) return token;
        const dark = Color.convert(color, 'bg');
        around ??= surroundings(el);
        if (!around.has(dark)) return token;
        return token.startsWith('%23') ? encodeURIComponent(dark) : dark;
      });
      if (next === value) continue;
      const key = `${kind}-${p}`;
      el.style.setProperty(`--chill-s-${key}`, next);
      const keys = new Set((el.dataset.chillSurface || '').split(' ').filter(Boolean));
      el.dataset.chillSurface = [...keys.add(key)].join(' ');
    }
  }

  // Los fondos que rodean a un elemento: el que tiene detrás y los que quedan
  // justo por fuera de sus esquinas.
  function surroundings(el) {
    const found = new Set();
    const solid = (n) => {
      const color = getComputedStyle(n).backgroundColor;
      return (Color.parse(color)?.[3] ?? 0) > .9 ? color : null;
    };
    for (let n = el; (n = n.parentElement || n.getRootNode().host);) {
      const color = solid(n);
      if (!color) continue;
      // Sobre un botón o una franja de color, lo claro sí es un ícono.
      const [r, g, b] = Color.parse(color);
      if (Math.max(r, g, b) > 75 || Math.max(r, g, b) - Math.min(r, g, b) > 12) return found;
      found.add(color);
      break;
    }
    const box = (el.ownerSVGElement || el).getBoundingClientRect();
    for (const x of [box.left - 4, box.right + 4]) {
      for (const y of [box.top - 4, box.bottom + 4]) {
        const color = document.elementsFromPoint(x, y).map(solid).find(Boolean);
        if (color) found.add(color);
      }
    }
    return found;
  }

  function schedule() {
    if (timer || !active) return;
    timer = requestAnimationFrame(() => { timer = 0; if (active) roots.forEach((_, root) => build(root)); });
    checkShapes();
  }

  function watch(root) {
    const tag = document.createElement('style');
    tag.dataset.chillTag = '';
    const observer = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'attributes') {
          if (m.target.localName === 'link') schedule();
          else if (m.attributeName === 'style') inline(m.target);
          continue;
        }
        if (m.target.localName === 'style' && m.target !== tag) schedule();
        for (const n of m.addedNodes) {
          if (n === tag) continue;
          if (n.nodeType === 1) {
            if (n.matches('style, link') || n.querySelector('style, link')) schedule();
            if (document.readyState !== 'loading') { scan(n); checkShapes(); }
          }
          if (n === document.body) schedule();
        }
        for (const n of m.removedNodes) if (n === tag || n.localName === 'style' || n.localName === 'link') schedule();
      }
    });
    roots.set(root, { tag, observer });
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'media', 'disabled', 'href'] });
    root.addEventListener('load', onLoad, true);
    build(root);
    if (document.readyState !== 'loading') { scan(root); checkShapes(); }
  }
  const onLoad = (e) => { if (e.target.localName === 'link') schedule(); };

  function ready() {
    if (!active) return;
    scan(document);
    roots.forEach((_, root) => build(root));
    checkShapes();
  }
  document.addEventListener('DOMContentLoaded', ready);

  // El campo donde escribes se aclara un poco para que se note. Si el campo es
  // transparente no se toca, porque el fondo lo pone su contenedor.
  document.addEventListener('focusin', (e) => {
    const el = e.composedPath()[0];
    if (!active || !el.matches?.('input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=button], [type=submit], [type=reset], [type=image], [type=file]), textarea, select')) return;
    const [r, g, b, a = 1] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g).map(Number);
    if (a < .5 || Math.max(r, g, b) > 80) return;
    el.dataset.chillFocus = '';
    el.addEventListener('blur', () => { delete el.dataset.chillFocus; }, { once: true });
  });
  // Algunas páginas agregan reglas por código sin avisar: se revisa a ratos,
  // y si nada cambió no se rehace nada.
  setInterval(() => {
    if (!active || document.hidden) return;
    for (const root of roots.keys()) {
      if (root !== document && !root.host.isConnected) { stop(root); continue; }
      for (const sheet of [...root.styleSheets, ...(root.adoptedStyleSheets || [])]) {
        if (sheet.ownerNode?.dataset?.chillTag !== undefined) continue;
        try { if (parsed.get(sheet)?.count !== sheet.cssRules.length) { schedule(); return; } } catch { /* de otro dominio */ }
      }
    }
  }, 1500);

  function stop(root) {
    const { tag, observer } = roots.get(root);
    observer.disconnect();
    root.removeEventListener('load', onLoad, true);
    tag.remove();
    roots.delete(root);
  }

  return {
    set(on, css = '') {
      if (on === active) return;
      extra = css;
      active = on;
      if (on) watch(document);
      else { [...roots.keys()].forEach(stop); parsed = new WeakMap(); }
    },
    // Ejecuta fn viendo la página como es, sin el modo oscuro.
    without(fn) {
      const still = document.createElement('style');
      still.dataset.chillTag = '';
      still.textContent = '*, ::before, ::after { transition: none !important; }';
      document.documentElement.append(still);
      const sheets = [...roots.values()].map((r) => r.tag.sheet).filter(Boolean);
      sheets.forEach((s) => { s.disabled = true; });
      try { return fn(); } finally {
        sheets.forEach((s) => { s.disabled = false; });
        getComputedStyle(document.documentElement).color; // aplica antes de soltar las transiciones
        still.remove();
      }
    },
  };
})();
