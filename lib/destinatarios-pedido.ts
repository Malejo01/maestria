import { ERRORES_API, MANDAR_A_ALUMNOS, REVISA_Y_APROBA, TAREA_PARA_VARIOS } from '@/lib/textos'
import { CODIGO_SIN_APROBAR } from '@/lib/revisa-y-aproba'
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

/**
 * Qué responde la ruta cuando `crearTareaParaAlumnos` no la creó. `codigo` es estable (EQB18.1): es el motivo, salvo
 * «sin aprobar», que ya tenía el suyo. La pantalla decide por él y no por el texto.
 */
export function respuestaDelMotivo(motivo: MotivoSinTarea): { status: number; error: string; codigo: string } {
  if (motivo === 'sinAprobar') return { status: 409, error: REVISA_Y_APROBA.noSeManda, codigo: CODIGO_SIN_APROBAR }
  return { ...estadoYTexto(motivo), codigo: motivo }
}

function estadoYTexto(motivo: Exclude<MotivoSinTarea, 'sinAprobar'>): { status: number; error: string } {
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
    case 'yaCerro':
      return { status: 409, error: E.yaCerro }
    case 'sin052':
      return { status: 409, error: E.sinActualizar }
    case 'grupoAjeno':
      return { status: 404, error: E.grupoAjeno }
    case 'cuestionarioAjeno':
      return { status: 403, error: E.cuestionarioAjeno }
    case 'otraMateria':
      return { status: 400, error: E.otraMateria }
    case 'borrador':
      return { status: 409, error: E.otro }
    case 'sinChequeo':
      return { status: 500, error: E.otro }
  }
}

/** Los rechazos que dicen «grupo» y tienen su versión para la docente particular (decisión 20). */
const PARA_LA_PARTICULAR = [
  { codigo: 'yaAsignada', texto: E.yaAsignada, particular: E.yaAsignadaParticular },
  { codigo: 'alumnoAjeno', texto: E.alumnoAjeno, particular: E.alumnoAjenoParticular },
  { codigo: 'yaCerro', texto: E.yaCerro, particular: E.yaCerroParticular },
  // Los dos de mandar a todo el grupo (los responde la ruta, no `crearTareaParaAlumnos`).
  { codigo: 'yaMandada', texto: TAREA_PARA_VARIOS.yaMandada, particular: TAREA_PARA_VARIOS.yaMandadaParticular },
  { codigo: 'yaIndividual', texto: TAREA_PARA_VARIOS.diagnosticoIndividual, particular: TAREA_PARA_VARIOS.diagnosticoIndividualParticular },
]

const TEXTOS_FIJOS = new Set<unknown>([
  ...Object.values(MANDAR_A_ALUMNOS.errores),
  ...Object.values(ERRORES_API),
  ...Object.values(TAREA_PARA_VARIOS),
  REVISA_Y_APROBA.noSeManda,
])

/**
 * EQC10.5 · ¿Es un rechazo escrito entero en lib/textos.ts? Solo a esos se les cambia el vocabulario («grupo» por «curso»):
 * en los que traen un dato (el nombre de la materia), cambiaría también el nombre que puso el docente.
 */
export const esTextoFijoAlMandar = (texto: string): boolean => TEXTOS_FIJOS.has(texto)

/** El error del servidor en palabras de la particular. Se elige por `codigo`; sin código (servidor viejo), por el texto. */
export function errorParaLaParticular(error: string, codigo?: string | null): string {
  const variante = PARA_LA_PARTICULAR.find((v) => (codigo ? v.codigo === codigo : v.texto === error))
  return variante?.particular ?? error
}
