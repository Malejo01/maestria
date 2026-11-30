import { esMateriaPendiente } from '@/lib/materia-pendiente'

/**
 * AE3 · Lo que ve el alumno de un aula cuyo programa todavía no se subió.
 *
 * `espera`: «Tu profe está preparando tu material» (sin temario, sin práctica,
 * sin botones). `material`: el aula de siempre.
 */
export function vistaDelAulaParaAlumno(aula: { programaPendiente: boolean }): 'espera' | 'material' {
  return aula.programaPendiente ? 'espera' : 'material'
}

/**
 * El vacío de «Mis tareas» cuando el alumno está en algún grupo pero no tiene tareas.
 * `esperando`: todos sus grupos esperan el programa (no se menciona practicar).
 * `invitado`: el invitado no practica todavía. `conPractica`: el de siempre.
 */
export function mensajeSinTareas(o: { todosPendientes: boolean; esInvitado: boolean }): 'esperando' | 'invitado' | 'conPractica' {
  if (o.todosPendientes) return 'esperando'
  return o.esInvitado ? 'invitado' : 'conPractica'
}

/** Verdadero si las unidades de la materia del aula todavía no existen. Para las rutas. */
export function aulaSinPrograma(units: unknown): boolean {
  return esMateriaPendiente(units)
}
