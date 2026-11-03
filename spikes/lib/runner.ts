// Runs one spike: flags -> environment check -> plan -> (a dry run stops here)
// -> execute -> spikes/out/<id>.json. The environment is checked in every mode,
// so a missing token is reported before anything else happens.

import type { Access, CliArgs, FlagSpec } from './gh.ts';
import { API_VERSION, checkEnv, err, messageOf, out, parseCli, UsageError, writeOut } from './gh.ts';

export type SpikeContext = { readonly args: CliArgs; readonly runId: string };

export type SpikeDefinition = {
  readonly id: string;
  readonly title: string;
  readonly flags?: FlagSpec;
  readonly flagHelp?: readonly string[];
  // A flag that allows read-only requests without --confirm (mutations stay refused).
  readonly readOnlyFlag?: string;
  readonly env: (args: CliArgs) => readonly string[];
  readonly validate?: (args: CliArgs) => void;
  readonly plan: (ctx: SpikeContext) => readonly string[];
  readonly execute: (ctx: SpikeContext, access: Access) => Promise<Readonly<Record<string, unknown>>>;
};

const DRY_RUN_FOOTER = 'Dry run: nothing was sent. Re-run with --confirm to execute.';

// Lines that start with two spaces continue the previous step and are not numbered.
function numbered(lines: readonly string[]): readonly string[] {
  return lines.reduce<{ readonly count: number; readonly lines: readonly string[] }>(
    (acc, line) =>
      line.startsWith('  ')
        ? { count: acc.count, lines: [...acc.lines, `      ${line.slice(2)}`] }
        : { count: acc.count + 1, lines: [...acc.lines, `  ${String(acc.count + 1).padStart(2)}. ${line}`] },
    { count: 0, lines: [] },
  ).lines;
}

function printUsage(def: SpikeDefinition): void {
  const lines = [
    `Usage: node --env-file=.env spikes/${def.id}.ts [--dry-run | --confirm] [flags]`,
    def.title,
    '',
    'Flags:',
    '  --dry-run   Default. Check flags and environment, print the plan, send nothing.',
    '  --confirm   Execute the plan (its reads and, where it has them, its mutations).',
    '  --help      Show this help.',
    ...(def.flagHelp ?? []).map((line) => `  ${line}`),
  ];
  lines.forEach((line) => out(line));
}

function printPlan(def: SpikeDefinition, ctx: SpikeContext, envNames: readonly string[]): void {
  out(`${def.id}: ${def.title}`);
  out(`Mode: ${ctx.args.mode}   Run id: ${ctx.runId}   API version: ${API_VERSION}`);
  out(`Environment (names only, values are never printed): ${envNames.join(', ')}`);
  out('Plan:');
  numbered(def.plan(ctx)).forEach((line) => out(line));
  out('');
}

async function executeAndSave(def: SpikeDefinition, ctx: SpikeContext, access: Access): Promise<void> {
  const result = await def.execute(ctx, access);
  const file = await writeOut(def.id, {
    spike: def.id,
    runId: ctx.runId,
    mode: ctx.args.mode,
    apiVersion: API_VERSION,
    finishedAt: new Date().toISOString(),
    result,
  });
  out(`Results written to ${file}`);
  if (typeof result.aborted === 'string') {
    err(`${def.id} stopped early: ${result.aborted}`);
    process.exitCode = 1;
  }
}

export async function runSpike(def: SpikeDefinition): Promise<void> {
  try {
    const args = parseCli(process.argv.slice(2), def.flags);
    if (args.help) {
      printUsage(def);
      return;
    }
    def.validate?.(args);
    const envNames = [...new Set(def.env(args))];
    checkEnv(envNames);
    const ctx: SpikeContext = { args, runId: Date.now().toString(36) };
    printPlan(def, ctx, envNames);
    const readOnly = def.readOnlyFlag !== undefined && args.flags[def.readOnlyFlag] === true;
    if (args.mode !== 'confirm' && !readOnly) {
      out(DRY_RUN_FOOTER);
      return;
    }
    await executeAndSave(def, ctx, { network: true, mode: args.mode });
  } catch (error) {
    err(`error: ${messageOf(error)}`);
    process.exitCode = error instanceof UsageError ? 2 : 1;
  }
}
