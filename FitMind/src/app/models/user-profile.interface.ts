// Fitness profil používateľa
export interface UserProfile {
  userId: string;
  email: string;
  // Osobné údaje
  firstName: string;
  lastName: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  // Fyzické parametre
  height: number; // cm
  currentWeight: number; // kg
  targetWeight: number; // kg
  // Fitness ciele
  fitnessGoal: 'lose_weight' | 'gain_muscle' | 'maintain' | 'improve_health';
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
  targetCalories?: number; // Denný cieľ kalórií (zmenené z dailyCalorieGoal)
  // Zdravotné informácie
  medicalConditions?: string[];
  dietaryRestrictions?: string[];
  /** Kedy človek súhlasil so spracovaním údajov o zdraví. */
  healthConsentAt?: Date;
  /** Tehotenstvo a dojčenie, nastavuje ich tréner z rozhovoru. */
  pregnant?: boolean;
  nursing?: boolean;
  /** Po strate tehotenstva tréner neráta deficit, kým človek nenapíše, že chce pokračovať normálne. */
  recovering?: boolean;
  /** Na čo má tréningový plán brať ohľad (ai/limits.ts), nastavuje to tréner z rozhovoru. */
  trainingLimits?: string[];
  // Metadata
  createdAt: Date;
  updatedAt: Date;
}