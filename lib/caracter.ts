/**
 * El carácter de una unidad (cuantitativo, conceptual o mixto), en un archivo chico.
 * Nota 15 de B (EQD2.3): `lib/teacher-programs.ts` lo usa del lado del navegador y no
 * necesita bajar los perfiles y textos para la IA de `lib/areas.ts`, que lo reexporta.
 */
export const CARACTERES = ['cuantitativo', 'conceptual', 'mixto'] as const
export type Caracter = (typeof CARACTERES)[number]

export function esCaracter(valor: unknown): valor is Caracter {
  return typeof valor === 'string' && (CARACTERES as readonly string[]).includes(valor)
}
