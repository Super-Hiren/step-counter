export const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const km = (steps, strideCm) => (steps * strideCm) / 100000;
// Rough estimate: ~0.57 kcal per kg of body weight per km walked.
export const kcal = (steps, strideCm, weightKg) => km(steps, strideCm) * weightKg * 0.57;
export const duration = (ms) => {
  const m = Math.floor(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
export const num = (n) => Math.round(n).toLocaleString();
