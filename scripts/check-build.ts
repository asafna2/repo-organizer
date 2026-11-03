// `pnpm check:build`: runs the build checks (build-checks.ts) on .output after `pnpm build:all`.
// Node 24 runs this TypeScript file directly (type stripping), so it needs no build step.
import { fileURLToPath } from 'node:url';
import { BUILD_TARGETS, checkBuild } from './build-checks.ts';

const outputDir = fileURLToPath(new URL('../.output/', import.meta.url));
const problems = checkBuild(outputDir);

if (problems.length > 0) {
  const list = problems.map((problem) => `  - ${problem}\n`).join('');
  process.stderr.write(`check:build found ${String(problems.length)} problem(s):\n${list}`);
  process.exit(1);
}

process.stdout.write(
  `check:build passed for ${BUILD_TARGETS.join(', ')}: woff2 fonts, OFL licenses, ` +
    'CSP and permissions of the manifest, no font host, no console.log, no loopback URL\n',
);
