/**
 * AZ2 · Mi progreso por tema: la parte pura.
 *
 * El alumno ve «bien», «regular» o «a reforzar» por tema, sin nota ni
 * porcentaje. La cuenta es la del docente (`temasDeIntentos` + `armarTemas` de
 * lib/alumnos-docente.ts, con sus umbrales): acá sólo se le pone otra palabra
 * al estado, para que lo que ve el alumno y lo que ve su docente nunca se
 * contradigan.
 *
 *  - dominado → bien
 *  - flojo → a reforzar
 *  - sin_datos con pocas respuestas (menos de `RESPUESTAS_PARA_FLOJO`) → poca práctica
 *  - sin_datos con respuestas suficientes y buen acierto → regular (todavía
 *    no alcanza para decir «bien»)
 */

import { armarTemas, RESPUESTAS_PARA_FLOJO, temasDeIntentos, temasUnicos, type IntentoParaTemas, type TemaDeAlumno } from '@/lib/alumnos-docente'
import { normalizarTema } from '@/lib/a-reforzar'
import type { OrigenDelTema } from '@/lib/origen-del-tema'
import { temaCortoParaAlumno } from '@/lib/tema-corto'

export type EstadoParaElAlumno = 'bien' | 'regular' | 'a_reforzar' | 'poco'

export interface TemaDelProgreso {
  materia: string
  tema: string
  estado: EstadoParaElAlumno
  origen: OrigenDelTema | null
  /** EQC15.3 · El grupo del intento más reciente de este tema que tuvo uno: ahí se practica. */
  grupoId?: number
}

export function estadoParaElAlumno(tema: Pick<TemaDeAlumno, 'estado' | 'calificadas'>): EstadoParaElAlumno {
  if (tema.estado === 'dominado') return 'bien'
  if (tema.estado === 'flojo') return 'a_reforzar'
  return tema.calificadas >= RESPUESTAS_PARA_FLOJO ? 'regular' : 'poco'
}

const ORDEN: Record<EstadoParaElAlumno, number> = { a_reforzar: 0, regular: 1, bien: 2, poco: 3 }

/** La clave de un tema: materia y nombre corto SIN truncar, normalizado (el truncado con «…» es sólo para mostrar). */
export function claveDelTema(materia: string, tema: string): string {
  return `${materia}|${normalizarTema(temaCortoParaAlumno(tema, Number.MAX_SAFE_INTEGER)) || normalizarTema(tema)}`
}

/** Los temas de UN alumno (los intentos ya son suyos), por materia, lo que más conviene mirar primero. */
export function progresoPorTema(intentos: readonly (IntentoParaTemas & { materia: string; grupoId?: number | null })[]): TemaDelProgreso[] {
  const porMateria = new Map<string, IntentoParaTemas[]>()
  for (const i of intentos) porMateria.set(i.materia, [...(porMateria.get(i.materia) ?? []), i])

  // AZ6 · UNA fila por tema y materia. Los temarios traen el mismo tema con textos distintos según el
  // cuestionario («Fracciones: suma y resta», «Fracciones: ejemplos»…): se juntan por el nombre corto que ve el
  // alumno (SIN truncar: el «…» es sólo para mostrar), se suman sus respuestas y el estado sale de la MISMA regla
  // (`estadoDeTema`) sobre el total.
  const juntos = new Map<string, { materia: string; tema: string; mayor: number; correctas: number; calificadas: number }>()
  for (const [materia, lista] of porMateria) {
    for (const temas of temasDeIntentos(lista).values()) {
      for (const t of temas) {
        const clave = claveDelTema(materia, t.tema)
        const actual = juntos.get(clave)
        if (!actual) {
          juntos.set(clave, { materia, tema: t.tema, mayor: t.calificadas, correctas: t.correctas, calificadas: t.calificadas })
          continue
        }
        actual.correctas += t.correctas
        actual.calificadas += t.calificadas
        // El nombre completo que se usa para practicar es el de la variante con más respuestas.
        if (t.calificadas > actual.mayor) {
          actual.mayor = t.calificadas
          actual.tema = t.tema
        }
      }
    }
  }

  // De dónde sale: se cuenta por CONJUNTO de ids (una tarea, una vez; una práctica, una vez), no sumando
  // contadores: un cuestionario que trae dos variantes del mismo tema no es «2 tareas».
  const tareasDe = new Map<string, Set<number>>()
  const practicasDe = new Map<string, Set<number>>()
  const grupoDe = new Map<string, number>()
  intentos.forEach((intento, indice) => {
    for (const nombre of temasUnicos(intento.temas).values()) {
      const clave = claveDelTema(intento.materia, nombre)
      // Los intentos llegan del más nuevo al más viejo.
      if (intento.grupoId != null && !grupoDe.has(clave)) grupoDe.set(clave, intento.grupoId)
      if (intento.assignmentId === null) practicasDe.set(clave, (practicasDe.get(clave) ?? new Set()).add(indice))
      else tareasDe.set(clave, (tareasDe.get(clave) ?? new Set()).add(intento.assignmentId))
    }
  })
  const origenDe = (clave: string): OrigenDelTema | null => {
    const tareas = tareasDe.get(clave)?.size ?? 0
    const practicas = practicasDe.get(clave)?.size ?? 0
    return tareas + practicas === 0 ? null : { tareas, practicas, fechas: [] }
  }

  const salida: TemaDelProgreso[] = [...juntos].flatMap(([clave, j]) =>
    armarTemas([{ tema: j.tema, correctas: j.correctas, calificadas: j.calificadas }]).map((t) => ({
      materia: j.materia,
      tema: t.tema,
      estado: estadoParaElAlumno(t),
      origen: origenDe(clave),
      ...(grupoDe.has(clave) ? { grupoId: grupoDe.get(clave) } : {}),
    })),
  )
  return salida.sort(
    (a, b) => ORDEN[a.estado] - ORDEN[b.estado] || a.materia.localeCompare(b.materia, 'es') || a.tema.localeCompare(b.tema, 'es'),
  )
}

/** Lo mínimo de un grupo del alumno para saber si se puede practicar un tema ahí. */
export interface GrupoParaPracticar {
  id: number
  status?: string
  subjectName?: string
  programaPendiente?: boolean
  units?: { topics: { id: string; name: string }[] }[]
  unidadesDePractica?: { topics: { id: string; name: string }[] }[] | null
}

/** Lo que el invitado puede pedir hoy (AG8): cuántas le quedan y qué grupos apagaron la práctica. */
export interface TopeDelInvitado {
  quedan: number
  apagados: number[]
}

/**
 * AZ2 · ¿Con qué grupo se practica este tema? El de SU materia (EQC9.1: dos materias pueden tener el mismo tema) que lo tiene en su temario (por nombre, sin mirar
 * mayúsculas ni tildes): así la práctica usa su nivel, grado y temario. Un grupo cerrado, a la
 * espera del programa o (para el invitado) con la práctica apagada no sirve; sin cupo, el invitado
 * tampoco practica. EQC15.3: si el intento fue en un grupo donde sigue, solo ese. Sin grupo, null: quien tiene cuenta practica «suelto» y el invitado no practica.
 */
export function grupoParaPracticar<G extends GrupoParaPracticar>(
  tema: string,
  grupos: readonly G[],
  invitado: TopeDelInvitado | null,
  materia?: string,
  grupoDelIntento?: number,
): { grupo: G; tema: { id: string; name: string } } | null {
  if (invitado && invitado.quedan <= 0) return null
  const buscado = normalizarTema(tema)
  if (!buscado) return null
  // EQC15.3: si sigue en el grupo del intento es ese o ninguno (no otro que tenga un tema con el mismo nombre). Si ya no está (cambió de curso o repite), se busca por materia.
  const delIntento = grupoDelIntento !== undefined && grupos.some((g) => g.id === grupoDelIntento)
  // EQC9.4: la materia del intento puede ser un nombre viejo o «Repaso del día». Solo filtra si algún grupo suyo (también cerrado) se llama así.
  const deLaMateria = materia ? normalizarTema(materia) : ''
  const filtraPorMateria = !delIntento && deLaMateria !== '' && grupos.some((g) => g.subjectName !== undefined && normalizarTema(g.subjectName) === deLaMateria)
  for (const grupo of grupos) {
    if (grupo.status === 'closed' || grupo.programaPendiente) continue
    if (delIntento && grupo.id !== grupoDelIntento) continue
    if (filtraPorMateria && grupo.subjectName !== undefined && normalizarTema(grupo.subjectName) !== deLaMateria) continue
    if (invitado?.apagados.includes(grupo.id)) continue
    for (const unidad of grupo.unidadesDePractica ?? grupo.units ?? []) {
      const encontrado = unidad.topics.find((t) => normalizarTema(t.name) === buscado)
      if (encontrado) return { grupo, tema: { id: encontrado.id, name: encontrado.name } }
    }
  }
  return null
}
