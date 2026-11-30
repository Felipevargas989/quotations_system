/** 'YYYY-MM' de N meses atrás de una fecha ISO. */
export const mesesAtras = (hoyISO: string, n: number): string => {
  const [y, m] = hoyISO.split('-').map(Number);
  const total = y * 12 + (m - 1) - n;
  const yy = Math.floor(total / 12);
  const mm = (total % 12) + 1;
  return `${String(yy)}-${String(mm).padStart(2, '0')}`;
};
