import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderList, renderNumbered, renderTemplate } from '../../src/utils/template.ts';

test('renderTemplate replaces known tokens and leaves unknown ones visible', () => {
  const output = renderTemplate('Hello {{NAME}} {{MISSING}}', { NAME: 'world' });
  assert.equal(output, 'Hello world {{MISSING}}');
});

test('renderTemplate does not treat replacement values as templates', () => {
  const output = renderTemplate('{{A}}', { A: '{{B}}' });
  assert.equal(output, '{{B}}');
});

test('list renderers', () => {
  assert.equal(renderList(['a', 'b']), '- a\n- b');
  assert.equal(renderNumbered(['a', 'b']), '1. a\n2. b');
});
