import { sinMarcaDelPedido } from '@/lib/pedido-de-materia'
import { sql } from '@/lib/db'
import { completarAreaDelPrograma } from '@/lib/area-del-programa'
import { nombreDeLaMateriaDelPrograma } from '@/lib/preparar-programa'
import type { ProgramaCompartido } from '@/lib/programas-compartidos-server'
import { normalizeUnits } from '@/lib/teacher-programs'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { tieneLa074, tieneLa076 } from '@/lib/valvulas-institucion'
import { CLAVE_DEL_CANDADO, materiasQueCuentan } from '@/lib/tope-de-materias-server'
import { captureRouteFailure } from '@/lib/observability'
import { bancoDelProgramaPrendido } from '@/lib/programas-compartidos-banco'
import { tieneLa080 } from '@/lib/programas-compartidos-banco-server'

/**
 * BR2 · La materia de «Me preparo solo» que sale de un programa compartido (migración 071).
 *
 * Es una COPIA: el temario se lee del programa una vez, sin IA y sin costo, y la materia queda con su propio temario. Lleva el
 * id del programa (`programa_compartido_id`) para saber de dónde salió, no para seguirlo: si el programa se corrige después,
 * las materias ya creadas no cambian solas.
 *
 * LA VÁLVULA: sin la 071 (42703 / 42P01) no hay programa publicado que mostrar (`obtenerPublicadoPorSlug` da null), así que
 * estas funciones no se alcanzan; si igual se llaman, devuelven null en vez de dar 500.
 */
const faltaLaMigracion = (e: unknown) => esFaltaDeMigracion(e)

/** La materia activa del alumno que salió de este programa, si ya la tiene. */
export async function materiaDelProgramaDe(userId: string, programaId: number): Promise<number | null> {
  try {
    const [fila] = (await sql`
      SELECT id FROM teacher_programs
      WHERE user_id = ${userId} AND personal = TRUE AND status = 'active' AND programa_compartido_id = ${programaId}
      ORDER BY id ASC LIMIT 1
    `) as { id: number }[]
    return fila ? Number(fila.id) : null
  } catch (error) {
    if (faltaLaMigracion(error)) return null
    throw error
  }
}

/**
 * Crea la materia (o devuelve la que ya tiene: abrir el link dos veces no duplica). Dos capas:
 *  - `WHERE NOT EXISTS`: el caso común, sin la migración 073;
 *  - `ON CONFLICT DO NOTHING` (sin target, a propósito: con un índice parcial el target tendría que repetir su WHERE): con
 *    la 073 el índice único parcial `uq_teacher_programs_programa_alumno` frena la carrera de dos pestañas a la vez. Sin
 *    la 073 no hay índice y la cláusula no hace nada.
 * Si el INSERT no devolvió fila (ya la tenía, o perdió la carrera), se lee la que ganó.
 *
 * `compartir` guarda el consentimiento (BR3): la fecha de cuándo lo dio. Sin marcar queda como siempre (falso y sin fecha).
 *
 * CQ2 · Con `conTope`, el `INSERT` va en una transacción con un candado por cuenta y solo entra si las materias que cuentan son
 * menos que el tope; si no entró y no la tenía, devuelve `'tope'`. Sin la opción, como siempre.
 */
export async function crearMateriaDelPrograma(
  userId: string,
  programa: ProgramaCompartido,
  datos: { fechaExamen: string | null; compartir: boolean },
): Promise<{ id: number; creada: boolean } | null>
export async function crearMateriaDelPrograma(
  userId: string,
  programa: ProgramaCompartido,
  datos: { fechaExamen: string | null; compartir: boolean },
  opciones: { conTope: number },
): Promise<{ id: number; creada: boolean } | null | 'tope'>
export async function crearMateriaDelPrograma(
  userId: string,
  programa: ProgramaCompartido,
  { fechaExamen, compartir }: { fechaExamen: string | null; compartir: boolean },
  opciones?: { conTope?: number },
): Promise<{ id: number; creada: boolean } | null | 'tope'> {
  const nombre = nombreDeLaMateriaDelPrograma(programa.nombre)
  const unidades = normalizeUnits(programa.temario).map((u, i) => ({
    ...u,
    id: u.id || `ad-u-${i + 1}`,
    topics: u.topics.map((t, j) => ({ ...t, id: t.id || `ad-u-${i + 1}-t-${j + 1}` })),
  }))
  const conArea = completarAreaDelPrograma({
    materia: nombre,
    carrera: programa.carrera,
    perfil: {
      level: programa.nivel,
      degree: programa.carrera,
      academicYear: programa.anio ? String(programa.anio) : '',
      complexity: 'intermedia',
      assessmentStyle: 'mixto',
      methodology: 'Me preparo solo para un examen.',
      // BW1b: la marca de «pedido por un alumno» lleva el email y el id de quien lo pidió: no pasa a la materia de otro alumno.
      ...sinMarcaDelPedido(programa.perfil),
    },
    unidades,
  })
  try {
    const tope = opciones?.conTope
    let filas: { id: number }[]
    if (typeof tope === 'number') {
      const perfil = JSON.stringify(conArea.perfil)
      const unidadesJson = JSON.stringify(conArea.unidades)
      const candado = sql`SELECT pg_advisory_xact_lock(hashtextextended(${CLAVE_DEL_CANDADO(userId)}::text, 0))`
      // El conteo es el de `materiasQueCuentan`: sin la 076 no se nombra `curso_id`; sin la 074 (o sin poder comprobarla) se cuenta sin la condición del portal.
      const con076 = await tieneLa076()
      const con074 = con076 || (await tieneLa074())
      const insertar = con076
        ? sql`
            INSERT INTO teacher_programs /* solo-cuenta-curso */ (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
                                          fecha_examen, programa_compartido_id, compartir_con_profe, compartido_en, created_at, updated_at)
            SELECT ${userId}, ${nombre}, 'book-open', 'teal', ${perfil}, ${unidadesJson}, ${programa.nivel}, 'upload', 'active', TRUE,
                   ${fechaExamen}::date, ${programa.id}, ${compartir}, CASE WHEN ${compartir} THEN NOW() ELSE NULL END, NOW(), NOW()
            WHERE NOT EXISTS (
              SELECT 1 FROM teacher_programs
              WHERE user_id = ${userId} AND personal = TRUE AND status = 'active' AND programa_compartido_id = ${programa.id}
            )
            AND (
              SELECT COUNT(*)::int FROM teacher_programs p
              WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
                AND p.curso_id IS NULL
                AND NOT EXISTS (
                  SELECT 1 FROM programas_compartidos pc
                  WHERE pc.id = (to_jsonb(p) ->> 'programa_compartido_id')::int AND pc.institucion_id IS NOT NULL
                )
            ) < ${tope}::int
            ON CONFLICT DO NOTHING
            RETURNING id
          `
        : con074
          ? sql`
            INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
                                          fecha_examen, programa_compartido_id, compartir_con_profe, compartido_en, created_at, updated_at)
            SELECT ${userId}, ${nombre}, 'book-open', 'teal', ${perfil}, ${unidadesJson}, ${programa.nivel}, 'upload', 'active', TRUE,
                   ${fechaExamen}::date, ${programa.id}, ${compartir}, CASE WHEN ${compartir} THEN NOW() ELSE NULL END, NOW(), NOW()
            WHERE NOT EXISTS (
              SELECT 1 FROM teacher_programs
              WHERE user_id = ${userId} AND personal = TRUE AND status = 'active' AND programa_compartido_id = ${programa.id}
            )
            AND (
              SELECT COUNT(*)::int FROM teacher_programs p
              WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
                AND NOT EXISTS (
                  SELECT 1 FROM programas_compartidos pc
                  WHERE pc.id = (to_jsonb(p) ->> 'programa_compartido_id')::int AND pc.institucion_id IS NOT NULL
                )
            ) < ${tope}::int
            ON CONFLICT DO NOTHING
            RETURNING id
          `
          : sql`
            INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
                                          fecha_examen, programa_compartido_id, compartir_con_profe, compartido_en, created_at, updated_at)
            SELECT ${userId}, ${nombre}, 'book-open', 'teal', ${perfil}, ${unidadesJson}, ${programa.nivel}, 'upload', 'active', TRUE,
                   ${fechaExamen}::date, ${programa.id}, ${compartir}, CASE WHEN ${compartir} THEN NOW() ELSE NULL END, NOW(), NOW()
            WHERE NOT EXISTS (
              SELECT 1 FROM teacher_programs
              WHERE user_id = ${userId} AND personal = TRUE AND status = 'active' AND programa_compartido_id = ${programa.id}
            )
            AND (
              SELECT COUNT(*)::int FROM teacher_programs p
              WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
            ) < ${tope}::int
            ON CONFLICT DO NOTHING
            RETURNING id
          `
      filas = ((await sql.transaction([candado, insertar])) as { id: number }[][])[1] ?? []
    } else {
      filas = (await sql`
        INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
                                      fecha_examen, programa_compartido_id, compartir_con_profe, compartido_en, created_at, updated_at)
        SELECT ${userId}, ${nombre}, 'book-open', 'teal', ${JSON.stringify(conArea.perfil)}, ${JSON.stringify(conArea.unidades)},
               ${programa.nivel}, 'upload', 'active', TRUE,
               ${fechaExamen}::date, ${programa.id}, ${compartir}, CASE WHEN ${compartir} THEN NOW() ELSE NULL END, NOW(), NOW()
        WHERE NOT EXISTS (
          SELECT 1 FROM teacher_programs
          WHERE user_id = ${userId} AND personal = TRUE AND status = 'active' AND programa_compartido_id = ${programa.id}
        )
        ON CONFLICT DO NOTHING
        RETURNING id
      `) as { id: number }[]
    }
    if (filas[0]) return { id: Number(filas[0].id), creada: true }
    const existente = await materiaDelProgramaDe(userId, programa.id)
    if (existente !== null) return { id: existente, creada: false }
    // No entró y no la tenía: si es por el tope lo decimos; si no (carrera perdida contra el índice único), como siempre.
    if (typeof tope === 'number' && (await materiasQueCuentan(userId)) >= tope) return 'tope'
    return null
  } catch (error) {
    if (faltaLaMigracion(error)) return null
    throw error
  }
}

// ── L11-3 · El puente desde «Mis cursos» hacia Armar: una materia de la DOCENTE (personal = FALSE) copiada del programa ──────

/** Las dos llaves (C331): la del banco y la propia de Armar. */
const puenteAArmarPrendido = (env: Record<string, string | undefined>) => bancoDelProgramaPrendido(env) && env.MAESTRIA_BANCO_EN_ARMAR === '1'

/**
 * Los programas sobre cuyos cursos esta docente ve el botón: publicados, de su instituto y con el portal activo. Con una llave
 * apagada o sin la 080, ninguno. Nunca lanza: si la lectura falla, la página sale sin el botón.
 */
export async function programasConPuenteAArmar(docenteId: string, env: Record<string, string | undefined> = process.env): Promise<number[]> {
  if (!puenteAArmarPrendido(env)) return []
  try {
    if (!(await tieneLa080())) return []
    const filas = (await sql`
      SELECT p.id
      FROM miembros_institucion m
      JOIN instituciones i ON i.id = m.institucion_id AND i.portal_activo = TRUE
      JOIN programas_compartidos p ON p.institucion_id = i.id AND p.nivel = 'Superior' AND p.estado = 'publicado'
      WHERE m.user_id = ${docenteId} AND m.rol IN ('docente', 'coordinacion')
    `) as { id: number }[]
    return filas.map((f) => Number(f.id))
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/materia-del-programa-server', operation: 'programas-con-puente' })
    return []
  }
}

/** El programa del curso, si el puente está disponible: curso propio y abierto, y la docente todavía en el instituto. Si no, null. */
export async function programaDelCursoParaArmar(docenteId: string, cursoId: number, env: Record<string, string | undefined> = process.env): Promise<number | null> {
  if (!puenteAArmarPrendido(env) || !(await tieneLa080())) return null
  const [fila] = (await sql`
    SELECT p.id AS programa_id
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN instituciones i ON i.id = c.institucion_id AND i.portal_activo = TRUE
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
  `) as { programa_id: number }[]
  return fila ? Number(fila.programa_id) : null
}

async function materiaDeLaDocenteDe(userId: string, programaId: number): Promise<number | null> {
  const [fila] = (await sql`
    SELECT id FROM teacher_programs
    WHERE user_id = ${userId} AND personal = FALSE AND status = 'active' AND programa_compartido_id = ${programaId}
    ORDER BY id ASC LIMIT 1
  `) as { id: number }[]
  return fila ? Number(fila.id) : null
}

/**
 * Crea la materia de la docente con el temario del programa (sin IA), o devuelve la que ya tiene. El candado por cuenta y el
 * `WHERE NOT EXISTS` van en una transacción: dos clics a la vez no duplican (el índice de la 073 es solo de las personales).
 * null si no se pudo crear ni hay una.
 */
export async function materiaDocenteDelPrograma(
  userId: string,
  programa: ProgramaCompartido,
): Promise<{ id: number; creada: boolean; nombre: string } | null> {
  const nombre = nombreDeLaMateriaDelPrograma(programa.nombre)
  const unidades = normalizeUnits(programa.temario).map((u, i) => ({
    ...u,
    id: u.id || `ad-u-${i + 1}`,
    topics: u.topics.map((t, j) => ({ ...t, id: t.id || `ad-u-${i + 1}-t-${j + 1}` })),
  }))
  const conArea = completarAreaDelPrograma({
    materia: nombre,
    carrera: programa.carrera,
    perfil: {
      level: programa.nivel,
      degree: programa.carrera,
      academicYear: programa.anio ? String(programa.anio) : '',
      complexity: 'intermedia',
      assessmentStyle: 'mixto',
      methodology: '',
      // BW1b: la marca de «pedido por un alumno» no pasa a ninguna materia.
      ...sinMarcaDelPedido(programa.perfil),
    },
    unidades,
  })
  const candado = sql`SELECT pg_advisory_xact_lock(hashtextextended(${`materia-docente:${userId}`}::text, 0))`
  const insertar = sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
                                  programa_compartido_id, created_at, updated_at)
    SELECT ${userId}, ${nombre}, 'book-open', 'teal', ${JSON.stringify(conArea.perfil)}, ${JSON.stringify(conArea.unidades)},
           ${programa.nivel}, 'upload', 'active', FALSE, ${programa.id}, NOW(), NOW()
    WHERE NOT EXISTS (
      SELECT 1 FROM teacher_programs
      WHERE user_id = ${userId} AND personal = FALSE AND status = 'active' AND programa_compartido_id = ${programa.id}
    )
    RETURNING id
  `
  const [creada] = ((await sql.transaction([candado, insertar])) as { id: number }[][])[1] ?? []
  if (creada) return { id: Number(creada.id), creada: true, nombre }
  const existente = await materiaDeLaDocenteDe(userId, programa.id)
  return existente === null ? null : { id: existente, creada: false, nombre }
}
