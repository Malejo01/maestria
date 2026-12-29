'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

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

/**
 * EQE3 · Lo mismo para toda la página, con filtro o sin él: cuántas largas y cortas se ven ahora (los saltos de arriba) y qué
 * cortas ya se resolvieron acá. Sin esto, tras guardar la corta y confirmar la larga del mismo alumno decía «todavía falta 1».
 */
interface Cuentas {
  aLaVista: Partial<Record<Lista, number>>
  verse: (lista: Lista, n: number) => void
  /** Por `alumno|tarea`: cuántas cortas se resolvieron desde que se cargó la página. */
  resueltas: { current: ReadonlyMap<string, number> }
  anotarResueltas: (porAlumno: ReadonlyMap<string, number>) => void
  /** Las largas sin corregir, por `alumno|tarea`: la corta que se guarda avisa que la nota puede cambiar. */
  largas: { current: ReadonlyMap<string, number> }
  anotarLargas: (porAlumno: ReadonlyMap<string, number>) => void
}

const CuentasDeLaPagina = createContext<Cuentas | null>(null)

export const claveDelPendiente = (alumnoId: string | undefined, tareaId: number) => `${alumnoId ?? ''}|${tareaId}`

export function CuentasDeCorrecciones({ children }: { children: ReactNode }) {
  const [aLaVista, setALaVista] = useState<Cuentas['aLaVista']>({})
  const resueltas = useRef<ReadonlyMap<string, number>>(new Map())
  const verse = useCallback((lista: Lista, n: number) => setALaVista((prev) => (prev[lista] === n ? prev : { ...prev, [lista]: n })), [])
  const anotarResueltas = useCallback((porAlumno: ReadonlyMap<string, number>) => {
    resueltas.current = porAlumno
  }, [])
  const largas = useRef<ReadonlyMap<string, number>>(new Map())
  const anotarLargas = useCallback((porAlumno: ReadonlyMap<string, number>) => {
    largas.current = porAlumno
  }, [])
  const valor = useMemo(() => ({ aLaVista, verse, resueltas, anotarResueltas, largas, anotarLargas }), [aLaVista, verse, anotarResueltas, anotarLargas])
  return <CuentasDeLaPagina.Provider value={valor}>{children}</CuentasDeLaPagina.Provider>
}

export const useCuentasDeCorrecciones = () => useContext(CuentasDeLaPagina)

export function useContarALaVista(lista: Lista, n: number): void {
  const verse = useContext(CuentasDeLaPagina)?.verse
  useEffect(() => verse?.(lista, n), [verse, lista, n])
}
