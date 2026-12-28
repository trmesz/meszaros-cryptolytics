import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');

const SEQUENCE = new Set([0, 1]);
for (let [a, b] = [1, 2]; b < 1e5; [a, b] = [b, a + b]) SEQUENCE.add(b);

const isFibonacci = (text) => {
  const digits = text.replace('.', '').replace(/^0+(?=\d)/, '');
  return SEQUENCE.has(Number(digits)) || /^[012358]+$/.test(digits);
};
const NUMBER = /(?<![\w#.-])-?\d*\.?\d+/g;
const strangers = (source) => (source.match(NUMBER) || []).map((n) => n.replace('-', '')).filter((n) => !isFibonacci(n));

const OUTSIDE_THE_RULE = new Set(['coins.js', 'engine-new.js']);
const scripts = readdirSync(join(root, 'assets/js'), { recursive: true })
  .filter((file) => file.endsWith('.js') && !OUTSIDE_THE_RULE.has(file))
  .map((file) => join('assets/js', file));

const withoutExpressions = (text) => text.replace(/\$\{[^}]*\}/g, '');
const DRAWN = /\b(?:style|font-size|font-weight|stroke-width|stroke-dasharray|r|rx|ry|opacity|fill-opacity)="([^"]*)"/g;
const COLOUR = /rgba?\([^)$]*\)/g;

test('the check itself accepts the sequence and its digits, and nothing else', () => {
  assert.deepEqual(strangers('0 1 2 3 5 8 13 21 34 55 89 144 233 377 610 987 1597 100 0.34 0.55 0.89'), []);
  assert.deepEqual(strangers('4 6px 7 0.4 16 24px 200 400 -9'), ['4', '6', '7', '0.4', '16', '24', '400', '9']);
});

test('every number of the stylesheet comes from the Fibonacci sequence', () => {
  const css = read('assets/css/app.css').replace(/@font-face\s*\{[^}]*\}/g, '');
  assert.deepEqual(strangers(css), []);
});

test('sizes and colours written in the scripts and the page follow the same rule', () => {
  for (const file of [...scripts, 'index.html']) {
    const source = read(file);
    const drawn = [...source.matchAll(DRAWN)].map(([, value]) => withoutExpressions(value));
    const colours = source.match(COLOUR) || [];
    assert.deepEqual(strangers([...drawn, ...colours].join(' ; ')), [], file);
  }
});

test('no hexadecimal colour is left in the scripts', () => {
  for (const file of scripts) assert.deepEqual(read(file).match(/#[0-9a-f]{6}\b/gi) || [], [], file);
});
