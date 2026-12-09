#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const npmVersion = () => execFileSync(process.execPath, [process.env.npm_execpath, '--version'], { encoding: 'utf8' }).trim();

const { WEB_EXT_API_KEY, WEB_EXT_API_SECRET, ...buildEnv } = process.env;

function run(command, args, cwd = root, env = buildEnv) {
  execFileSync(command, args, { cwd, env, stdio: 'inherit' });
}

function archive(output, cwd) {
  rmSync(output, { force: true });
  run('zip', ['-q', '-X', '-r', output, '.'], cwd);
}

function main() {
  const { values: { sign, version } } = parseArgs({
    options: { sign: { type: 'boolean' }, version: { type: 'string' } },
  });
  const npm = process.env.npm_execpath;
  if (sign && !(WEB_EXT_API_KEY && WEB_EXT_API_SECRET)) {
    throw new Error('Set WEB_EXT_API_KEY and WEB_EXT_API_SECRET locally, or use npm run package:firefox for manual signing.');
  }
  if (sign && !npm) throw new Error('Run signing with npm run sign:firefox.');
  if (version && !/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2,3}$/.test(version)) {
    throw new Error('Use a numeric Firefox version, for example 0.3.0.1.');
  }

  const output = join(root, 'artifacts');
  const packaged = join(root, 'dist-firefox');
  const buildArgs = version ? ['--firefox-version', version] : [];
  const source = mkdtempSync(join(tmpdir(), 'github-plus-plus-review-'));
  let signed;
  try {
    // Limit review uploads to the build inputs tracked by Git. Copy the
    // working versions so this also reproduces changes not yet committed.
    const buildFiles = ['build.mjs', 'manifest.json', 'package.json', 'package-lock.json', 'src', 'icons'];
    const gitFiles = args => execFileSync('git', ['ls-files', '-z', ...args, '--', ...buildFiles], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
    const untracked = gitFiles(['--others', '--exclude-standard']);
    if (untracked.length) throw new Error('Add new build inputs to Git before packaging, so the review archive reproduces the build.');
    const paths = new Set(gitFiles(['--cached']));
    for (const path of paths) {
      const file = join(root, path);
      if (!existsSync(file)) continue;
      if (!lstatSync(file).isFile()) throw new Error('Build inputs must be regular files: ' + path);
      const target = join(source, path);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(file, target);
    }
    const manifest = JSON.parse(readFileSync(join(source, 'manifest.json'), 'utf8'));
    const stem = `github-plus-plus-firefox-v${version ?? manifest.version}`;
    const zip = join(output, stem + '.zip');
    const review = join(output, stem + '-source.zip');
    const xpi = join(output, stem + '.xpi');
    if (sign && existsSync(xpi)) {
      throw new Error('This signed XPI already exists. Reuse it or choose a new Firefox version.');
    }
    // Reviewers rebuild from the archived source and exact lockfile.
    const npmInfo = npm ? `npm ${npmVersion()}` : 'npm (version not recorded)';
    writeFileSync(join(source, 'BUILD_INSTRUCTIONS.txt'), `Github++ Firefox review sources

Requires Node.js 22.12 or newer and npm.
Packaged using Node.js ${process.version}; ${npmInfo}.

1. Extract this archive into a fresh directory.
2. Run npm ci (fetches the locked npm dependencies).
3. Run npm run build${version ? ' -- --firefox-version ' + version : ''}.
4. The submitted extension files are in dist-firefox/.

For feature checks and a description of data flows, see AMO_REVIEW.md.
`);
    copyFileSync(join(root, 'docs', 'firefox-review.md'), join(source, 'AMO_REVIEW.md'));
    mkdirSync(output, { recursive: true });
    run(process.execPath, [join(root, 'build.mjs'), ...buildArgs]);
    for (const path of paths) {
      const current = join(root, path);
      const archived = join(source, path);
      if (existsSync(current) !== existsSync(archived) ||
          (existsSync(current) && !readFileSync(current).equals(readFileSync(archived)))) {
        throw new Error('Build inputs changed during packaging; rerun the command.');
      }
    }
    archive(zip, packaged);
    archive(review, source);
    console.log(`Prepared ${relative(root, zip)} and ${relative(root, review)}.`);
    if (!sign) return;

    signed = mkdtempSync(join(tmpdir(), 'github-plus-plus-signed-'));
    run(process.execPath, [npm, 'exec', '--yes', '--package=web-ext@10.5.0', '--', 'web-ext', 'sign',
      '--channel', 'unlisted', '--amo-base-url', 'https://addons.mozilla.org/api/v5/',
      '--source-dir', packaged, '--artifacts-dir', signed, '--upload-source-code', review], root,
    { ...buildEnv, WEB_EXT_API_KEY, WEB_EXT_API_SECRET });
    const files = readdirSync(signed).filter(file => file.endsWith('.xpi'));
    if (files.length !== 1) throw new Error('Mozilla signing did not return exactly one .xpi.');
    copyFileSync(join(signed, files[0]), xpi);
    console.log(`Install ${relative(root, xpi)} via about:addons → Install Add-on From File.`);
  } finally {
    rmSync(source, { recursive: true, force: true });
    if (signed) rmSync(signed, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
