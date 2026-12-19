const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const WRAPPER = path.join(__dirname, '..', 'guard-bash.sh');
const NODE_DIR = path.dirname(process.execPath);

function run(command, env = {}) {
  const input =
    command === null
      ? 'not json'
      : JSON.stringify({ cwd: os.tmpdir(), tool_input: { command } });
  return spawnSync('/bin/sh', [WRAPPER], {
    input,
    encoding: 'utf8',
    env: { HOME: os.tmpdir(), PATH: `${NODE_DIR}:/usr/bin:/bin`, ...env },
  });
}

describe('guard-bash.sh wrapper', () => {
  it('runs the precise guard when Node is available', () => {
    expect(run('git push origin main').status).toBe(2);
    expect(run('git push -u origin feat/x').status).toBe(0);
    expect(run('git status').status).toBe(0);
  });

  it('fails closed on input the guard cannot read', () => {
    const result = run(null);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/could not read the hook input/);
  });

  it('fails closed when Node starts but the guard crashes', () => {
    const fakeBin = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-node-'));
    fs.writeFileSync(path.join(fakeBin, 'node'), '#!/bin/sh\nexit 1\n', {
      mode: 0o755,
    });
    const result = run('git status', { PATH: `${fakeBin}:/usr/bin:/bin` });
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/exited with status 1/);
  });

  describe('without Node (fallback mode)', () => {
    const noNode = { ARTH_GUARD_NO_NODE: '1' };

    it.each([
      'git push origin main',
      'git push -u origin feat/x',
      'git -C ../x push',
      'npm test && git push --force',
      'gh pr merge 19 --squash',
      'gh api -X PUT repos/o/r/pulls/19/merge',
    ])('blocks %s', command => {
      const result = run(command, noNode);
      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/fallback mode/);
    });

    it.each(['git status', 'npm test', 'gh pr view 19', 'ls -la'])(
      'allows %s',
      command => {
        expect(run(command, noNode).status).toBe(0);
      },
    );
  });
});
