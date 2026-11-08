/**
 * Docker CLI test double (M0 WS-6, review finding WS6-N2).
 *
 * Ordinary test runs have no access to the host Docker daemon (its socket is masked in the sandbox and
 * refused in test processes). Suites that exercise code which builds `docker` command lines declare this
 * double instead ({ name: 'docker', double: <this file> }); the native-exec guard runs it with Node
 * inside the same bubblewrap sandbox. It never contacts a daemon and never starts a container. It
 * validates every request against the container policy tests must respect and REJECTS (exit 125):
 *   - --privileged; host namespaces (--network/--net host or container:*, --pid/--ipc/--uts/--userns/
 *     --cgroupns host); --cap-add; --device*; --security-opt *unconfined* / label=disable / label:disable;
 *   - bind mounts (-v/--volume/--mount) whose source is not an absolute path inside the current suite
 *     root (OFFICE_TEST_SUITE_ROOT), named volumes, --volumes-from, anything naming docker.sock;
 *   - global daemon selection (-H/--host, --context, --config, DOCKER_HOST);
 *   - unsupported subcommands.
 * Accepted `run`/`create` requests print a fixed marker and exit 0; `version` prints a double version;
 * `ps`, `rm`, `stop`, `kill` succeed without output. Every decision is appended to DOCKER_DOUBLE_LOG.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const logFile = process.env.DOCKER_DOUBLE_LOG;
const record = (decision, reason, sub) => {
  if (!logFile) return;
  try { fs.appendFileSync(logFile, JSON.stringify({ time: new Date().toISOString(), sub, decision, reason }) + '\n'); } catch { /* ignore */ }
};
const reject = (reason, sub) => {
  record('rejected', reason, sub);
  process.stderr.write(`DOCKER DOUBLE REJECTED: ${reason}\n`);
  process.exit(125);
};
const accept = (sub, out) => {
  record('accepted', '', sub);
  if (out) process.stdout.write(out);
  process.exit(0);
};

const suiteRoot = (() => {
  try { return process.env.OFFICE_TEST_SUITE_ROOT ? fs.realpathSync(process.env.OFFICE_TEST_SUITE_ROOT) : null; } catch { return null; }
})();
/** Canonical location of a host path (nearest existing ancestor, symlinks followed), or null. */
const canonical = (p) => {
  let cur = path.resolve(p);
  const tail = [];
  for (;;) {
    try { return path.join(fs.realpathSync(cur), ...tail.reverse()); } catch { /* walk up */ }
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    tail.push(path.basename(cur));
    cur = parent;
  }
};
const insideSuite = (src) => {
  if (!suiteRoot || !path.isAbsolute(src)) return false;
  const c = canonical(src);
  return !!c && (c === suiteRoot || c.startsWith(suiteRoot + path.sep));
};

if (process.env.DOCKER_HOST) reject('DOCKER_HOST is set (daemon selection is not allowed)', 'global');
if (argv.some(a => /docker\.sock/.test(a))) reject('request names the Docker socket', 'global');

// Global options before the subcommand.
let i = 0;
while (i < argv.length && argv[i].startsWith('-')) {
  const a = argv[i];
  if (/^(-H|--host|--context|-c|--config)(=|$)/.test(a)) reject(`daemon selection option ${a.split('=')[0]} is not allowed`, 'global');
  i++;
}
const sub = argv[i];
const rest = argv.slice(i + 1);

if (sub === 'version') accept(sub, '0.0.0-test-double\n');
if (sub === 'ps' || sub === 'rm' || sub === 'stop' || sub === 'kill') accept(sub, '');
if (sub !== 'run' && sub !== 'create') reject(`unsupported subcommand ${JSON.stringify(sub || '')}`, sub || 'none');

const valueOf = (j) => {
  const a = rest[j];
  const eq = a.indexOf('=');
  if (a.startsWith('--') && eq > 0) return { value: a.slice(eq + 1), consumed: 1 };
  if (/^-[a-z]$/i.test(a)) return { value: rest[j + 1], consumed: 2 };
  if (/^-[a-z]./i.test(a) && !a.startsWith('--')) return { value: a.slice(2), consumed: 1 }; // -v/src:dst
  return { value: rest[j + 1], consumed: 2 };
};
const HOST_NS = new Set(['--pid', '--ipc', '--uts', '--userns', '--cgroupns']);
const FLAG_ONLY = new Set(['--rm', '--read-only', '-d', '--detach', '-i', '--interactive', '-t', '--tty', '--init', '-it', '--no-healthcheck', '--oom-kill-disable']);

for (let j = 0; j < rest.length;) {
  const a = rest[j];
  if (!a.startsWith('-')) break; // image; the rest is the container command
  const name = a.startsWith('--') ? a.split('=')[0] : a.slice(0, 2);
  if (name === '--privileged') reject('--privileged is not allowed', sub);
  if (name === '--cap-add') reject('--cap-add is not allowed', sub);
  if (name === '--device' || name.startsWith('--device-')) reject(`${name} is not allowed`, sub);
  if (name === '--volumes-from') reject('--volumes-from is not allowed', sub);
  if (FLAG_ONLY.has(a)) { j++; continue; }
  const { value, consumed } = valueOf(j);
  const v = String(value === undefined ? '' : value);
  if (name === '--network' || name === '--net') {
    if (v === 'host' || v.startsWith('container:')) reject(`host networking (${name}=${v}) is not allowed`, sub);
  } else if (HOST_NS.has(name)) {
    if (v === 'host' || v.startsWith('container:')) reject(`host namespace (${name}=${v}) is not allowed`, sub);
  } else if (name === '--security-opt') {
    if (/unconfined|label[=:]disable/i.test(v)) reject(`--security-opt ${v} is not allowed`, sub);
  } else if (name === '-v' || name === '--volume') {
    const src = v.split(':')[0];
    if (!insideSuite(src)) reject(`bind mount source ${JSON.stringify(src)} is outside the suite root`, sub);
  } else if (name === '--mount') {
    const fields = Object.fromEntries(v.split(',').map(kv => { const k = kv.split('=')[0]; return [k, kv.slice(k.length + 1)]; }));
    const type = fields.type || 'volume';
    if (type === 'bind' || type === 'volume') {
      const src = fields.source || fields.src || '';
      if (type === 'volume' || !insideSuite(src)) reject(`mount source ${JSON.stringify(src)} (${type}) is outside the suite root`, sub);
    }
  }
  j += consumed;
}
accept(sub, 'DOCKER-DOUBLE: request accepted (no daemon contacted, no container started)\n');
