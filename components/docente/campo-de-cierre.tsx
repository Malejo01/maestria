'use client'

import { Boton } from '@/components/sistema/boton'
import { idDelError, propsDeError } from '@/lib/campo-con-error'
import { atajosDeFecha, CLAVES_DE_ATAJO, fechaDeAtajo, type ClaveDeAtajo } from '@/lib/fechas-de-tarea'
import { COMPARTIR_TAREA as T } from '@/lib/textos'

export const CAMPO =
  'h-12 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] text-texto placeholder:text-texto-suave'
export const ETIQUETA = 'nota mb-2 block font-semibold text-texto-suave'

/**
 * CE4 · El «Hasta» de una tarea: atajos y campo de fecha y hora. Lo usan «Mandar la tarea» y «Cambiar la fecha» (EQC12.1).
 * `ahora` se fija al abrir: cada atajo dice su fecha, la misma que pone al hacer clic.
 */
export function CampoDeCierre({
  id,
  valor,
  desde,
  ahora,
  atajo,
  error,
  onCambiar,
}: {
  id: string
  valor: string
  /** Un cierre anterior a la apertura no sirve: ese atajo no se ofrece. */
  desde?: string
  ahora: Date
  atajo: ClaveDeAtajo | null
  error?: string | null
  onCambiar: (valor: string, atajo: ClaveDeAtajo | null) => void
}) {
  // EQB19.3 · Hay días en que un atajo no está (diría la misma fecha que otro).
  const delDia = atajosDeFecha(ahora)
  const posibles = CLAVES_DE_ATAJO.flatMap((clave) => delDia.filter((a) => a.clave === clave && (!desde || a.valor > desde)))
  return (
    <>
      <label htmlFor={id} className={ETIQUETA}>
        {T.mandar.hasta}
      </label>
      <div role="group" aria-label={T.mandar.atajos.grupo} className="mb-2 flex flex-wrap gap-2" data-atajos-de-fecha>
        {posibles.map((a) => (
          <Boton key={a.clave} variante="secundario" aria-pressed={atajo === a.clave} className="aria-pressed:border-texto" onClick={() => onCambiar(a.valor, a.clave)}>
            {T.mandar.atajos.conFecha(T.mandar.atajos[a.clave], fechaDeAtajo(a.valor))}
          </Boton>
        ))}
      </div>
      <input id={id} type="datetime-local" value={valor} onChange={(evento) => onCambiar(evento.target.value, null)} {...propsDeError(id, error)} className={CAMPO} />
      {/* EQB17.4 · Con otra hora, la ayuda mentiría: la hora ya se lee en el campo. */}
      {valor.endsWith('T23:59') && <p className="nota mt-1 text-texto-suave">{T.mandar.atajos.ayuda}</p>}
      {error && (
        <p id={idDelError(id)} className="nota mt-1 text-flojo" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
