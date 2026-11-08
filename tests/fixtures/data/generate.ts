/**
 * Deterministic test-fixture generator (M0 WS-6).
 *
 * Builds the versioned fixture data set ONLY from code defaults: no live `data/` content is ever
 * read or copied. Output is byte-stable: fixed timestamps, stable key order, trailing newline.
 *
 *   npx tsx tests/fixtures/data/generate.ts            # write tests/fixtures/data/v1 + MANIFEST.json
 *   npx tsx tests/fixtures/data/generate.ts --check    # exit 1 if committed fixtures differ
 *   npx tsx tests/fixtures/data/generate.ts --out DIR  # write into DIR (used by determinism tests)
 *   npx tsx tests/fixtures/data/generate.ts --print-manifest  # print the manifest expected from code defaults
 *
 * Files that are not listed here are intentionally absent: the application creates them from its
 * own defaults inside the isolated temporary directory on first use.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DEFAULT_DEPARTMENTS, DEFAULT_OFFICE_AGENTS, DEFAULT_COMPANY_POLICY } from '../../../src/presets/defaultOffice';

export const FIXTURE_VERSION = 'v1';
export const FIXTURE_EPOCH = '2026-01-01T00:00:00.000Z';
export const FIXTURE_ROOT = path.resolve(__dirname);
export const FIXTURE_DIR = path.join(FIXTURE_ROOT, FIXTURE_VERSION);

export interface FixtureManifest {
  fixtureVersion: string;
  epoch: string;
  generator: string;
  source: string;
  files: Record<string, { sha256: string; bytes: number }>;
}

const stableJson = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';

/** The fixture data set, derived only from exported code constants. */
export function buildFixtureFiles(): Record<string, string> {
  return {
    // Mirrors the shape OrgPersistence writes for its default state (version 2.0.0).
    'company_org.json': stableJson({
      version: '2.0.0',
      departments: DEFAULT_DEPARTMENTS,
      agents: DEFAULT_OFFICE_AGENTS,
      policies: DEFAULT_COMPANY_POLICY,
      updatedAt: FIXTURE_EPOCH
    })
  };
}

export function sha256(content: string | Buffer): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function buildManifest(files: Record<string, string>): FixtureManifest {
  const entries: FixtureManifest['files'] = {};
  for (const name of Object.keys(files).sort()) {
    entries[name] = { sha256: sha256(files[name]), bytes: Buffer.byteLength(files[name]) };
  }
  return {
    fixtureVersion: FIXTURE_VERSION,
    epoch: FIXTURE_EPOCH,
    generator: 'tests/fixtures/data/generate.ts',
    source: 'src/presets/defaultOffice.ts (DEFAULT_DEPARTMENTS, DEFAULT_OFFICE_AGENTS, DEFAULT_COMPANY_POLICY)',
    files: entries
  };
}

export function writeFixtures(outDir: string): FixtureManifest {
  const files = buildFixtureFiles();
  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(outDir, name), content);
  }
  const manifest = buildManifest(files);
  fs.writeFileSync(path.join(outDir, 'MANIFEST.json'), stableJson(manifest));
  return manifest;
}

/** Returns a list of differences between committed fixtures and freshly generated ones. */
export function checkFixtures(dir: string = FIXTURE_DIR): string[] {
  const problems: string[] = [];
  const files = buildFixtureFiles();
  const expectedManifest = stableJson(buildManifest(files));
  const manifestPath = path.join(dir, 'MANIFEST.json');
  if (!fs.existsSync(manifestPath)) return [`missing ${manifestPath}`];
  if (fs.readFileSync(manifestPath, 'utf8') !== expectedManifest) problems.push('MANIFEST.json differs from generated manifest');
  for (const [name, content] of Object.entries(files)) {
    const p = path.join(dir, name);
    if (!fs.existsSync(p)) problems.push(`missing fixture ${name}`);
    else if (fs.readFileSync(p, 'utf8') !== content) problems.push(`fixture ${name} differs from code defaults`);
  }
  for (const name of fs.readdirSync(dir)) {
    if (name !== 'MANIFEST.json' && !(name in files)) problems.push(`unexpected file ${name}`);
  }
  return problems;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--print-manifest')) {
    // Expected manifest derived from code defaults (consumed by tests/visual/lib/fixtureData.mjs).
    process.stdout.write(stableJson(buildManifest(buildFixtureFiles())));
  } else if (args.includes('--check')) {
    const problems = checkFixtures();
    if (problems.length > 0) {
      console.error(`Fixture check failed:\n- ${problems.join('\n- ')}`);
      process.exit(1);
    }
    console.log(`Fixtures ${FIXTURE_VERSION} match code defaults.`);
  } else {
    const outIdx = args.indexOf('--out');
    const outDir = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : FIXTURE_DIR;
    const manifest = writeFixtures(outDir);
    console.log(`Wrote fixtures ${manifest.fixtureVersion} to ${outDir}: ${Object.keys(manifest.files).join(', ')}`);
  }
}
