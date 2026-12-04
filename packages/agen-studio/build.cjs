/* Bangun paket Agen Studio: agen.js (esbuild) + bundel komposisi Remotion + penginstal. Pakai: node build.cjs [folder-keluaran] */
const path = require('path'), fs = require('fs');
const keluar = path.resolve(process.argv[2] || path.join(__dirname, 'dist'));
(async () => {
  fs.rmSync(keluar, { recursive: true, force: true }); fs.mkdirSync(keluar, { recursive: true });
  await require('esbuild').build({ entryPoints: [path.join(__dirname, 'src/agen.ts')], bundle: true, platform: 'node', target: 'node18', outfile: path.join(keluar, 'agen.js'), external: ['@remotion/*', 'ws'], logLevel: 'warning' });
  const { bundle } = require('@remotion/bundler');
  await bundle({ entryPoint: path.join(__dirname, '../studio-video/src/remotion.tsx'), outDir: path.join(keluar, 'bundle'), enableCaching: false });
  // Peta sumber (.map) dibiarkan: dibaca Remotion saat memilih komposisi.
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')); delete pkg.scripts; delete pkg.devDependencies;
  fs.writeFileSync(path.join(keluar, 'package.json'), JSON.stringify(pkg, null, 2));
  for (const f of ['pasang.ps1', 'pasang.sh', 'BACA.md']) fs.copyFileSync(path.join(__dirname, f), path.join(keluar, f));
  console.log('Agen Studio siap di', keluar);
})().catch((e) => { console.error(e); process.exit(1); });
