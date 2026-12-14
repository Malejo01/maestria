'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { MateriaConPlan } from '@/lib/autodidacta-server'

/**
 * BL4: la materia leída en el servidor (layout de /autodidacta/[id]) llega a la
 * pantalla, que es de cliente, para dibujarse en el primer HTML. Sin esto la
 * pantalla mostraba «Cargando…» hasta bajar el JavaScript, hidratar y volver
 * `GET /api/autodidacta/[id]`: en un celular con Fast 3G, un LCP de más de 7 s.
 */
const Contexto = createContext<MateriaConPlan | null>(null)

export function MateriaInicialProvider({ materia, children }: { materia: MateriaConPlan | null; children: ReactNode }) {
  return <Contexto.Provider value={materia}>{children}</Contexto.Provider>
}

/** La materia leída en el servidor, solo si es la que se pide (por id); si no, null y la pantalla la pide como siempre. */
export function useMateriaInicial(id: string | number): MateriaConPlan | null {
  const materia = useContext(Contexto)
  return materia && String(materia.id) === String(id) ? materia : null
}
