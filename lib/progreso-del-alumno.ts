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

import { armarTemas, RESPUESTAS_PARA_FLOJO, temasDeIntentos, type IntentoParaTemas, type TemaDeAlumno } from '@/lib/alumnos-docente'
import { normalizarTema } from '@/lib/a-reforzar'
import type { OrigenDelTema } from '@/lib/origen-del-tema'

export type EstadoParaElAlumno = 'bien' | 'regular' | 'a_reforzar' | 'poco'

export interface TemaDelProgreso {
  materia: string
  tema: string
  estado: EstadoParaElAlumno
  origen: OrigenDelTema | null
}

export function estadoParaElAlumno(tema: Pick<TemaDeAlumno, 'estado' | 'calificadas'>): EstadoParaElAlumno {
  if (tema.estado === 'dominado') return 'bien'
  if (tema.estado === 'flojo') return 'a_reforzar'
  return tema.calificadas >= RESPUESTAS_PARA_FLOJO ? 'regular' : 'poco'
}

const ORDEN: Record<EstadoParaElAlumno, number> = { a_reforzar: 0, regular: 1, bien: 2, poco: 3 }

/** Los temas de UN alumno (los intentos ya son suyos), por materia, lo que más conviene mirar primero. */
export function progresoPorTema(intentos: readonly (IntentoParaTemas & { materia: string })[]): TemaDelProgreso[] {
  const porMateria = new Map<string, IntentoParaTemas[]>()
  for (const i of intentos) porMateria.set(i.materia, [...(porMateria.get(i.materia) ?? []), i])

  const salida: TemaDelProgreso[] = []
  for (const [materia, lista] of porMateria) {
    for (const temas of temasDeIntentos(lista).values()) {
      for (const t of armarTemas(temas)) {
        salida.push({ materia, tema: t.tema, estado: estadoParaElAlumno(t), origen: t.origen ?? null })
      }
    }
  }
  return salida.sort(
    (a, b) => ORDEN[a.estado] - ORDEN[b.estado] || a.materia.localeCompare(b.materia, 'es') || a.tema.localeCompare(b.tema, 'es'),
  )
}

/** Lo mínimo de un grupo del alumno para saber si se puede practicar un tema ahí. */
export interface GrupoParaPracticar {
  id: number
  status?: string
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
 * AZ2 · ¿Con qué grupo se practica este tema? El que lo tiene en su temario (por nombre, sin mirar
 * mayúsculas ni tildes): así la práctica usa su nivel, grado y temario. Un grupo cerrado, a la
 * espera del programa o (para el invitado) con la práctica apagada no sirve; sin cupo, el invitado
 * tampoco practica. Sin grupo, null: quien tiene cuenta practica «suelto» y el invitado no practica.
 */
export function grupoParaPracticar<G extends GrupoParaPracticar>(
  tema: string,
  grupos: readonly G[],
  invitado: TopeDelInvitado | null,
): { grupo: G; tema: { id: string; name: string } } | null {
  if (invitado && invitado.quedan <= 0) return null
  const buscado = normalizarTema(tema)
  if (!buscado) return null
  for (const grupo of grupos) {
    if (grupo.status === 'closed' || grupo.programaPendiente) continue
    if (invitado?.apagados.includes(grupo.id)) continue
    for (const unidad of grupo.unidadesDePractica ?? grupo.units ?? []) {
      const encontrado = unidad.topics.find((t) => normalizarTema(t.name) === buscado)
      if (encontrado) return { grupo, tema: { id: encontrado.id, name: encontrado.name } }
    }
  }
  return null
}
