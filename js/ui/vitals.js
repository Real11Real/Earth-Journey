export const VITAL_KEYS = ['day', 'o2', 'temp', 'sun', 'moon'];

export const VITAL_LABELS = {
  day: 'Length of day',
  o2: 'Oxygen in air',
  temp: 'Avg. surface temp.',
  sun: 'Sun’s brightness',
  moon: 'Moon’s distance',
};

// Format one vital sign. `stage` supplies text overrides for values that aren't numbers.
export function formatVital(key, v, stage) {
  if (v == null) return stage?.vitalsText?.[key] ?? '—';
  const approx = stage && stage.id === 'today' ? '' : '≈ ';
  switch (key) {
    case 'day': {
      const d = Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v).toString() : v.toFixed(1);
      return `${approx}${d} h`;
    }
    case 'o2':
      if (v > 0 && v < 0.5) return '< 1%';
      return `${approx}${Math.round(v)}%`;
    case 'temp': {
      const t = Math.round(v);
      return `${approx}${t < 0 ? '−' : ''}${Math.abs(t).toLocaleString('en-US')} °C`;
    }
    case 'sun':
      if (v >= 1000) return `${approx}${Math.round(v / 100).toLocaleString('en-US')}× today`;
      return `${approx}${Math.round(v)}% of today`;
    case 'moon':
      return `${approx}${(Math.round(v / 1000) * 1000).toLocaleString('en-US')} km`;
    default:
      return String(v);
  }
}
