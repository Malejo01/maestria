import { sql } from '@/lib/db'
import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { CONSENTIMIENTO_CURSO_VERSION, CONSENTIMIENTO_CURSO_VERSION_COORDINACION, CONSENTIMIENTO_CURSO_VERSION_TOTALES, DIAS_DEL_LINK_DE_CURSO, LARGO_MAXIMO_NOMBRE_DE_CURSO, MAX_CURSOS_ABIERTOS, MAX_MATERIAS_POR_CURSO, cursosActivos, estadoDeLaSugerencia, resolverTemasSugeridos, sugerenciaVencida, sugerenciaVencidaSinTemas, sugerenciaVigente, temasSugeridosEnLaMateria, unidadesParaSugerir, type EstadoDeLaSugerencia, type SugerenciaDelCurso, type SugerenciaVencida, type UnidadParaSugerir } from '@/lib/cursos-institucion'
import { hashDelToken, nuevoTokenDeInvitacion, tokenConForma, venceElDe } from '@/lib/instituciones'
import { estadoDeLa076, tieneLa066, tieneLa074, tieneLa076, tieneLa077 } from '@/lib/valvulas-institucion'
import { crearMateriaDelPrograma, materiaDelProgramaDe } from '@/lib/materia-del-programa-server'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'

export { estadoDeLa076, NoSePudoComprobarLa076, olvidarLa076, tieneLa076, tieneLa076ParaLeer } from '@/lib/valvulas-institucion'
export { olvidarLa077, tieneLa077 } from '@/lib/valvulas-institucion'
export type { EstadoDeLa076 } from '@/lib/valvulas-institucion'
import { aplanarPorTema, armarAlumnoDelCurso, armarVistaDelCurso, unidadesDelTemario, type AlumnoDelCurso, type AlumnoDelCursoCrudo, type VistaDelCurso } from '@/lib/vista-del-curso'

/**
 * BZ1 · Las válvulas de los cursos del instituto (migración 076). Decisión: docs/decisiones/bz0-institucional-2.md.
 *
 * DOS COSAS DISTINTAS:
 *  - `tieneLa076()` es solo la migración. Decide cómo se LEE el consentimiento de BR3: con la 076, quien está en un curso no
 *    lo ve el admin (aunque la variable esté apagada: apagarla no le devuelve nada al admin). Sin la 076, todo como hoy.
 *  - `cursosDisponibles()` es la función: las dos variables y las tres migraciones. Sin cualquiera, las rutas de cursos dan 404.
 */

/**
 * Las llaves y las migraciones, en orden: la variable (sin ella ni siquiera consulta), la 066 (instituciones), la 074
 * (`programas_compartidos.institucion_id`) y la 076.
 */
export async function cursosDisponibles(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (!cursosActivos(env)) return false
  if (!(await tieneLa066())) return false
  if (!(await tieneLa074())) return false
  // Con la función, un error al preguntar es «no disponible» (404): no se escribe nada.
  return (await estadoDeLa076()) === 'si'
}

// ── BZ2 · Crear el curso y su link, sumarse, salir, quitar y cerrar ─────────────────────────────────────────────────────────
//
// Reglas que valen para todo lo de abajo (docs/decisiones/bz0-institucional-2.md, revisión del 20/12):
//  - Cada función recibe el id de QUIEN LLAMA y lo mete en el WHERE: un curso, un programa o una materia ajenos no devuelven nada
//    (la ruta responde el mismo 404 que ante algo que no existe).
//  - El token se devuelve en claro UNA vez (al crear o renovar); en la base queda su hash. Nunca se loguea.
//  - Toda sentencia que pone `curso_id = NULL` pone `compartir_con_profe = FALSE` en la misma (guardián:
//    tests/consentimiento-de-curso-guardian.test.ts).
//  - Las llaves (`cursosDisponibles()`) las comprueba la ruta; las funciones que cierran (`cerrarCursos*`) solo miran la 076,
//    porque cerrar protege al alumno y tiene que andar aunque la variable esté apagada.

export interface CursoDeLaDocente {
  id: number
  nombre: string
  programaId: number
  programa: string
  /** El link vigente: tiene token, no venció y no está revocado. El token en sí no se puede leer. */
  linkVigente: boolean
  venceEl: string | null
  creadoEl: string
}

export interface CursoCerrado {
  id: number
  nombre: string
  programa: string
  cerradoEl: string
  /** Solo cuando no hay duda. «vos» lo pone la pantalla al cerrarlo: la base no guarda quién cerró. */
  motivo: 'archivo' | 'vos' | null
}

export interface ProgramaParaCurso {
  id: number
  nombre: string
  carrera: string
}

const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null)

/** Los cursos abiertos de la docente que todavía se pueden ver (sigue en el instituto y el programa cumple: los demás darían 404). Sin conteos ni nombres de alumnos: acá no se muestra quién se sumó (eso es BZ3, y solo de quienes comparten). */
export async function cursosDeLaDocente(docenteId: string): Promise<CursoDeLaDocente[]> {
  const filas = (await sql`
    SELECT c.id, c.nombre, c.programa_compartido_id, p.nombre AS programa, c.creado_el, c.vence_el,
           (c.token_hash IS NOT NULL AND c.revocado_el IS NULL AND c.vence_el > NOW()) AS link_vigente
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    WHERE c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
    ORDER BY c.creado_el DESC
    LIMIT 100
  `) as Record<string, unknown>[]
  return filas.map((f) => ({
    id: Number(f.id),
    nombre: String(f.nombre),
    programaId: Number(f.programa_compartido_id),
    programa: String(f.programa),
    linkVigente: f.link_vigente === true,
    venceEl: iso(f.vence_el),
    creadoEl: iso(f.creado_el) as string,
  }))
}

/**
 * L37-a (C510) · Los cursos cerrados de la docente en el instituto donde está. La base no guarda el motivo: «se archivó el programa»
 * solo si sigue archivado y el curso se cerró en el mismo momento del archivo (el cierre corre justo después). Si no, va solo la fecha.
 */
export async function cursosCerradosDeLaDocente(docenteId: string): Promise<CursoCerrado[]> {
  const filas = (await sql`
    SELECT c.id, c.nombre, p.nombre AS programa, c.cerrado_el,
           (p.estado = 'archivado' AND c.cerrado_el >= p.actualizado_el AND c.cerrado_el < p.actualizado_el + INTERVAL '1 minute') AS por_archivo
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id
    WHERE c.docente_id = ${docenteId} AND c.cerrado_el IS NOT NULL
    ORDER BY c.cerrado_el DESC
    LIMIT 50
  `) as Record<string, unknown>[]
  return filas.map((f) => ({
    id: Number(f.id),
    nombre: String(f.nombre),
    programa: String(f.programa),
    cerradoEl: iso(f.cerrado_el) as string,
    motivo: f.por_archivo === true ? 'archivo' : null,
  }))
}

/** Los programas sobre los que esta docente puede abrir un curso: asignados a SU instituto, de nivel Superior y publicados. */
export async function programasParaCurso(docenteId: string): Promise<ProgramaParaCurso[]> {
  const filas = (await sql`
    SELECT p.id, p.nombre, p.carrera
    FROM miembros_institucion m
    JOIN programas_compartidos p ON p.institucion_id = m.institucion_id
    WHERE m.user_id = ${docenteId} AND m.rol IN ('docente', 'coordinacion') AND p.nivel = 'Superior' AND p.estado = 'publicado'
    ORDER BY p.nombre
    LIMIT 200
  `) as Record<string, unknown>[]
  return filas.map((f) => ({ id: Number(f.id), nombre: String(f.nombre), carrera: String(f.carrera ?? '') }))
}

export type ResultadoDeCrearCurso =
  | { ok: true; id: number; token: string; slug: string; venceEl: string }
  | { ok: false; motivo: 'ajeno' | 'tope' | 'sin_slug' }

const esFuera = (n: number) => !Number.isSafeInteger(n) || n <= 0 || n > 2_147_483_647

/**
 * Crea un curso. Exige integrar el instituto (`miembros_institucion`, rol docente o coordinación: E11) y que el programa esté asignado a ESE
 * instituto, sea de nivel Superior y esté publicado. Todo en una sentencia (incluido el tope de cursos abiertos).
 * El link necesita el `slug` del instituto: sin él no hay a dónde apuntar ('sin_slug').
 */
export async function crearCurso(docenteId: string, institucionId: number, programaId: number, nombre: string, ahora: Date = new Date()): Promise<ResultadoDeCrearCurso> {
  const limpio = nombre.trim().slice(0, LARGO_MAXIMO_NOMBRE_DE_CURSO)
  if (!limpio || esFuera(institucionId) || esFuera(programaId)) return { ok: false, motivo: 'ajeno' }
  const [inst] = (await sql`
    SELECT i.slug FROM miembros_institucion m JOIN instituciones i ON i.id = m.institucion_id
    WHERE m.user_id = ${docenteId} AND m.institucion_id = ${institucionId} AND m.rol IN ('docente', 'coordinacion')
    LIMIT 1
  `) as { slug: string | null }[]
  if (!inst) return { ok: false, motivo: 'ajeno' }
  if (!inst.slug) return { ok: false, motivo: 'sin_slug' }
  const token = nuevoTokenDeInvitacion()
  const venceEl = venceElDe(ahora, DIAS_DEL_LINK_DE_CURSO)
  const filas = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    SELECT m.institucion_id, m.user_id, p.id, ${limpio}, ${hashDelToken(token)}, ${venceEl.toISOString()}
    FROM miembros_institucion m
    JOIN programas_compartidos p ON p.institucion_id = m.institucion_id
    WHERE m.user_id = ${docenteId} AND m.institucion_id = ${institucionId} AND m.rol IN ('docente', 'coordinacion')
      AND p.id = ${programaId} AND p.nivel = 'Superior' AND p.estado = 'publicado'
      AND (SELECT COUNT(*) FROM cursos_institucion x WHERE x.docente_id = m.user_id AND x.cerrado_el IS NULL) < ${MAX_CURSOS_ABIERTOS}
    RETURNING id
  `) as { id: number }[]
  if (filas[0]) return { ok: true, id: Number(filas[0].id), token, slug: inst.slug, venceEl: venceEl.toISOString() }
  // Sin fila: o el programa no es de este instituto / no es Superior / no está publicado, o se llegó al tope.
  const [abiertos] = (await sql`SELECT COUNT(*)::int AS n FROM cursos_institucion WHERE docente_id = ${docenteId} AND cerrado_el IS NULL`) as { n: number }[]
  return { ok: false, motivo: Number(abiertos?.n ?? 0) >= MAX_CURSOS_ABIERTOS ? 'tope' : 'ajeno' }
}

/** «Nuevo link»: pisa el hash y el vencimiento (el anterior deja de servir) y limpia `revocado_el`. null si el curso no es de la docente o está cerrado. */
export async function renovarLink(docenteId: string, cursoId: number, ahora: Date = new Date()): Promise<{ token: string; slug: string; venceEl: string } | null> {
  if (esFuera(cursoId)) return null
  const token = nuevoTokenDeInvitacion()
  const venceEl = venceElDe(ahora, DIAS_DEL_LINK_DE_CURSO)
  const filas = (await sql`
    UPDATE cursos_institucion c
    SET token_hash = ${hashDelToken(token)}, vence_el = ${venceEl.toISOString()}, revocado_el = NULL
    FROM instituciones i
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
      AND i.id = c.institucion_id AND i.slug IS NOT NULL
      AND EXISTS (SELECT 1 FROM miembros_institucion m WHERE m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion'))
      AND EXISTS (SELECT 1 FROM programas_compartidos p WHERE p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado')
    RETURNING i.slug
  `) as { slug: string }[]
  return filas[0] ? { token, slug: filas[0].slug, venceEl: venceEl.toISOString() } : null
}

/**
 * Cierra el curso de la docente: suelta a TODOS los alumnos (`curso_id = NULL`, sin consentimiento, `retirado_en` si estaba vigente) y lo
 * marca cerrado y con el link revocado. Una transacción: o pasa todo o nada. false si no es suyo o ya estaba cerrado.
 */
export async function cerrarCurso(docenteId: string, cursoId: number): Promise<boolean> {
  if (esFuera(cursoId)) return false
  const [, cerrados] = (await sql.transaction([
    sql`
      UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE,
        retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END
      WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE id = ${cursoId} AND docente_id = ${docenteId} AND cerrado_el IS NULL)
    `,
    sql`
      UPDATE cursos_institucion SET cerrado_el = NOW(), revocado_el = NOW()
      WHERE id = ${cursoId} AND docente_id = ${docenteId} AND cerrado_el IS NULL
      RETURNING id
    `,
  ])) as unknown[][]
  return (cerrados?.length ?? 0) > 0
}

/**
 * La docente quita a un alumno: suelta esa materia. SOLO a quienes comparten (son los únicos que ella ve): quitar a alguien que no
 * comparte confirmaría que existe. false si el curso no es suyo, la materia no está en él o el alumno no comparte.
 */
export async function quitarAlumno(docenteId: string, cursoId: number, materiaId: number): Promise<boolean> {
  if (esFuera(cursoId) || esFuera(materiaId)) return false
  const filas = (await sql`
    UPDATE teacher_programs t SET curso_id = NULL, compartir_con_profe = FALSE,
      retirado_en = CASE WHEN t.compartir_con_profe THEN NOW() ELSE t.retirado_en END
    FROM cursos_institucion c
    WHERE t.id = ${materiaId} AND t.personal = TRUE AND t.curso_id = c.id
      AND c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
      AND t.compartir_con_profe = TRUE AND (t.retirado_en IS NULL OR t.compartido_en > t.retirado_en)
    RETURNING t.id
  `) as { id: number }[]
  return filas.length > 0
}

export interface CursoDelLink {
  id: number
  nombre: string
  docenteId: string
  docente: string
  institucion: string
  programaId: number
  /** El nombre del programa: la materia que ve quien abre el link. */
  programa: string
}

/**
 * El curso al que apunta `/i/<slug>/c/<token>`, o null (el 404 amable). Sirve si el token existe, no venció, no está revocado ni
 * cerrado, la docente sigue siendo del instituto y el programa sigue cumpliendo (del instituto, Superior, publicado).
 * No depende de `portal_activo`. El token no se loguea: ni acá ni en quien llama.
 */
export async function cursoDelLink(slug: string, token: unknown): Promise<CursoDelLink | null> {
  if (typeof slug !== 'string' || !slug || slug.length > 120 || !tokenConForma(token)) return null
  const [f] = (await sql`
    SELECT c.id, c.nombre, c.docente_id, c.programa_compartido_id, i.nombre AS institucion, p.nombre AS programa,
           COALESCE(NULLIF(TRIM(d.name), ''), 'Docente') AS docente
    FROM cursos_institucion c
    JOIN instituciones i ON i.id = c.institucion_id
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN users d ON d.id = c.docente_id
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id
    WHERE i.slug = ${slug} AND c.token_hash = ${hashDelToken(token)}
      AND c.cerrado_el IS NULL AND c.revocado_el IS NULL AND c.vence_el > NOW()
      AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!f) return null
  return { id: Number(f.id), nombre: String(f.nombre), docenteId: String(f.docente_id), docente: String(f.docente), institucion: String(f.institucion), programaId: Number(f.programa_compartido_id), programa: String(f.programa) }
}

export type ResultadoDeSumarse =
  | { ok: true; materiaId: number; cursoId: number; curso: string; docente: string; yaEstaba: boolean }
  | { ok: false; motivo: 'invitado' | 'invalido' | 'propio' | 'tope' }

/**
 * El alumno se suma. SOLO cuentas (un invitado: 'invitado', y la sentencia lo vuelve a exigir con `users.is_guest = FALSE`). La
 * docente no se suma a su propio curso. Reusa la materia ACTIVA de ese programa o la crea. Fija `curso_id` y, en LA MISMA sentencia,
 * apaga el consentimiento (cambió el destinatario: del admin a la docente): casilla sin marcar, `retirado_en` si estaba vigente.
 * Si ya estaba en ese curso (`IS DISTINCT FROM`) no toca nada: reabrir el link no cambia lo que el alumno decidió.
 */
export async function sumarse(userId: string, slug: string, token: unknown, esInvitado = false): Promise<ResultadoDeSumarse> {
  if (esInvitado) return { ok: false, motivo: 'invitado' }
  const curso = await cursoDelLink(slug, token)
  if (!curso) return { ok: false, motivo: 'invalido' }
  if (curso.docenteId === userId) return { ok: false, motivo: 'propio' }

  const programa = await obtenerPrograma(String(curso.programaId))
  if (!programa || programa === 'sin_migracion') return { ok: false, motivo: 'invalido' }
  let materiaId = await materiaDelProgramaDe(userId, curso.programaId)
  let materiaCreada = false
  if (materiaId === null) {
    const creada = await crearMateriaDelPrograma(userId, programa, { fechaExamen: null, compartir: false })
    if (!creada) return { ok: false, motivo: 'invalido' }
    materiaId = creada.id
    materiaCreada = creada.creada
  }

  // L55 (C668): quien se suma a un curso es alumna. En la misma sentencia, la cuenta sin rol queda ALUMNO con la bienvenida hecha
  // (lo único obligatorio de la bienvenida del alumno son esas dos columnas); si la suma no pasó, o ya tiene rol, no se toca.
  // También alcanza a «ya estás en este curso»: quien se sumó antes y quedó sin rol sale de ahí al volver a abrir el link.
  const filas = (await sql`
    WITH sumada AS (
      UPDATE teacher_programs t SET curso_id = ${curso.id}, compartir_con_profe = FALSE,
        retirado_en = CASE WHEN t.compartir_con_profe AND (t.retirado_en IS NULL OR t.compartido_en > t.retirado_en) THEN NOW() ELSE t.retirado_en END
      WHERE t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active'
        AND t.programa_compartido_id = ${curso.programaId}
        AND t.curso_id IS DISTINCT FROM ${curso.id}
        AND (SELECT COUNT(*) FROM teacher_programs x WHERE x.curso_id = ${curso.id} AND x.status = 'active') < ${MAX_MATERIAS_POR_CURSO}
        AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${userId} AND u.is_guest = FALSE)
        AND EXISTS (SELECT 1 FROM cursos_institucion k WHERE k.id = ${curso.id} AND k.cerrado_el IS NULL AND k.revocado_el IS NULL AND k.vence_el > NOW())
      RETURNING t.id
    ), rol AS (
      UPDATE users SET role = 'ALUMNO', is_onboarded = TRUE, updated_at = NOW()
      WHERE id = ${userId} AND role IS NULL
        AND (EXISTS (SELECT 1 FROM sumada)
          OR EXISTS (SELECT 1 FROM teacher_programs y WHERE y.id = ${materiaId} AND y.user_id = ${userId} AND y.curso_id = ${curso.id}))
    )
    SELECT id FROM sumada
  `) as { id: number }[]
  const quedo = { materiaId, cursoId: curso.id, curso: curso.nombre, docente: curso.docente }
  if (filas.length > 0) return { ok: true, ...quedo, yaEstaba: false }
  // Sin fila: o ya estaba en este curso (no se toca nada), o el curso se cerró/renovó en el medio, o está lleno, o la cuenta es de invitado.
  const [actual] = (await sql`SELECT curso_id FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId}`) as { curso_id: number | null }[]
  if (actual && Number(actual.curso_id) === curso.id) return { ok: true, ...quedo, yaEstaba: true }
  // Una materia que se creó recién para esta alta y no quedó en el curso no se deja huérfana: se borra (no tiene resultados).
  if (materiaCreada) {
    await sql`
      DELETE FROM teacher_programs
      WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE AND curso_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM autodidacta_resultados r WHERE r.program_id = teacher_programs.id)
    `
  }
  const [abierto] = (await sql`SELECT 1 AS si FROM cursos_institucion WHERE id = ${curso.id} AND cerrado_el IS NULL AND revocado_el IS NULL AND vence_el > NOW()`) as unknown[]
  if (!abierto) return { ok: false, motivo: 'invalido' }
  const [esInv] = (await sql`SELECT is_guest FROM users WHERE id = ${userId}`) as { is_guest: boolean }[]
  return { ok: false, motivo: esInv?.is_guest === false ? 'tope' : 'invitado' }
}

/**
 * L55 (C668) · Quien se sumó antes del arreglo y quedó sin rol, y entra sin pasar por el link: queda ALUMNO con la bienvenida hecha.
 * Solo con el rol vacío y con una materia personal dentro de un curso. Quien llama ya sabe que hay cursos (076) y que la sesión no tiene rol.
 */
export async function quedaComoAlumnaPorSuCurso(userId: string): Promise<void> {
  await sql`
    UPDATE users SET role = 'ALUMNO', is_onboarded = TRUE, updated_at = NOW()
    WHERE id = ${userId} AND role IS NULL
      AND EXISTS (SELECT 1 FROM teacher_programs t WHERE t.user_id = ${userId} AND t.personal = TRUE AND t.curso_id IS NOT NULL)
  `
}

/** «Salir del curso»: suelta la materia (sus resultados siguen siendo suyos). false si la materia no es suya o no está en un curso. */
export async function salir(userId: string, materiaId: number): Promise<boolean> {
  if (esFuera(materiaId)) return false
  const filas = (await sql`
    UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE,
      retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END
    WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE AND curso_id IS NOT NULL
    RETURNING id
  `) as { id: number }[]
  return filas.length > 0
}

/** El curso en el que ya está la materia de este alumno para ese programa (si es otro que `cursoId` y sigue abierto): para avisar «Vas a dejar el curso…». */
export async function cursoAnteriorDe(userId: string, programaId: number, cursoId: number): Promise<string | null> {
  if (esFuera(programaId) || esFuera(cursoId)) return null
  const [f] = (await sql`
    SELECT c.nombre FROM teacher_programs t JOIN cursos_institucion c ON c.id = t.curso_id
    WHERE t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active' AND t.programa_compartido_id = ${programaId}
      AND t.curso_id <> ${cursoId} AND c.cerrado_el IS NULL
    LIMIT 1
  `) as { nombre: string }[]
  return f ? String(f.nombre) : null
}

/** BZ5 · La materia de esta persona que ya está en ESTE curso (abierto), o null: el link le dice «Ya estás en este curso» en vez de ofrecerle sumarse otra vez. */
export async function materiaEnElCurso(userId: string, cursoId: number): Promise<number | null> {
  if (esFuera(cursoId)) return null
  const [f] = (await sql`
    SELECT t.id FROM teacher_programs t JOIN cursos_institucion c ON c.id = t.curso_id
    WHERE t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active' AND t.curso_id = ${cursoId} AND c.cerrado_el IS NULL
    LIMIT 1
  `) as { id: number }[]
  return f ? Number(f.id) : null
}

export interface ConsentimientoDelCurso {
  compartir: boolean
  compartidoEn: string | null
  retiradoEn: string | null
}

/**
 * El consentimiento hacia la DOCENTE del curso (el de BR3 va al admin y tiene su propia función). Solo la dueña de la materia, solo si
 * está en un curso ABIERTO y con docente: la sentencia exige `curso_id = <el curso de la materia>`. Una materia sin curso o con el curso
 * cerrado no se puede prender por acá. Guarda la versión del texto que aceptó.
 */
export async function cambiarConsentimientoDelCurso(userId: string, materiaId: number, compartir: boolean, versionMostrada?: string): Promise<ConsentimientoDelCurso | 'ajena' | 'sin_curso' | 'texto_cambio'> {
  if (esFuera(materiaId)) return 'ajena'
  // L40-d · Se guarda solo lo que la alumna leyó: al aceptar, la versión mostrada tiene que ser la que se va a escribir (la v2 solo existe
  // con la variable prendida). Sin versión (cliente viejo) vale lo de siempre con la variable apagada; prendida, no. Retirar no se exige nunca.
  const versionComun = totalesDeLinkActivos() ? CONSENTIMIENTO_CURSO_VERSION_TOTALES : CONSENTIMIENTO_CURSO_VERSION
  const exigir = compartir && (versionMostrada !== undefined || totalesDeLinkActivos())
  const [f] = (await sql`
    UPDATE teacher_programs /* curso-destinatario */ SET
      compartir_con_profe = ${compartir},
      compartido_en = CASE WHEN ${compartir} THEN NOW() ELSE compartido_en END,
      retirado_en = CASE WHEN ${compartir} THEN retirado_en WHEN compartir_con_profe THEN NOW() ELSE retirado_en END,
      consentimiento_version = CASE WHEN NOT ${compartir} THEN consentimiento_version
        WHEN EXISTS (SELECT 1 FROM cursos_institucion k JOIN miembros_institucion m ON m.user_id = k.docente_id AND m.institucion_id = k.institucion_id AND m.rol = 'coordinacion' WHERE teacher_programs.curso_id = k.id)
          THEN ${CONSENTIMIENTO_CURSO_VERSION_COORDINACION} ELSE ${versionComun} END
    WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
      AND EXISTS (SELECT 1 FROM cursos_institucion c WHERE teacher_programs.curso_id = c.id AND c.cerrado_el IS NULL AND c.docente_id IS NOT NULL)
      AND (${!exigir}::boolean OR ${versionMostrada ?? ''}::text = CASE
        WHEN EXISTS (SELECT 1 FROM cursos_institucion k JOIN miembros_institucion m ON m.user_id = k.docente_id AND m.institucion_id = k.institucion_id AND m.rol = 'coordinacion' WHERE teacher_programs.curso_id = k.id)
          THEN ${CONSENTIMIENTO_CURSO_VERSION_COORDINACION} ELSE ${versionComun} END)
    RETURNING compartir_con_profe, compartido_en, retirado_en, curso_id
  `) as Record<string, unknown>[]
  if (!f) {
    const hay = (await sql`SELECT 1 FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE`) as unknown[]
    if (hay.length === 0) return 'ajena'
    if (!exigir) return 'sin_curso'
    // Con el curso en orden y la versión exigida, lo único que pudo frenar la escritura es que el texto cambió.
    const [curso] = (await sql`
      SELECT 1 AS en_curso FROM teacher_programs
      WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
        AND EXISTS (SELECT 1 FROM cursos_institucion c WHERE teacher_programs.curso_id = c.id AND c.cerrado_el IS NULL AND c.docente_id IS NOT NULL)
    `) as unknown[]
    return curso ? 'texto_cambio' : 'sin_curso'
  }
  return { compartir: f.compartir_con_profe === true, compartidoEn: iso(f.compartido_en), retiradoEn: iso(f.retirado_en) }
}

// ── Cerrar cursos (todas sueltan las materias y revocan el link, en una transacción) ───────────────────────────────────────

/** Todos los cursos de la docente (los de cualquier instituto). Lo usa quien la saca o la baja de la cuenta. */
export async function cerrarCursosDelDocente(docenteId: string): Promise<number> {
  if (!(await tieneLa076())) return 0
  const [, cerrados] = (await sql.transaction([
    sql`
      UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE,
        retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END
      WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${docenteId})
    `,
    sql`
      UPDATE cursos_institucion SET cerrado_el = NOW(), revocado_el = NOW()
      WHERE docente_id = ${docenteId} AND cerrado_el IS NULL
      RETURNING id
    `,
  ])) as unknown[][]
  return cerrados?.length ?? 0
}

/** Todos los cursos de un instituto (el runbook de baja: el `DELETE` del instituto falla por RESTRICT mientras queden materias en cursos). */
export async function cerrarCursosDeInstitucion(institucionId: number): Promise<number> {
  if (esFuera(institucionId) || !(await tieneLa076())) return 0
  const [, cerrados] = (await sql.transaction([
    sql`
      UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE,
        retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END
      WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE institucion_id = ${institucionId})
    `,
    sql`
      UPDATE cursos_institucion SET cerrado_el = NOW(), revocado_el = NOW()
      WHERE institucion_id = ${institucionId} AND cerrado_el IS NULL
      RETURNING id
    `,
  ])) as unknown[][]
  return cerrados?.length ?? 0
}

export { cerrarCursosDeLosProgramas, cerrarCursosDelPrograma } from '@/lib/cerrar-cursos-server'

// ── BZ3 · La vista de la docente sobre su curso ─────────────────────────────────────────────────────────────────────────────

const TRAMOS = new Set(['esta_semana', '1_2_semanas', 'mas_de_2', 'sin_actividad'])

/** La fila de la base (la misma forma para la docente y para la alumna) a lo que arma `armarAlumnoDelCurso`. */
function crudoDeLaFila(f: Record<string, unknown>): AlumnoDelCursoCrudo {
  return {
    materiaId: Number(f.materia_id),
    nombre: typeof f.name === 'string' ? f.name : null,
    practicas: Number(f.practicas ?? 0),
    diagnosticos: Number(f.diagnosticos ?? 0),
    simulacros: Number(f.simulacros ?? 0),
    tramo: TRAMOS.has(String(f.tramo)) ? (f.tramo as AlumnoDelCursoCrudo['tramo']) : 'sin_actividad',
    porTema: aplanarPorTema(f.por_tema),
    compartir: f.compartir_con_profe === true,
    compartidoEn: iso(f.compartido_en),
    retiradoEn: iso(f.retirado_en),
    version: typeof f.consentimiento_version === 'string' ? f.consentimiento_version : null,
  }
}

/**
 * Lo que ve la docente de su curso, o null (la ruta responde 404 igual que ante algo que no existe). null si el curso no es de esa
 * docente, está cerrado, ella ya no es docente del instituto o el programa dejó de cumplir (del instituto, Superior, publicado).
 *
 * El consentimiento va en el WHERE: a quien no comparte (o compartió sobre una versión vieja del texto) ni se lo lee. De la base solo
 * salen el nombre, cuántas prácticas, el tramo de actividad calculado ACÁ (nunca la fecha) y los aciertos por tema. Nada de respuestas.
 * El guardián (tests/vista-del-curso-guardian.test.ts) lee esta función y rechaza las tablas y columnas que no se pueden tocar.
 */
export async function leerVistaDelCurso(docenteId: string, cursoId: number): Promise<VistaDelCurso | null> {
  if (typeof docenteId !== 'string' || !docenteId || esFuera(cursoId)) return null
  const [curso] = (await sql`
    SELECT c.id, c.nombre, p.nombre AS programa, p.temario, m.rol
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!curso) return null
  // E11 · Quien coordina y da el curso muestra otro texto: vale el «sí» dado sobre ESE texto.
  const coordina = curso.rol === 'coordinacion'
  const version = coordina ? CONSENTIMIENTO_CURSO_VERSION_COORDINACION : CONSENTIMIENTO_CURSO_VERSION
  // L40-d · Para la docente vale también el «sí» dado sobre el texto con totales.
  const otraVersion = coordina ? version : CONSENTIMIENTO_CURSO_VERSION_TOTALES
  const filas = (await sql`
    SELECT t.id AS materia_id, u.name, t.compartir_con_profe, t.compartido_en, t.retirado_en, t.consentimiento_version,
           COUNT(r.id) FILTER (WHERE r.tipo = 'practica')::int AS practicas,
           CASE WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') IS NULL THEN 'sin_actividad'
                WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') > NOW() - INTERVAL '7 days' THEN 'esta_semana'
                WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') > NOW() - INTERVAL '14 days' THEN '1_2_semanas'
                ELSE 'mas_de_2' END AS tramo,
           COUNT(r.id) FILTER (WHERE r.tipo = 'diagnostico')::int AS diagnosticos,
           COUNT(r.id) FILTER (WHERE r.tipo = 'simulacro')::int AS simulacros,
           COALESCE(jsonb_agg(r.por_tema) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS por_tema
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    JOIN teacher_programs t ON t.curso_id = c.id AND t.personal = TRUE AND t.status = 'active'
    JOIN users u ON u.id = t.user_id AND u.is_guest = FALSE
    LEFT JOIN autodidacta_resultados r ON r.program_id = t.id
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
      AND t.compartir_con_profe = TRUE AND (t.retirado_en IS NULL OR t.compartido_en > t.retirado_en)
      AND (t.consentimiento_version = ${version} OR t.consentimiento_version = ${otraVersion})
    GROUP BY t.id, u.name, t.compartir_con_profe, t.compartido_en, t.retirado_en, t.consentimiento_version
    LIMIT ${MAX_MATERIAS_POR_CURSO}
  `) as Record<string, unknown>[]
  const unidades = unidadesDelTemario(curso.temario)
  const crudos: AlumnoDelCursoCrudo[] = filas.map(crudoDeLaFila)
  const vista = armarVistaDelCurso({ id: Number(curso.id), nombre: String(curso.nombre), programa: String(curso.programa) }, unidades, crudos, coordina)
  if (!coordina && totalesDeLinkActivos()) vista.coordinacionVeTotales = true
  return vista
}

/**
 * CG5 · «Así te ve tu docente»: la fila que la docente ve de la alumna, calculada con la MISMA función (`armarAlumnoDelCurso`) y el mismo
 * `CASE` del tramo que `leerVistaDelCurso`. Solo la materia propia y activa, en un curso abierto con docente miembro y con un programa que
 * cumple lo mismo que pide la vista (del instituto, Superior, publicado). Sin filtro de consentimiento: es la propia, y se ve también
 * antes de compartir (C38). null si nada de eso se cumple (la ruta no manda el bloque). De la base sale lo mismo que a la docente:
 * nombre, prácticas, tramo (nunca la fecha) y aciertos por tema. El guardián (tests/vista-del-curso-guardian.test.ts) la lee igual.
 */
export async function leerComoTeVeTuDocente(userId: string, materiaId: number): Promise<AlumnoDelCurso | null> {
  if (typeof userId !== 'string' || !userId || esFuera(materiaId)) return null
  const [curso] = (await sql`
    SELECT c.id, p.temario
    FROM teacher_programs t
    JOIN cursos_institucion c ON c.id = t.curso_id
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    WHERE t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active' AND c.cerrado_el IS NULL
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!curso) return null
  const [f] = (await sql`
    SELECT t.id AS materia_id, u.name, t.compartir_con_profe, t.compartido_en, t.retirado_en, t.consentimiento_version,
           COUNT(r.id) FILTER (WHERE r.tipo = 'practica')::int AS practicas,
           CASE WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') IS NULL THEN 'sin_actividad'
                WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') > NOW() - INTERVAL '7 days' THEN 'esta_semana'
                WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') > NOW() - INTERVAL '14 days' THEN '1_2_semanas'
                ELSE 'mas_de_2' END AS tramo,
           COUNT(r.id) FILTER (WHERE r.tipo = 'diagnostico')::int AS diagnosticos,
           COUNT(r.id) FILTER (WHERE r.tipo = 'simulacro')::int AS simulacros,
           COALESCE(jsonb_agg(r.por_tema) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS por_tema
    FROM teacher_programs t
    JOIN users u ON u.id = t.user_id AND u.is_guest = FALSE
    LEFT JOIN autodidacta_resultados r ON r.program_id = t.id
    WHERE t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active' AND t.curso_id IS NOT NULL
    GROUP BY t.id, u.name, t.compartir_con_profe, t.compartido_en, t.retirado_en, t.consentimiento_version
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!f) return null
  return armarAlumnoDelCurso(unidadesDelTemario(curso.temario), crudoDeLaFila(f))
}

// ── CI3 · La docente sugiere temas al curso (migración 077) ─────────────────────────────────────────────────────────────────
//
// Va de la docente al curso: ninguna de estas funciones lee de un alumno. `sugerirAlCurso`, `quitarSugerencia` y `leerParaSugerir` solo
// tocan `cursos_institucion`, `miembros_institucion` y `programas_compartidos` (la misma verificación que `leerVistaDelCurso`: el
// curso es de ESTA docente, está abierto, ella sigue siendo docente del instituto y el programa cumple). `sugerenciaParaLaMateria`
// lee solo la materia de quien pregunta. Sin la 077 (`tieneLa077`), nada de esto existe.

/** Las llaves de los cursos y la 077: sin cualquiera, la ruta de la sugerencia da 404 y la alumna no ve el bloque. */
export async function sugerenciaDisponible(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (!(await cursosDisponibles(env))) return false
  return tieneLa077()
}

export type ResultadoDeSugerir = { ok: true; sugerencia: SugerenciaDelCurso } | { ok: false; motivo: 'no_encontrado' | 'temas_invalidos' }

/**
 * La docente sugiere hasta 3 temas del programa de SU curso. Recibe ids del temario; los nombres los pone el servidor. Un curso ajeno,
 * cerrado o inexistente: 'no_encontrado' (antes de mirar los temas, para no confirmar nada). Pisa la sugerencia anterior.
 */
export async function sugerirAlCurso(docenteId: string, cursoId: number, ids: readonly unknown[], ahora: Date = new Date()): Promise<ResultadoDeSugerir> {
  if (typeof docenteId !== 'string' || !docenteId || esFuera(cursoId)) return { ok: false, motivo: 'no_encontrado' }
  const [curso] = (await sql`
    SELECT p.temario
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!curso) return { ok: false, motivo: 'no_encontrado' }
  const temas = resolverTemasSugeridos(curso.temario, ids)
  if (!temas) return { ok: false, motivo: 'temas_invalidos' }
  const filas = (await sql`
    UPDATE cursos_institucion c SET sugerencia = ${JSON.stringify({ temas })}::jsonb, sugerida_el = ${ahora.toISOString()}
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
      AND EXISTS (SELECT 1 FROM miembros_institucion m WHERE m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion'))
      AND EXISTS (SELECT 1 FROM programas_compartidos p WHERE p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado')
    RETURNING c.id
  `) as { id: number }[]
  if (!filas[0]) return { ok: false, motivo: 'no_encontrado' }
  const guardada = sugerenciaVigente({ temas }, ahora, ahora)
  return guardada ? { ok: true, sugerencia: guardada } : { ok: false, motivo: 'temas_invalidos' }
}

/** «Quitar»: la saca en el momento. false si el curso no es de la docente o está cerrado. Mismo permiso que sugerirAlCurso. */
export async function quitarSugerencia(docenteId: string, cursoId: number): Promise<boolean> {
  if (typeof docenteId !== 'string' || !docenteId || esFuera(cursoId)) return false
  const filas = (await sql`
    UPDATE cursos_institucion c SET sugerencia = NULL, sugerida_el = NULL
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
      AND EXISTS (SELECT 1 FROM miembros_institucion m WHERE m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion'))
      AND EXISTS (SELECT 1 FROM programas_compartidos p WHERE p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado')
    RETURNING c.id
  `) as { id: number }[]
  return filas.length > 0
}

export interface ParaSugerir {
  unidades: UnidadParaSugerir[]
  /** La sugerencia que vale hoy, o null. */
  sugerencia: SugerenciaDelCurso | null
  /** Los ids de la sugerencia que siguen estando en el temario (para «Cambiar»). */
  idsActuales: string[]
  /** CO2 · La última que venció (solo si no hay vigente) y sus temas que siguen en el temario; null si no hay. Es lo que la docente guardó. */
  vencida: SugerenciaVencida | null
  /** CO6b · Venció y ya no queda ningún tema en el programa. */
  vencidaSinTemas: boolean
  /** El temario crudo: lo usa quien precarga con «Temas para reforzar». */
  temario: unknown
}

/** Lo que la pantalla de la docente necesita para sugerir: las unidades del programa de su curso y lo que sugirió. null si el curso no es suyo. */
export async function leerParaSugerir(docenteId: string, cursoId: number, ahora: Date = new Date()): Promise<ParaSugerir | null> {
  if (typeof docenteId !== 'string' || !docenteId || esFuera(cursoId) || !(await tieneLa077())) return null
  const [f] = (await sql`
    SELECT p.temario, c.sugerencia, c.sugerida_el
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!f) return null
  const unidades = unidadesParaSugerir(f.temario)
  const sugerencia = sugerenciaVigente(f.sugerencia, f.sugerida_el as string | null, ahora)
  const guardados = (f.sugerencia as { temas?: { id?: unknown }[] } | null)?.temas
  const enElTemario = new Set(unidades.flatMap((u) => u.temas.map((t) => t.id)))
  const idsActuales = sugerencia && Array.isArray(guardados) ? guardados.map((t) => t?.id).filter((id): id is string => typeof id === 'string' && enElTemario.has(id)) : []
  const vencida = sugerencia ? null : sugerenciaVencida(f.sugerencia, f.sugerida_el as string | null, ahora, f.temario)
  const vencidaSinTemas = !sugerencia && !vencida && sugerenciaVencidaSinTemas(f.sugerencia, f.sugerida_el as string | null, ahora, f.temario)
  return { unidades, sugerencia, idsActuales, vencida, vencidaSinTemas, temario: f.temario }
}

/**
 * La sugerencia del curso, vista desde la materia de la ALUMNA (compartiendo o no: no mira el consentimiento). Solo la materia propia
 * y activa, en un curso abierto y con docente. Los temas que no están en su materia se descartan; sin ninguno, o vencida, null.
 * No lee a nadie más ni cuenta a nadie: de la base salen la sugerencia del curso y las unidades de SU materia.
 */
export async function sugerenciaParaLaMateria(userId: string, materiaId: number, ahora: Date = new Date()): Promise<SugerenciaDelCurso | null> {
  if (typeof userId !== 'string' || !userId || esFuera(materiaId) || !(await tieneLa077())) return null
  const [f] = (await sql`
    SELECT c.sugerencia, c.sugerida_el, t.units
    FROM teacher_programs t
    JOIN cursos_institucion c ON c.id = t.curso_id
    WHERE t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active'
      AND c.cerrado_el IS NULL AND c.docente_id IS NOT NULL AND c.sugerencia IS NOT NULL
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!f) return null
  const vigente = sugerenciaVigente(f.sugerencia, f.sugerida_el as string | null, ahora)
  if (!vigente) return null
  const suyos = temasSugeridosEnLaMateria(vigente.temas, f.units)
  return suyos ? { temas: suyos, hasta: vigente.hasta } : null
}

/**
 * CR2 · El estado de la sugerencia de cada curso abierto de la docente (vigente o vencida), por id de curso. UNA consulta, con el mismo
 * dueño y las mismas condiciones que `cursosDeLaDocente`. No lee nada de alumnas. Sin la 077, un Map vacío.
 */
export type SugerenciaDeUnCurso = EstadoDeLaSugerencia & { curso: string }

export async function sugerenciasDeMisCursos(docenteId: string, ahora: Date = new Date()): Promise<Map<number, SugerenciaDeUnCurso>> {
  const salida = new Map<number, SugerenciaDeUnCurso>()
  if (typeof docenteId !== 'string' || !docenteId || !(await tieneLa077())) return salida
  const filas = (await sql`
    SELECT c.id, c.nombre, c.sugerencia, c.sugerida_el, p.temario
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    WHERE c.docente_id = ${docenteId} AND c.cerrado_el IS NULL AND c.sugerencia IS NOT NULL
    LIMIT 100
  `) as Record<string, unknown>[]
  for (const f of filas) {
    const estado = estadoDeLaSugerencia(f.sugerencia, f.sugerida_el as string | null, ahora, f.temario)
    if (estado) salida.set(Number(f.id), { ...estado, curso: String(f.nombre ?? '') })
  }
  return salida
}
