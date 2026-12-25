import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { afterEach, expect, it, vi } from 'vitest';
import { DeleteAccount } from '../src/app/components/settings/delete-account/delete-account';
import { AuthService } from '../src/app/services/auth.service';
import { FitDataService } from '../src/app/services/fit-data.service';

const deleteUser = vi.hoisted(() => vi.fn());
vi.mock('@angular/fire/auth', () => ({
  Auth: class { }, GoogleAuthProvider: class { }, OAuthProvider: class { addScope() { } },
  EmailAuthProvider: { credential: () => ({}) }, authState: () => ({}), deleteUser,
  reauthenticateWithCredential: async () => { }, reauthenticateWithPopup: async () => { }
}));
vi.mock('@angular/fire/firestore', () => ({ Firestore: class { } }));

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

it('krátky výpadok siete po zmazaní údajov nenechá prázdny účet', async () => {
  vi.useFakeTimers();
  const deleteAccount = AuthService.prototype.deleteAccount, wipe = vi.fn(async () => { });
  const service = { auth: { currentUser: { uid: 'u1', email: 'a@b.sk', providerData: [] } }, needsPassword: () => true } as unknown as AuthService;
  const offline = { code: 'auth/network-request-failed' };
  deleteUser.mockReset().mockRejectedValueOnce(offline).mockResolvedValueOnce(undefined);
  const done = deleteAccount.call(service, 'x', wipe);
  await vi.runAllTimersAsync();
  await done;
  expect(wipe).toHaveBeenCalledTimes(1);
  expect(deleteUser).toHaveBeenCalledTimes(2);

  // iná chyba alebo dlhý výpadok sa neskrýva
  deleteUser.mockReset().mockRejectedValue(offline);
  const failed = expect(deleteAccount.call(service, 'x', wipe)).rejects.toEqual(offline);
  await vi.runAllTimersAsync();
  await failed;
  expect(deleteUser).toHaveBeenCalledTimes(3);
  deleteUser.mockReset().mockRejectedValue({ code: 'auth/requires-recent-login' });
  await expect(deleteAccount.call(service, 'x', wipe)).rejects.toEqual({ code: 'auth/requires-recent-login' });
  expect(deleteUser).toHaveBeenCalledTimes(1);
});

it('zmazanie účtu prizná, keď sa údaje zmazali a účet nie, a dá sa dokončiť', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => { });
  let fail: 'password' | 'offline' | 'account' | 'limit' | '' = 'password';
  const close = vi.fn();
  const auth = {
    needsPassword: () => true,
    deleteAccount: async (_password: string, deleteData: (uid: string) => Promise<void>) => {
      if (fail === 'password') throw { code: 'auth/wrong-password' };
      if (fail === 'offline') throw { code: 'auth/network-request-failed' };
      await deleteData('u1');
      if (fail === 'limit') throw { code: 'auth/too-many-requests' };
      if (fail === 'account') throw { code: 'auth/network-request-failed' };
    }
  };
  const injector = Injector.create({
    providers: [
      { provide: AuthService, useValue: auth },
      { provide: FitDataService, useValue: { deleteAllData: async () => { } } },
      { provide: MatDialogRef, useValue: { close } }
    ]
  });
  const dialog = runInInjectionContext(injector, () => new DeleteAccount());

  await dialog.remove();
  expect(dialog.error()).toContain('Heslo nesedí');
  expect(dialog.started()).toBe(false);

  fail = 'account';
  await dialog.remove();
  expect(dialog.error()).toContain('účet ešte existuje');
  expect(dialog.busy()).toBe(false);
  expect(close).not.toHaveBeenCalled();

  fail = 'limit';
  await dialog.remove();
  expect(dialog.error()).toContain('účet ešte existuje');
  expect(dialog.error()).toContain('Počkaj pár minút');

  // ďalší pokus spadne ešte pred mazaním: povie prečo, ale nezamlčí, že údaje už sú preč
  fail = 'offline';
  await dialog.remove();
  expect(dialog.error()).toMatch(/^Bez internetu.*účet ešte existuje/);
  fail = 'password';
  await dialog.remove();
  expect(dialog.error()).toMatch(/^Heslo nesedí.*účet ešte existuje/);

  fail = '';
  await dialog.remove();
  expect(close).toHaveBeenCalledWith(true);
});
