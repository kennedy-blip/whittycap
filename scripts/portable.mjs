// Package the built dashboard for groups whose Arena gateway is inaccessible. This edition
// reads real browser hints but deliberately cannot perform HTTP probes, even in an HTML viewer.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('../dist/', import.meta.url);
const html = await readFile(new URL('index.html', root), 'utf8');
const scriptTag = html.match(/<script\b[^>]*src="\/(assets\/[\w.-]+\.js)"[^>]*><\/script>/);
const styleTag = html.match(/<link\b[^>]*href="\/(assets\/[\w.-]+\.css)"[^>]*>/);
if (!scriptTag || !styleTag) throw new Error('Build the static console before packaging it.');
const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
const uri = async (path, type) =>
  `data:${type};base64,${(await readFile(new URL(path, root))).toString('base64')}`;
const mark = await uri('mark.svg', 'image/svg+xml');
const script = (await readFile(new URL(scriptTag[1], root), 'utf8'))
  .replaceAll('/mark.svg', mark)
  .replaceAll('/sample.json', await uri('sample.json', 'application/json'))
  .replace(/<\/script/gi, '<\\/script');
let css = await readFile(new URL(styleTag[1], root), 'utf8');
for (const [, path] of [...css.matchAll(/url\(\/(terrain\.svg|assets\/[\w.-]+\.woff2)\)/g)]) {
  css = css.replaceAll(
    `url(/${path})`,
    `url(${await uri(path, extname(path) === '.woff2' ? 'font/woff2' : 'image/svg+xml')})`,
  );
}
if (/url\((?!data:)/.test(css)) throw new Error('A stylesheet resource was not embedded.');
const policy = `default-src 'none'; script-src ${hash(script)}; style-src ${hash(css)}; img-src data:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'`;
const notice = (
  (await readFile(new URL('../LICENSE', import.meta.url), 'utf8')) +
  '\n' +
  (await readFile(new URL('notices.txt', root), 'utf8'))
)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;');
const portable = html
  .replace(
    '<meta charset="UTF-8" />',
    () =>
      `<meta charset="UTF-8" /><meta name="whittycap-mode" content="portable" /><meta http-equiv="Content-Security-Policy" content="${policy}" />`,
  )
  .replace('href="/mark.svg"', () => `href="${mark}"`)
  .replace(scriptTag[0], () => `<script type="module">${script}</script>`)
  .replace(styleTag[0], () => `<style>${css}</style>`)
  .replace('</body>', () => `<template id="licenses"><pre>${notice}</pre></template></body>`);
const output = new URL('../build/', import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL('Whittycap-preview.html', output), portable);
console.log(
  'Built build/Whittycap-preview.html (device observations and inventory, no HTTP probes).',
);
