/**
 * Decides whether a pull request is low risk (may merge automatically once CI
 * passes) or high risk (needs the owner's `owner-approved` label).
 *
 * Risk is decided by WHICH FILES a PR touches, never by an AI's opinion: money
 * logic, storage and migrations, security, native code, dependencies, CI and
 * agent rules are always high risk. Used by .github/workflows/risk-gate.yml.
 */
'use strict';

const HIGH_RISK = [
  /^src\/core\//, // money, budgets, bills, parsing: pure domain rules
  /^src\/data\//, // database, migrations, repositories, keychain
  /^src\/features\/lock\//, // app lock
  /^src\/features\/capture\/api\//, // native notification bridge
  /^android\//,
  /^ios\//,
  /^\.github\//,
  /^\.claude\//,
  /^scripts\//, // this file decides risk, so changing it is high risk
  /^CLAUDE\.md$/,
  /^App\.tsx$/,
  /^index\.js$/,
  /^package(-lock)?\.json$/,
  /^Gemfile(\.lock)?$/,
  /^(babel|metro|jest)\.config\.js$/,
  /^jest\.setup\.js$/,
  /^tsconfig\.json$/,
  /^docs\/adr\//,
  /^docs\/(SECURITY_BASELINE|FINANCIAL_DOMAIN|TECHNICAL_ARCHITECTURE)\.md$/,
  /migration/i,
];

/** Returns the changed paths that make a PR high risk (empty = low risk). */
function highRiskPaths(paths) {
  return paths.filter(p => HIGH_RISK.some(rule => rule.test(p)));
}

/**
 * @param {string[]} paths changed files
 * @param {string[]} labels PR labels
 * @returns {{risk: 'low'|'high', reasons: string[], approved: boolean, passes: boolean}}
 */
function classify(paths, labels) {
  const reasons = highRiskPaths(paths);
  // An empty file list can't be judged, so it fails closed.
  const risk = reasons.length > 0 || paths.length === 0 ? 'high' : 'low';
  const approved = labels.includes('owner-approved');
  return { risk, reasons, approved, passes: risk === 'low' || approved };
}

module.exports = { classify, highRiskPaths, HIGH_RISK };

if (require.main === module) {
  // Usage: node scripts/riskPaths.js <files.txt> <labels-json>
  const fs = require('node:fs');
  const paths = fs
    .readFileSync(process.argv[2], 'utf8')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
  const labels = JSON.parse(process.argv[3] || '[]');
  const result = classify(paths, labels);
  process.stdout.write(JSON.stringify(result) + '\n');
}
