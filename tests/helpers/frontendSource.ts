import * as fs from 'fs';
import * as path from 'path';

/*
 * The UI used to be a single public/index.html. It is now a React client (client/) hosting the legacy
 * runtime (public/legacy/app.js), legacy markup and stylesheet. Source-contract tests read the whole
 * front end through this helper, assembled in the old document order:
 *   client/index.html head -> <style> legacy.css -> legacy markup -> <script> app.js -> React sources.
 */

const ROOT = path.resolve(__dirname, '../..');

export const FRONTEND_FILES = {
  shell: path.join(ROOT, 'client/index.html'),
  css: path.join(ROOT, 'client/src/legacy/legacy.css'),
  markup: path.join(ROOT, 'client/src/legacy/markup.html'),
  runtime: path.join(ROOT, 'public/legacy/app.js'),
  reactSrc: path.join(ROOT, 'client/src')
};

function listReactSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listReactSources(full));
    else if (/\.(tsx?|css)$/.test(entry.name) && full !== FRONTEND_FILES.css) out.push(full);
  }
  return out.sort();
}

let cached: string | null = null;

/** The complete front-end source as one string (drop-in for the former public/index.html contents). */
export function readFrontendSource(): string {
  if (cached !== null) return cached;
  const read = (p: string) => fs.readFileSync(p, 'utf8');
  const shell = read(FRONTEND_FILES.shell);
  const headEnd = shell.indexOf('</head>');
  const react = listReactSources(FRONTEND_FILES.reactSrc).map(p => `\n/* ${path.relative(ROOT, p)} */\n${read(p)}`).join('\n');
  cached = [
    shell.slice(0, headEnd),
    `  <style>\n${read(FRONTEND_FILES.css)}\n  </style>\n</head>\n<body>`,
    read(FRONTEND_FILES.markup),
    `  <script>\n${read(FRONTEND_FILES.runtime)}\n  </script>`,
    `<!-- React client sources -->\n${react}`,
    '</body>\n</html>\n'
  ].join('\n');
  return cached;
}

/** Id prefixes React components generate from data lists, e.g. id={`tab-ws-${t.tab}`} with { tab: 'office' }. */
const TEMPLATED_ID_PREFIXES = ['tab-ws-', 'badge-', 'mode-pill-', 'perf-pill-', 'status-'];

/**
 * Whether the front end renders an element with this id: as static markup (id="x"), as a JSX/string
 * literal ('x'), or through a templated id whose list contains the suffix.
 */
export function hasElementId(src: string, id: string): boolean {
  if (src.includes(`id="${id}"`) || src.includes(`'${id}'`)) return true;
  return TEMPLATED_ID_PREFIXES.some(prefix =>
    id.startsWith(prefix) && src.includes('`' + prefix + '${') && src.includes(`'${id.slice(prefix.length)}'`)
  );
}

/** True when every front-end source file exists (replaces `fs.existsSync('public/index.html')`). */
export function frontendSourceExists(): boolean {
  return [FRONTEND_FILES.shell, FRONTEND_FILES.css, FRONTEND_FILES.markup, FRONTEND_FILES.runtime].every(p => fs.existsSync(p));
}
