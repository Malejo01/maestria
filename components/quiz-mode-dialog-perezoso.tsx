'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { CARGANDO } from '@/lib/textos'

/**
 * LS470 · El diálogo de modos (~19 KB de fuente: modo, cantidad, formatos) sólo
 * hace falta cuando alguien toca «Generar», «Reintentar» o «Practicar todo», y
 * se importaba estático desde pantallas que se cargan siempre (la materia, los
 * resultados, los puntos débiles). Acá se baja la primera vez que `open` pasa a
 * true; mientras llega, un estado de carga con rol `status`. Una vez montado
 * queda montado, así que la animación de cierre y el foco de vuelta no cambian.
 * Misma API que `QuizModeDialog`: quien lo usa sólo cambia el import.
 */
type Props = import('react').ComponentProps<typeof import('./quiz-mode-dialog').QuizModeDialog>

const Dialogo = dynamic(() => import('./quiz-mode-dialog').then((m) => m.QuizModeDialog), {
  ssr: false,
  loading: () => (
    <p role="status" className="sr-only">
      {CARGANDO.pantalla}
    </p>
  ),
})

export function QuizModeDialog(props: Props) {
  const [seAbrio, setSeAbrio] = useState(props.open)
  if (props.open && !seAbrio) setSeAbrio(true)
  return seAbrio ? <Dialogo {...props} /> : null
}
