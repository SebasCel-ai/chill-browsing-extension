// Convierte cada color a su versión oscura sin cambiarle el tono.
// Trabaja en OKLCH, donde la claridad (L) coincide con lo que ve el ojo.
// Papeles: 'bg' fondo, 'fg' texto e íconos, 'bd' bordes.
const Color = (() => {
  const cache = new Map();
  const ctx = document.createElement('canvas').getContext('2d');

  const toLinear = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  const toGamma = (v) => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);

  function rgbToLch(rgb) {
    const [r, g, b] = rgb.map((v) => toLinear(v / 255));
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
    const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
    const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
    const B = .0259040371 * l + .7827717662 * m - .808675766 * s;
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
  }
  function lchToRgb([L, C, h]) {
    // Si el color no cabe en pantalla, se le baja la intensidad hasta que quepa.
    for (; ; C = C < .005 ? 0 : C * .92) {
      const A = C * Math.cos(h), B = C * Math.sin(h);
      const l = (L + .3963377774 * A + .2158037573 * B) ** 3;
      const m = (L - .1055613458 * A - .0638541728 * B) ** 3;
      const s = (L - .0894841775 * A - 1.291485548 * B) ** 3;
      const out = [
        4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
        -.0041960863 * l - .7034186147 * m + 1.707614701 * s,
      ];
      if (C === 0 || out.every((v) => v > -.002 && v < 1.002)) {
        return out.map((v) => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255));
      }
    }
  }

  function shift([L, C, h], role) {
    if (role === 'fg') return L >= .75 ? [L, C, h] : [.93 - L * .24, Math.min(C, .13), h];
    if (role === 'bd') return L > .5 ? [.5 - (L - .5) * .22, Math.min(C, .12), h] : [Math.max(L, .4), C, h];
    if (L <= .5) return [L, C, h];
    // El amarillo oscurecido se ve verde sucio: mejor un gris cálido.
    const yellow = Math.max(0, 1 - Math.abs(h - 1.75) / .5) * Math.min(1, Math.max(0, L - .75) / .1);
    if (yellow > 0) C *= 1 - .85 * yellow;
    // Blanco y grises quedan casi negros; un color de marca solo se atenúa.
    const floor = .27 + Math.min(C / .15, 1) * .185;
    const dark = .5 - (.5 - floor) * Math.min((L - .5) / .45, 1);
    // El blanco puro queda un poco más claro que el gris de fondo, para que
    // tarjetas y campos se distingan de la página, igual que en la original.
    return [dark + Math.max(0, L - .95) * 1.1, Math.min(C, .15), h];
  }

  // Devuelve [r, g, b, alfa] o null si no es un color que sepamos leer.
  function parse(text) {
    let m = text.match(/^(rgba?|oklch|oklab)\(([^()]+)\)$/i);
    if (!m) {
      if (/^(currentcolor|transparent|inherit|initial|unset|revert|revert-layer|none|auto)$/i.test(text)) return null;
      if (!/^#|^hsla?\(/i.test(text) && !CSS.supports('color', text)) return null;
      ctx.fillStyle = '#010203';
      ctx.fillStyle = text;
      const hex = ctx.fillStyle.match(/^#(..)(..)(..)$/);
      if (hex) return hex.slice(1).map((v) => parseInt(v, 16)).concat(1);
      m = ctx.fillStyle.match(/^(rgba?)\(([^()]+)\)$/);
      if (!m) return null;
    }
    const raw = m[2].split(/[\s,/]+/).filter(Boolean);
    const num = (v, full) => (v?.endsWith('%') ? parseFloat(v) / 100 * full : parseFloat(v));
    const alpha = raw[3] === undefined ? 1 : num(raw[3], 1);
    if (/^rgb/i.test(m[1])) {
      const rgb = raw.slice(0, 3).map((v) => num(v, 255));
      return rgb.length === 3 && !rgb.some(isNaN) ? [...rgb, alpha] : null;
    }
    const [x, y, z] = [num(raw[0], 1), num(raw[1], .4) || 0, num(raw[2], .4) || 0];
    if (isNaN(x)) return null;
    const lch = m[1].toLowerCase() === 'oklch' ? [x, y, z * Math.PI / 180] : [x, Math.hypot(y, z), Math.atan2(z, y)];
    return [...lchToRgb(lch), alpha];
  }

  function convert(text, role) {
    const key = role + text;
    if (cache.has(key)) return cache.get(key);
    const c = parse(text);
    let out = text;
    if (c) {
      const lch = rgbToLch(c.slice(0, 3));
      const rgb = lchToRgb(shift(lch, role));
      // El texto oscuro semitransparente necesita más cuerpo al volverse claro.
      if (role === 'fg' && lch[0] < .5 && c[3] >= .3) c[3] = Math.min(1, +(c[3] * 1.25).toFixed(3));
      out = c[3] === 1 ? `rgb(${rgb.join(', ')})` : `rgba(${rgb.join(', ')}, ${c[3]})`;
    }
    cache.set(key, out);
    return out;
  }

  // Variables que guardan solo los números: "255 255 255" o "210 40% 98%".
  function convertTriplet(value, role) {
    const m = value.trim().match(/^([\d.]+)(?:deg)?(\s*,\s*|\s+)([\d.]+)(%?)\2([\d.]+)(%?)$/);
    if (!m) return null;
    const isHsl = m[4] && m[6];
    if (!isHsl && !/^\d+$/.test(m[1] + m[3] + m[5])) return null;
    const color = convert(isHsl ? `hsl(${m[1]}, ${m[3]}%, ${m[5]}%)` : `rgb(${m[1]}, ${m[3]}, ${m[5]})`, role);
    const rgb = color.match(/\d+/g)?.map(Number);
    if (!rgb) return null;
    if (!isHsl) return rgb.join(m[2]);
    const [r, g, b] = rgb.map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [Math.round(h * 60), (s * 100).toFixed(1) + '%', (l * 100).toFixed(1) + '%'].join(m[2]);
  }

  const TOKEN = /url\((?:"[^"]*"|'[^']*'|[^)]*)\)|"[^"]*"|'[^']*'|var\(|#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\([^()]*\)|--[\w-]+|[\w-]+\(|[a-z][\w-]*/gi;

  // Cambia todos los colores que haya dentro de un valor CSS.
  function convertValue(value, role, base) {
    let out = '', last = 0, m;
    const re = new RegExp(TOKEN);
    while ((m = re.exec(value))) {
      out += value.slice(last, m.index);
      const t = m[0];
      last = re.lastIndex;
      if (/^url\(/i.test(t)) out += absolute(t, base);
      else if (/^["']|^--/.test(t)) out += t;
      else if (/^var\($/i.test(t)) {
        let depth = 1, i = last;
        for (; i < value.length && depth; i++) depth += value[i] === '(' ? 1 : value[i] === ')' ? -1 : 0;
        const inner = value.slice(last, i - 1);
        const comma = inner.indexOf(',');
        const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
        const fallback = comma < 0 ? '' : ',' + convertValue(inner.slice(comma + 1), role, base);
        out += `var(--chill-${role}${name}, var(${name}${fallback}))`;
        last = re.lastIndex = i;
      } else if (/\($/.test(t)) out += t;
      else out += convert(t, role);
    }
    return out + value.slice(last);
  }
  function absolute(url, base) {
    const path = url.slice(4, -1).trim().replace(/^["']|["']$/g, '');
    if (!base || /^(data:|blob:|#)/i.test(path)) return url;
    try { return `url("${new URL(path, base).href}")`; } catch { return url; }
  }

  return { convert, convertValue, convertTriplet, parse };
})();
