'use client'

import { useEffect, useId, useRef } from 'react'
import { Boton } from '@/components/sistema/boton'
import { TRASPASO_COMPARTIDO as T } from '@/lib/textos'

/** CZ1 · Con esta marca en `sessionStorage`, en esta sesión del navegador no se vuelve a preguntar (ni se reclama). */
export const MARCA_NO_ES_MIA = 'maestria:traspaso-no-es-mia'

export function yaDijoQueNoEsSuya(): boolean {
  try {
    return window.sessionStorage.getItem(MARCA_NO_ES_MIA) === '1'
  } catch {
    return false
  }
}

export function recordarQueNoEsSuya(): void {
  try {
    window.sessionStorage.setItem(MARCA_NO_ES_MIA, '1')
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
  alConfirmar,
  alNegar,
  ocupado = false,
}: {
  nombre: string | null
  alConfirmar: () => void
  /** Quien llama no manda nada al servidor: acá se deja la marca de la sesión y se avisa. */
  alNegar: () => void
  ocupado?: boolean
}) {
  const idPregunta = useId()
  const pregunta = useRef<HTMLParagraphElement>(null)
  const quien = nombre?.trim() || T.sinNombre

  useEffect(() => {
    pregunta.current?.focus()
  }, [])

  return (
    <section role="region" aria-labelledby={idPregunta} className="mx-auto w-full max-w-md space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-pregunta-del-traspaso>
      <p id={idPregunta} ref={pregunta} tabIndex={-1} className="cuerpo-s font-semibold text-texto">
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
            recordarQueNoEsSuya()
            alNegar()
          }}
        >
          {T.no(quien)}
        </Boton>
      </div>
    </section>
  )
}
