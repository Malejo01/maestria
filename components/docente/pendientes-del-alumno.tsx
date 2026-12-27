'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

/**
 * L17-a · Con el filtro por alumno: cuántas respuestas le quedan en pantalla en cada lista, para que el encabezado
 * cambie al corregir lo último sin recargar. Sin este proveedor (la página sin filtro) nadie informa ni lee nada.
 */
type Lista = 'largas' | 'cortas'

interface Pendientes {
  largas: number
  cortas: number
  ficha?: { href: string; nombre: string }
  informar: (lista: Lista, n: number) => void
}

const Contexto = createContext<Pendientes | null>(null)

export function PendientesDelAlumno({ largas, cortas, ficha, children }: { largas: number; cortas: number; ficha?: Pendientes['ficha']; children: ReactNode }) {
  const [quedan, setQuedan] = useState({ largas, cortas })
  const informar = useCallback((lista: Lista, n: number) => setQuedan((prev) => (prev[lista] === n ? prev : { ...prev, [lista]: n })), [])
  const valor = useMemo(() => ({ ...quedan, ficha, informar }), [quedan, ficha, informar])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export const usePendientesDelAlumno = () => useContext(Contexto)

/** Cada lista cuenta lo suyo. `null`: no se pudo leer, no informa. */
export function useInformarPendientes(lista: Lista, n: number | null): void {
  const informar = useContext(Contexto)?.informar
  useEffect(() => {
    if (n !== null) informar?.(lista, n)
  }, [informar, lista, n])
}
