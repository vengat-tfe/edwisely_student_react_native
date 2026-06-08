/**
 * `npm run module <name>` scaffolds a byte-identical module so every module
 * starts with the SAME layout: screens/ components/ hooks/ services/ store/
 * routes.tsx types.ts index.ts. The template encodes the conventions; reviewers
 * never re-explain them.
 */
module.exports = function (plop) {
  plop.setGenerator('module', {
    description: 'Scaffold a new feature module (single-owner)',
    prompts: [
      {
        type: 'input',
        name: 'name',
        message: 'Module name in kebab-case (e.g. attendance, assignments):',
        validate: (value) =>
          /^[a-z][a-z0-9-]*$/.test(value) || 'Use lowercase kebab-case, e.g. my-module',
      },
    ],
    actions: [
      {
        type: 'addMany',
        destination: 'src/modules/{{kebabCase name}}',
        base: 'plop-templates/module',
        templateFiles: 'plop-templates/module/**',
        // Hidden/empty-folder keepers are included so the layout is identical.
        globOptions: { dot: true },
        abortOnFail: true,
      },
      // Format generated files so every scaffold is lint-clean out of the box.
      (data) => {
        const { execSync } = require('child_process');
        const kebab = plop.getHelper('kebabCase')(data.name);
        execSync(`npx prettier --write "src/modules/${kebab}/**/*.{ts,tsx}"`, { stdio: 'ignore' });
        return `Formatted src/modules/${kebab}.`;
      },
      () =>
        [
          '',
          '✓ Module scaffolded. Finish wiring it (3 steps):',
          '  1. Register it in src/modules/index.ts (import + add to ALL_MODULES).',
          '  2. Add its route to src/app/navigation/types.ts (RootStackParamList).',
          '  3. Add its id to the brand flavorConfig.enabledModules to ship it.',
          '',
          'Then build screens from your HTML prototype following CONVENTIONS.md.',
        ].join('\n'),
    ],
  });
};
