'use client'

import { useEffect, type RefObject } from 'react'

/**
 * LS400 · Una capa modal propia (que no es un diálogo de Radix, el cual ya oculta el fondo) tiene que dejar el resto
 * de la página inerte mientras está: sin esto, Tab se va a controles que quedaron tapados y el lector de pantalla
 * sigue leyendo lo de atrás.
 *
 * Marca `inert` en los hermanos de la capa y en los de cada uno de sus ancestros hasta `<body>` (la capa y su
 * camino quedan accesibles), y al cerrarse saca SÓLO lo que puso: lo que ya era inerte de antes no se toca. Lo que se
 * monte después (un diálogo de Radix, por ejemplo) no se marca.
 *
 * COM9b: `excepto` (un selector) deja fuera de lo inerte a los hermanos que lo cumplan (el botón «Algo no anduvo», que sigue
 * siendo útil con el cuestionario abierto).
 */
export function useFondoInerte(capa: RefObject<HTMLElement | null>, activa: boolean, excepto?: string) {
  useEffect(() => {
    const elemento = capa.current
    if (!activa || !elemento) return
    const marcados: Element[] = []
    let nodo: Element = elemento
    while (nodo.parentElement && nodo !== document.body) {
      const padre: Element = nodo.parentElement
      for (const hermano of Array.from(padre.children)) {
        if (hermano === nodo || hermano.hasAttribute('inert') || hermano.matches('script, style, link, template') || (excepto && hermano.matches(excepto))) continue
        hermano.setAttribute('inert', '')
        marcados.push(hermano)
      }
      nodo = padre
    }
    return () => {
      for (const marcado of marcados) marcado.removeAttribute('inert')
    }
  }, [capa, activa, excepto])
}
