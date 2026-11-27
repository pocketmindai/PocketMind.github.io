import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMarkdown, sanitizeHref} from './markdown';
import {chunkText, retrieveRelevantChunks, buildAugmentedPrompt} from './rag';
import {exportChatAsJson, exportChatAsTxt, parseImportedChat} from './exportImport';
import {classifyRuntimeError, DEFAULT_MODEL_ID} from '../config/models';
import type {AttachedDocument, ChatSession} from '../types/chat';

test('parseMarkdown parses headings, lists, bold, inline code, and fenced code safely', () => {
  const input = [
    '# Local Setup',
    '',
    'Run **offline** with `npm run build` and [link](javascript:alert(1)).',
    '',
    '- First item',
    '- Second item',
    '',
    '```ts',
    'const x = 42;',
    '```',
  ].join('\n');

  const ast = parseMarkdown(input);
  assert.equal(ast[0].type, 'heading');
  assert.equal(ast[1].type, 'paragraph');
  assert.equal(ast[2].type, 'list');
  assert.equal(ast[3].type, 'code');
  if (ast[3].type === 'code') {
    assert.equal(ast[3].language, 'ts');
    assert.equal(ast[3].code, 'const x = 42;');
  }
  assert.equal(sanitizeHref('javascript:alert(1)'), '#');
  assert.equal(sanitizeHref('https://example.com'), 'https://example.com');
});

test('chunkText and retrieveRelevantChunks rank matching local excerpts accurately', () => {
  const sampleText = [
    'Section 1: Resetting the router. Unplug the power cable for 30 seconds and hold the reset pin.',
    'Section 2: Battery care. Keep lithium batteries between 20% and 80% charge for longest lifespan.',
    'Section 3: Passport renewal form DS-82 requires a recent 2x2 photo and previous passport booklet.',
  ].join('\n\n');

  const chunks = chunkText('doc-1', 'guide.txt', sampleText, 120, 20);
  assert.ok(chunks.length >= 2);

  const doc: AttachedDocument = {
    id: 'doc-1',
    name: 'guide.txt',
    sizeBytes: sampleText.length,
    charCount: sampleText.length,
    chunks,
    addedAt: Date.now(),
  };

  const results = retrieveRelevantChunks('What form is needed for passport renewal?', [doc], 2);
  assert.ok(results.length >= 1);
  assert.ok(results[0].chunk.text.includes('DS-82'));

  const augmented = buildAugmentedPrompt('What form is needed?', results);
  assert.ok(augmented.includes('[Excerpt 1 from "guide.txt"]'));
  assert.ok(augmented.includes('Question: What form is needed?'));
});

test('export and import round-trip works for both .json and .txt chats', () => {
  const session: ChatSession = {
    id: 'chat-orig',
    title: 'Battery Troubleshooting',
    createdAt: 1700000000000,
    updatedAt: 1700000010000,
    modelId: DEFAULT_MODEL_ID,
    documents: [],
    messages: [
      {id: 'm1', role: 'user', content: 'Why is my laptop battery draining?', createdAt: 1700000001000},
      {id: 'm2', role: 'assistant', content: 'Check background CPU usage.', createdAt: 1700000002000},
    ],
  };

  const jsonOut = exportChatAsJson(session);
  const reimportedJson = parseImportedChat(jsonOut, 'battery.json');
  assert.equal(reimportedJson.title, 'Battery Troubleshooting');
  assert.equal(reimportedJson.messages.length, 2);
  assert.notEqual(reimportedJson.id, session.id);

  const txtOut = exportChatAsTxt(session);
  const reimportedTxt = parseImportedChat(txtOut, 'battery.txt');
  assert.equal(reimportedTxt.title, 'Battery Troubleshooting');
  assert.equal(reimportedTxt.messages.length, 2);
  assert.equal(reimportedTxt.messages[1].role, 'assistant');
});

test('classifyRuntimeError suggests smaller model on memory or WebGPU failures', () => {
  const oom = classifyRuntimeError(
    new Error('WebGPU out of memory during buffer allocation'),
    'onnx-community/Qwen2.5-1.5B-Instruct',
    true,
  );
  assert.equal(oom.suggestedModelId, 'HuggingFaceTB/SmolLM2-360M-Instruct');
  assert.ok(oom.message.includes('SmolLM2 360M'));

  const noGpu = classifyRuntimeError(new Error('No WebGPU adapter found'), DEFAULT_MODEL_ID, false);
  assert.ok(noGpu.message.includes('WASM'));
});
