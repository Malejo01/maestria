/**
 * LS412 · Un campo con validación une su mensaje de error con el control: el control lleva `aria-invalid` mientras hay
 * error y `aria-describedby` apuntando al mensaje (que sigue diciendo lo de siempre: ayuda, etc.). El mensaje lleva el
 * `id` que da `idDelError`.
 *
 * Para los formularios nuevos conviene `components/sistema/campo.tsx`, que ya hace esto solo. Esto es para los campos
 * que ya existían con su propia estructura.
 */
export function idDelError(idDelCampo: string): string {
  return `${idDelCampo}-error`
}

/** `aria-invalid` y `aria-describedby` de un campo. `otrosDescritos` son los ids que ya lo describían (ayuda, aviso). */
export function propsDeError(
  idDelCampo: string,
  error: string | null | undefined,
  ...otrosDescritos: (string | null | undefined | false)[]
): { 'aria-invalid': true | undefined; 'aria-describedby': string | undefined } {
  const ids = [...otrosDescritos, error ? idDelError(idDelCampo) : null].filter(Boolean).join(' ')
  return { 'aria-invalid': error ? true : undefined, 'aria-describedby': ids || undefined }
}
