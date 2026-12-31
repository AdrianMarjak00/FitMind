// Zostaví skripty úvodnej stránky z landing-src/ do landing/assets/site/.
// Spusti po zmene trénera (src/app/ai), postavy (src/app/figure), hrnca (src/app/pot) alebo landing-src:
//   npm run build:landing
// Výstup sa commituje, lebo landing/ sa do webu len kopíruje. tests/landing.test.ts stráži, že sedí.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

export const bundle = (write = true) => build({
  absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
  entryPoints: ['main', 'coach', 'figure', 'scene', 'hrniec', 'pot'].map(f => `landing-src/${f}.ts`),
  outdir: 'landing/assets/site',
  bundle: true, minify: true, format: 'esm', target: 'es2022', charset: 'utf8', legalComments: 'none',
  logLevel: 'error', write,
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await bundle();
  console.log('landing/assets/site hotové');
}
