// `pnpm check:build`: runs the build checks (build-checks.ts) on .output after `pnpm build:all`;
// `pnpm build` checks its one target (review L1): `node scripts/check-build.ts chrome-mv3`.
// Node 24 runs this TypeScript file directly (type stripping), so it needs no build step.
import { fileURLToPath } from 'node:url';
import { BUILD_TARGETS, checkBuild } from './build-checks.ts';

const asked = process.argv.slice(2);
const unknown = asked.filter((target) => !BUILD_TARGETS.some((known) => known === target));
if (unknown.length > 0) {
  process.stderr.write(
    `check:build knows the targets ${BUILD_TARGETS.join(', ')}, not ${unknown.join(', ')}\n`,
  );
  process.exit(1);
}
const targets = asked.length > 0 ? asked : BUILD_TARGETS;

const outputDir = fileURLToPath(new URL('../.output/', import.meta.url));
const problems = checkBuild(outputDir, targets);

if (problems.length > 0) {
  const list = problems.map((problem) => `  - ${problem}\n`).join('');
  process.stderr.write(`check:build found ${String(problems.length)} problem(s):\n${list}`);
  process.exit(1);
}

process.stdout.write(
  `check:build passed for ${targets.join(', ')}: woff2 fonts, OFL licenses, ` +
    'CSP and permissions of the manifest, no font host, no console.log, no loopback URL\n',
);
