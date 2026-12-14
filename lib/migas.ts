/**
 * AG2 · Las migas de la ficha del alumno: «Alumnos > Nombre», o «Grupos >
 * [Grupo] > Nombre» si se llegó desde un grupo. Puras; los textos salen de
 * lib/textos.ts (MIGAS) y la URL de origen se valida acá.
 */
import type { Modalidad } from '@/lib/modalidad'
import { navDelDocente } from '@/lib/navegacion'
import type { PerfilDeInicio } from '@/lib/perfil-de-inicio'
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
  /** LS170 · Cómo da clases el docente y su perfil de inicio: la primera miga se llama como el destino de la barra («Alumnos» o «Cursos»). */
  modalidad?: Modalidad | null
  inicio?: PerfilDeInicio | null
}): Miga[] {
  const grupoId = grupoDeOrigen(o.volver)
  // Sin dato de cómo da clases (la pantalla todavía no lo sabe), las migas de siempre.
  const barra = o.modalidad || o.inicio ? navDelDocente(o.modalidad, o.inicio) : []
  const deAlumnos = barra.find((e) => e.href.endsWith('vista=alumnos'))
  const deGrupos = barra.find((e) => e.href.endsWith('vista=grupos'))
  if (grupoId === null) {
    // Sin origen en un grupo: el destino de la barra que lista a los alumnos (si la barra solo tiene «Cursos», ése).
    const destino = deAlumnos ?? deGrupos
    return [
      { etiqueta: destino?.etiqueta ?? MIGAS.alumnos, href: destino?.href ?? '/teacher?seccion=alumnos&vista=alumnos' },
      { etiqueta: o.nombre, href: null },
    ]
  }
  return [
    { etiqueta: deGrupos?.etiqueta ?? MIGAS.grupos, href: '/teacher?seccion=alumnos&vista=grupos' },
    { etiqueta: o.grupo?.trim() || MIGAS.grupo, href: `/teacher/grupos/${grupoId}` },
    { etiqueta: o.nombre, href: null },
  ]
}
