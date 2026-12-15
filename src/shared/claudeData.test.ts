import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLAUDE_DIRECTORY_CONNECTORS,
  CLAUDE_STARTER_CHIPS,
  filterClaudeDirectoryConnectors,
  getClaudeGreeting,
} from './claudeData.ts';

test('getClaudeGreeting switches between Bonjour and Bonsoir by hour and preserves name', () => {
  assert.equal(getClaudeGreeting(10, 'Alex'), 'Bonjour, Alex');
  assert.equal(getClaudeGreeting(17, 'Léa'), 'Bonjour, Léa');
  assert.equal(getClaudeGreeting(18, 'Alex'), 'Bonsoir, Alex');
  assert.equal(getClaudeGreeting(2, 'Alex'), 'Bonsoir, Alex');
  assert.equal(getClaudeGreeting(11), 'Bonjour');
});

test('filterClaudeDirectoryConnectors filters by category and search text', () => {
  const all = filterClaudeDirectoryConnectors(CLAUDE_DIRECTORY_CONNECTORS, 'Tous', '');
  assert.equal(all.length, 12);

  const dev = filterClaudeDirectoryConnectors(CLAUDE_DIRECTORY_CONNECTORS, 'Développement', '');
  assert.equal(dev.length, 3);
  assert.ok(dev.every((c) => c.category === 'Développement'));

  const figma = filterClaudeDirectoryConnectors(CLAUDE_DIRECTORY_CONNECTORS, 'Tous', 'figma');
  assert.equal(figma.length, 1);
  assert.equal(figma[0].id, 'figma');
});

test('CLAUDE_STARTER_CHIPS exposes all 5 interactive starter pills', () => {
  assert.equal(CLAUDE_STARTER_CHIPS.length, 5);
  assert.deepEqual(
    CLAUDE_STARTER_CHIPS.map((c) => c.label),
    ['Écrire', 'Apprendre', 'Code', 'Vie perso', 'Au choix de Claude'],
  );
});
