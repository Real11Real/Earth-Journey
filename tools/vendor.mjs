// Copies the exact runtime files the site needs from node_modules into /vendor,
// so the site runs from any static host with no CDN or bundler.
import { mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  ['node_modules/three/build/three.module.min.js', 'vendor/three/three.module.js'],
  ['node_modules/three/LICENSE', 'vendor/three/LICENSE'],
  ...['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'ShaderPass', 'OutputPass', 'Pass', 'MaskPass']
    .map((n) => [`node_modules/three/examples/jsm/postprocessing/${n}.js`, `vendor/three/addons/postprocessing/${n}.js`]),
  ...['CopyShader', 'LuminosityHighPassShader', 'OutputShader']
    .map((n) => [`node_modules/three/examples/jsm/shaders/${n}.js`, `vendor/three/addons/shaders/${n}.js`]),
  ['node_modules/gsap/dist/gsap.min.js', 'vendor/gsap/gsap.min.js'],
  ['node_modules/gsap/README.md', 'vendor/gsap/README.md'],
];

for (const [from, to] of files) {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  copyFileSync(join(root, from), join(root, to));
  console.log('vendored', to);
}
