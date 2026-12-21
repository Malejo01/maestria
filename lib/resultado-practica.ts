import { RESULTADOS } from '@/lib/textos'
import type { QuizConfig } from '@/lib/types'

/**
 * BE2 · La práctica que arma el alumno (libre, «Temas de tu profe», una revancha,
 * «Practicar» desde Mi progreso, la práctica extra de una tarea) no lleva nota:
 * no se muestra un porcentaje ni un «x/10», ni en rojo ni en ningún color.
 * Tampoco la lleva «Me preparo solo» (BJ7). Sólo una tarea (`assignmentId`) tiene nota. Sin `config` se trata como
 * tarea: ante la duda no se esconde una nota que sí existe.
 */
type ConfigDeNota = Pick<QuizConfig, 'assignmentId' | 'practicaExtraId' | 'practicaDeTarea' | 'autodidacta'>

export function esPracticaSinNota(config: ConfigDeNota | null | undefined): boolean {
  if (!config) return false
  // BJ7: «Me preparo solo» (diagnóstico, práctica y simulacro) no lleva nota: sólo «ya sabés» / «reforzar» por tema.
  if (config.autodidacta) return true
  if (config.practicaExtraId || config.practicaDeTarea) return true
  return !config.assignmentId
}

/** «7 de 10 bien»: lo que se cuenta, sin convertirlo en nota. Vacío si no se corrigió nada. */
export function resumenDeAciertos(correctas: number, corregidas: number): string {
  if (corregidas <= 0) return ''
  return RESULTADOS.practica.bien(correctas, corregidas)
}

/** BV10 · «Menos de la mitad bien» (con algo corregido): en modo portal el resultado habla con tono amable. */
export function esResultadoBajo(correctas: number, corregidas: number): boolean {
  return corregidas > 0 && correctas / corregidas < 0.5
}
