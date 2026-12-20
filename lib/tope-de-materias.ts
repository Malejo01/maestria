/**
 * CQ2 (D4) · Hasta 5 materias por cuenta en «Me preparo solo». Es una decisión de producto: vive en el código, no en una variable.
 * Las materias que ya existen no se tocan: quien tiene más conserva las suyas y no puede crear otra.
 */
export const TOPE_DE_MATERIAS = 5

/** ¿Puede crear otra materia quien ya tiene `cuantas` que cuentan? */
export function puedeCrearOtraMateria(cuantas: number): boolean {
  return cuantas < TOPE_DE_MATERIAS
}
