/* One-off: generate VALID 1024x1024 solid-color placeholder PNGs per brand so
 * `expo prebuild` can process icons. Replace with real brand art before release. */
const path = require('path');
const Jimp = require('jimp-compact');

const brands = [
  { dir: 'brands/default', color: 0xffffffff },
  { dir: 'brands/edwisely', color: 0x4a3affff },
  { dir: 'current-brand', color: 0x4a3affff },
];
const files = ['icon.png', 'splash.png', 'adaptive-icon.png'];

(async () => {
  for (const brand of brands) {
    for (const file of files) {
      const img = new Jimp(1024, 1024, brand.color);
      await img.writeAsync(path.join(__dirname, '..', brand.dir, 'assets', file));
    }
  }
  console.log('Generated placeholder assets.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
