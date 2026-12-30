'use client'

/**
 * L63 · ¿El título de la devolución quedó debajo de la barra de acción? Pasa cuando algo alto (un gráfico) la empuja: sin aviso,
 * «Siguiente» la saltea. Se mide contra la barra SIN el bloque que este aviso le suma (resultado y botón): si no, aparecería y desaparecería en bucle.
 * Se mide cuando la pantalla está quieta: COM9b ya baja sola, y medir en el camino hacía parpadear el botón.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

/** La separación entre el bloque del aviso y lo que sigue en la barra (`mb-2`). */
const AIRE_DEL_BLOQUE = 8
/** Sin eventos de scroll durante este rato se da por terminado (respaldo de `scrollend`). */
const QUIETO_MS = 200

/** El título de la tarjeta recibe el foco cuando el botón que lo tenía se va. */
function enfocarTitulo(titulo: HTMLElement) {
  titulo.tabIndex = -1
  titulo.focus({ preventScroll: true })
}

export function useExplicacionBajoLaBarra(activo: boolean, pregunta: number, estado: string, sinMovimiento: boolean | null) {
  // Se anota en QUÉ pregunta está tapada: la siguiente no hereda el botón de la anterior.
  const [tapadaEn, setTapadaEn] = useState<number | null>(null)
  const bloque = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!activo) return
    let espera: ReturnType<typeof setTimeout> | undefined
    const medir = () => {
      clearTimeout(espera)
      const titulo = document.querySelector<HTMLElement>('[data-retroalimentacion] h3')
      const barra = document.querySelector<HTMLElement>('[data-quiz-action-bar]')
      if (!titulo || !barra) return setTapadaEn(null)
      const delBloque = bloque.current ? bloque.current.getBoundingClientRect().height + AIRE_DEL_BLOQUE : 0
      const debajo = titulo.getBoundingClientRect().bottom > barra.getBoundingClientRect().top + delBloque
      if (!debajo && bloque.current?.contains(document.activeElement)) enfocarTitulo(titulo)
      setTapadaEn(debajo ? pregunta : null)
    }
    const alMoverse = () => {
      clearTimeout(espera)
      espera = setTimeout(medir, QUIETO_MS)
    }
    alMoverse()
    // `capture`: el que se desplaza puede ser la ventana o un contenedor, y el scroll no burbujea.
    window.addEventListener('scroll', alMoverse, true)
    window.addEventListener('scrollend', medir, true)
    window.addEventListener('resize', alMoverse)
    // La tarjeta puede crecer o achicarse sin scroll (la fórmula que termina de dibujarse, la devolución que llega).
    const tarjeta = document.querySelector('[data-retroalimentacion]')
    const observador = tarjeta && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(alMoverse) : null
    if (tarjeta) observador?.observe(tarjeta)
    return () => {
      clearTimeout(espera)
      observador?.disconnect()
      window.removeEventListener('scroll', alMoverse, true)
      window.removeEventListener('scrollend', medir, true)
      window.removeEventListener('resize', alMoverse)
    }
  }, [activo, pregunta, estado])

  const bajar = useCallback(() => {
    const caja = document.querySelector<HTMLElement>('[data-retroalimentacion]')
    if (!caja) return
    const encabezado = document.querySelector<HTMLElement>('[data-quiz-header]')
    caja.style.scrollMarginTop = `${Math.ceil(encabezado?.getBoundingClientRect().bottom ?? 0) + 16}px`
    caja.scrollIntoView({ block: 'start', behavior: sinMovimiento ? 'auto' : 'smooth' })
    // El botón se va al llegar: el foco queda en el título, no en el <body>.
    const titulo = caja.querySelector<HTMLElement>('h3')
    if (titulo) enfocarTitulo(titulo)
  }, [sinMovimiento])

  return { tapada: activo && tapadaEn === pregunta, bloque, bajar }
}
