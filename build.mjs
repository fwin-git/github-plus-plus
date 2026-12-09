// Build: bundles ESM sources into MV3-ready flat files in dist/.
//   node build.mjs           one-shot build
//   node build.mjs --watch   rebuild on change
//   node build.mjs --zip     build + store zips in artifacts/
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const watch = process.argv.includes('--watch');
const zip = process.argv.includes('--zip');
const root = fileURLToPath(new URL('.', import.meta.url));
const firefoxVersionIndex = process.argv.indexOf('--firefox-version');
const firefoxVersion = firefoxVersionIndex < 0 ? null : process.argv[firefoxVersionIndex + 1];
if (firefoxVersionIndex >= 0 && !/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2,3}$/.test(firefoxVersion ?? '')) {
  throw new Error('--firefox-version expects a numeric version, e.g. 0.3.0.1');
}
const dist = join(root, 'dist');
const firefoxDist = join(root, 'dist-firefox');

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));

rmSync(dist, { recursive: true, force: true });
rmSync(firefoxDist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const buildOptions = {
  absWorkingDir: root,
  metafile: true,
  entryPoints: [
    { in: 'src/content/index.js', out: 'content' },
    { in: 'src/options/options.js', out: 'options' },
    { in: 'src/popup/popup.js', out: 'popup' },
    { in: 'src/background/index.js', out: 'background' },
  ],
  bundle: true,
  format: 'iife',
  target: ['chrome121', 'firefox121'],
  outdir: 'dist',
  logLevel: 'info',
  legalComments: 'none',
  minify: false,
  sourcemap: false,
  plugins: [{ name: 'browser-packages', setup(build) { build.onEnd(result => { if (!result.errors.length) copyStatic(result.metafile); }); } }],
};

function copyStatic(metafile) {
  cpSync(join(root, 'manifest.json'), join(dist, 'manifest.json'));
  cpSync(join(root, 'src/content/viewer.css'), join(dist, 'content.css'));
  for (const page of ['options', 'popup']) {
    cpSync(join(root, `src/${page}/${page}.html`), join(dist, `${page}.html`));
    cpSync(join(root, `src/${page}/${page}.css`), join(dist, `${page}.css`));
  }
  mkdirSync(join(dist, 'icons'), { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    const icon = join(root, `icons/icon${size}.png`);
    if (!existsSync(icon)) {
      console.error(`missing ${icon} — run: npm run icons`);
      process.exit(1);
    }
    cpSync(icon, join(dist, `icons/icon${size}.png`));
  }
  cpSync(dist, firefoxDist, { recursive: true });
  const firefoxManifest = {
    ...manifest,
    version: firefoxVersion ?? manifest.version,
    background: { scripts: ['background.js'] },
    browser_specific_settings: {
      ...manifest.browser_specific_settings,
      gecko: {
        ...manifest.browser_specific_settings.gecko,
        strict_min_version: '140.0',
        data_collection_permissions: {
          required: ['browsingActivity', 'websiteContent', 'authenticationInfo'],
        },
      },
      gecko_android: { strict_min_version: '142.0' },
    },
  };
  writeFileSync(join(firefoxDist, 'THIRD_PARTY_NOTICES.txt'), thirdPartyNotices(metafile));
  writeFileSync(join(firefoxDist, 'manifest.json'), JSON.stringify(firefoxManifest, null, 2) + '\n');
}

function thirdPartyNotices(metafile) {
  const packages = new Set();
  for (const input of Object.keys(metafile.inputs)) {
    if (!input.startsWith('node_modules/')) continue;
    // The last node_modules identifies nested dependencies when present.
    const nested = input.lastIndexOf('node_modules/');
    const packageName = input.slice(nested).match(/^node_modules\/(?:@[^/]+\/)?[^/]+/)[0];
    packages.add(input.slice(0, nested) + packageName);
  }
  return [...packages].sort().map(path => {
    const dir = join(root, path);
    const { name, version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const files = readdirSync(dir).filter(file => /^(?:licen[cs]e|copying|notice)(?:[.-].*)?$/i.test(file)).sort();
    if (!files.length) throw new Error('Bundled dependency has no license file: ' + name);
    return `=== ${name} ${version} ===\n\n` + files.map(file => readFileSync(join(dir, file), 'utf8').trimEnd()).join('\n\n');
  }).join('\n\n') + '\n';
}

if (watch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('watching… (static files copied after each bundle; rerun on manifest/css/html changes)');
} else {
  await esbuild.build(buildOptions);
  console.log('built dist/ and dist-firefox/');
  if (zip) {
    const artifacts = join(root, 'artifacts');
    mkdirSync(artifacts, { recursive: true });
    for (const browser of ['chrome', 'firefox']) {
      const out = join(artifacts, `github-plus-plus-${browser}-v${manifest.version}.zip`);
      rmSync(out, { force: true });
      execFileSync('zip', ['-r', '-q', out, '.'], { cwd: browser === 'firefox' ? firefoxDist : dist });
      console.log(`wrote ${out}`);
    }
  }
}
