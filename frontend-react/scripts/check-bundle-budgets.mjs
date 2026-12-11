import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const buildAssetsDir = path.resolve('build', 'assets');
const reportPath = path.resolve('audit-evidence', 'bundle-budget-report.json');

const MAX_FILE_KB = {
  default: 350,
  css: 60,
  routeChunk: 80,
  indexChunk: 260,
  vendorChunk: 220,
  chartsChunk: 650,
  threeChunk: 760,
  rapierChunk: 2100,
};

function toKb(bytes) {
  return Number((bytes / 1024).toFixed(2));
}

function resolveLimit(fileName, ext) {
  if (ext === '.css') return MAX_FILE_KB.css;
  if (fileName.startsWith('index-') && fileName.endsWith('.js')) return MAX_FILE_KB.indexChunk;
  if (fileName.startsWith('vendor-') && fileName.endsWith('.js')) return MAX_FILE_KB.vendorChunk;
  if (fileName.startsWith('charts-') && fileName.endsWith('.js')) return MAX_FILE_KB.chartsChunk;
  if (fileName.startsWith('three-') && fileName.endsWith('.js')) return MAX_FILE_KB.threeChunk;
  if (fileName.startsWith('rapier-') && fileName.endsWith('.js')) return MAX_FILE_KB.rapierChunk;

  if (
    fileName.startsWith('Dashboard-') ||
    fileName.startsWith('PlayScenario-') ||
    fileName.startsWith('OpenWorldCanvas-') ||
    fileName.startsWith('AdminDashboard-') ||
    fileName.startsWith('AnalyticsPage-') ||
    fileName.startsWith('Customise-') ||
    fileName.startsWith('AICompanion-')
  ) {
    return MAX_FILE_KB.routeChunk;
  }

  return MAX_FILE_KB.default;
}

function main() {
  const writeOut = (message) => process.stdout.write(`${message}\n`);
  const writeErr = (message) => process.stderr.write(`${message}\n`);

  if (!fs.existsSync(buildAssetsDir)) {
    writeErr('[bundle-budget] build/assets not found. Run `npm run build` first.');
    process.exit(1);
  }

  const files = fs.readdirSync(buildAssetsDir).filter((name) => /\.(js|css)$/.test(name));

  const analyzed = files.map((fileName) => {
    const fullPath = path.join(buildAssetsDir, fileName);
    const stat = fs.statSync(fullPath);
    const sizeKb = toKb(stat.size);
    const ext = path.extname(fileName);
    const limitKb = resolveLimit(fileName, ext);
    return {
      fileName,
      ext,
      sizeKb,
      limitKb,
      pass: sizeKb <= limitKb,
      deltaKb: Number((sizeKb - limitKb).toFixed(2)),
    };
  });

  const failures = analyzed.filter((entry) => !entry.pass).sort((a, b) => b.deltaKb - a.deltaKb);

  const report = {
    generatedAt: new Date().toISOString(),
    thresholdsKb: MAX_FILE_KB,
    totals: {
      analyzed: analyzed.length,
      passed: analyzed.length - failures.length,
      failed: failures.length,
    },
    failures,
  };

  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  writeOut(`[bundle-budget] Report written: ${reportPath}`);

  if (failures.length > 0) {
    writeErr('[bundle-budget] Failed budget checks:');
    failures.slice(0, 12).forEach((failure) => {
      writeErr(`- ${failure.fileName}: ${failure.sizeKb}KB > ${failure.limitKb}KB (+${failure.deltaKb}KB)`);
    });
    process.exit(1);
  }

  writeOut(`[bundle-budget] All ${analyzed.length} assets are within configured limits.`);
}

main();
