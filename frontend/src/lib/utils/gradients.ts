const GRADIENTS = [
  'linear-gradient(135deg, #6366f1 0%, #8b5cf6 55%, #d946ef 100%)',
  'linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)',
  'linear-gradient(135deg, #f97316 0%, #ec4899 100%)',
  'linear-gradient(135deg, #10b981 0%, #0ea5e9 100%)',
  'linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)',
  'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
  'linear-gradient(135deg, #14b8a6 0%, #6366f1 100%)',
  'linear-gradient(135deg, #3b82f6 0%, #a855f7 100%)',
] as const;

function hash(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h;
}

/** Deterministic gradient so each event always gets the same cover. */
export function getEventGradient(seed: string): string {
  return GRADIENTS[hash(seed) % GRADIENTS.length];
}

/** Decorative glow circles layered over a gradient cover. */
export const COVER_PATTERN =
  'radial-gradient(circle at 85% 15%, rgba(255,255,255,0.28) 0, rgba(255,255,255,0) 38%), radial-gradient(circle at 10% 100%, rgba(255,255,255,0.18) 0, rgba(255,255,255,0) 45%)';
