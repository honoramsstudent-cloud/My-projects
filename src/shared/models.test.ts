import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FALLBACK_MODEL_IDS,
  GENERATION_EFFORT_LEVELS,
  STUDIO_CONNECTORS,
  estimateTokenCount,
  filterModels,
  mergeLiveModels,
  resolveEffortSpec,
  sanitizeConversationTitle,
  validateChatPayload,
} from './models';

test('mergeLiveModels enriches known models and preserves any new upstream model', () => {
  const models = mergeLiveModels(['claude-opus-5.5', 'gemini-4-carbon', 'nova-next-1']);
  assert.equal(models.length, 3);
  assert.equal(models[0].name, 'Claude Opus 5.5');
  assert.equal(models[0].family, 'Anthropic');
  assert.equal(models[1].contextWindow, '1M');
  assert.equal(models[2].id, 'nova-next-1');
  assert.equal(models[2].family, 'Autre');
});

test('mergeLiveModels deduplicates and ignores empty strings', () => {
  const models = mergeLiveModels(['qwen4-max', ' ', 'qwen4-max']);
  assert.equal(models.length, 1);
  assert.equal(models[0].id, 'qwen4-max');
});

test('filterModels filters by family and search query', () => {
  const all = mergeLiveModels(FALLBACK_MODEL_IDS);
  const anthropic = filterModels(all, 'Anthropic', '');
  assert.equal(anthropic.length, 2);

  const deepseek = filterModels(all, 'Tous', 'flash');
  assert.equal(deepseek.length, 1);
  assert.equal(deepseek[0].id, 'deepseek-v4.1-flash-1017');
});

test('generation effort lineage exposes 5 tiers and defaults to ultra deep reasoning', () => {
  assert.deepEqual(
    GENERATION_EFFORT_LEVELS.map((e) => e.id),
    ['faible', 'moyen', 'eleve', 'extra', 'ultra'],
  );
  assert.equal(resolveEffortSpec().id, 'ultra');
  assert.equal(resolveEffortSpec('ultra').upstreamEffort, 'high');
  assert.equal(resolveEffortSpec('ultra').recommendedMaxTokens, 8192);
  assert.equal(resolveEffortSpec('faible').upstreamEffort, 'low');
  assert.ok(STUDIO_CONNECTORS.length >= 4);
});

test('validateChatPayload rejects unknown model, invalid role, and oversized content', () => {
  const allowed = new Set(FALLBACK_MODEL_IDS);

  const unknown = validateChatPayload(
    { model: 'evil-model', messages: [{ role: 'user', content: 'Bonjour' }] },
    allowed,
  );
  assert.equal(unknown.ok, false);

  const badRole = validateChatPayload(
    { model: 'claude-opus-5.5', messages: [{ role: 'tool_admin', content: 'Bonjour' }] },
    allowed,
  );
  assert.equal(badRole.ok, false);

  const defaultsOnly = validateChatPayload(
    { model: 'claude-opus-5.5', messages: [{ role: 'user', content: 'Test rapide' }] },
    allowed,
  );
  assert.equal(defaultsOnly.ok, true);
  if (defaultsOnly.ok) {
    assert.equal(defaultsOnly.data.max_tokens, 4096);
    assert.equal(defaultsOnly.data.reasoning_effort, 'high');
  }

  const valid = validateChatPayload(
    {
      model: 'gpt-6.3-astra',
      messages: [{ role: 'user', content: 'Explique le fonctionnement du routage API.' }],
      temperature: 4.5,
      max_tokens: 99999,
      stream: true,
      reasoning_effort: 'high',
    },
    allowed,
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.temperature, 2);
    assert.equal(valid.data.max_tokens, 8192);
    assert.equal(valid.data.stream, true);
    assert.equal(valid.data.reasoning_effort, 'high');
  }
});

test('sanitizeConversationTitle and estimateTokenCount behave deterministically', () => {
  assert.equal(sanitizeConversationTitle('   '), 'Nouvelle conversation');
  assert.equal(sanitizeConversationTitle('Analyse\n   architecturale'), 'Analyse architecturale');
  assert.equal(estimateTokenCount(''), 0);
  assert.equal(estimateTokenCount('Bonjour le monde'), 4);
});
