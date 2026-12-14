import { CONTADOR_DE_CARACTERES as T } from '@/lib/textos'

/** LS413 · Desde qué parte del tope se ve el «N de M», y desde cuál se avisa a un lector de pantalla. */
export const DESDE_DONDE_SE_VE = 0.8
export const DESDE_DONDE_SE_AVISA = 0.9

/**
 * LS413 · «N de M» bajo un campo con tope. Se ve al acercarse (desde el 80 %) para que quien escribe sepa cuánto le queda
 * antes de que el campo deje de aceptar. Para un lector de pantalla, una región `role="status"` siempre montada (LS90c) con
 * un texto fijo que cambia sólo dos veces (al pasar el 90 % y al llegar al tope): no repite el aviso en cada letra.
 */
export function ContadorDeCaracteres({ largo, max, id, className }: { largo: number; max: number; id?: string; className?: string }) {
  const visible = largo >= Math.ceil(max * DESDE_DONDE_SE_VE)
  const aviso = largo >= max ? T.alTope(max) : largo >= Math.ceil(max * DESDE_DONDE_SE_AVISA) ? T.cerca(max) : ''
  return (
    <div id={id} className={className ?? 'flex justify-end'}>
      <span aria-hidden="true" className="nota text-texto-suave">
        {visible ? T.visible(largo, max) : ''}
      </span>
      <span role="status" className="empty:sr-only">
        {aviso}
      </span>
    </div>
  )
}
