/**
 * LS118 · Región viva para lectores de pantalla: SIEMPRE montada, vacía hasta que hay algo que decir.
 * Un `role="status"` que nace junto con su texto no se anuncia; uno que ya estaba y cambia de texto, sí.
 * Va oculta a la vista (`sr-only`, fuera del flujo: no mueve ni un píxel): el aviso visible queda donde estaba,
 * con `aria-hidden` para que no se lea dos veces.
 */
export function Anuncio({ texto, ...resto }: { texto: string | null | undefined | false } & Record<`data-${string}`, string>) {
  return (
    <p role="status" data-anuncio="" className="sr-only" {...resto}>
      {texto || ''}
    </p>
  )
}
