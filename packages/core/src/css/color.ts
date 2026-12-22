// Turns modern colour syntax into hex, which every email client reads.
import { findCall, round, splitTopLevel } from './syntax.ts';

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const toGamma = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const toLinear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);

function oklabToRgba(L: number, A: number, B: number, a: number): Rgba {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const channel = (x: number) => clamp(toGamma(x)) * 255;
  return {
    r: channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a,
  };
}

function rgbaToOklab({ r, g, b }: Rgba): [number, number, number] {
  const [R, G, B] = [r, g, b].map((c) => toLinear(c / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** `50%` is 0.5, or `scale` times that. `none` is 0. */
function number(text: string, scale = 1): number {
  if (text === 'none') return 0;
  return text.endsWith('%') ? (parseFloat(text) / 100) * scale : parseFloat(text);
}

export function parseColor(input: string): Rgba | undefined {
  const text = input.trim().toLowerCase();
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (text === 'black') return { r: 0, g: 0, b: 0, a: 1 };
  if (text === 'white') return { r: 255, g: 255, b: 255, a: 1 };

  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    const [r, g, b, a = 255] = full.match(/../g)!.map((p) => parseInt(p, 16)) as number[];
    return { r: r!, g: g!, b: b!, a: a / 255 };
  }

  const call = /^(rgba?|oklab|oklch|color-mix)\((.*)\)$/s.exec(text);
  if (!call) return undefined;
  const [, name, body] = call as unknown as [string, string, string];
  if (name === 'color-mix') return mix(body);

  const parts = body.replace('/', ' / ').split(/[\s,]+/).filter(Boolean);
  const slash = parts.indexOf('/');
  const channels = slash === -1 ? parts.slice(0, 3) : parts.slice(0, slash);
  const alphaText = slash === -1 ? parts[3] : parts[slash + 1];
  const alpha = alphaText === undefined ? 1 : number(alphaText);
  if (channels.length !== 3) return undefined;
  const [x, y, z] = channels as [string, string, string];

  let color: Rgba;
  if (name.startsWith('rgb')) {
    color = { r: number(x, 255), g: number(y, 255), b: number(z, 255), a: alpha };
  } else if (name === 'oklab') {
    color = oklabToRgba(number(x), number(y, 0.4), number(z, 0.4), alpha);
  } else {
    const hue = (number(z) * Math.PI) / 180;
    color = oklabToRgba(number(x), number(y, 0.4) * Math.cos(hue), number(y, 0.4) * Math.sin(hue), alpha);
  }
  return Object.values(color).every(Number.isFinite) ? color : undefined;
}

function mix(body: string): Rgba | undefined {
  const [method, ...stops] = splitTopLevel(body, ',');
  if (!method?.startsWith('in ') || stops.length !== 2) return undefined;
  const parsed = stops.map((stop) => {
    const words = splitTopLevel(stop, ' ');
    const percent = words.find((w) => w.endsWith('%'));
    return {
      color: parseColor(words.filter((w) => w !== percent).join(' ')),
      percent: percent === undefined ? undefined : parseFloat(percent) / 100,
    };
  });
  const [first, second] = parsed;
  if (!first?.color || !second?.color) return undefined;
  const p1 = first.percent ?? (second.percent === undefined ? 0.5 : 1 - second.percent);
  const p2 = second.percent ?? 1 - p1;
  const total = p1 + p2;
  if (total <= 0) return undefined;
  const w1 = p1 / total;
  const w2 = p2 / total;
  const a = (first.color.a * w1 + second.color.a * w2) * Math.min(total, 1);
  // Premultiplied, so that mixing with `transparent` only changes the alpha.
  const share = (w: number, c: Rgba) => {
    const sum = first.color!.a * w1 + second.color!.a * w2;
    return sum === 0 ? 0 : (c.a * w) / sum;
  };
  const s1 = share(w1, first.color);
  const s2 = share(w2, second.color);
  if (method.startsWith('in okl')) {
    const x = rgbaToOklab(first.color);
    const y = rgbaToOklab(second.color);
    return oklabToRgba(x[0] * s1 + y[0] * s2, x[1] * s1 + y[1] * s2, x[2] * s1 + y[2] * s2, a);
  }
  return {
    r: first.color.r * s1 + second.color.r * s2,
    g: first.color.g * s1 + second.color.g * s2,
    b: first.color.b * s1 + second.color.b * s2,
    a,
  };
}

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

function write(c: Rgba, blend: boolean): { text: string; blended: boolean } {
  if (c.a >= 0.999) return { text: toHex(c.r, c.g, c.b), blended: false };
  if (c.a <= 0.001) return { text: 'transparent', blended: false };
  if (!blend) {
    const [r, g, b] = [c.r, c.g, c.b].map(Math.round);
    return { text: `rgba(${r}, ${g}, ${b}, ${round(c.a, 3)})`, blended: false };
  }
  const over = (channel: number) => channel * c.a + 255 * (1 - c.a);
  return { text: toHex(over(c.r), over(c.g), over(c.b)), blended: true };
}

/**
 * Rewrites every colour in a CSS value. With `blend`, see-through colours are mixed
 * against white, because several email clients cannot show opacity.
 */
export function convertColors(value: string, blend: boolean): { value: string; blended: boolean } {
  let blended = false;
  const replace = (text: string) => {
    const color = parseColor(text);
    if (!color) return text;
    const result = write(color, blend);
    blended ||= result.blended;
    return result.text;
  };
  let out = value;
  // Outermost first: color-mix() reads the colours inside it itself.
  for (const name of ['color-mix', 'oklch', 'oklab', 'rgba?']) {
    let from = 0;
    for (;;) {
      const call = findCall(out, name, from);
      if (!call) break;
      const replacement = replace(out.slice(call.start, call.end));
      out = out.slice(0, call.start) + replacement + out.slice(call.end);
      from = call.start + Math.max(replacement.length, 1);
    }
  }
  out = out.replace(/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi, replace);
  return { value: out, blended };
}
