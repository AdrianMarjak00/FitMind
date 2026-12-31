import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, take } from 'rxjs/operators';
import { AuthService } from '../app/services/auth.service';

/** Prihlásený nemá čo hľadať na prihlásení ani registrácii. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthService).getCurrentUser().pipe(take(1), map(user => user ? router.createUrlTree(['/dashboard']) : true));
};
