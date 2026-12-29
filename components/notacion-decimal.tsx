'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { comaDecimal } from '@/lib/numeros'
import { esMateriaDeProgramacion } from '@/lib/punto-decimal'

/** EQE5.5 · ¿Lo de adentro es de una materia de programación? Sin nadie que lo diga, coma como siempre. */
const PuntoDecimal = createContext(false)

export function NotacionDeLaMateria({ materia, area, children }: { materia: string | null | undefined; area?: string | null; children: ReactNode }) {
  return <PuntoDecimal.Provider value={esMateriaDeProgramacion(materia, area)}>{children}</PuntoDecimal.Provider>
}

const comoEsta = (texto: string) => texto

/** La conversión de un texto generado: `comaDecimal`, o ninguna en programación. */
export const useComaDecimal = (): ((texto: string) => string) => (useContext(PuntoDecimal) ? comoEsta : comaDecimal)

/** Para lo que no es un componente con hooks (una función, un componente de servidor). */
export function TextoDecimal({ children }: { children: string }) {
  return useComaDecimal()(children)
}
