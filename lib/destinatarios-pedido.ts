import { MANDAR_A_ALUMNOS } from '@/lib/textos'
import type { AlumnoDestinatario, MotivoSinTarea } from '@/lib/destinatarios-server'

/**
 * AS2 · El pedido de «mandar a algunos alumnos»: leer `destinatarios` del POST y
 * traducir el motivo con que `crearTareaParaAlumnos` no la creó. Puro.
 */

/** Más que esto no es «algunos alumnos»: un grupo entero se manda como grupo. */
export const MAXIMO_DE_DESTINATARIOS = 300

export type LecturaDeDestinatarios =
  | { ok: true; alumnos: AlumnoDestinatario[] | null }
  | { ok: false; motivo: 'vacio' | 'invalido' }

/**
 * `undefined` o `null`: el pedido no trae destinatarios (se manda al grupo, como siempre).
 * Un arreglo vacío o con algo que no es `{ userId }` o `{ invitacionId }`: inválido.
 */
export function leerDestinatariosDelPedido(valor: unknown): LecturaDeDestinatarios {
  if (valor === undefined || valor === null) return { ok: true, alumnos: null }
  if (!Array.isArray(valor)) return { ok: false, motivo: 'invalido' }
  if (valor.length === 0) return { ok: false, motivo: 'vacio' }
  if (valor.length > MAXIMO_DE_DESTINATARIOS) return { ok: false, motivo: 'invalido' }

  const alumnos: AlumnoDestinatario[] = []
  for (const item of valor) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return { ok: false, motivo: 'invalido' }
    const { userId, invitacionId } = item as Record<string, unknown>
    const tieneUsuario = userId !== undefined && userId !== null
    const tieneInvitacion = invitacionId !== undefined && invitacionId !== null
    // Una persona es una cosa o la otra.
    if (tieneUsuario === tieneInvitacion) return { ok: false, motivo: 'invalido' }
    if (tieneUsuario) {
      if (typeof userId !== 'string' || userId.trim() === '') return { ok: false, motivo: 'invalido' }
      alumnos.push({ userId })
    } else {
      if (typeof invitacionId !== 'number' || !Number.isInteger(invitacionId) || invitacionId <= 0) {
        return { ok: false, motivo: 'invalido' }
      }
      alumnos.push({ invitacionId })
    }
  }
  return { ok: true, alumnos }
}

const E = MANDAR_A_ALUMNOS.errores

/** Qué responde la ruta cuando `crearTareaParaAlumnos` no la creó. */
export function respuestaDelMotivo(motivo: MotivoSinTarea): { status: number; error: string } {
  switch (motivo) {
    case 'sinAlumnos':
      return { status: 400, error: E.sinDestinatarios }
    case 'alumnoAjeno':
      return { status: 400, error: E.alumnoAjeno }
    case 'fechas':
      return { status: 400, error: E.fechas }
    case 'sinPrograma':
      return { status: 400, error: E.sinPrograma }
    case 'yaAsignada':
      return { status: 409, error: E.yaAsignada }
    case 'sin052':
      return { status: 409, error: E.sinActualizar }
    case 'grupoAjeno':
      return { status: 404, error: 'Aula no encontrada' }
    case 'cuestionarioAjeno':
      return { status: 403, error: 'El cuestionario no pertenece a este docente' }
    case 'otraMateria':
      return { status: 400, error: 'El cuestionario es de otra materia. Asigná uno de la materia del aula.' }
    case 'borrador':
      return { status: 409, error: E.otro }
    case 'sinChequeo':
      return { status: 500, error: E.otro }
  }
}
