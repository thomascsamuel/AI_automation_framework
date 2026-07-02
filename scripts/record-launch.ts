#!/usr/bin/env npx tsx
/**
 * record-launch.ts — Smart recorder launcher
 *
 * Usage:
 *   npm run record TC-00003
 *   npm run record TC-00003 DEMOQA
 *   npm run record test_cases_web/DEMOQA/practice_form_feature/TC-00003.ts
 *
 * If only a TC ID is given, this script walks test_cases_web/ to find the file.
 * Optionally pass a project name to narrow the search.
 */

import { execSync, spawnSync, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');
const TEST_WEB_DIR = path.join(ROOT, 'test_cases_web');

const args = process.argv.slice(2);
const rawArg = args[0];

if (!rawArg) {
  console.log('\n📹  Midscene Recorder Launcher');
  console.log('─'.repeat(42));
  console.log('Usage:');
  console.log('  npm run record TC-00003');
  console.log('  npm run record TC-00003 DEMOQA');
  console.log('  npm run record test_cases_web/DEMOQA/practice_form_feature/TC-00003.ts\n');

  // List discovered test IDs
  const files = walkTs(TEST_WEB_DIR);
  if (files.length) {
    console.log('Available test files:');
    files.forEach(f => {
      const rel = path.relative(ROOT, f);
      console.log(`  • ${rel}`);
    });
  }
  console.log();
  process.exit(0);
}

// ── If a full path was passed, use it directly ─────────────────────────────
let resolvedFile: string;

if (rawArg.endsWith('.ts') || rawArg.includes('/')) {
  resolvedFile = path.isAbsolute(rawArg) ? rawArg : path.resolve(ROOT, rawArg);
} else {
  // Search by TC ID (case-insensitive), optionally filtered by project name
  const tcId = rawArg.toUpperCase();
  const projectFilter = (args[1] || '').toUpperCase();

  const files = walkTs(TEST_WEB_DIR);
  const matches = files.filter(f => {
    const base = path.basename(f, '.ts').toUpperCase();
    const matchesTc = base === tcId;
    const matchesProject = !projectFilter || f.toUpperCase().includes(projectFilter);
    return matchesTc && matchesProject;
  });

  if (matches.length === 0) {
    console.error(`\n❌ No test file found for ID: ${tcId}${projectFilter ? ` in project: ${projectFilter}` : ''}`);
    console.error(`   Run 'npm run record' with no args to see all available files.\n`);
    process.exit(1);
  }

  if (matches.length > 1) {
    console.log(`\n⚠️  Multiple matches found for ${tcId}. Pass a project name to narrow:\n`);
    matches.forEach(f => console.log(`  • ${path.relative(ROOT, f)}`));
    console.log('\nExample: npm run record TC-00003 DEMOQA\n');
    process.exit(1);
  }

  resolvedFile = matches[0];
}

// Verify the file exists (warn, don't fail — server will create it)
const relPath = path.relative(ROOT, resolvedFile);
console.log(`\n📹  Starting recorder for: ${relPath}`);
console.log('─'.repeat(55));
console.log('  1. Extension must be loaded in Chrome (chrome://extensions)');
console.log('  2. Navigate to your target URL in Chrome');
console.log('  3. The Midscene widget will appear — start interacting!');
console.log('  4. Press Ctrl+C here to stop the server when done.');

// ── Kill any existing server on port 9876 ───────────────────────────────
try {
  const pids = execSync('lsof -ti:9876 2>/dev/null || true').toString().trim();
  if (pids) {
    pids.split('\n').filter(Boolean).forEach(pid => {
      try { execSync(`kill -9 ${pid} 2>/dev/null`); } catch (_) {}
    });
    console.log('  ↺  Stopped previous recorder server on :9876');
    // Give the OS a moment to release the port
    spawnSync('sleep', ['0.4']);
  }
} catch (_) {}

// ── Launch recorder-server.ts ──────────────────────────────────────────
console.log();
const serverScript = path.join(ROOT, 'scripts', 'recorder-server.ts');

const child = spawn('npx', ['tsx', serverScript, relPath], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: false,
});

child.on('exit', (code) => process.exit(code ?? 0));

// ── Helpers ────────────────────────────────────────────────────────────────
function walkTs(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTs(full));
    } else if (entry.isFile() && full.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}
