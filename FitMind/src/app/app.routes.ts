import { Routes } from '@angular/router';
import { AdminGuard } from '../guards/admin.guard';
import { AuthGuard } from '../guards/auth.guard';

const pot = () => import('./components/pot/pot').then(m => m.PotComponent);

// Každá obrazovka sa sťahuje, až keď ju treba; ostatné si potichu dotiahne PreloadAllModules (app.config.ts).
export const routes: Routes = [
    // fit-mind.sk/ is the static landing page (landing/index.html); inside the app the root opens the dashboard
    { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    { path: 'ukazka', redirectTo: 'dashboard' },   // ukážka bez registrácie, zapína ju demo/demo-mode.ts
    { path: 'login', loadComponent: () => import('./components/login/login').then(m => m.LoginComponent) },
    { path: 'register', loadComponent: () => import('./components/register/register').then(m => m.RegisterComponent) },
    { path: 'complete-profile', loadComponent: () => import('./components/complete-profile/complete-profile').then(m => m.CompleteProfileComponent) },
    { path: 'dashboard', loadComponent: () => import('./components/dashboard/dashboard').then(m => m.DashboardComponent), canActivate: [AuthGuard] },
    { path: 'piechart', loadComponent: () => import('./components/piechart/piechart').then(m => m.Piechart), canActivate: [AdminGuard] },
    { path: 'sukromie', loadComponent: () => import('./components/privacy/privacy').then(m => m.PrivacyComponent) },
    // odkaz od kuchára otvára statická stránka landing/hrniec; appka ho vie tiež (staršia nainštalovaná verzia, uloženie do denníka)
    { path: 'varim', loadComponent: pot },
    { path: 'hrniec', loadComponent: pot },
    { path: 'en/pot', loadComponent: pot, data: { lang: 'en' } },
    { path: 'review', loadComponent: () => import('./reviews/reviews').then(m => m.Reviews) },
    { path: 'jedalnicek', loadComponent: () => import('./components/jedalnicek/jedalnicek').then(m => m.JedalnicekComponent), canActivate: [AuthGuard] },
    { path: 'training', loadComponent: () => import('./components/training/training').then(m => m.Training), canActivate: [AuthGuard] },
    { path: 'ai-chat', loadComponent: () => import('./components/ai-chat/ai-chat').then(m => m.AiChatComponent), canActivate: [AuthGuard] },
    { path: 'settings', loadComponent: () => import('./components/settings/settings').then(m => m.SettingsComponent), canActivate: [AuthGuard] },
    { path: 'payment-success', loadComponent: () => import('./components/payment-success/payment-success').then(m => m.PaymentSuccessComponent), canActivate: [AuthGuard] },

    { path: '**', redirectTo: 'dashboard' }
];