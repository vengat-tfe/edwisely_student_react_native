/**
 * `npm run brand:switch <brandId>` (or APP_BRAND env) copies brands/<brandId>/
 * into the gitignored current-brand/ folder, which is what `@brand` resolves to
 * at runtime and what EAS uploads (see .easignore).
 */
import { cpSync, existsSync, rmSync } from 'fs';
import { join } from 'path';

const brand = process.argv[2] ?? process.env.APP_BRAND ?? 'default';
const root = join(__dirname, '..');
const src = join(root, 'brands', brand);
const dest = join(root, 'current-brand');

if (!existsSync(src)) {
  console.error(`✗ Unknown brand "${brand}". Expected folder: brands/${brand}/`);
  process.exit(1);
}

rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true });

console.log(`✓ Active brand → "${brand}" (copied brands/${brand} → current-brand/)`);
