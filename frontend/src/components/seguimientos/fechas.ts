/** "25-12" de un AAAA-MM-DD. */
export const ddmm = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}`;
