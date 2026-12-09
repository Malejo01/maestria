'use client'

import { useEffect, useRef, type MutableRefObject } from 'react'

/**
 * Guarda el último valor en una ref, para que un efecto lo lea sin tener que
 * volver a correr cuando cambia (el valor no es una dependencia del efecto: es
 * "lo que valga cuando corra"). Se actualiza en un efecto, así que hay que
 * llamarlo ANTES del efecto que lo lee: los efectos de un mismo render corren
 * en el orden en que se declaran.
 */
export function useUltimo<T>(valor: T): MutableRefObject<T> {
  const ref = useRef(valor)
  useEffect(() => {
    ref.current = valor
  })
  return ref
}
