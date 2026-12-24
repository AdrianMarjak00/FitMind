import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { expect, it, vi } from 'vitest';
import { DeleteAccount } from '../src/app/components/settings/delete-account/delete-account';
import { AuthService } from '../src/app/services/auth.service';
import { FitDataService } from '../src/app/services/fit-data.service';

it('zmazanie účtu prizná, keď sa údaje zmazali a účet nie, a dá sa dokončiť', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => { });
  let fail: 'password' | 'account' | 'limit' | '' = 'password';
  const close = vi.fn();
  const auth = {
    needsPassword: () => true,
    deleteAccount: async (_password: string, deleteData: (uid: string) => Promise<void>) => {
      if (fail === 'password') throw { code: 'auth/wrong-password' };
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
  expect(dialog.error()).toContain('chvíľu počkaj');

  fail = '';
  await dialog.remove();
  expect(close).toHaveBeenCalledWith(true);
});
