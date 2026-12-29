'use client'

import { useEffect, useRef, useState } from 'react'
import { BorradorDePractica, hayPracticaAMedias } from '@/components/quiz-borrador'
import { obtenerViewerId, viewerIdConocido } from '@/lib/viewer-cliente'

const hayAlgoGuardado = (id: string) => {
  try {
    return Object.keys(window.localStorage).some((clave) => clave.startsWith('maestria:borrador:') && clave.endsWith(`:${id}`))
  } catch {
    return false
  }
}

/** Lo que se espera a saber quién mira; pasado esto se empieza igual: el botón no puede quedar mudo. */
const TOPE_DE_ESPERA_MS = 4000

/**
 * EQC15.4 · La práctica libre tiene un solo lugar para el avance: antes de empezar otra (y de pedirle nada al servidor) se
 * ofrece la que quedó a medias, como en /practicar. «Empezar de nuevo» la descarta y sigue con la que se había elegido;
 * «Salir» no hace nada. `aviso` va en cualquier parte de quien lo usa: se dibuja en `document.body`.
 * L53 (C651): «Me preparo solo» pasa `materia-<id>`, que tiene su propio lugar.
 */
export function useAntesDePracticar(id = 'practica', alSalir?: () => void) {
  const [pendiente, setPendiente] = useState<{ empezar: () => void } | null>(null)

  // Un segundo toque mientras se averigua no empieza otra (ni reserva dos veces la práctica del día).
  const esperando = useRef(false)
  // Si mientras tanto se fue de la pantalla, no se empieza nada a sus espaldas.
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  function antes(empezar: () => void) {
    if (esperando.current) return
    if (!hayAlgoGuardado(id)) return empezar()
    const decidir = (viewerId: string | null) => (viewerId && hayPracticaAMedias(viewerId, id) ? setPendiente({ empezar }) : empezar())
    const conocido = viewerIdConocido()
    if (conocido) return decidir(conocido)
    esperando.current = true
    let tope: ReturnType<typeof setTimeout> | undefined
    const pasado = new Promise<null>((r) => (tope = setTimeout(() => r(null), TOPE_DE_ESPERA_MS)))
    void Promise.race([obtenerViewerId(), pasado]).then((viewerId) => {
      clearTimeout(tope)
      esperando.current = false
      if (montado.current) decidir(viewerId)
    })
  }

  const aviso = pendiente && <BorradorDePractica id={id} alSalir={alSalir} onDescartado={pendiente.empezar} alCerrar={() => setPendiente(null)} conSalir />
  return { antes, aviso }
}
