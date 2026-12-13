// Measures extraction on evaluation/extraction.jsonl (synthetic cases) against the configured provider.
import { readFileSync } from 'node:fs';
import { checkSuggestion } from '@commit/core';
import { createAiProvider } from '../dist/ai/ai.provider.js';
import { loadConfig } from '../dist/config.js';

const provider = createAiProvider(loadConfig());
if (!provider) {
  console.error('Not run: OPENAI_API_KEY and OPENAI_MODEL are not set in services/backend/.env.');
  process.exit(2);
}
const cases = readFileSync(new URL('../../../evaluation/extraction.jsonl', import.meta.url), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));

const samePerson = (a, b) => {
  if (!a || !b) return !a && !b;
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x.includes(y) || y.includes(x);
};
const matches = (s, e) =>
  s.direction === e.direction &&
  samePerson(s.personName, e.person) &&
  (e.amountMinor === undefined || s.amount?.minor === e.amountMinor) &&
  (e.currency === undefined || s.amount?.currency === e.currency) &&
  (e.date === undefined || s.deadlineDate === e.date) &&
  (e.time === undefined || s.deadlineTime === e.time);

let predicted = 0;
let expected = 0;
let correct = 0;
let rejected = 0;
let failed = 0;
for (const c of cases) {
  expected += c.expect.length;
  try {
    const raw = await provider.extract(c.text, { today: '2026-12-14', timezone: 'Europe/Berlin' });
    const kept = raw.suggestions.map((s) => checkSuggestion(s, c.text)).filter(Boolean);
    rejected += raw.suggestions.length - kept.length;
    const left = [...c.expect];
    let hit = 0;
    for (const s of kept) {
      const i = left.findIndex((e) => matches(s, e));
      if (i >= 0) {
        left.splice(i, 1);
        hit++;
      }
    }
    predicted += kept.length;
    correct += hit;
    const ok = hit === c.expect.length && kept.length === hit;
    console.log(
      `${ok ? 'ok  ' : 'MISS'} ${c.id}: expected ${c.expect.length}, suggested ${kept.length}, correct ${hit}`,
    );
  } catch (err) {
    failed++;
    console.log(`FAIL ${c.id}: ${err instanceof Error ? err.message : 'error'}`);
  }
}
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : 'n/a');
console.log(
  `\ncases ${cases.length}, failed calls ${failed}, rejected by the server check ${rejected}`,
);
console.log(
  `precision ${pct(correct, predicted)} (${correct}/${predicted}), recall ${pct(correct, expected)} (${correct}/${expected})`,
);
