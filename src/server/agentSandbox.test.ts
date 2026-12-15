import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  executeEditorTool,
  executeSandboxedBash,
  resolveWorkspacePath,
  truncateOutput,
  validateBashCommand,
} from './agentSandbox';

function makeTempWorkspace(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aetheris-ws-'));
}

test('resolveWorkspacePath isolates files strictly inside workspace/', () => {
  const ws = makeTempWorkspace();
  try {
    const valid = resolveWorkspacePath('src/index.ts', ws);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.relativePath, path.join('src', 'index.ts'));
      assert.ok(valid.fullPath.startsWith(fs.realpathSync(ws) + path.sep));
    }

    const traversal = resolveWorkspacePath('../../etc/passwd', ws);
    assert.equal(traversal.ok, false);

    const outsideAbs = resolveWorkspacePath('/etc/passwd', ws);
    assert.equal(outsideAbs.ok, false);

    const appRoot = resolveWorkspacePath('/app/applet/server.ts', ws);
    assert.equal(appRoot.ok, false);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('validateBashCommand blocks sudo, env leaks, traversal, and outside deletions', () => {
  const ws = makeTempWorkspace();
  try {
    assert.equal(validateBashCommand('sudo apt-get update', ws).ok, false);
    assert.equal(validateBashCommand('rm -rf /tmp/something', ws).ok, false);
    assert.equal(validateBashCommand('rm -rf ../server.ts', ws).ok, false);
    assert.equal(validateBashCommand('cat .env', ws).ok, false);
    assert.equal(validateBashCommand('printenv', ws).ok, false);

    assert.equal(validateBashCommand('npm install lodash', ws).ok, true);
    assert.equal(validateBashCommand('node index.js', ws).ok, true);
    assert.equal(validateBashCommand('rm temp.txt', ws).ok, true);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('executeSandboxedBash runs inside workspace/, scrubs secrets, truncates output, and enforces timeout', async () => {
  const ws = makeTempWorkspace();
  process.env.ANTHROPIC_API_KEY = 'secret-test-key-must-not-leak';
  try {
    const pwdCheck = await executeSandboxedBash('pwd && echo ok', { baseDir: ws });
    assert.equal(pwdCheck.ok, true);
    assert.ok(pwdCheck.output.includes(fs.realpathSync(ws)));

    const leakCheck = await executeSandboxedBash('echo "KEY=$ANTHROPIC_API_KEY"', { baseDir: ws });
    assert.equal(leakCheck.ok, true);
    assert.equal(leakCheck.output.includes('secret-test-key-must-not-leak'), false);

    const timeoutCheck = await executeSandboxedBash('sleep 2', { baseDir: ws, timeoutMs: 250 });
    assert.equal(timeoutCheck.ok, false);
    assert.equal(timeoutCheck.timedOut, true);

    const truncated = truncateOutput('x'.repeat(15000), 1000);
    assert.equal(truncated.truncated, true);
    assert.ok(truncated.output.length <= 1000);
    assert.match(truncated.output, /tronqués/);
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('executeEditorTool supports create, view, str_replace, insert, and undo_edit inside workspace/', () => {
  const ws = makeTempWorkspace();
  const undo = new Map<string, string[]>();
  try {
    const created = executeEditorTool(
      { command: 'create', path: 'app.js', file_text: 'const x = 1;\nconsole.log(x);' },
      undo,
      { baseDir: ws },
    );
    assert.equal(created.ok, true);

    const viewed = executeEditorTool({ command: 'view', path: 'app.js' }, undo, { baseDir: ws });
    assert.equal(viewed.ok, true);
    assert.match(viewed.output, /1: const x = 1;/);

    const replaced = executeEditorTool(
      { command: 'str_replace', path: 'app.js', old_str: 'const x = 1;', new_str: 'const x = 42;' },
      undo,
      { baseDir: ws },
    );
    assert.equal(replaced.ok, true);
    assert.match(fs.readFileSync(path.join(ws, 'app.js'), 'utf8'), /const x = 42;/);

    const undone = executeEditorTool({ command: 'undo_edit', path: 'app.js' }, undo, { baseDir: ws });
    assert.equal(undone.ok, true);
    assert.match(fs.readFileSync(path.join(ws, 'app.js'), 'utf8'), /const x = 1;/);

    const escaped = executeEditorTool({ command: 'view', path: '../package.json' }, undo, { baseDir: ws });
    assert.equal(escaped.ok, false);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});
