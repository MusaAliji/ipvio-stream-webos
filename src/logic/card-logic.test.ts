import { describe, expect, it } from 'vitest';
import { initialsOf } from './card-logic';

describe('initialsOf', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf('Das Erste HD')).toBe('DE');
  });

  it('takes two letters of a single word', () => {
    expect(initialsOf('arte')).toBe('AR');
  });

  it('ignores punctuation and keeps letters of any script', () => {
    expect(initialsOf('DE | Sky Cinema')).toBe('DS');
    expect(initialsOf('Россия 1')).toBe('Р1');
  });

  it('is a question mark when nothing is left', () => {
    expect(initialsOf(' - ')).toBe('?');
  });
});
