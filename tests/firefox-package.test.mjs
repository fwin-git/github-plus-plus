import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from "node:os";
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

test('Firefox packaging produces reviewable, version-matched archives without changing Chromium', () => {
  execFileSync(process.execPath, ['scripts/package-firefox.mjs'], { cwd: root });
  const readManifest = dir => JSON.parse(readFileSync(join(root, dir, 'manifest.json')));
  const firefox = readManifest('dist-firefox');
  const chrome = readManifest('dist');
  assert.equal(firefox.browser_specific_settings.gecko.id, 'github-plus-plus@extensions.invalid');
  assert.equal(firefox.browser_specific_settings.gecko.strict_min_version, '140.0');
  assert.deepEqual(firefox.browser_specific_settings.gecko.data_collection_permissions.required, ['browsingActivity', 'websiteContent', 'authenticationInfo']);
  assert.deepEqual(firefox.optional_host_permissions, ['https://*.atlassian.net/*']);
  assert.deepEqual(firefox.background, { scripts: ['background.js'] });
  assert.equal(chrome.browser_specific_settings.gecko.data_collection_permissions, undefined);
  assert.deepEqual(chrome.background, { service_worker: 'background.js' });

  const base = `github-plus-plus-firefox-v${firefox.version}`;
  const list = suffix => execFileSync('unzip', ['-Z1', join(root, 'artifacts', base + suffix)], { encoding: 'utf8' }).trim().split('\n');
  assert.ok(list('.zip').includes('manifest.json'));
  assert.ok(list('.zip').includes('THIRD_PARTY_NOTICES.txt'));
  const sources = list('-source.zip');
  for (const file of ['manifest.json', 'build.mjs', 'package-lock.json', 'src/background/index.js', 'BUILD_INSTRUCTIONS.txt']) {
    assert.ok(sources.includes(file), file);
  }
  assert.ok(sources.every(file => !/(^|\/)(?:\.env[^/]*|node_modules|\.git)(?:\/|$)/.test(file)));
  assert.ok(readdirSync(join(root, 'artifacts')).includes(base + '.zip'));
});

test('signing without credentials fails before invoking web-ext', () => {
  const env = { ...process.env };
  delete env.WEB_EXT_API_KEY;
  delete env.WEB_EXT_API_SECRET;
  const result = spawnSync(process.execPath, ['scripts/package-firefox.mjs', '--sign'], { cwd: root, env, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /WEB_EXT_API_KEY and WEB_EXT_API_SECRET/);
});

test('a local Firefox version does not change the release ID or Chromium version', () => {
  execFileSync(process.execPath, ['scripts/package-firefox.mjs', '--version', '99.0.0.1'], { cwd: root });
  const firefox = JSON.parse(readFileSync(join(root, 'dist-firefox', 'manifest.json')));
  const chrome = JSON.parse(readFileSync(join(root, 'dist', 'manifest.json')));
  assert.equal(firefox.version, '99.0.0.1');
  assert.equal(firefox.browser_specific_settings.gecko.id, 'github-plus-plus@extensions.invalid');
  assert.notEqual(chrome.version, firefox.version);
});

test('signing explicitly requests unlisted Mozilla signing with matching sources', () => {
  const temp = mkdtempSync(join(tmpdir(), 'github-plus-plus-mock-sign-'));
  const version = '99.0.0.2';
  const base = `github-plus-plus-firefox-v${version}`;
  const xpi = join(root, 'artifacts', base + '.xpi');
  rmSync(xpi, { force: true });
  try {
    const fakeNpm = join(temp, 'npm.mjs');
    writeFileSync(fakeNpm, `
      import assert from 'node:assert/strict';
      import { writeFileSync, existsSync } from 'node:fs';
      import { join } from 'node:path';
import { tmpdir } from "node:os";
      const args = process.argv.slice(2);
      if (args[0] === '--version') { console.log('11.0.0'); process.exit(0); }
      const option = name => args[args.indexOf(name) + 1];
      assert.ok(args.includes('sign'));
      assert.equal(option('--channel'), 'unlisted');
      assert.equal(option('--amo-base-url'), 'https://addons.mozilla.org/api/v5/');
      assert.ok(existsSync(option('--upload-source-code')));
      assert.equal(process.env.WEB_EXT_API_KEY, 'synthetic-key');
      assert.equal(process.env.WEB_EXT_API_SECRET, 'synthetic-secret');
      writeFileSync(join(option('--artifacts-dir'), 'signed-by-mock.xpi'), 'stub');
    `);
    execFileSync(process.execPath, ['scripts/package-firefox.mjs', '--sign', '--version', version], {
      cwd: root,
      env: { ...process.env, npm_execpath: fakeNpm, WEB_EXT_API_KEY: 'synthetic-key', WEB_EXT_API_SECRET: 'synthetic-secret' },
    });
    assert.equal(readFileSync(xpi, 'utf8'), 'stub');
  } finally {
    rmSync(temp, { recursive: true, force: true });
    rmSync(xpi, { force: true });
  }
});
