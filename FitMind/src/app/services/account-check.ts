import { UserProfile } from '../models/user-profile.interface';

/** Kontroly spoločné pre registráciu, dokončenie profilu a nastavenia. Vracajú text chyby alebo prázdny reťazec. */
export type ProfileDraft = Partial<UserProfile>;

const between = (value: unknown, min: number, max: number): boolean =>
  value !== null && value !== undefined && value !== '' && Number(value) >= min && Number(value) <= max;

export function checkPerson(p: ProfileDraft): string {
  if (!p.firstName?.trim() || !p.lastName?.trim()) return 'Vyplň meno a priezvisko.';
  if (p.firstName.trim().length > 60 || p.lastName.trim().length > 60) return 'Meno aj priezvisko môžu mať najviac 60 znakov.';
  if (!between(p.age, 0, 100) || !Number.isInteger(Number(p.age))) return 'Vek napíš celým číslom, najviac 100.';
  if (Number(p.age) < 16) return 'Účet si môžeš založiť od 16 rokov.';
  if (!p.gender) return 'Vyber pohlavie, ráta sa podľa neho denný cieľ.';
  return '';
}

export function checkBody(p: ProfileDraft): string {
  if (!between(p.height, 120, 230)) return 'Výška musí byť medzi 120 a 230 cm.';
  if (!between(p.currentWeight, 30, 300)) return 'Aktuálna váha musí byť medzi 30 a 300 kg.';
  if (!between(p.targetWeight, 30, 300)) return 'Cieľová váha musí byť medzi 30 a 300 kg.';
  if (Math.abs(Number(p.currentWeight) - Number(p.targetWeight)) > 100) return 'Rozdiel medzi aktuálnou a cieľovou váhou je príliš veľký.';
  // cieľ v podváhe appka neponúkne ani neuloží; kto už podváhu má a chce pribrať, prejde
  const least = Math.ceil(18.5 * (Number(p.height) / 100) ** 2);
  if (Number(p.targetWeight) < Number(p.currentWeight) && Number(p.targetWeight) < least) return `Cieľová váha ${Number(p.targetWeight)} kg by bola pri tvojej výške podváha. Zdravé pásmo sa začína pri ${least} kg.`;
  return '';
}

/** Údaje z formulára v tvare, v akom sa ukladajú. */
export function cleanProfile(p: ProfileDraft) {
  return {
    firstName: (p.firstName || '').trim(),
    lastName: (p.lastName || '').trim(),
    age: Number(p.age),
    gender: p.gender!, // checkPerson bez neho nepustí ďalej
    height: Number(p.height),
    currentWeight: Number(p.currentWeight),
    targetWeight: Number(p.targetWeight),
    fitnessGoal: p.fitnessGoal || 'maintain',
    activityLevel: p.activityLevel || 'moderate'
  } as const;
}

export function bmiText(p: ProfileDraft): string {
  const bmi = checkBody({ ...p, targetWeight: p.currentWeight }) ? 0 : Number(p.currentWeight) / (Number(p.height) / 100) ** 2;
  return bmi ? bmi.toFixed(1).replace('.', ',') : '–';
}

export const isEmail = (text: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text.trim());

/** Chyba prihlásenia ľudskou rečou; čo nepozná, povie všeobecne cez `fallback`. */
export function authError(err: any, fallback: string): string {
  switch (err?.code) {
    case 'auth/network-request-failed': return 'Nepodarilo sa pripojiť. Skontroluj internet a skús to znova.';
    case 'auth/too-many-requests': return 'Priveľa pokusov. Počkaj pár minút a skús to znova.';
    case 'auth/invalid-email': return 'E-mail nemá správny tvar.';
    case 'auth/user-disabled': return 'Tento účet je zablokovaný.';
    case 'auth/email-already-in-use': return 'Tento e-mail už je registrovaný. Skús sa prihlásiť.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements': return 'Heslo je príliš slabé. Skús dlhšie.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request': return 'Prihlásenie bolo zrušené.';
    case 'auth/popup-blocked': return 'Prehliadač zablokoval okno na prihlásenie. Povoľ ho a skús to znova.';
    default: return fallback;
  }
}
