/**
 * Seeds a QA data directory from the versioned, validated test fixtures (M0 WS-6; WS6-R2).
 * Visual QA servers never copy the live data/ directory. Mirrors tests/helpers/testDataIsolation.ts:
 *  - the manifest must be a regular, non-symlink file inside the canonical fixture directory;
 *  - every entry must be a plain `*.json` base name (no separators, `..`, absolute paths) with a
 *    well-formed sha256/bytes record, and the manifest must equal the manifest generated from code
 *    defaults (tests/fixtures/data/generate.ts --print-manifest), so a modified fixture plus a
 *    modified manifest cannot pass;
 *  - all of this is checked BEFORE any fixture file is opened; each fixture must then be a regular,
 *    non-symlink file inside the canonical fixture directory, and its content must match the hash.
 */
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
export const FIXTURE_VERSION = 'v1';
export const FIXTURE_DIR = path.resolve(REPO, 'tests', 'fixtures', 'data', FIXTURE_VERSION);

const FIXTURE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*\.json$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const isPlainObject = v => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const insideDir = (candidate, dir) => candidate === dir || candidate.startsWith(dir + path.sep);

/** Manifest expected from code defaults, produced by the generator (never from committed files). */
export function expectedManifestFromCodeDefaults() {
  const tsxCli = path.join(REPO, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const out = execFileSync(process.execPath, [tsxCli, path.join(REPO, 'tests', 'fixtures', 'data', 'generate.ts'), '--print-manifest'], {
    cwd: REPO, encoding: 'utf8'
  });
  return JSON.parse(out);
}

function containedRegularFile(dir, canonicalDir, name, what) {
  const candidate = path.join(dir, name);
  let st;
  try { st = fs.lstatSync(candidate); } catch { throw new Error(`Test fixture ${what} is missing (${name}). Refusing to fall back to live data.`); }
  if (st.isSymbolicLink()) throw new Error(`Test fixture ${what} ${name} is a symlink; fixtures must be regular files inside the fixture directory.`);
  if (!st.isFile()) throw new Error(`Test fixture ${what} ${name} is not a regular file.`);
  const canonical = fs.realpathSync(candidate);
  if (!insideDir(canonical, canonicalDir) || canonical === canonicalDir) throw new Error(`Test fixture ${what} ${name} resolves outside the fixture directory.`);
  return canonical;
}

export function validateManifest(raw, expected) {
  if (!isPlainObject(raw)) throw new Error('Malformed fixture manifest: not an object.');
  if (raw.fixtureVersion !== FIXTURE_VERSION) throw new Error(`Fixture version mismatch: ${String(raw.fixtureVersion)}`);
  if (!isPlainObject(raw.files)) throw new Error('Malformed fixture manifest: "files" must be an object.');
  for (const name of Object.keys(raw.files)) {
    if (!FIXTURE_NAME.test(name) || name.includes('..') || path.isAbsolute(name) || path.basename(name) !== name) {
      throw new Error(`Malformed fixture manifest: illegal fixture name ${JSON.stringify(name)}.`);
    }
    const e = raw.files[name];
    if (!isPlainObject(e) || Object.keys(e).sort().join(',') !== 'bytes,sha256' || typeof e.sha256 !== 'string' || !SHA256_HEX.test(e.sha256)
      || typeof e.bytes !== 'number' || !Number.isSafeInteger(e.bytes) || e.bytes < 0) {
      throw new Error(`Malformed fixture manifest entry for ${name}.`);
    }
  }
  const expectedNames = Object.keys(expected.files).sort();
  const actualNames = Object.keys(raw.files).sort();
  const unexpected = actualNames.filter(n => !expectedNames.includes(n));
  const missing = expectedNames.filter(n => !actualNames.includes(n));
  if (unexpected.length) throw new Error(`Fixture manifest lists unexpected file(s): ${unexpected.join(', ')}.`);
  if (missing.length) throw new Error(`Fixture manifest is missing expected file(s): ${missing.join(', ')}.`);
  for (const name of expectedNames) {
    if (raw.files[name].sha256 !== expected.files[name].sha256 || raw.files[name].bytes !== expected.files[name].bytes) {
      throw new Error(`Fixture manifest entry for ${name} does not match the fixture generated from code defaults.`);
    }
  }
  return expected.files;
}

/**
 * Copies every validated fixture into dataDir. Options (for regression tests): `fixtureDir` (default
 * the committed v1 directory) and `expectedManifest` (default: generated from code defaults).
 */
export function seedFixtureData(dataDir, { fixtureDir = FIXTURE_DIR, expectedManifest } = {}) {
  let canonicalDir;
  try {
    if (!fs.lstatSync(fixtureDir).isDirectory()) throw new Error('not a directory');
    canonicalDir = fs.realpathSync(fixtureDir);
  } catch {
    throw new Error(`Test fixtures unavailable (${fixtureDir}). Refusing to fall back to live data.`);
  }
  const manifestPath = containedRegularFile(fixtureDir, canonicalDir, 'MANIFEST.json', 'manifest');
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch { throw new Error('Malformed fixture manifest: not valid JSON.'); }
  const files = validateManifest(parsed, expectedManifest || expectedManifestFromCodeDefaults()); // nothing else opened yet
  for (const [name, meta] of Object.entries(files)) {
    const source = containedRegularFile(fixtureDir, canonicalDir, name, 'file');
    const content = fs.readFileSync(source);
    const digest = crypto.createHash('sha256').update(content).digest('hex');
    if (digest !== meta.sha256 || content.length !== meta.bytes) throw new Error(`Fixture ${name} failed checksum verification.`);
    fs.writeFileSync(path.join(dataDir, name), content);
  }
  return Object.keys(files);
}
