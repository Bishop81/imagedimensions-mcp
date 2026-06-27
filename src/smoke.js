// Smoke test: exercises the analysis logic offline, then (optionally) a live scan.
// Run: node src/smoke.js            (offline only)
//      node src/smoke.js <url>      (also hits the live API)
import { analyzeImages, formatFromSrc, overshoot } from './analyze.js';

let failures = 0;
function check(name, cond) {
  if (cond) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.error(`  FAIL ${name}`);
  }
}

console.log('format detection:');
check('jpg', formatFromSrc('https://x.com/a/b/photo.JPG?v=2') === 'jpg');
check('jpeg->jpg', formatFromSrc('https://x.com/p.jpeg') === 'jpg');
check('webp', formatFromSrc('https://x.com/p.webp') === 'webp');
check('query+hash', formatFromSrc('https://x.com/p.avif#frag') === 'avif');
check('none', formatFromSrc('https://x.com/image') === 'other');

console.log('overshoot:');
check('4000x3000 into 400x300 = 100x', overshoot({ natural_width: 4000, natural_height: 3000, rendered_width: 400, rendered_height: 300 }) === 100);
check('null when no natural', overshoot({ natural_width: null, natural_height: null, rendered_width: 400, rendered_height: 300 }) === null);

console.log('analyzeImages:');
const sample = [
  { src: 'https://x.com/hero.jpg', natural_width: 4000, natural_height: 3000, rendered_width: 400, rendered_height: 300, image_type: 'html', visible: 1 },
  { src: 'https://x.com/ok.webp', natural_width: 800, natural_height: 600, rendered_width: 800, rendered_height: 600, image_type: 'html', visible: 1 },
  { src: 'https://x.com/bg.png', natural_width: null, natural_height: null, rendered_width: 1200, rendered_height: 400, image_type: 'css', visible: 1 },
  { src: 'https://x.com/hidden.jpg', natural_width: 5000, natural_height: 5000, rendered_width: 0, rendered_height: 0, image_type: 'html', visible: 0 },
];
const a = analyzeImages(sample);
check('totalImages 4', a.totalImages === 4);
check('visible 3', a.visibleImages === 3);
check('measurable 2', a.measurableImages === 2);
check('oversized 1', a.oversizedCount === 1);
check('cssBackgrounds 1', a.cssBackgrounds === 1);
check('modern share 25%', a.modernFormatShare === 25);
check('top overshoot is hero', a.oversized[0]?.src.includes('hero'));

if (failures) {
  console.error(`\n${failures} offline check(s) failed.`);
  process.exit(1);
}
console.log('\nAll offline checks passed.');

const url = process.argv[2];
if (url) {
  console.log(`\nLive scan: ${url}`);
  const { scanUrl } = await import('./api.js');
  try {
    const scan = await scanUrl(url);
    const live = analyzeImages(scan.images);
    console.log(`  images=${live.totalImages} oversized=${live.oversizedCount} modern=${live.modernFormatShare}%`);
    console.log(`  report: ${scan.reportUrl}`);
  } catch (e) {
    console.error(`  live scan error: ${e.message}`);
    process.exit(1);
  }
}
