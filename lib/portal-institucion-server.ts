import { sql } from '@/lib/db'
import {
  armarCarreras,
  LARGO_MAXIMO_DE_LA_DESCRIPCION,
  normalizarCarreras,
  portalGlobalActivo,
  slugDeInstitutoValido,
  type PortalDeInstituto,
  type ProgramaDelPortal,
} from '@/lib/portal-institucion'
import { cerrarCursosDeLosProgramas } from '@/lib/cursos-institucion-server'
import { leerCalendario } from '@/lib/instituciones-calendario-server'
import type { TurnoDelCalendario } from '@/lib/instituciones-calendario'
import { captureRouteFailure } from '@/lib/observability'
import { obtenerPublicadoPorSlug, type ProgramaCompartido } from '@/lib/programas-compartidos-server'
import { slugValido } from '@/lib/programas-compartidos'
import { tieneLa074 } from '@/lib/valvulas-institucion'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { CLAVE_DEL_PEDIDO } from '@/lib/pedido-de-materia'

export { olvidarLa074, tieneLa074 } from '@/lib/valvulas-institucion'

/**
 * BV1 · El portal del instituto, la parte que toca la base (migración 074). Decisión: docs/decisiones/bv0-portal-institucion.md.
 *
 * LAS DOS LLAVES: `MAESTRIA_PORTAL_INSTITUCION=1` (global, sin ella ninguna lectura pública consulta nada) e
 * `instituciones.portal_activo` (por instituto). Con cualquiera apagada, o sin la 074, las lecturas públicas devuelven null
 * y `/i/<slug>` es la 404 de siempre. Las funciones del admin solo necesitan la 074 (Mauro prepara el instituto antes de
 * prenderlo).
 *
 * LA PRIVACIDAD: nada de acá lee alumnos. La portada solo ve nombres de programas publicados y asignados.
 */

/** La llave global y la migración. Sin la variable, ni siquiera consulta. */
export async function portalDisponible(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (!portalGlobalActivo(env)) return false
  return tieneLa074()
}

interface FilaDeInstituto {
  id: number
  slug: string
  nombre: string
  descripcion: string
  carreras: unknown
}

/** El instituto con el portal prendido, por slug; null con cualquier llave apagada. Sin programas. */
async function institutoAbierto(slug: string): Promise<FilaDeInstituto | null> {
  if (!slugDeInstitutoValido(slug)) return null
  if (!(await portalDisponible())) return null
  try {
    const [f] = (await sql`
      SELECT id, slug, nombre, descripcion, carreras FROM instituciones
      WHERE slug = ${slug} AND portal_activo = TRUE
      LIMIT 1
    `) as Record<string, unknown>[]
    if (!f) return null
    return { id: Number(f.id), slug: String(f.slug), nombre: String(f.nombre), descripcion: String(f.descripcion ?? ''), carreras: f.carreras }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return null
    throw error
  }
}

/** El nombre, con las mismas puertas que la portada y sin leer los programas (la imagen del link). */
export async function nombreDelPortal(slug: string): Promise<string | null> {
  return (await institutoAbierto(slug))?.nombre ?? null
}

/** La portada: el instituto y sus programas publicados y asignados, agrupados. null si no existe o está apagado. */
export async function leerPortal(slug: string): Promise<PortalDeInstituto | null> {
  const inst = await institutoAbierto(slug)
  if (!inst) return null
  const filas = (await sql`
    SELECT slug, nombre, carrera, anio,
           jsonb_array_length(temario) AS unidades,
           COALESCE((SELECT SUM(jsonb_array_length(u -> 'topics')) FROM jsonb_array_elements(temario) u), 0)::int AS temas
    FROM programas_compartidos
    WHERE institucion_id = ${inst.id} AND estado = 'publicado' AND slug IS NOT NULL
    LIMIT 500
  `) as Record<string, unknown>[]
  const programas: ProgramaDelPortal[] = filas.map((f) => ({
    slug: String(f.slug),
    nombre: String(f.nombre),
    carrera: String(f.carrera ?? ''),
    anio: f.anio === null || f.anio === undefined ? null : Number(f.anio),
    unidades: Number(f.unidades ?? 0),
    temas: Number(f.temas ?? 0),
  }))
  return {
    id: inst.id,
    slug: inst.slug,
    nombre: inst.nombre,
    descripcion: inst.descripcion,
    carreras: armarCarreras(programas, normalizarCarreras(inst.carreras)),
    materias: programas.length,
  }
}

/** Un programa publicado y asignado a un instituto con el portal prendido; null en cualquier otro caso. */
export async function programaDelPortal(
  slugInstituto: string,
  slugPrograma: string,
): Promise<{ instituto: { id: number; slug: string; nombre: string }; programa: ProgramaCompartido } | null> {
  if (!slugValido(slugPrograma)) return null
  const inst = await institutoAbierto(slugInstituto)
  if (!inst) return null
  const [asignado] = (await sql`
    SELECT 1 AS si FROM programas_compartidos
    WHERE slug = ${slugPrograma} AND institucion_id = ${inst.id} AND estado = 'publicado'
    LIMIT 1
  `) as { si: number }[]
  if (!asignado) return null
  const programa = await obtenerPublicadoPorSlug(slugPrograma)
  if (!programa) return null
  return { instituto: { id: inst.id, slug: inst.slug, nombre: inst.nombre }, programa }
}

/**
 * La marca calculada de «materia del portal»: la materia personal salió de un programa asignado a un instituto con el portal
 * prendido. null con cualquier llave apagada, sin la 074 o si no es así. No mira de quién es la materia (eso lo ve quien llama).
 */
export async function portalDeLaMateria(programId: number): Promise<{ slug: string; nombre: string } | null> {
  if (!Number.isSafeInteger(programId) || programId <= 0) return null
  if (!(await portalDisponible())) return null
  try {
    const [f] = (await sql`
      SELECT i.slug, i.nombre
      FROM teacher_programs t
      JOIN programas_compartidos p ON p.id = t.programa_compartido_id
      JOIN instituciones i ON i.id = p.institucion_id
      WHERE t.id = ${programId} AND t.personal = TRUE AND i.portal_activo = TRUE AND i.slug IS NOT NULL
      LIMIT 1
    `) as { slug: string; nombre: string }[]
    return f ? { slug: String(f.slug), nombre: String(f.nombre) } : null
  } catch (error) {
    if (esFaltaDeMigracion(error)) return null
    throw error
  }
}

/**
 * COM4a · «Materia del instituto» (la condición de COM3): una materia personal cuyo programa compartido está asignado a un
 * instituto con `portal_activo = TRUE`. Lo decide el servidor con el id, nunca el navegador. Sin la 074, null. No mira de quién
 * es la materia ni la llave global del portal (vale igual para el invitado y para la cuenta).
 */
export async function institutoDeLaMateria(programId: number): Promise<{ id: number; slug: string; nombre: string } | null> {
  if (!Number.isSafeInteger(programId) || programId <= 0) return null
  if (!(await tieneLa074())) return null
  try {
    const [f] = (await sql`
      SELECT i.id, i.slug, i.nombre
      FROM teacher_programs t
      JOIN programas_compartidos p ON p.id = t.programa_compartido_id
      JOIN instituciones i ON i.id = p.institucion_id
      WHERE t.id = ${programId} AND t.personal = TRUE AND i.portal_activo = TRUE
      LIMIT 1
    `) as { id: number; slug: string | null; nombre: string }[]
    return f ? { id: Number(f.id), slug: String(f.slug ?? ''), nombre: String(f.nombre) } : null
  } catch (error) {
    if (esFaltaDeMigracion(error)) return null
    throw error
  }
}

/**
 * COM3 · ¿Esta materia personal es DE ESTE usuario y salió de un programa asignado a un instituto con el portal activo? Lo decide el
 * servidor con el id de la materia (nunca el cuerpo del pedido). No mira la variable global del portal: el beneficio no depende de ella.
 * false sin la 074 (tabla o columna que falta); otro error de la base se relanza.
 */
export async function materiaDelUsuarioEsDeUnInstitutoActivo(userId: string, materiaId: number): Promise<boolean> {
  if (!userId || !Number.isSafeInteger(materiaId) || materiaId <= 0) return false
  try {
    const filas = (await sql`
      SELECT t.id
      FROM teacher_programs t
      JOIN programas_compartidos p ON p.id = t.programa_compartido_id
      JOIN instituciones i ON i.id = p.institucion_id
      WHERE t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE AND i.portal_activo = TRUE
      LIMIT 1
    `) as { id: number }[]
    return filas.length > 0
  } catch (error) {
    if (esFaltaDeMigracion(error)) return false
    throw error
  }
}

/** BY5 · Una materia personal que alguien ya empezó desde la portada de un instituto. */
export interface MateriaEmpezadaEnElPortal {
  id: number
  nombre: string
  /** Cuántas unidades y temas tiene la materia (de su propia columna `units`, sin otra consulta). */
  unidades: number
  temas: number
}

const TOPE_DE_MATERIAS_EMPEZADAS = 3

/**
 * BY5 · «Seguí con…»: hasta 3 materias personales activas de ESTE usuario cuyo programa compartido es de ESTE instituto, la más
 * reciente primero. Filtra siempre por `user_id` e `institucion_id` (nunca devuelve materias ajenas ni de otro instituto). No mira
 * las llaves del portal: quien llama ya leyó la portada. Sin la 074 (o la 073) devuelve [].
 */
export async function materiasDelViewerEnElPortal(userId: string, institucionId: number): Promise<MateriaEmpezadaEnElPortal[]> {
  if (!userId || !Number.isSafeInteger(institucionId) || institucionId <= 0) return []
  try {
    const filas = (await sql`
      SELECT t.id, t.subject_name,
             CASE WHEN jsonb_typeof(t.units) = 'array' THEN jsonb_array_length(t.units) ELSE 0 END AS unidades,
             CASE WHEN jsonb_typeof(t.units) = 'array'
                  THEN COALESCE((SELECT SUM(CASE WHEN jsonb_typeof(u -> 'topics') = 'array' THEN jsonb_array_length(u -> 'topics') ELSE 0 END) FROM jsonb_array_elements(t.units) u), 0)
                  ELSE 0 END::int AS temas
      FROM teacher_programs t
      JOIN programas_compartidos p ON p.id = t.programa_compartido_id
      WHERE t.user_id = ${userId} AND p.institucion_id = ${institucionId} AND t.personal = TRUE AND t.status = 'active'
      ORDER BY t.updated_at DESC NULLS LAST, t.id DESC
      LIMIT ${TOPE_DE_MATERIAS_EMPEZADAS}
    `) as { id: number; subject_name: string; unidades?: number; temas?: number }[]
    return filas.map((f) => ({ id: Number(f.id), nombre: String(f.subject_name), unidades: Number(f.unidades ?? 0), temas: Number(f.temas ?? 0) }))
  } catch (error) {
    if (esFaltaDeMigracion(error)) return []
    throw error
  }
}

/**
 * L50 (C604) · ¿«Empezar de nuevo» le haría perder algo? Borra la sesión entera: cuenta una materia activa de CUALQUIER instituto o
 * estar en un grupo (aula). Sin la 074 (o la 073) es false (ahí tampoco hay portada).
 */
export async function tieneAlgoGuardado(userId: string): Promise<boolean> {
  if (!userId) return false
  try {
    const filas = (await sql`
      (SELECT 1 AS si FROM teacher_programs t
        JOIN programas_compartidos p ON p.id = t.programa_compartido_id
        WHERE t.user_id = ${userId} AND p.institucion_id IS NOT NULL AND t.personal = TRUE AND t.status = 'active'
        LIMIT 1)
      UNION ALL
      (SELECT 1 AS si FROM classroom_members m WHERE m.user_id = ${userId} AND m.status = 'active' LIMIT 1)
      LIMIT 1
    `) as unknown[]
    return filas.length > 0
  } catch (error) {
    if (esFaltaDeMigracion(error)) return false
    throw error
  }
}

const TOPE_DE_PEDIDAS_YA_PUBLICADAS = 3

/**
 * DB1 (C227) · «Ya está la materia que pediste»: los slugs de hasta 3 programas PUBLICADOS de ESTE instituto cuya marca de pedido
 * es de este viewer (`md5(viewer) = invitadoHash`, o `invitadoId = viewer` si la marca todavía no se redujo), del pedido más nuevo
 * al más viejo. Deja afuera los que ya tiene como materia suya (activa o archivada) y los que no están en la portada (sin slug).
 * Lee solo el slug, la fecha y las dos claves de identidad de la marca: nunca los datos de contacto ni el nombre que escribió la
 * persona. Sin la 074 (o la 073) devuelve [].
 */
export async function pedidasYaPublicadas(userId: string, institucionId: number): Promise<string[]> {
  if (!userId || !Number.isSafeInteger(institucionId) || institucionId <= 0) return []
  try {
    const filas = (await sql`
      SELECT p.slug
      FROM programas_compartidos p
      WHERE p.institucion_id = ${institucionId} AND p.estado = 'publicado' AND p.slug IS NOT NULL
        AND (p.perfil -> ${CLAVE_DEL_PEDIDO} ->> 'invitadoHash' = md5(${userId})
             OR p.perfil -> ${CLAVE_DEL_PEDIDO} ->> 'invitadoId' = ${userId})
        AND NOT EXISTS (SELECT 1 FROM teacher_programs t WHERE t.user_id = ${userId} AND t.programa_compartido_id = p.id)
      ORDER BY p.perfil -> ${CLAVE_DEL_PEDIDO} ->> 'fecha' DESC NULLS LAST, p.id DESC
      LIMIT ${TOPE_DE_PEDIDAS_YA_PUBLICADAS}
    `) as { slug: string }[]
    return filas.map((f) => String(f.slug))
  } catch (error) {
    if (esFaltaDeMigracion(error)) return []
    throw error
  }
}

// ── Admin (/admin/instituciones) ─────────────────────────────────────────────

export interface InstitucionParaAdmin {
  id: number
  nombre: string
  slug: string | null
  descripcion: string
  portalActivo: boolean
  carreras: string[]
  /** Programas asignados (cualquier estado). */
  programas: number
  /** De esos, publicados (los que ve la portada). */
  publicados: number
}

function institucionDesdeFila(f: Record<string, unknown>): InstitucionParaAdmin {
  return {
    id: Number(f.id),
    nombre: String(f.nombre),
    slug: typeof f.slug === 'string' ? f.slug : null,
    descripcion: String(f.descripcion ?? ''),
    portalActivo: f.portal_activo === true,
    carreras: normalizarCarreras(f.carreras),
    programas: Number(f.programas ?? 0),
    publicados: Number(f.publicados ?? 0),
  }
}

/** Todas las instituciones con lo del portal. 'sin_migracion' sin la 074. */
export async function listarInstituciones(): Promise<InstitucionParaAdmin[] | 'sin_migracion'> {
  try {
    const filas = (await sql`
      SELECT i.id, i.nombre, i.slug, i.descripcion, i.portal_activo, i.carreras,
             (SELECT COUNT(*)::int FROM programas_compartidos p WHERE p.institucion_id = i.id) AS programas,
             (SELECT COUNT(*)::int FROM programas_compartidos p WHERE p.institucion_id = i.id AND p.estado = 'publicado') AS publicados
      FROM instituciones i
      ORDER BY i.creada_el DESC
      LIMIT 200
    `) as Record<string, unknown>[]
    return filas.map(institucionDesdeFila)
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 'sin_migracion'
    throw error
  }
}

/** Una institución por id, con los ids de sus programas asignados y su calendario (COM4b: `[]` y `conCalendario: false` sin la 081). null si no existe; 'sin_migracion' sin la 074. */
export async function obtenerInstitucion(id: number): Promise<(InstitucionParaAdmin & { programaIds: number[]; calendario: TurnoDelCalendario[]; conCalendario: boolean }) | null | 'sin_migracion'> {
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647) return null
  try {
    const [f] = (await sql`
      SELECT i.id, i.nombre, i.slug, i.descripcion, i.portal_activo, i.carreras,
             (SELECT COUNT(*)::int FROM programas_compartidos p WHERE p.institucion_id = i.id) AS programas,
             (SELECT COUNT(*)::int FROM programas_compartidos p WHERE p.institucion_id = i.id AND p.estado = 'publicado') AS publicados
      FROM instituciones i WHERE i.id = ${id}
    `) as Record<string, unknown>[]
    if (!f) return null
    const ids = (await sql`SELECT id FROM programas_compartidos WHERE institucion_id = ${id} ORDER BY id LIMIT 500`) as { id: number }[]
    const { calendario, conCalendario } = await leerCalendario(id)
    return { ...institucionDesdeFila(f), programaIds: ids.map((r) => Number(r.id)), calendario, conCalendario }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 'sin_migracion'
    throw error
  }
}

export interface DatosDeInstitucion {
  nombre: string
  slug: string
  descripcion: string
  carreras: string[]
}

export type ResultadoDeGuardarInstitucion =
  | { ok: true; id: number }
  | { ok: false; motivo: 'datos' | 'slug_repetido' | 'no_existe' | 'sin_migracion' }

/** Valida y recorta lo que llega del formulario del admin. null si falta algo o el slug no sirve. */
export function datosDeInstitucionValidos(entrada: unknown): DatosDeInstitucion | null {
  const e = (entrada ?? {}) as Record<string, unknown>
  const nombre = typeof e.nombre === 'string' ? e.nombre.trim().replace(/\s+/g, ' ') : ''
  const slug = typeof e.slug === 'string' ? e.slug.trim() : ''
  const descripcion = typeof e.descripcion === 'string' ? e.descripcion.trim().slice(0, LARGO_MAXIMO_DE_LA_DESCRIPCION) : ''
  if (nombre.length < 1 || nombre.length > 120 || !slugDeInstitutoValido(slug)) return null
  return { nombre, slug, descripcion, carreras: normalizarCarreras(e.carreras) }
}

const esRepetido = (e: unknown) => (e as { code?: string })?.code === '23505'

/** Alta de un instituto para el portal (sin coordinación: eso es BC2). El portal arranca apagado. */
/** `creadaPor` es el id del usuario: `instituciones.creada_por` es una FK a `users(id)` (migración 066). */
export async function crearInstitucionDelPortal(datos: DatosDeInstitucion, creadaPor: string): Promise<ResultadoDeGuardarInstitucion> {
  try {
    const [f] = (await sql`
      INSERT INTO instituciones (nombre, slug, descripcion, carreras, creada_por)
      VALUES (${datos.nombre}, ${datos.slug}, ${datos.descripcion}, ${JSON.stringify(datos.carreras)}::jsonb, ${creadaPor})
      RETURNING id
    `) as { id: number }[]
    return { ok: true, id: Number(f.id) }
  } catch (error) {
    if (esRepetido(error)) return { ok: false, motivo: 'slug_repetido' }
    if (esFaltaDeMigracion(error)) return { ok: false, motivo: 'sin_migracion' }
    throw error
  }
}

/** Cambia nombre, slug, descripción y orden de carreras. */
export async function editarInstitucion(id: number, datos: DatosDeInstitucion): Promise<ResultadoDeGuardarInstitucion> {
  try {
    const filas = (await sql`
      UPDATE instituciones
      SET nombre = ${datos.nombre}, slug = ${datos.slug}, descripcion = ${datos.descripcion}, carreras = ${JSON.stringify(datos.carreras)}::jsonb
      WHERE id = ${id}
      RETURNING id
    `) as { id: number }[]
    return filas[0] ? { ok: true, id } : { ok: false, motivo: 'no_existe' }
  } catch (error) {
    if (esRepetido(error)) return { ok: false, motivo: 'slug_repetido' }
    if (esFaltaDeMigracion(error)) return { ok: false, motivo: 'sin_migracion' }
    throw error
  }
}

/** Prende o apaga el portal de un instituto. Para prenderlo hace falta el slug. false si no existe o no tiene slug. */
export async function cambiarPortal(id: number, activo: boolean): Promise<boolean> {
  const filas = (await sql`
    UPDATE instituciones SET portal_activo = ${activo}
    WHERE id = ${id} AND (${!activo} OR slug IS NOT NULL)
    RETURNING id
  `) as { id: number }[]
  return filas.length > 0
}

/**
 * Deja asignados al instituto exactamente estos programas (cualquier estado: un borrador asignado aparece cuando se publica).
 * Un programa asignado a otro instituto pasa a este (un programa está en un solo instituto). Los que estaban y no vienen se
 * desasignan. Ids que no existen se ignoran. Devuelve cuántos quedaron asignados.
 */
export async function asignarProgramas(id: number, programaIds: readonly number[]): Promise<number> {
  const ids = [...new Set(programaIds.filter((n) => Number.isSafeInteger(n) && n > 0 && n <= 2_147_483_647))].slice(0, 500)
  // Una sola sentencia: o se aplica todo o no se aplica nada (no queda un instituto a medio asignar).
  const filas = (await sql`
    UPDATE programas_compartidos
    SET institucion_id = CASE WHEN id = ANY(${ids}::int[]) THEN ${id}::int ELSE NULL END
    WHERE id = ANY(${ids}::int[]) OR institucion_id = ${id}
    RETURNING id, institucion_id
  `) as { id: number; institucion_id: number | null }[]
  // BZ2 · Los que se desasignaron o pasaron a otro instituto ya no cumplen para sus cursos: se cierran (y sueltan a los alumnos). Los que
  // siguen asignados a este no se tocan. Con la válvula de la 076 adentro; si falla, la asignación ya está hecha y solo se avisa.
  if (filas.length > 0) {
    try {
      await cerrarCursosDeLosProgramas(filas.map((f) => Number(f.id)))
    } catch (error) {
      captureRouteFailure(error, { endpoint: 'lib/portal-institucion-server', operation: 'cerrar-cursos-al-asignar' })
    }
  }
  return filas.filter((f) => Number(f.institucion_id) === id).length
}

/** Qué instituto tiene cada programa asignado (programa id → instituto). Solo los asignados; para avisar antes de pasar uno de un instituto a otro. */
export async function institutoDeLosProgramas(): Promise<Record<number, { institucionId: number; nombre: string }>> {
  const filas = (await sql`
    SELECT p.id, p.institucion_id, i.nombre
    FROM programas_compartidos p JOIN instituciones i ON i.id = p.institucion_id
    LIMIT 1000
  `) as { id: number; institucion_id: number; nombre: string }[]
  return Object.fromEntries(filas.map((f) => [Number(f.id), { institucionId: Number(f.institucion_id), nombre: String(f.nombre) }]))
}

/**
 * L19-d · En qué instituto está un programa, para su página del admin. null sin la 074 (o si el programa no existe);
 * `{ instituto: null }` si no está asignado a ninguno: así la página no confunde «sin instituto» con «no se pudo saber».
 */
export async function portalDelPrograma(
  programaId: number,
): Promise<{ instituto: { id: number; nombre: string; portalActivo: boolean } | null } | null> {
  if (!Number.isSafeInteger(programaId) || programaId <= 0 || programaId > 2_147_483_647) return null
  if (!(await tieneLa074())) return null
  try {
    const [f] = (await sql`
      SELECT i.id AS institucion_id, i.nombre, i.portal_activo
      FROM programas_compartidos p LEFT JOIN instituciones i ON i.id = p.institucion_id
      WHERE p.id = ${programaId}
      LIMIT 1
    `) as { institucion_id: number | null; nombre: string | null; portal_activo: boolean | null }[]
    if (!f) return null
    if (f.institucion_id === null) return { instituto: null }
    return { instituto: { id: Number(f.institucion_id), nombre: String(f.nombre), portalActivo: f.portal_activo === true } }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return null
    throw error
  }
}

// ── Vista docente de ejemplo (BV6) ───────────────────────────────────────────

/** Una materia (programa asignado) para la vista de ejemplo: solo nombres, nunca alumnos. */
export interface MateriaParaEjemplo {
  nombre: string
  carrera: string
  anio: number | null
  /** Nombres de las unidades y de los temas del temario, en orden. */
  unidades: string[]
  temas: string[]
}

const TOPE_DE_MATERIAS_DE_EJEMPLO = 3

function nombresDelTemario(temario: unknown): { unidades: string[]; temas: string[] } {
  const unidades: string[] = []
  const temas: string[] = []
  if (!Array.isArray(temario)) return { unidades, temas }
  for (const u of temario as { name?: unknown; topics?: unknown }[]) {
    if (typeof u?.name === 'string' && u.name.trim()) unidades.push(u.name.trim().slice(0, 120))
    if (!Array.isArray(u?.topics)) continue
    for (const t of u.topics as { name?: unknown }[]) {
      if (typeof t?.name === 'string' && t.name.trim()) temas.push(t.name.trim().slice(0, 120))
    }
  }
  return { unidades, temas }
}

/**
 * BV6 · Los nombres que necesita la vista docente de ejemplo: los programas asignados a un instituto (sin pedir que su portal
 * esté prendido, pero sí la variable global y la 074) con los nombres de sus unidades y temas. El destino es el instituto por
 * `slug` o por `institucionId` (la coordinación pasa el suyo y nunca puede pedir otro); sin ninguno, el primero con el portal
 * prendido. `soloPublicados` (la coordinación) deja afuera los borradores. Devuelve null sin variable, sin la 074, sin instituto
 * o sin programas. NO lee ninguna fila de alumnos.
 */
export async function materiasDelInstitutoParaEjemplo(
  destino: { slug?: string; institucionId?: number },
  { soloPublicados }: { soloPublicados: boolean },
): Promise<{ instituto: { slug: string; nombre: string }; materias: MateriaParaEjemplo[] } | null> {
  if (!portalGlobalActivo()) return null
  const { slug, institucionId } = destino
  if (slug !== undefined && !slugDeInstitutoValido(slug)) return null
  if (institucionId !== undefined && !Number.isSafeInteger(institucionId)) return null
  if (!(await tieneLa074())) return null
  try {
    const [inst] = (institucionId !== undefined
      ? await sql`SELECT id, slug, nombre FROM instituciones WHERE id = ${institucionId} LIMIT 1`
      : slug !== undefined
        ? await sql`SELECT id, slug, nombre FROM instituciones WHERE slug = ${slug} LIMIT 1`
        : await sql`SELECT id, slug, nombre FROM instituciones WHERE portal_activo = TRUE AND slug IS NOT NULL ORDER BY id LIMIT 1`) as {
      id: number
      slug: string | null
      nombre: string
    }[]
    if (!inst) return null
    const filas = (await sql`
      SELECT nombre, carrera, anio, temario FROM programas_compartidos
      WHERE institucion_id = ${inst.id}
        AND (CASE WHEN ${soloPublicados} THEN estado = 'publicado' ELSE estado <> 'archivado' END)
      ORDER BY nombre
      LIMIT ${TOPE_DE_MATERIAS_DE_EJEMPLO}
    `) as Record<string, unknown>[]
    if (filas.length === 0) return null
    return {
      instituto: { slug: String(inst.slug ?? ''), nombre: String(inst.nombre) },
      materias: filas.map((f) => ({
        nombre: String(f.nombre),
        carrera: String(f.carrera ?? ''),
        anio: f.anio === null || f.anio === undefined ? null : Number(f.anio),
        ...nombresDelTemario(f.temario),
      })),
    }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return null
    throw error
  }
}
