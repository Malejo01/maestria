/** LS335 · Una fecha de la base (texto o Date) como ISO, o null si no hay. Estaba copiada en tres lecturas de admin y avisos. */
export const aIso = (v: string | Date | null | undefined) => (v ? new Date(v).toISOString() : null)
