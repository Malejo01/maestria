'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { MateriaConPlan } from '@/lib/autodidacta-server'
import type { Question } from '@/lib/types'
import type { CursoDeLaMateria } from '@/lib/curso-de-la-materia-server'
import type { CambioDeTema } from '@/lib/autodidacta-progreso'

/**
 * BL4: la materia leída en el servidor (layout de /autodidacta/[id]) llega a la
 * pantalla, que es de cliente, para dibujarse en el primer HTML. Sin esto la
 * pantalla mostraba «Cargando…» hasta bajar el JavaScript, hidratar y volver
 * `GET /api/autodidacta/[id]`: en un celular con Fast 3G, un LCP de más de 7 s.
 */
const Contexto = createContext<MateriaConPlan | null>(null)

/** CI5: lo que el servidor también leyó de esa materia: el repaso de hoy y si le toca la encuesta de la 2.ª práctica (válida para esa cantidad de prácticas). */
interface LeidoDeLaMateria {
  materiaId: number
  practicas: number
  preguntas?: Question[]
  encuesta?: boolean
  /** L41 (C537): si le toca la encuesta del examen; vale para la fecha con que se leyó. */
  encuestaDelExamen?: boolean
  fechaExamen: string | null
  /** CI8: el curso de la materia (lo que responde `GET /api/autodidacta/[id]/curso`), leído en el servidor. */
  curso?: CursoDeLaMateria
  /** P3-18: «Qué cambió», calculado en el servidor. */
  cambios?: CambioDeTema[]
}
const ContextoLeido = createContext<LeidoDeLaMateria | null>(null)

export function MateriaInicialProvider({ materia, repaso, encuesta, encuestaDelExamen, curso, cambios, children }: { materia: MateriaConPlan | null; repaso?: Question[]; encuesta?: boolean; encuestaDelExamen?: boolean; curso?: CursoDeLaMateria; cambios?: CambioDeTema[]; children: ReactNode }) {
  const leido = materia && (repaso || encuesta !== undefined || encuestaDelExamen !== undefined || curso || cambios) ? { materiaId: materia.id, practicas: materia.practicas, fechaExamen: materia.fechaExamen, preguntas: repaso, encuesta, encuestaDelExamen, curso, cambios } : null
  return (
    <Contexto.Provider value={materia}>
      <ContextoLeido.Provider value={leido}>{children}</ContextoLeido.Provider>
    </Contexto.Provider>
  )
}

/** La materia leída en el servidor, solo si es la que se pide (por id); si no, null y la pantalla la pide como siempre. */
export function useMateriaInicial(id: string | number): MateriaConPlan | null {
  const materia = useContext(Contexto)
  return materia && String(materia.id) === String(id) ? materia : null
}

/** CI5: el repaso de hoy de esa materia leído en el servidor, solo si es la que se pide; si no, undefined y `RepasarHoy` lo pide como siempre. */
export function useRepasoInicial(id: string | number): Question[] | undefined {
  const r = useContext(ContextoLeido)
  return r && String(r.materiaId) === String(id) ? r.preguntas : undefined
}

/** CI5: si le toca la encuesta de la 2.ª práctica, leído en el servidor; solo vale con las mismas prácticas con que se leyó (si no, undefined y la tarjeta lo pregunta). */
export function useEncuestaInicial(id: string | number, practicas: number): boolean | undefined {
  const r = useContext(ContextoLeido)
  return r && String(r.materiaId) === String(id) && r.practicas === practicas ? r.encuesta : undefined
}

/** L41 (C537): si le toca la encuesta del examen, leído en el servidor; solo vale con la misma fecha (si no, undefined y la tarjeta lo pregunta). */
export function useEncuestaDelExamenInicial(id: string | number, fechaExamen: string | null): boolean | undefined {
  const r = useContext(ContextoLeido)
  return r && String(r.materiaId) === String(id) && r.fechaExamen === fechaExamen ? r.encuestaDelExamen : undefined
}

/** CI8: el curso de esa materia leído en el servidor, solo si es la que se pide; si no, undefined y la tarjeta del curso lo pide como siempre. */
export function useCursoInicial(id: string | number): CursoDeLaMateria | undefined {
  const r = useContext(ContextoLeido)
  return r && String(r.materiaId) === String(id) ? r.curso : undefined
}

/** P3-18: las lecturas del servidor que ya se mostraron (en el servidor queda siempre vacío: no corren efectos). */
const cambiosUsados = new WeakSet<CambioDeTema[]>()

/** P3-18: «Qué cambió» leído en el servidor. Una sola vez: volver atrás en el navegador reusa la lectura y no lo repite. */
export function useCambiosIniciales(id: string | number): CambioDeTema[] | null {
  const r = useContext(ContextoLeido)
  return r && String(r.materiaId) === String(id) && r.cambios && !cambiosUsados.has(r.cambios) ? r.cambios : null
}

export function marcarCambiosUsados(cambios: CambioDeTema[] | null): void {
  if (cambios) cambiosUsados.add(cambios)
}
