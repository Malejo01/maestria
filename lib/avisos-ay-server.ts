import { hrefDeFicha } from '@/lib/buscar-alumno'
import { invitacionesSinUsarDelDocente, leerMisAlumnos } from '@/lib/alumnos-docente-server'
import { avisosDeExamenCerca, avisosDeInvitadosSinEntrar, type AlumnoParaExamen } from '@/lib/avisos-ay'
import type { Aviso, Lectura } from '@/lib/avisos/tipos'
import { urlDelSitio } from '@/lib/sitio'

/**
 * AY2 y AY3 · Los avisos de seguimiento, de lo que ya hay en la base y al leer
 * la campanita (sin cron, sin migración). Cada uno falla por su lado: si una
 * lectura rompe, la campanita sigue con el resto.
 */

async function invitados(docenteId: string, ahora: Date, lectura: Lectura): Promise<Aviso[]> {
  const filas = await invitacionesSinUsarDelDocente(docenteId)
  return avisosDeInvitadosSinEntrar(
    filas.map((f) => ({ id: f.id, nombre: f.nombre, grupoNombre: f.grupoNombre, codigo: f.codigo, creadaEl: f.creadaEl })),
    ahora,
    lectura,
    urlDelSitio(),
  )
}

async function examenes(docenteId: string, ahora: Date, lectura: Lectura): Promise<Aviso[]> {
  const { alumnos } = await leerMisAlumnos(docenteId, ahora)
  const paraAvisar: AlumnoParaExamen[] = alumnos.map((a) => ({
    clave: a.clave,
    nombre: a.nombre,
    href: hrefDeFicha(a),
    fechas: [...a.examenes.map((e) => e.preparacion.fecha), a.fechaExamen],
    tema: a.temaMasFlojo,
    pendiente: Boolean(a.pendiente),
  }))
  return avisosDeExamenCerca(paraAvisar, ahora, lectura)
}

export async function avisosDeSeguimiento(docenteId: string, lectura: Lectura, ahora: Date = new Date()): Promise<Aviso[]> {
  const [deInvitados, deExamenes] = await Promise.all([
    invitados(docenteId, ahora, lectura).catch((error) => {
      console.warn('[avisos] no se leyeron los invitados sin entrar:', error instanceof Error ? error.message : 'error')
      return [] as Aviso[]
    }),
    examenes(docenteId, ahora, lectura).catch((error) => {
      console.warn('[avisos] no se leyeron los exámenes cercanos:', error instanceof Error ? error.message : 'error')
      return [] as Aviso[]
    }),
  ])
  return [...deInvitados, ...deExamenes]
}
