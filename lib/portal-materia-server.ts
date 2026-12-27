import { sql } from '@/lib/db'
import { leerMateriaPersonal } from '@/lib/autodidacta-server'
import type { GrupoDelInvitado } from '@/lib/practica-invitado'
import { getViewer, type Viewer } from '@/lib/auth-session'
import { portalDeLaMateria, portalDisponible } from '@/lib/portal-institucion-server'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { captureRouteFailure } from '@/lib/observability'

/**
 * BV5 · Un solo lugar que decide si QUIEN MIRA puede usar una materia personal. Decisión: docs/decisiones/bv0-portal-institucion.md
 * («Ajustes del consejo» 2): una cuenta pasa siempre (después cada ruta verifica que la materia sea suya); un invitado solo pasa si la
 * materia es suya, activa y del portal de un instituto con las dos llaves prendidas. Con cualquier llave apagada, sin la 074 o con
 * una materia ajena o que no es del portal, devuelve null y la ruta responde como siempre (401 al invitado).
 *
 * Se aflojan solo cuatro caminos: `GET /api/autodidacta/[id]`, `GET .../resultados`, `POST .../trabajo-practico` y la materia
 * personal de `generate-quiz`. Todo lo demás de `/api/autodidacta*` sigue exigiendo una cuenta.
 */
export interface ViewerParaMateria {
  viewer: Viewer
  /** El instituto de la materia, solo cuando quien mira es un invitado del portal; null para una cuenta. */
  portal: { slug: string; nombre: string } | null
}

/** ¿Es de este invitado la materia personal activa? Sin las columnas nuevas, false. */
async function esMateriaDelInvitado(userId: string, programId: number): Promise<boolean> {
  try {
    const [f] = (await sql`
      SELECT 1 AS si FROM teacher_programs
      WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
      LIMIT 1
    `) as { si: number }[]
    return Boolean(f)
  } catch (error) {
    if (esFaltaDeMigracion(error)) return false
    throw error
  }
}

/** Para un viewer ya resuelto: lo mismo que `viewerParaMateria`, sin volver a leer la sesión. */
export async function viewerParaMateriaDe(viewer: Viewer | null, programId: number): Promise<ViewerParaMateria | null> {
  if (!viewer) return null
  if (!viewer.isGuest) return { viewer, portal: null }
  if (!Number.isSafeInteger(programId) || programId <= 0) return null
  const portal = await portalDeLaMateria(programId)
  if (!portal) return null
  if (!(await esMateriaDelInvitado(viewer.id, programId))) return null
  return { viewer, portal }
}

export async function viewerParaMateria(programId: number): Promise<ViewerParaMateria | null> {
  return viewerParaMateriaDe(await getViewer(), programId)
}

/** A dónde va un invitado que cae en «Mis materias»: la portada del instituto de su materia más reciente, o `/aulas`. */
export async function destinoDelInvitado(userId: string): Promise<string> {
  if (!(await portalDisponible())) return '/aulas'
  try {
    const [f] = (await sql`
      SELECT i.slug
      FROM teacher_programs t
      JOIN programas_compartidos p ON p.id = t.programa_compartido_id
      JOIN instituciones i ON i.id = p.institucion_id
      WHERE t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active' AND i.portal_activo = TRUE AND i.slug IS NOT NULL
      ORDER BY t.id DESC
      LIMIT 1
    `) as { slug: string }[]
    return f?.slug ? `/i/${f.slug}` : '/aulas'
  } catch (error) {
    if (esFaltaDeMigracion(error)) return '/aulas'
    throw error
  }
}

/** Adonde manda el layout de `/autodidacta` a quien no es nadie: el ingreso, y de vuelta a «Mis materias». */
export const INGRESO_DE_AUTODIDACTA = '/sign-in?callbackUrl=%2Fautodidacta'

/**
 * F1 · El año del programa compartido del que salió la materia, como lo pasa el banco (`grado`). Se lee del programa en cada pedido,
 * no de la copia del alumno ni del navegador. Sin programa, sin año o si la lectura falla: null (se practica sin grado, como antes).
 */
async function anioDelPrograma(userId: string, programId: number): Promise<string | null> {
  try {
    const [f] = (await sql`
      SELECT pc.anio
      FROM teacher_programs t
      JOIN programas_compartidos pc ON pc.id = t.programa_compartido_id
      WHERE t.id = ${programId} AND t.user_id = ${userId} AND t.personal = TRUE
      LIMIT 1
    `) as { anio: number | null }[]
    return f?.anio ? String(f.anio) : null
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/portal-materia-server', operation: 'anio-del-programa' })
    return null
  }
}

/**
 * La materia del portal de un invitado, con la forma de «grupo» que ya entiende la práctica del invitado (AG8): así `generate-quiz` le
 * aplica los mismos recortes (materia, unidades y temas salen de la base, no del navegador; sin ensayos; hasta 10 preguntas).
 * null si la materia no se puede leer.
 */
export async function grupoDeLaMateriaDelPortal(userId: string, programId: number): Promise<GrupoDelInvitado | null> {
  const materia = await leerMateriaPersonal(userId, programId, new Date(), { invitado: true })
  if (!materia) return null
  return {
    teacherProgramId: programId,
    abierto: true,
    practicaInvitados: true,
    temasAbiertos: null,
    subjectName: materia.nombre,
    nivel: materia.nivel,
    grado: await anioDelPrograma(userId, programId),
    units: materia.unidades,
  }
}
