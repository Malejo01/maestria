/**
 * AG2 · Las migas de la ficha del alumno: «Alumnos > Nombre», o «Grupos >
 * [Grupo] > Nombre» si se llegó desde un grupo. Puras; los textos salen de
 * lib/textos.ts (MIGAS) y la URL de origen se valida acá.
 */
import { MIGAS } from '@/lib/textos'

export interface Miga {
  etiqueta: string
  /** null = la pantalla actual (no es link). */
  href: string | null
}

/** Sólo se vuelve a un grupo propio: `/teacher/grupos/<id>`; cualquier otra cosa se ignora. */
export function grupoDeOrigen(volver: string | null | undefined): number | null {
  const coincide = /^\/teacher\/grupos\/(\d+)$/.exec((volver ?? '').split('?')[0])
  return coincide ? Number(coincide[1]) : null
}

export function migasDeLaFicha(o: {
  nombre: string
  /** `?volver=` de la URL. */
  volver?: string | null
  /** `?grupo=` de la URL: el nombre del grupo, para la miga. */
  grupo?: string | null
}): Miga[] {
  const grupoId = grupoDeOrigen(o.volver)
  if (grupoId === null) {
    return [
      { etiqueta: MIGAS.alumnos, href: '/teacher?seccion=alumnos&vista=alumnos' },
      { etiqueta: o.nombre, href: null },
    ]
  }
  return [
    { etiqueta: MIGAS.grupos, href: '/teacher?seccion=alumnos&vista=grupos' },
    { etiqueta: o.grupo?.trim() || MIGAS.grupo, href: `/teacher/grupos/${grupoId}` },
    { etiqueta: o.nombre, href: null },
  ]
}
