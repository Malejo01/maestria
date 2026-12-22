'use client'

import { useEffect, useId, useRef } from 'react'
import { Boton } from '@/components/sistema/boton'
import { cn } from '@/lib/utils'
import { TRASPASO_COMPARTIDO as T } from '@/lib/textos'

/**
 * CZ1 · La marca de «No soy …» en `sessionStorage`: `{ par }`, el identificador opaco del par (invitada de la cookie, cuenta) que
 * devolvió el 409. Vale SOLO para ese par: si entra otra cuenta con la misma cookie, o la misma cuenta con otra invitada, el par cambia
 * y se vuelve a preguntar. Quien lee la marca no sabe el par hasta que el servidor lo dice (el 409 no mueve nada), así que siempre se
 * pide primero y se compara después con `marcaVale`.
 */
export const MARCA_NO_ES_MIA = 'maestria:traspaso-no-es-mia'

export function marcaVale(par: string | null | undefined): boolean {
  if (!par) return false
  try {
    const marca = JSON.parse(window.sessionStorage.getItem(MARCA_NO_ES_MIA) ?? 'null') as { par?: unknown } | null
    return marca?.par === par
  } catch {
    return false
  }
}

export function recordarQueNoEsSuya(par: string | null | undefined): void {
  if (!par) return
  try {
    window.sessionStorage.setItem(MARCA_NO_ES_MIA, JSON.stringify({ par }))
  } catch {
    // sin sessionStorage: la pregunta puede volver a salir en la próxima pantalla, y no pasa nada más
  }
}

/**
 * CZ1 (C203) · La pregunta de una compu compartida: el navegador trae la cookie de una invitada cuyo nombre no es el de la cuenta con la
 * que se entró. Solo dice el nombre que ya ve quien está en ese navegador (nada de materias, resultados ni grupos). «Sí, es mía» reintenta
 * con la confirmación; «No soy …» no reclama y NO borra la cookie: la invitada puede seguir practicando cuando esta cuenta cierre sesión.
 * El foco va a la pregunta al aparecer.
 */
export function PreguntaDelTraspaso({
  nombre,
  par,
  alConfirmar,
  alNegar,
  ocupado = false,
  className,
}: {
  nombre: string | null
  /** El par opaco que devolvió el 409: la marca de «No soy …» queda atada a él. */
  par: string | null
  alConfirmar: () => void
  /** Quien llama no manda nada al servidor: acá se deja la marca de la sesión y se avisa. */
  alNegar: () => void
  ocupado?: boolean
  /** DD5: quien la pone en una columna alineada a la izquierda pasa `mx-0` (la tarjeta no se centra sola). */
  className?: string
}) {
  const idPregunta = useId()
  const pregunta = useRef<HTMLParagraphElement>(null)
  const quien = nombre?.trim() || T.sinNombre

  useEffect(() => {
    pregunta.current?.focus()
  }, [])

  return (
    <section role="region" aria-labelledby={idPregunta} className={cn('mx-auto w-full max-w-md space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4', className)} data-pregunta-del-traspaso>
      <p id={idPregunta} ref={pregunta} tabIndex={-1} className="cuerpo-s rounded-sm font-semibold text-texto outline-offset-4">
        {T.pregunta(quien)}
      </p>
      <div className="flex flex-wrap gap-2">
        <Boton variante="principal" disabled={ocupado} onClick={alConfirmar}>
          {T.si}
        </Boton>
        <Boton
          variante="secundario"
          disabled={ocupado}
          onClick={() => {
            recordarQueNoEsSuya(par)
            alNegar()
          }}
        >
          {T.no(quien)}
        </Boton>
      </div>
    </section>
  )
}
