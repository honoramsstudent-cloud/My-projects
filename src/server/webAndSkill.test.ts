import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { validateChatPayload } from '../shared/models.ts';
import { buildWorkspaceConnectorSnapshot } from './connectorService.ts';
import {
  executeInstallSkillTool,
  extractGitHubUrlsFromPrompt,
  listInstalledWorkspaceSkills,
  parseGitHubSkillUrl,
} from './skillInstaller.ts';
import {
  isPrivateOrReservedIp,
  shouldAutoGroundWithWeb,
  validatePublicHttpUrl,
} from './webAccess.ts';

test('parseGitHubSkillUrl validates official GitHub skill repos and rejects unsafe inputs', () => {
  const valid = parseGitHubSkillUrl('https://github.com/nextlevelbuilder/ui-ux-pro-max-skill');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.source.owner, 'nextlevelbuilder');
    assert.equal(valid.source.repo, 'ui-ux-pro-max-skill');
    assert.equal(valid.source.slug, 'ui-ux-pro-max-skill');
  }

  const withSub = parseGitHubSkillUrl('https://github.com/acme/repo/tree/main/skills/my-skill');
  assert.equal(withSub.ok, true);
  if (withSub.ok) {
    assert.equal(withSub.source.branch, 'main');
    assert.equal(withSub.source.slug, 'my-skill');
  }

  assert.equal(parseGitHubSkillUrl('http://github.com/acme/repo').ok, false);
  assert.equal(parseGitHubSkillUrl('https://evil.example/acme/repo').ok, false);
  assert.equal(parseGitHubSkillUrl('https://github.com/acme/repo/tree/main/../etc').ok, false);

  const extracted = extractGitHubUrlsFromPrompt(
    'Installe ce skill : https://github.com/nextlevelbuilder/ui-ux-pro-max-skill.',
  );
  assert.deepEqual(extracted, ['https://github.com/nextlevelbuilder/ui-ux-pro-max-skill']);
});

test('executeInstallSkillTool installs markdown skills inside isolated workspace/.claude/skills/', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheris-skill-test-'));
  try {
    const res = await executeInstallSkillTool(
      {
        skill_name: 'pro-audit',
        skill_markdown: `---\nname: pro-audit\ndescription: Audit de sécurité et qualité\n---\n\n# Audit Pro\nToujours vérifier les entrées.`,
      },
      tmpDir,
    );
    assert.equal(res.ok, true);
    assert.ok(fs.existsSync(path.join(tmpDir, '.claude', 'skills', 'pro-audit', 'SKILL.md')));

    const skills = listInstalledWorkspaceSkills(tmpDir);
    assert.equal(skills.length, 1);
    assert.equal(skills[0].name, 'pro-audit');
    assert.equal(skills[0].description, 'Audit de sécurité et qualité');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('validatePublicHttpUrl blocks SSRF targets and allows public HTTPS URLs', async () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('172.16.5.4'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  assert.equal((await validatePublicHttpUrl('http://localhost:3000')).ok, false);
  assert.equal((await validatePublicHttpUrl('http://127.0.0.1:8080')).ok, false);
  assert.equal((await validatePublicHttpUrl('http://169.254.169.254/latest/meta-data')).ok, false);
  assert.equal((await validatePublicHttpUrl('file:///etc/passwd')).ok, false);
  assert.equal((await validatePublicHttpUrl('https://1.1.1.1')).ok, true);
});

test('shouldAutoGroundWithWeb skips conversational prompts and activates on live/URL queries', () => {
  assert.equal(shouldAutoGroundWithWeb('Bonjour'), false);
  assert.equal(shouldAutoGroundWithWeb('Merci beaucoup !'), false);
  assert.equal(shouldAutoGroundWithWeb('https://github.com/vercel/next.js'), true);
  assert.equal(shouldAutoGroundWithWeb('Quelles sont les actualités IA aujourd’hui ?'), true);
});

test('buildWorkspaceConnectorSnapshot lists files and skills inside an isolated workspace', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheris-ws-snap-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'notes.txt'), 'Contenu de test');
    const snap = buildWorkspaceConnectorSnapshot(tmpDir);
    assert.ok(snap.title.includes('1 fichiers'));
    assert.ok(snap.summary.includes('notes.txt'));
    assert.ok(snap.summary.includes('Contenu de test'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('validateChatPayload preserves include_workspace and sanitizes custom_connectors', () => {
  const allowed = new Set(['claude-opus-5.5']);
  const result = validateChatPayload(
    {
      model: 'claude-opus-5.5',
      messages: [{ role: 'user', content: 'Analyse mon dépôt' }],
      include_workspace: true,
      custom_connectors: [
        {
          id: 'conn_1',
          name: 'Docs API',
          kind: 'url',
          targetUrl: 'https://example.com/api',
        },
        {
          id: 'conn_2',
          name: 'Règles',
          kind: 'context',
          instructions: 'Réponds toujours en français concis.',
        },
      ],
    },
    allowed,
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.include_workspace, true);
    assert.equal(result.data.custom_connectors.length, 2);
    assert.equal(result.data.custom_connectors[0].kind, 'url');
    assert.equal(result.data.custom_connectors[1].kind, 'context');
  }
});

