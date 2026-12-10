/**
 * AG7 · Tareas con el mismo nombre: cuando dos o más de una lista se llaman
 * igual, cada una suma lo que la distingue (la fecha en que se armó, las
 * preguntas y, si hace falta, la hora o un «n.º»). Sin repetidas el título
 * queda tal cual. Puro: lo usan la lista de tareas del alumno, «Mandar una
 * tarea al grupo» y la pestaña Diagnósticos del grupo.
 *
 *   «Diagnóstico integral · Lengua · 19/11 · 7 preguntas»
 */
import { ETIQUETA_DE_TAREA as T } from '@/lib/textos'

export interface TareaParaEtiquetar {
  titulo: string
  /** Cuándo se armó (ISO o Date); null si no se sabe. */
  creada: string | Date | null
  /** Cuántas preguntas tiene; null si no se sabe. */
  preguntas: number | null
}

export interface OpcionesDeEtiqueta {
  /** Zona horaria de las fechas. Por defecto la de Argentina: así el servidor (UTC) y el navegador dicen el mismo día. */
  zona?: string
  /** La lista ya dice cuántas preguntas tiene cada tarea en otra línea: la etiqueta no lo repite. */
  sinPreguntas?: boolean
}

/** Misma tarea escrita con o sin tildes, mayúsculas o espacios de más. */
const clave = (titulo: string) =>
  titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')

/** ¿El título ya dice ese día? («10/12» en «tarea del 10/12» o en «10/12/2026», con o sin cero adelante.) */
function tituloTraeElDia(titulo: string, dia: string): boolean {
  const [d, m] = dia.split('/')
  if (!d || !m) return false
  return new RegExp(`(^|\\D)0?${d}/0?${m}(\\D|$)`).test(titulo)
}

export const ZONA_POR_DEFECTO = 'America/Argentina/Buenos_Aires'

function fechaDe(creada: TareaParaEtiquetar['creada']): Date | null {
  if (creada === null) return null
  const fecha = creada instanceof Date ? creada : new Date(creada)
  return Number.isNaN(fecha.getTime()) ? null : fecha
}

/** Las etiquetas de la lista, en el mismo orden. */
export function etiquetasDeTareas(tareas: TareaParaEtiquetar[], opciones: OpcionesDeEtiqueta = {}): string[] {
  const zona = opciones.zona ?? ZONA_POR_DEFECTO
  const dia = (f: Date) => f.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', timeZone: zona })
  const hora = (f: Date) => f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zona })

  const grupos = new Map<string, number[]>()
  tareas.forEach((t, i) => grupos.set(clave(t.titulo), [...(grupos.get(clave(t.titulo)) ?? []), i]))

  const etiquetas = tareas.map((t) => t.titulo)

  for (const indices of grupos.values()) {
    if (indices.length < 2) continue
    const armar = (i: number, conHora: boolean) => {
      const t = tareas[i]
      const f = fechaDe(t.creada)
      // Si el título ya trae el día («Lengua · tarea del 10/12»), no se repite: sólo la hora.
      const yaTraeElDia = f ? tituloTraeElDia(t.titulo, dia(f)) : false
      const cuando = !f ? null : conHora ? (yaTraeElDia ? hora(f) : `${dia(f)} ${hora(f)}`) : yaTraeElDia ? null : dia(f)
      const partes = [t.titulo, cuando, t.preguntas !== null && !opciones.sinPreguntas ? T.preguntas(t.preguntas) : null]
      return partes.filter(Boolean).join(' · ')
    }
    const hayRepetidas = (lista: string[]) => new Set(lista).size < lista.length

    let propuestas = indices.map((i) => armar(i, false))
    if (hayRepetidas(propuestas)) propuestas = indices.map((i) => armar(i, true))
    if (hayRepetidas(propuestas)) {
      // Mismo minuto y mismas preguntas: el orden de la lista las distingue.
      const vistas = new Map<string, number>()
      propuestas = propuestas.map((p) => {
        const n = (vistas.get(p) ?? 0) + 1
        vistas.set(p, n)
        return `${p} · ${T.numero(n)}`
      })
    }
    indices.forEach((i, k) => {
      etiquetas[i] = propuestas[k]
    })
  }
  return etiquetas
}
