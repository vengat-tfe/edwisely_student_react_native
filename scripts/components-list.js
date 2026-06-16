/**
 * components:list — inventory of every component across the app, so you can
 * "search before build" (CONVENTIONS.md → "Components — reuse core first").
 *
 *   npm run components:list            # full inventory
 *   npm run components:list <term>     # filter by name (case-insensitive)
 *
 * Lists CORE primitives (reuse directly) and each module's LOCAL components
 * (promote to @core/components if a 2nd module needs one — don't duplicate).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const filter = (process.argv[2] || '').toLowerCase();

// All *.tsx in a folder (recursive), excluding index/test/story files.
function components(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...components(full));
    } else if (
      entry.name.endsWith('.tsx') &&
      !/\.(test|spec|stories)\.tsx$/.test(entry.name) &&
      entry.name !== 'index.tsx'
    ) {
      out.push({
        name: entry.name.replace(/\.tsx$/, ''),
        rel: path.relative(ROOT, full).replace(/\\/g, '/'),
      });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function printGroup(title, hint, list) {
  const shown = filter ? list.filter((c) => c.name.toLowerCase().includes(filter)) : list;
  if (shown.length === 0) return;
  console.log(`\n${title}  ${hint}`);
  const pad = Math.max(...shown.map((c) => c.name.length));
  for (const c of shown) console.log(`  • ${c.name.padEnd(pad)}   ${c.rel}`);
}

console.log('Component inventory — REUSE before you build (CONVENTIONS.md).');
if (filter) console.log(`Filter: "${filter}"`);

printGroup(
  'CORE  (@core/components)',
  '— shared primitives; reuse directly',
  components(path.join(ROOT, 'src/core/components')),
);

// This project keeps each module's components either in a `components/` FOLDER or
// in a single `components.tsx` FILE — collect from whichever exists.
function moduleComponents(moduleDir) {
  const list = components(path.join(moduleDir, 'components')); // folder layout
  const file = path.join(moduleDir, 'components.tsx'); // single-file layout
  if (fs.existsSync(file)) {
    list.push({ name: 'components', rel: path.relative(ROOT, file).replace(/\\/g, '/') });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

const modulesDir = path.join(ROOT, 'src/modules');
const modules = fs.existsSync(modulesDir)
  ? fs.readdirSync(modulesDir, { withFileTypes: true }).filter((d) => d.isDirectory())
  : [];
for (const m of modules.sort((a, b) => a.name.localeCompare(b.name))) {
  printGroup(
    `MODULE: ${m.name}`,
    '— local; promote to @core/components if a 2nd module needs it',
    moduleComponents(path.join(modulesDir, m.name)),
  );
}

console.log(
  '\nFound a match above? Reuse it (core) or promote+reconcile it (module) — do NOT duplicate.',
);
