// npm run build: compiles the Tailwind classes and bundles everything into one file.
import { build } from 'esbuild'; import postcss from 'postcss'; import tailwind from 'tailwindcss'; import fs from 'node:fs';
const css = await postcss([tailwind({ content: ['src/walkthrough.js'], corePlugins: { container: false } })]).process(fs.readFileSync('src/styles.css', 'utf8'), { from: 'src/styles.css' });
// Host pages may change the size of 1rem, so the widget uses pixels only.
const text = css.css.replace(/(\d*\.?\d+)rem/g, (_, n) => +(n * 16).toFixed(3) + 'px');
const plugin = { name: 'css', setup(b) { b.onResolve({ filter: /^tailwind:css$/ }, () => ({ path: 'css', namespace: 'css' })); b.onLoad({ filter: /.*/, namespace: 'css' }, async () => ({ contents: (await build({ stdin: { contents: text, loader: 'css' }, minify: true, write: false })).outputFiles[0].text, loader: 'text' })); } };
const r = await build({ entryPoints: ['src/walkthrough.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', outfile: 'walkthrough.js', plugins: [plugin], legalComments: 'eof', metafile: true });
console.log('walkthrough.js', (fs.statSync('walkthrough.js').size / 1024 | 0) + ' KB');
