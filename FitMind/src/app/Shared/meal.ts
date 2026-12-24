export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

/** Predvolené jedlo dňa pri zápise podľa hodín. */
export function mealByHour(h = new Date().getHours()): Meal {
  return h < 10 ? 'breakfast' : h >= 11 && h < 15 ? 'lunch' : h >= 18 && h < 22 ? 'dinner' : 'snack';
}
