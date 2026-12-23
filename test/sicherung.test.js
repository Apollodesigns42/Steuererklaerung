import test from 'node:test';
import assert from 'node:assert/strict';
import { verschluessle, entschluessle } from '../src/sicherung.js';
import { zahl } from '../src/ui/format.js';

test('Sicherung: hin und zurück, falsches Passwort scheitert', async () => {
  const b = await verschluessle('{"ä":1}', 'geheim');
  assert.ok(!b.includes('"ä"'));
  assert.equal(await entschluessle(b, 'geheim'), '{"ä":1}');
  await assert.rejects(entschluessle(b, 'falsch'), /Passwort/);
});
test('Deutsche und englische Zahleneingabe', () => {
  for (const [s, w] of [['1.234,56', 1234.56], ['1234,5', 1234.5], ['1.234', 1234], ['12.5', 12.5], ['1234.56', 1234.56], ['1.234.567', 1234567], ['1 200 €', 1200], ['', 0], ['-5', null], ['abc', null], ['1,2,3', null]]) assert.equal(zahl(s), w, s);
});
