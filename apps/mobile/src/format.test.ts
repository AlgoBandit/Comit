import { describe, expect, it } from 'vitest';
import { formatMoney, minorToInput, parseMoney } from './format';

describe('money input', () => {
  it('parses amounts into minor units without float errors', () => {
    expect(parseMoney('45', 'EUR')).toBe(4500);
    expect(parseMoney('45,5', 'EUR')).toBe(4550);
    expect(parseMoney('0.29', 'EUR')).toBe(29); // 0.29 * 100 is 28.999… in floats
    expect(parseMoney('1200', 'JPY')).toBe(1200);
    expect(parseMoney(' 3.105 ', 'KWD')).toBe(3105);
  });
  it('rejects anything that is not a plain amount', () => {
    for (const bad of ['', '-1', '1.234', '12a', '1e3', '1.5', '1,2,3']) {
      expect(parseMoney(bad, bad === '1.5' ? 'JPY' : 'EUR'), bad).toBeNull();
    }
  });
  it('round-trips through the edit field and formats for display', () => {
    expect(minorToInput(4550, 'EUR')).toBe('45.50');
    expect(minorToInput(5, 'EUR')).toBe('0.05');
    expect(minorToInput(1200, 'JPY')).toBe('1200');
    expect(parseMoney(minorToInput(123456, 'EUR'), 'EUR')).toBe(123456);
    expect(formatMoney(4550, 'EUR')).toBe('€45.50');
  });
});
