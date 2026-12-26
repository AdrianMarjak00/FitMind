import { afterEach, expect, it, vi } from 'vitest';
import { authError, bmiText, checkBody, checkPerson, cleanProfile, isEmail } from '../src/app/services/account-check';
import { queued } from '../src/app/services/queued';

const jana: any = { firstName: 'Jana', lastName: 'Nová', age: 30, gender: 'female', height: 168, currentWeight: 65.5, targetWeight: 60 };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('profil prejde len s rozumnými údajmi', () => {
  expect(checkPerson(jana) + checkBody(jana)).toBe('');
  expect(checkPerson({ ...jana, firstName: '   ' })).toContain('meno');
  expect(checkPerson({ ...jana, age: 15 })).toContain('16');
  expect(checkPerson({ ...jana, gender: undefined })).toContain('pohlavie');
  for (const age of [500, -3, 25.5, null, '', 'x']) expect(checkPerson({ ...jana, age: age as any }), String(age)).toContain('Vek');
  for (const height of [0, null, 1.7, 300, '']) expect(checkBody({ ...jana, height: height as any }), String(height)).toContain('Výška');
  for (const w of [0, null, -20, 9000]) {
    expect(checkBody({ ...jana, currentWeight: w as any })).toContain('Aktuálna');
    expect(checkBody({ ...jana, targetWeight: w as any })).toContain('Cieľová');
  }
  expect(cleanProfile({ ...jana, firstName: ' Jana ', age: '30' as any })).toMatchObject({ firstName: 'Jana', age: 30, gender: 'female' });
  expect(bmiText(jana)).toBe('23,2');
  expect(bmiText({ height: 0, currentWeight: 70 })).toBe('–');
});

it('e-mail a chyby prihlásenia', () => {
  expect(['a@b.sk', ' jana.nova@priklad.com ', 'zly-mail', 'a@b', 'a b@c.sk', ''].map(isEmail)).toEqual([true, true, false, false, false, false]);
  expect(authError({ code: 'auth/network-request-failed' }, 'x')).toContain('internet');
  expect(authError({ code: 'auth/invalid-credential' }, 'Nesprávny e-mail alebo heslo.')).toBe('Nesprávny e-mail alebo heslo.');
});

it('bez siete zápis nezdržuje, zamietnutie sa neskryje', async () => {
  vi.useFakeTimers();
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await expect(queued(Promise.reject(new Error('permission')))).rejects.toThrow('permission');
  await expect(queued(Promise.resolve('x'))).resolves.toBeUndefined();

  let fail!: (e: Error) => void;
  const slow = queued(new Promise((_, no) => { fail = no; }));
  await vi.advanceTimersByTimeAsync(6000);
  await expect(slow).resolves.toBeUndefined();
  fail(new Error('neskoro')); // už len do konzoly, nie neošetrená chyba
  await vi.advanceTimersByTimeAsync(0);
  expect(error).toHaveBeenCalledTimes(1);

  vi.stubGlobal('navigator', { onLine: false });
  const off = queued(new Promise(() => undefined));
  await vi.advanceTimersByTimeAsync(60);
  await expect(off).resolves.toBeUndefined();
});
