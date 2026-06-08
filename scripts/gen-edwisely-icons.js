/* Generate the Edwisely app icon / adaptive icon / native splash from the brand
 * logo (ic_logo.png), centered on a 1024x1024 canvas. The logo is square,
 * so a plain resize keeps its aspect ratio. Re-run if the logo changes. */
const path = require('path');
const Jimp = require('jimp-compact');

const ASSETS = path.join(__dirname, '..', 'brands', 'edwisely', 'assets');
const LOGO = path.join(ASSETS, 'ic_logo.png');

const centered = (size, bgInt, logoSize, logo) => {
  const canvas = new Jimp(size, size, bgInt);
  const img = logo.clone().resize(logoSize, logoSize);
  canvas.composite(img, (size - logoSize) / 2, (size - logoSize) / 2);
  return canvas;
};

(async () => {
  const logo = await Jimp.read(LOGO);

  // App launcher icon: logo on white.
  await centered(1024, 0xffffffff, 620, logo).writeAsync(path.join(ASSETS, 'icon.png'));
  // Android adaptive foreground: logo on transparent (smaller = safe zone).
  await centered(1024, 0x00000000, 460, logo).writeAsync(path.join(ASSETS, 'adaptive-icon.png'));
  // Native splash: logo on cream (matches app background).
  await centered(1024, 0xf6f3ecff, 440, logo).writeAsync(path.join(ASSETS, 'splash.png'));

  console.log('✓ Generated icon.png, adaptive-icon.png, splash.png from ic_logo.png');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
