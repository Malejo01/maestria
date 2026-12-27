'use client'

import { useState } from 'react'
import { BorradorDePractica, hayPracticaAMedias } from '@/components/quiz-borrador'
import { obtenerViewerId, viewerIdConocido } from '@/lib/viewer-cliente'

const hayAlgoGuardado = () => {
  try {
    return Object.keys(window.localStorage).some((clave) => clave.startsWith('maestria:borrador:') && clave.endsWith(':practica'))
  } catch {
    return false
  }
}

/**
 * EQC15.4 · La práctica libre tiene un solo lugar para el avance: antes de empezar otra (y de pedirle nada al servidor) se
 * ofrece la que quedó a medias, como en /practicar. «Empezar de nuevo» la descarta y sigue con la que se había elegido;
 * «Salir» no hace nada. `aviso` va en cualquier parte de quien lo usa: se dibuja en `document.body`.
 */
export function useAntesDePracticar() {
  const [pendiente, setPendiente] = useState<{ empezar: () => void } | null>(null)

  function antes(empezar: () => void) {
    if (!hayAlgoGuardado()) return empezar()
    const decidir = (viewerId: string | null) => (viewerId && hayPracticaAMedias(viewerId) ? setPendiente({ empezar }) : empezar())
    const conocido = viewerIdConocido()
    if (conocido) return decidir(conocido)
    void obtenerViewerId().then(decidir)
  }

  const aviso = pendiente && <BorradorDePractica onDescartado={pendiente.empezar} alCerrar={() => setPendiente(null)} conSalir />
  return { antes, aviso }
}
