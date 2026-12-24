// src/ → index.html（1枚にまとめる）
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const r = await build({ entryPoints: [dir + 'src/main.js'], bundle: true, minify: !process.argv.includes('--dev'), format: 'iife', target: 'es2022', write: false, legalComments: 'none', charset: 'utf8' });
const css = (await build({ entryPoints: [dir + 'src/style.css'], minify: true, write: false, charset: 'utf8' })).outputFiles[0].text;
const js = r.outputFiles[0].text.replace(/<\/script/gi, () => '<\\/script').replace(/<!--/g, () => '<\\!--');
const notice = '<!-- three.js (MIT License, Copyright © 2010-2026 three.js authors) を同梱しています -->\n';
// 置き換えは関数で（$ が特別扱いされるのを防ぐ）
const html = readFileSync(dir + 'src/index.src.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js).replace('<head>', () => '<head>\n' + notice.trim());
writeFileSync(dir + 'index.html', html);
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB');
