import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConditionedMessages,
  extractPrimaryArtifact,
  extractThinkSections,
  resolveModelTheme,
} from './modelThemes';

test('resolveModelTheme maps all 10 live model IDs to their native workspace theme', () => {
  assert.equal(resolveModelTheme('claude-opus-5.5').interfaceName, 'Claude');
  assert.equal(resolveModelTheme('claude-opus-5.5').layoutVariant, 'claude');
  assert.equal(resolveModelTheme('claude-fable-5.2').supportsArtifacts, true);
  assert.equal(resolveModelTheme('gpt-6.3-astra').interfaceName, 'ChatGPT');
  assert.equal(resolveModelTheme('gpt-6.3-astra').layoutVariant, 'chatgpt');
  assert.ok((resolveModelTheme('gpt-6.3-astra').capabilities?.length || 0) >= 3);
  assert.ok((resolveModelTheme('gpt-6.3-astra').limitations?.length || 0) >= 3);
  assert.equal(resolveModelTheme('gpt-6.2-sol').supportsCanvas, true);
  assert.equal(resolveModelTheme('gemini-4-carbon').interfaceName, 'Gemini');
  assert.equal(resolveModelTheme('gemini-4-carbon').layoutVariant, 'gemini');
  assert.equal(resolveModelTheme('gemini-4-carbon').contextLimitLabel, '1M');
  assert.equal(resolveModelTheme('deepseek-v4.1-flash-1017').interfaceName, 'DeepSeek');
  assert.equal(resolveModelTheme('deepseek-v4.1-flash-1017').layoutVariant, 'deepseek');
  assert.equal(resolveModelTheme('qwen4-max').interfaceName, 'Qwen Chat');
  assert.equal(resolveModelTheme('glm-5.4').interfaceName, 'ChatGLM');
  assert.equal(resolveModelTheme('kimi-k3.1-pro').interfaceName, 'Kimi');
  assert.equal(resolveModelTheme('minimax-m4').interfaceName, 'MiniMax');
});

test('extractThinkSections parses complete and streaming think blocks', () => {
  const streaming = extractThinkSections('<think>Étape 1 : analyser');
  assert.equal(streaming.isThinkingOpen, true);
  assert.equal(streaming.thinking, 'Étape 1 : analyser');

  const complete = extractThinkSections('<think>Calcul intermédiaire</think>\n\nRéponse finale.');
  assert.equal(complete.isThinkingOpen, false);
  assert.equal(complete.thinking, 'Calcul intermédiaire');
  assert.equal(complete.answer, 'Réponse finale.');
});

test('extractPrimaryArtifact detects substantial code and previewable HTML', () => {
  const sample = 'Voici le composant :\n```html\n<div>Bonjour</div>\n```\nFin.';
  const artifact = extractPrimaryArtifact(sample);
  assert.ok(artifact);
  assert.equal(artifact.language, 'html');
  assert.equal(artifact.isPreviewableHtml, true);
});

test('buildConditionedMessages combines effort directive, connectors, style, and contexts', () => {
  const gptTheme = resolveModelTheme('gpt-6.3-astra');
  assert.equal(gptTheme.supportsDocumentContext, true);
  assert.equal(resolveModelTheme('deepseek-v4.1-flash-1017').supportsDocumentContext, true);

  const msgs = buildConditionedMessages({
    effortDirective: 'Effort Ultra maximal.',
    connectorInstructions: ['Connecteur Code & Audit actif.', 'Connecteur JSON actif.'],
    styleInstruction: 'Style concis.',
    history: [{ role: 'user', content: 'Précédent' }],
    userPrompt: 'Résume.',
    attachedDocument: 'Contenu confidentiel',
    fetchedWebContext: 'Article technique vérifié',
  });
  assert.equal(msgs[0].role, 'system');
  assert.match(msgs[0].content, /Effort Ultra maximal/);
  assert.match(msgs[0].content, /Connecteur Code & Audit/);
  assert.match(msgs[0].content, /Style concis/);
  assert.equal(msgs[2].role, 'user');
  assert.match(msgs[2].content, /Contenu confidentiel/);
  assert.match(msgs[2].content, /Article technique vérifié/);
});
