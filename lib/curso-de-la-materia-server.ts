import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { seCerroSuCurso, sumaEnLosTotales } from '@/lib/curso-cerrado-server'
import { leerComoTeVeTuDocente, sugerenciaParaLaMateria } from '@/lib/cursos-institucion-server'
import type { SugerenciaDelCurso } from '@/lib/cursos-institucion'
import { captureRouteFailure } from '@/lib/observability'
import { yaRespondio } from '@/lib/progreso-compartido'
import { leerConsentimiento } from '@/lib/progreso-compartido-server'
import type { AlumnoDelCurso } from '@/lib/vista-del-curso'

/**
 * CI8 · Lo que `GET /api/autodidacta/[id]/curso` responde y lo que el layout de la materia lee en el servidor para que la tarjeta del
 * curso llegue dibujada. Es la misma lectura para los dos: la ruta devuelve exactamente esto.
 *   { curso: null }  → la materia no está en un curso.
 *   con curso        → { curso, compartir (lo que se comparte HOY), respondio, comoTeVe? (CG5), sugerencia? (CI3) }.
 * No lee a otros alumnos ni respuestas: solo llama a las tres funciones de siempre, cada una acotada a la materia y a la persona.
 */
export type CursoDeLaMateria =
  /** L54 (C662): `cerrado` si la materia era de un curso que se cerró. L59 (O2): `sumaEnTotales` solo si hay algo que decidir. */
  | { curso: null; cerrado?: true; sumaEnTotales?: boolean }
  | {
      curso: { nombre: string; docente: string; activo: boolean; coordina?: true; /** L40-d · La tarjeta muestra el texto que avisa de los totales. */ totales?: true }
      compartir: boolean
      respondio: boolean
      comoTeVe?: AlumnoDelCurso
      sugerencia?: SugerenciaDelCurso
    }

/** CI3 · Un fallo de la sugerencia no tira la tarjeta del curso. */
async function sugerenciaSinRomper(userId: string, materiaId: number): Promise<SugerenciaDelCurso | null> {
  try {
    return await sugerenciaParaLaMateria(userId, materiaId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/curso', operation: 'GET-sugerencia' })
    return null
  }
}

/**
 * null si la materia no es de `userId` (o sin la 071): para la ruta es el 404. Si falla la lectura del consentimiento o la de «Así te ve»,
 * lanza (la ruta responde 500; el layout lo atrapa y la tarjeta pide como siempre). El que llama ya comprobó `cursosDisponibles()`.
 */
export async function leerCursoDeLaMateria(userId: string, materiaId: number): Promise<CursoDeLaMateria | null> {
  const c = await leerConsentimiento(userId, materiaId)
  if (!c) return null
  if (!c.curso) {
    if (!(await seCerroSuCurso(userId, materiaId))) return { curso: null }
    const suma = totalesDeLinkActivos() ? await sumaEnLosTotales(userId, materiaId) : null
    return { curso: null, cerrado: true, ...(suma === null ? {} : { sumaEnTotales: suma }) }
  }
  // CG5 · «Así te ve tu docente»: la fila que ve la docente (misma función), también antes de compartir. Sin curso abierto con docente, no hay bloque.
  const comoTeVe = c.curso.activo ? await leerComoTeVeTuDocente(userId, materiaId) : null
  // CI3 · La sugerencia de la docente: del curso a la alumna, sin mirar si comparte.
  const sugerencia = c.curso.activo ? await sugerenciaSinRomper(userId, materiaId) : null
  return {
    curso: { nombre: c.curso.nombre, docente: c.curso.docente, activo: c.curso.activo, ...(c.curso.coordina ? { coordina: true as const } : {}), ...(c.curso.totales ? { totales: true as const } : {}) },
    compartir: c.vigente,
    respondio: yaRespondio(c),
    ...(comoTeVe ? { comoTeVe } : {}),
    ...(sugerencia ? { sugerencia } : {}),
  }
}
