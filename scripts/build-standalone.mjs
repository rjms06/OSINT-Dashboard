import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const assetsDir = path.join(distDir, 'assets');

export async function generateStandaloneHtml() {
  const indexHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error('dist/index.html ontbreekt; voer eerst vite build uit.');
  }

  let html = fs.readFileSync(indexHtmlPath, 'utf8');
  const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];

  const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));
  const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));

  let combinedCss = '';
  for (const f of cssFiles) {
    combinedCss += fs.readFileSync(path.join(assetsDir, f), 'utf8') + '\n';
  }
  const safeCss = combinedCss.replace(/<\/style/gi, '<\\/style');

  let combinedJs = '';
  for (const f of jsFiles) {
    combinedJs += fs.readFileSync(path.join(assetsDir, f), 'utf8') + '\n';
  }

  const transformed = await esbuild.transform(combinedJs, {
    format: 'iife',
    target: 'es2020',
    minify: true,
  });
  const safeJs = transformed.code.replace(/<\/script/gi, '<\\/script');

  // Verwijder externe /assets/*.css en /assets/*.js verwijzingen
  html = html.replace(/<link[^>]+href=["']\/assets\/[^"']+\.css["'][^>]*>/gi, '');
  html = html.replace(/<script[^>]+src=["']\/assets\/[^"']+\.js["'][^>]*><\/script>/gi, '');

  // Voeg CSS inline toe in <head> en JS inline onderin <body> (gebruik replacer-functie zodat $& in JS niet als </body> wordt ingevuld)
  html = html.replace('</head>', () => `<style>${safeCss}</style>\n  </head>`);
  html = html.replace('</body>', () => `<script>${safeJs}</script>\n  </body>`);

  const outPath = path.join(distDir, 'standalone.html');
  fs.writeFileSync(outPath, html, 'utf8');
  return outPath;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  generateStandaloneHtml()
    .then((outPath) => {
      const sizeKb = Math.round(fs.statSync(outPath).size / 1024);
      console.log(`Zelfstandige GitHub HTML gegenereerd: ${outPath} (${sizeKb} KB)`);
    })
    .catch((err) => {
      console.error('Fout bij genereren standalone HTML:', err);
      process.exit(1);
    });
}
