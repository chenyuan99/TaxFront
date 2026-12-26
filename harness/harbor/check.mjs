import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { cases } from './cases.mjs';

const [tasks, jobs] = process.argv.slice(2);
const byName = (a, b) => a.localeCompare(b);
const ids = Object.keys(cases).toSorted(byName);
assert.equal(ids.length, 10);
assert.deepEqual(readdirSync(tasks).toSorted(byName), ids);

function checkLocal(id) {
  const dir = resolve(tasks, id);
  const { expected, wrong, source } = cases[id];
  const root = mkdtempSync(join(tmpdir(), 'check-harbor-'));
  const cwd = join(root, 'work');
  const file = join(cwd, 'answer.json');
  function verify(score) {
    const result = execFileSync(process.execPath, [join(dir, 'tests/verify.mjs')], { cwd, encoding: 'utf8' });
    assert.equal(result.trim(), score, id);
  }
  try {
    cpSync(join(dir, 'environment/input'), cwd, { recursive: true });
    verify('0');
    writeFileSync(file, '{');
    verify('0');
    writeFileSync(file, JSON.stringify({ ...expected, ...wrong }));
    verify('0');
    rmSync(file);
    execFileSync(process.execPath, [join(dir, 'solution/oracle.mjs'), id,
      join(dir, 'environment/taxfront/scripts')], { cwd });
    verify('1');
    writeFileSync(join(cwd, 'extra.json'), '{}');
    verify('0');
    rmSync(join(cwd, 'extra.json'));
    if (source) {
      writeFileSync(join(cwd, 'source.json'), '{}');
      verify('0');
    }
    console.log(id, 'passed local controls');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function checkJob(agent, score) {
  const dir = resolve(jobs, agent);
  const seen = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const trial = join(dir, entry.name);
    const result = JSON.parse(readFileSync(join(trial, 'result.json')));
    assert.ok(!result.exception_info, entry.name + ' failed');
    assert.equal(result.verifier_result?.rewards?.reward, score, entry.name);
    seen.push(result.task_name);
  }
  assert.deepEqual(seen.toSorted(byName), ids);
  console.log(agent, seen.length, 'unique successful trials with reward', score);
}

if (jobs) {
  checkJob('oracle', 1);
  checkJob('nop', 0);
} else {
  for (const id of ids) checkLocal(id);
}
