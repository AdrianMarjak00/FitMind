import { expect, it, vi } from 'vitest';
import { lostWrites, queued, unsentWrites } from '../src/app/services/queued';

it('zápis odmietnutý až po „uložené“ sa ohlási, včasná chyba ide rovno obrazovke', async () => {
  const lost: unknown[] = [], sub = lostWrites.subscribe(e => lost.push(e));
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await expect(queued(Promise.reject(new Error('hneď')))).rejects.toThrow('hneď');
  expect(lost).toHaveLength(0);
  let fail!: (e: Error) => void;
  await queued(new Promise((_, no) => { fail = no; }), 5);
  expect(unsentWrites()).toBe(1);
  fail(new Error('neskoro'));
  await new Promise(r => setTimeout(r, 5));
  expect(lost.map(e => (e as Error).message)).toEqual(['neskoro']);
  expect(unsentWrites()).toBe(0);
  sub.unsubscribe(); quiet.mockRestore();
});
