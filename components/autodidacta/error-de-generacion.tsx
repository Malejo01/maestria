'use client'

import { useEffect, useRef } from 'react'
import { mensajeDeFalla } from '@/lib/falla-de-red'
import { AUTODIDACTA as T } from '@/lib/textos'

/**
 * LS22 · Cuando armar las preguntas falla (por ejemplo, por el tope de uso de
 * la IA), el aviso sale pegado al botón que se apretó. El resto de la página
 * queda donde estaba. Se acerca a la vista una sola vez, al aparecer.
 */
export function ErrorDeGeneracion({ texto, id }: { texto: string; id?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  // L18-b · Solo el genérico se cambia: lo que dijo el servidor se respeta.
  const mostrado = texto === T.noSePudo ? mensajeDeFalla(undefined, texto, T.sinRed) : texto
  return (
    <p ref={ref} id={id} role="alert" className="cuerpo-s text-flojo" data-error-de-generacion="">
      {mostrado}
    </p>
  )
}
