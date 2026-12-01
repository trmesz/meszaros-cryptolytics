/* Standard technical indicators. Every function returns an array aligned to the input,
   with null where there is not yet enough history (no guessing at the start). */

export function sma(a, n) {
  const out = new Array(a.length).fill(null);
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    s += a[i];
    if (i >= n) s -= a[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

/** EMA seeded with the SMA of the first n values (the common convention). */
export function ema(a, n) {
  const out = new Array(a.length).fill(null);
  const start = a.findIndex((v) => v != null);
  if (start < 0 || a.length - start < n) return out;
  const k = 2 / (n + 1);
  let e = 0;
  for (let i = start; i < start + n; i++) e += a[i];
  e /= n;
  out[start + n - 1] = e;
  for (let i = start + n; i < a.length; i++) {
    e = a[i] * k + e * (1 - k);
    out[i] = e;
  }
  return out;
}

/** RSI with Wilder smoothing. */
export function rsi(c, n = 14) {
  const out = new Array(c.length).fill(null);
  if (c.length <= n) return out;
  let g = 0,
    l = 0;
  for (let i = 1; i <= n; i++) {
    const d = c[i] - c[i - 1];
    if (d > 0) g += d;
    else l -= d;
  }
  g /= n;
  l /= n;
  out[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}

export function macd(c, fast = 12, slow = 26, sig = 9) {
  const ef = ema(c, fast),
    es = ema(c, slow);
  const line = c.map((_, i) => (ef[i] != null && es[i] != null ? ef[i] - es[i] : null));
  const signal = ema(line, sig);
  const hist = line.map((v, i) => (v != null && signal[i] != null ? v - signal[i] : null));
  return { line, signal, hist };
}

export function bollinger(c, n = 20, mult = 2) {
  const mid = sma(c, n);
  const upper = [],
    lower = [],
    pctB = [],
    width = [];
  for (let i = 0; i < c.length; i++) {
    if (mid[i] == null) {
      upper.push(null);
      lower.push(null);
      pctB.push(null);
      width.push(null);
      continue;
    }
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += (c[j] - mid[i]) ** 2;
    const sd = Math.sqrt(s / n);
    const u = mid[i] + mult * sd,
      l = mid[i] - mult * sd;
    upper.push(u);
    lower.push(l);
    pctB.push(u === l ? 0.5 : (c[i] - l) / (u - l));
    width.push(mid[i] ? (u - l) / mid[i] : null);
  }
  return { mid, upper, lower, pctB, width };
}

/** Average True Range, Wilder smoothing. k = [{h,l,c}] */
export function atr(k, n = 14) {
  const out = new Array(k.length).fill(null);
  if (k.length <= n) return out;
  const tr = k.map((x, i) => (i ? Math.max(x.h - x.l, Math.abs(x.h - k[i - 1].c), Math.abs(x.l - k[i - 1].c)) : x.h - x.l));
  let a = 0;
  for (let i = 1; i <= n; i++) a += tr[i];
  a /= n;
  out[n] = a;
  for (let i = n + 1; i < k.length; i++) {
    a = (a * (n - 1) + tr[i]) / n;
    out[i] = a;
  }
  return out;
}

export const last = (a) => {
  for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i];
  return null;
};
