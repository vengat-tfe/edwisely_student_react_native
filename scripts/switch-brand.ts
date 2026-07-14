/**
 * Select the active build flavor.
 *   npm run brand:switch <brand>                 → copy brands/<brand>/ → current-brand/  (brand only)
 *   npm run flavor <brand> <staging|production>  → ALSO write APP_BRAND + APP_ENV into .env
 *   npm run flavor:show                          → print the active brand + env
 *
 * current-brand/ = the @brand alias (JS / assets / logos). .env = native config
 * (name / bundle / base URL), read by Metro, `expo prebuild`, AND Xcode's export:embed —
 * so CLI and Xcode Archive builds always match, with no OS-specific env-var syntax.
 * On EAS the brand/env come from the profile env; here it just copies current-brand/.
 */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..');
const ENV_FILE = join(ROOT, '.env');
const ENVS = ['staging', 'production'] as const;

const readEnv = (key: string): string | undefined =>
  existsSync(ENV_FILE)
    ? readFileSync(ENV_FILE, 'utf8')
        .split('\n')
        .find((l) => l.trim().startsWith(`${key}=`))
        ?.split('=')
        .slice(1)
        .join('=')
        .trim()
    : undefined;

// Upsert keys into .env, preserving every other line/comment (e.g. EAS_PROJECT_ID).
const upsertEnv = (updates: Record<string, string>): void => {
  const lines = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8').split('\n') : [];
  for (const [k, v] of Object.entries(updates)) {
    const i = lines.findIndex((l) => l.trim().startsWith(`${k}=`));
    if (i >= 0) lines[i] = `${k}=${v}`;
    else lines.push(`${k}=${v}`);
  }
  writeFileSync(ENV_FILE, `${lines.join('\n').trimEnd()}\n`);
};

if (process.argv[2] === '--show') {
  console.log(
    `Active flavor:  brand=${readEnv('APP_BRAND') ?? '(unset→edwisely)'}  ` +
      `env=${readEnv('APP_ENV') ?? '(unset→staging)'}`,
  );
  process.exit(0);
}

const brand = process.argv[2] ?? process.env.APP_BRAND ?? 'default';
const env = process.argv[3]; // optional — only `flavor` passes it

if (!existsSync(join(ROOT, 'brands', brand))) {
  console.error(`✗ Unknown brand "${brand}". Expected folder: brands/${brand}/`);
  process.exit(1);
}
if (env !== undefined && !ENVS.includes(env as (typeof ENVS)[number])) {
  console.error(`✗ Unknown env "${env}". Use one of: ${ENVS.join(' | ')}`);
  process.exit(1);
}

// 1) brand → current-brand/  (unchanged behaviour)
const dest = join(ROOT, 'current-brand');
rmSync(dest, { recursive: true, force: true });
cpSync(join(ROOT, 'brands', brand), dest, { recursive: true });

// 2) flavor mode only: persist APP_BRAND + APP_ENV to .env
if (env !== undefined) upsertEnv({ APP_BRAND: brand, APP_ENV: env });

console.log(
  `✓ Active brand → "${brand}"${env ? `  ·  env → "${env}" (→ .env)` : ''}` +
    `  (brands/${brand} → current-brand/)`,
);
