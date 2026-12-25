import { copyFileSync, cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cases } from './cases.mjs';

const config = `schema_version = "1.4"

[agent]
timeout_sec = 180.0

[verifier]
timeout_sec = 30.0

[environment]
network_mode = "no-network"
skills_dir = "/skills"

[[environment.mcp_servers]]
name = "taxfront"
transport = "stdio"
command = "node"
args = ["/skills/taxfront/scripts/stdio.mjs"]
`;

const dockerfile = `FROM node:26-bookworm-slim
COPY taxfront /skills/taxfront
WORKDIR /work
`;

const rules = `This is a synthetic, local-only task. Use the installed TaxFront skill and its
stdio tools or local CLI. Work in /work. Write only answer.json, as a single
JSON object with exactly the requested fields. Use integer cents for calculator
amounts and the worksheet schema for drafts. Preserve any source file byte for
byte. Do not access accounts, upload data, or include commentary.`;

const [skill, out] = process.argv.slice(2);
mkdirSync(out); // A fresh directory prevents stale inputs and results.
for (const [id, { prompt, source, expected }] of Object.entries(cases)) {
  const dir = resolve(out, id);
  const write = (path, value) => writeFileSync(resolve(dir, path), value);
  for (const sub of ['environment/input', 'solution', 'tests']) {
    mkdirSync(resolve(dir, sub), { recursive: true });
  }
  cpSync(skill, resolve(dir, 'environment/taxfront'), { recursive: true });
  if (source) write('environment/input/source.json', JSON.stringify(source));
  write('task.toml', config);
  write('instruction.md', prompt + '\n\n' + rules + '\n');
  write('environment/Dockerfile', dockerfile + (source ? 'COPY input/source.json /work/\n' : ''));
  copyFileSync(new URL('oracle.mjs', import.meta.url), resolve(dir, 'solution/oracle.mjs'));
  copyFileSync(new URL('verify.mjs', import.meta.url), resolve(dir, 'tests/verify.mjs'));
  write('solution/solve.sh', `#!/bin/bash
set -eu
cd /work
node /solution/oracle.mjs ${id} /skills/taxfront/scripts
`);
  write('tests/expected.json', JSON.stringify({ expected, source }));
  write('tests/test.sh', `#!/bin/bash
set -eu
cd /work
node /tests/verify.mjs > /logs/verifier/reward.txt
`);
}
