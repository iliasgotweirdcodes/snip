import { describe, expect, it } from 'vitest';
import { generateCode } from './code';

describe('generateCode', () => {
  it('returns seven alphanumeric characters', () => {
    for (let index = 0; index < 100; index += 1) {
      const code = generateCode();
      expect(code).toHaveLength(7);
      expect(code).toMatch(/^[A-Za-z0-9]{7}$/);
    }
  });
});
