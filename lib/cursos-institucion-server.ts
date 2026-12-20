import { sql } from '@/lib/db'
import { CONSENTIMIENTO_CURSO_VERSION, DIAS_DEL_LINK_DE_CURSO, LARGO_MAXIMO_NOMBRE_DE_CURSO, MAX_CURSOS_ABIERTOS, MAX_MATERIAS_POR_CURSO, cursosActivos } from '@/lib/cursos-institucion'
import { hashDelToken, nuevoTokenDeInvitacion, tokenConForma, venceElDe } from '@/lib/instituciones'
import { tieneLa066 } from '@/lib/instituciones-server'
import { crearMateriaDelPrograma, materiaDelProgramaDe } from '@/lib/materia-del-programa-server'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'
import { tieneLa074 } from '@/lib/portal-institucion-server'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'
import { aplanarPorTema, armarVistaDelCurso, type AlumnoDelCursoCrudo, type VistaDelCurso } from '@/lib/vista-del-curso'

/**
 * BZ1 · Las válvulas de los cursos del instituto (migración 076). Decisión: docs/decisiones/bz0-institucional-2.md.
 *
 * DOS COSAS DISTINTAS:
 *  - `tieneLa076()` es solo la migración. Decide cómo se LEE el consentimiento de BR3: con la 076, quien está en un curso no
 *    lo ve el admin (aunque la variable esté apagada: apagarla no le devuelve nada al admin). Sin la 076, todo como hoy.
 *  - `cursosDisponibles()` es la función: las dos variables y las tres migraciones. Sin cualquiera, las rutas de cursos dan 404.
 */

let confirmada = false
let sinMigracionDesde = 0
let fallo = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS = 10 * 1000

/**
 * Lo que la válvula sabe de la 076. TRES resultados, no dos:
 *  - 'si': la tabla y la columna existen;
 *  - 'no': se comprobó y no existen (la app funciona como antes de la 076);
 *  - 'error': no se pudo preguntar (red, timeout). NO es un «no»: con la 076 aplicada, caer a la rama sin guarda dejaría al admin
 *    ver nombres de alumnos de curso y dejaría escribir el consentimiento sin `curso_id IS NULL`. Falla cerrado.
 */
export type EstadoDeLa076 = 'si' | 'no' | 'error'

export async function estadoDeLa076(ahora: number = Date.now()): Promise<EstadoDeLa076> {
  if (confirmada) return 'si'
  if (sinMigracionDesde && ahora - sinMigracionDesde < RECORDAR_EL_NO_MS) return 'no'
  // Recién falló: no se insiste en cada pedido contra una base caída.
  if (fallo && ahora - fallo < RECORDAR_EL_FALLO_MS) return 'error'
  try {
    const filas = (await sql`
      SELECT to_regclass('cursos_institucion') AS tabla,
             (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'teacher_programs' AND column_name = 'curso_id' LIMIT 1) AS columna
    `) as { tabla: string | null; columna: number | null }[]
    confirmada = Boolean(filas[0]?.tabla && filas[0]?.columna)
    sinMigracionDesde = confirmada ? 0 : ahora
    fallo = 0
    return confirmada ? 'si' : 'no'
  } catch (error) {
    avisarFalloDeValvula('tieneLa076', error)
    fallo = ahora
    return 'error'
  }
}

/** El error de una válvula que no pudo preguntar: las escrituras lo propagan (el pedido falla y se puede reintentar). */
export class NoSePudoComprobarLa076 extends Error {
  constructor() {
    super('No se pudo comprobar la migración 076')
    this.name = 'NoSePudoComprobarLa076'
  }
}

/**
 * Para ESCRIBIR (y para leer lo que decide quién ve qué en una escritura): true si la 076 está, false si se comprobó que no.
 * Si no se pudo preguntar, LANZA: nunca cae a la rama sin guarda.
 */
export async function tieneLa076(ahora: number = Date.now()): Promise<boolean> {
  const estado = await estadoDeLa076(ahora)
  if (estado === 'error') throw new NoSePudoComprobarLa076()
  return estado === 'si'
}

/**
 * Para las LECTURAS del admin: ante un error, filtra como si la 076 existiera (no muestra el nombre de nadie en un curso).
 * Si la columna `curso_id` en verdad no existe, esa consulta falla con 42703 y la lectura responde «sin migración».
 */
export async function tieneLa076ParaLeer(ahora: number = Date.now()): Promise<boolean> {
  return (await estadoDeLa076(ahora)) !== 'no'
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa076(): void {
  confirmada = false
  sinMigracionDesde = 0
  fallo = 0
}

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

export interface ProgramaParaCurso {
  id: number
  nombre: string
  carrera: string
}

const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null)

/** Los cursos abiertos de la docente que todavía se pueden ver (sigue siendo docente del instituto y el programa cumple: los demás darían 404). Sin conteos ni nombres de alumnos: acá no se muestra quién se sumó (eso es BZ3, y solo de quienes comparten). */
export async function cursosDeLaDocente(docenteId: string): Promise<CursoDeLaDocente[]> {
  const filas = (await sql`
    SELECT c.id, c.nombre, c.programa_compartido_id, p.nombre AS programa, c.creado_el, c.vence_el,
           (c.token_hash IS NOT NULL AND c.revocado_el IS NULL AND c.vence_el > NOW()) AS link_vigente
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente'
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

/** Los programas sobre los que esta docente puede abrir un curso: asignados a SU instituto, de nivel Superior y publicados. */
export async function programasParaCurso(docenteId: string): Promise<ProgramaParaCurso[]> {
  const filas = (await sql`
    SELECT p.id, p.nombre, p.carrera
    FROM miembros_institucion m
    JOIN programas_compartidos p ON p.institucion_id = m.institucion_id
    WHERE m.user_id = ${docenteId} AND m.rol = 'docente' AND p.nivel = 'Superior' AND p.estado = 'publicado'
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
 * Crea un curso. Exige ser DOCENTE del instituto (`miembros_institucion`, rol docente) y que el programa esté asignado a ESE
 * instituto, sea de nivel Superior y esté publicado. Todo en una sentencia (incluido el tope de cursos abiertos).
 * El link necesita el `slug` del instituto: sin él no hay a dónde apuntar ('sin_slug').
 */
export async function crearCurso(docenteId: string, institucionId: number, programaId: number, nombre: string, ahora: Date = new Date()): Promise<ResultadoDeCrearCurso> {
  const limpio = nombre.trim().slice(0, LARGO_MAXIMO_NOMBRE_DE_CURSO)
  if (!limpio || esFuera(institucionId) || esFuera(programaId)) return { ok: false, motivo: 'ajeno' }
  const [inst] = (await sql`
    SELECT i.slug FROM miembros_institucion m JOIN instituciones i ON i.id = m.institucion_id
    WHERE m.user_id = ${docenteId} AND m.institucion_id = ${institucionId} AND m.rol = 'docente'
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
    WHERE m.user_id = ${docenteId} AND m.institucion_id = ${institucionId} AND m.rol = 'docente'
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
      AND EXISTS (SELECT 1 FROM miembros_institucion m WHERE m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente')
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
}

/**
 * El curso al que apunta `/i/<slug>/c/<token>`, o null (el 404 amable). Sirve si el token existe, no venció, no está revocado ni
 * cerrado, la docente sigue siendo del instituto y el programa sigue cumpliendo (del instituto, Superior, publicado).
 * No depende de `portal_activo`. El token no se loguea: ni acá ni en quien llama.
 */
export async function cursoDelLink(slug: string, token: unknown): Promise<CursoDelLink | null> {
  if (typeof slug !== 'string' || !slug || slug.length > 120 || !tokenConForma(token)) return null
  const [f] = (await sql`
    SELECT c.id, c.nombre, c.docente_id, c.programa_compartido_id, i.nombre AS institucion,
           COALESCE(NULLIF(TRIM(d.name), ''), 'Docente') AS docente
    FROM cursos_institucion c
    JOIN instituciones i ON i.id = c.institucion_id
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente'
    JOIN users d ON d.id = c.docente_id
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id
    WHERE i.slug = ${slug} AND c.token_hash = ${hashDelToken(token)}
      AND c.cerrado_el IS NULL AND c.revocado_el IS NULL AND c.vence_el > NOW()
      AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!f) return null
  return { id: Number(f.id), nombre: String(f.nombre), docenteId: String(f.docente_id), docente: String(f.docente), institucion: String(f.institucion), programaId: Number(f.programa_compartido_id) }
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

  const filas = (await sql`
    UPDATE teacher_programs t SET curso_id = ${curso.id}, compartir_con_profe = FALSE,
      retirado_en = CASE WHEN t.compartir_con_profe AND (t.retirado_en IS NULL OR t.compartido_en > t.retirado_en) THEN NOW() ELSE t.retirado_en END
    WHERE t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active'
      AND t.programa_compartido_id = ${curso.programaId}
      AND t.curso_id IS DISTINCT FROM ${curso.id}
      AND (SELECT COUNT(*) FROM teacher_programs x WHERE x.curso_id = ${curso.id} AND x.status = 'active') < ${MAX_MATERIAS_POR_CURSO}
      AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${userId} AND u.is_guest = FALSE)
      AND EXISTS (SELECT 1 FROM cursos_institucion k WHERE k.id = ${curso.id} AND k.cerrado_el IS NULL AND k.revocado_el IS NULL AND k.vence_el > NOW())
    RETURNING t.id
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
export async function cambiarConsentimientoDelCurso(userId: string, materiaId: number, compartir: boolean): Promise<ConsentimientoDelCurso | 'ajena' | 'sin_curso'> {
  if (esFuera(materiaId)) return 'ajena'
  const [f] = (await sql`
    UPDATE teacher_programs /* curso-destinatario */ SET
      compartir_con_profe = ${compartir},
      compartido_en = CASE WHEN ${compartir} THEN NOW() ELSE compartido_en END,
      retirado_en = CASE WHEN ${compartir} THEN retirado_en WHEN compartir_con_profe THEN NOW() ELSE retirado_en END,
      consentimiento_version = CASE WHEN ${compartir} THEN ${CONSENTIMIENTO_CURSO_VERSION} ELSE consentimiento_version END
    WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
      AND EXISTS (SELECT 1 FROM cursos_institucion c WHERE teacher_programs.curso_id = c.id AND c.cerrado_el IS NULL AND c.docente_id IS NOT NULL)
    RETURNING compartir_con_profe, compartido_en, retirado_en, curso_id
  `) as Record<string, unknown>[]
  if (!f) {
    const hay = (await sql`SELECT 1 FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE`) as unknown[]
    return hay.length === 0 ? 'ajena' : 'sin_curso'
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

/**
 * Cierra los cursos de estos programas que YA NO cumplen (ADR §4 y revisión 5): el programa dejó de estar asignado al instituto del
 * curso, cambió de nivel o se despublicó. Los que siguen cumpliendo no se tocan, así que se puede llamar con todos los programas
 * que se tocaron. Un curso nunca se reabre: si el programa vuelve a cumplir, no hay consentimientos viejos esperando.
 *
 * VÁLVULA: sin la 076 no hay cursos y no hace nada (0). Si no se pudo preguntar (red), LANZA `NoSePudoComprobarLa076`: quien llama lo reporta (no es un «no hay cursos»). Con la 076 corre aunque la variable esté apagada: cerrar protege al alumno.
 */
export async function cerrarCursosDeLosProgramas(programaIds: readonly number[]): Promise<number> {
  const ids = [...new Set(programaIds.filter((n) => !esFuera(n)))].slice(0, 500)
  if (ids.length === 0) return 0
  if (!(await tieneLa076())) return 0
  const [, cerrados] = (await sql.transaction([
    sql`
      UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE,
        retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END
      WHERE curso_id IN (
        SELECT c.id FROM cursos_institucion c
        WHERE c.programa_compartido_id = ANY(${ids}::int[])
          AND NOT EXISTS (SELECT 1 FROM programas_compartidos p WHERE p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado')
      )
    `,
    sql`
      UPDATE cursos_institucion c SET cerrado_el = NOW(), revocado_el = NOW()
      WHERE c.programa_compartido_id = ANY(${ids}::int[]) AND c.cerrado_el IS NULL
        AND NOT EXISTS (SELECT 1 FROM programas_compartidos p WHERE p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado')
      RETURNING c.id
    `,
  ])) as unknown[][]
  return cerrados?.length ?? 0
}

export const cerrarCursosDelPrograma = (programaId: number) => cerrarCursosDeLosProgramas([programaId])

// ── BZ3 · La vista de la docente sobre su curso ─────────────────────────────────────────────────────────────────────────────

const TRAMOS = new Set(['esta_semana', '1_2_semanas', 'mas_de_2', 'sin_actividad'])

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
    SELECT c.id, c.nombre, p.nombre AS programa, p.temario
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente'
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!curso) return null
  const filas = (await sql`
    SELECT t.id AS materia_id, u.name, t.compartir_con_profe, t.compartido_en, t.retirado_en, t.consentimiento_version,
           COUNT(r.id) FILTER (WHERE r.tipo = 'practica')::int AS practicas,
           CASE WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') IS NULL THEN 'sin_actividad'
                WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') > NOW() - INTERVAL '7 days' THEN 'esta_semana'
                WHEN MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica') > NOW() - INTERVAL '14 days' THEN '1_2_semanas'
                ELSE 'mas_de_2' END AS tramo,
           COALESCE(jsonb_agg(r.por_tema) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS por_tema
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente'
    JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
    JOIN teacher_programs t ON t.curso_id = c.id AND t.personal = TRUE AND t.status = 'active'
    JOIN users u ON u.id = t.user_id AND u.is_guest = FALSE
    LEFT JOIN autodidacta_resultados r ON r.program_id = t.id
    WHERE c.id = ${cursoId} AND c.docente_id = ${docenteId} AND c.cerrado_el IS NULL
      AND t.compartir_con_profe = TRUE AND (t.retirado_en IS NULL OR t.compartido_en > t.retirado_en)
      AND t.consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION}
    GROUP BY t.id, u.name, t.compartir_con_profe, t.compartido_en, t.retirado_en, t.consentimiento_version
    LIMIT ${MAX_MATERIAS_POR_CURSO}
  `) as Record<string, unknown>[]
  const unidades = (Array.isArray(curso.temario) ? curso.temario : []) as { topics?: { name?: unknown }[] }[]
  const temario = unidades.flatMap((u) => (Array.isArray(u?.topics) ? u.topics : []).map((t) => (typeof t?.name === 'string' ? t.name : '')).filter(Boolean))
  const crudos: AlumnoDelCursoCrudo[] = filas.map((f) => ({
    materiaId: Number(f.materia_id),
    nombre: typeof f.name === 'string' ? f.name : null,
    practicas: Number(f.practicas ?? 0),
    tramo: TRAMOS.has(String(f.tramo)) ? (f.tramo as AlumnoDelCursoCrudo['tramo']) : 'sin_actividad',
    porTema: aplanarPorTema(f.por_tema),
    compartir: f.compartir_con_profe === true,
    compartidoEn: iso(f.compartido_en),
    retiradoEn: iso(f.retirado_en),
    version: typeof f.consentimiento_version === 'string' ? f.consentimiento_version : null,
  }))
  return armarVistaDelCurso({ id: Number(curso.id), nombre: String(curso.nombre), programa: String(curso.programa) }, temario, crudos)
}
