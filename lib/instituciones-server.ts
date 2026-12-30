import { sql } from '@/lib/db'
import {
  armarVistaDeCoordinacion,
  TEMAS_POR_CURSO_EN_LA_COORDINACION,
  idsDeCursosVisibles,
  estadoDeInvitacion,
  sePuedeQuitarA,
  puedeQuitar,
  hashDelToken,
  institucionesActivas,
  nuevoTokenDeInvitacion,
  tokenConForma,
  venceElDe,
  type CursoCrudo,
  type RolEnInstitucion,
  type EstadoDeInvitacion,
  type TemaCrudo,
  type TemaPorCursoCrudo,
  type VistaDeCoordinacion,
} from '@/lib/instituciones'
import { tieneLa066, tieneLa076 } from '@/lib/valvulas-institucion'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

export { olvidarLa066, tieneLa066 } from '@/lib/valvulas-institucion'

/**
 * BC2 · Escuelas e institutos, la parte que toca la base (migración 066).
 *
 * LAS DOS VÁLVULAS, EN ORDEN: sin `MAESTRIA_INSTITUCIONES=1` ninguna función de acá
 * consulta nada (devuelven «no hay»); y sin la 066 (`tieneLa066()` en falso) tampoco.
 *
 * LA PRIVACIDAD: las consultas de la coordinación devuelven solo conteos. Ninguna
 * selecciona el id, el nombre ni el mail de un alumno, ni el texto de una pregunta ni
 * una respuesta; el umbral de 5 alumnos se aplica después, en lib/instituciones.ts.
 * Lo comprueba lib/instituciones-server.test.ts leyendo este archivo.
 */

/** Invitaciones vigentes (sin usar y sin vencer) que puede tener una institución a la vez. */
export const MAXIMO_DE_INVITACIONES_VIGENTES = 20

/** Las dos válvulas juntas: la variable y la migración. Sin la variable, ni siquiera consulta. */
export async function institucionesDisponibles(): Promise<boolean> {
  if (!institucionesActivas()) return false
  return tieneLa066()
}

export interface MiInstitucion {
  id: number
  nombre: string
  rol: RolEnInstitucion
}

/** La institución de un docente y su rol, o null (sin válvulas, sin institución). */
export async function miInstitucion(userId: string): Promise<MiInstitucion | null> {
  if (!(await institucionesDisponibles())) return null
  const filas = (await sql`
    SELECT i.id, i.nombre, m.rol
    FROM miembros_institucion m
    JOIN instituciones i ON i.id = m.institucion_id
    WHERE m.user_id = ${userId}
    LIMIT 1
  `) as { id: number; nombre: string; rol: RolEnInstitucion }[]
  const f = filas[0]
  return f ? { id: Number(f.id), nombre: f.nombre, rol: f.rol } : null
}

/**
 * Crea una institución y deja a quien la pidió como coordinación. Es de administración
 * (ADMIN_EMAILS): en este primer corte nadie se arma una institución solo.
 */
export type ResultadoDeCrear = { ok: true; id: number } | { ok: false; motivo: 'apagado' | 'nombre' | 'ya_integra' }

/** El error de Postgres «ya existe» (índice único): un docente integra una sola institución. */
const esDuplicado = (e: unknown) => (e as { code?: string } | null)?.code === '23505'

export async function crearInstitucion(nombre: string, coordinacionUserId: string, creadaPor: string): Promise<ResultadoDeCrear> {
  if (!(await institucionesDisponibles())) return { ok: false, motivo: 'apagado' }
  const limpio = nombre.trim().slice(0, 120)
  if (!limpio) return { ok: false, motivo: 'nombre' }
  // El chequeo previo da el caso común; el índice único, el de dos pedidos a la vez (todo en una sentencia: no queda una institución a medias).
  if (await miInstitucion(coordinacionUserId)) return { ok: false, motivo: 'ya_integra' }
  try {
    const filas = (await sql`
      WITH nueva AS (
        INSERT INTO instituciones (nombre, creada_por) VALUES (${limpio}, ${creadaPor}) RETURNING id
      )
      INSERT INTO miembros_institucion (institucion_id, user_id, rol)
      SELECT id, ${coordinacionUserId}, 'coordinacion' FROM nueva
      RETURNING institucion_id
    `) as { institucion_id: number }[]
    return filas[0] ? { ok: true, id: Number(filas[0].institucion_id) } : { ok: false, motivo: 'apagado' }
  } catch (error) {
    if (esDuplicado(error)) return { ok: false, motivo: 'ya_integra' }
    throw error
  }
}

/**
 * Una invitación nueva para la institución. Devuelve el token UNA vez (para armar el link);
 * en la base queda su hash. Solo la coordinación puede pedirla: se comprueba acá, no se confía
 * en quien llama.
 */
export async function crearInvitacion(
  userId: string,
  ahora: Date = new Date(),
): Promise<{ id?: number; token: string; venceEl: Date } | 'tope' | null> {
  const mia = await miInstitucion(userId)
  if (!mia || mia.rol !== 'coordinacion') return null
  const vigentes = (await sql`
    SELECT COUNT(*)::int AS n FROM invitaciones_institucion
    WHERE institucion_id = ${mia.id} AND usada_el IS NULL AND vence_el > NOW()
  `) as { n: number }[]
  if (Number(vigentes[0]?.n ?? 0) >= MAXIMO_DE_INVITACIONES_VIGENTES) return 'tope'
  const token = nuevoTokenDeInvitacion()
  const venceEl = venceElDe(ahora)
  const creada = (await sql`
    INSERT INTO invitaciones_institucion (institucion_id, token_hash, creada_por, vence_el)
    VALUES (${mia.id}, ${hashDelToken(token)}, ${userId}, ${venceEl.toISOString()})
    RETURNING id
  `) as { id: number }[] | undefined
  return { id: creada?.[0]?.id, token, venceEl }
}

export type ResultadoDeUnirse =
  | { ok: true; institucion: string; coordinacion?: true }
  | { ok: false; motivo: 'apagado' | 'invalido' | 'ya_integra' | 'cuenta_de_alumno' | 'ya_tiene_coordinacion' }

/** El índice de la 093: una sola coordinación por instituto. */
const INDICE_DE_UNA_COORDINACION = 'idx_miembros_institucion_una_coordinacion'

/**
 * Lo que se muestra antes de aceptar: a qué institución te invitan y, con la 093, si es para coordinar. Sin sumarte. El rol sale de
 * la misma consulta: leído aparte, una falla mostraba como de docente un link que después sumaba como coordinación.
 */
export async function institucionDeLaInvitacion(token: string): Promise<{ nombre: string; coordinacion?: true } | null> {
  if (!tokenConForma(token) || !(await institucionesDisponibles())) return null
  let filas: { nombre: string; rol?: RolEnInstitucion }[]
  try {
    filas = (await sql`
      SELECT i.nombre, v.rol
      FROM invitaciones_institucion v
      JOIN instituciones i ON i.id = v.institucion_id
      WHERE v.token_hash = ${hashDelToken(token)} AND v.usada_el IS NULL AND v.vence_el > NOW()
      LIMIT 1
    `) as { nombre: string; rol: RolEnInstitucion }[]
  } catch (error) {
    // Solo si falta la columna (sin la 093): con otro error, lanza y la pantalla no ofrece nada.
    if (!esFaltaDeMigracion(error)) throw error
    filas = (await sql`
      SELECT i.nombre
      FROM invitaciones_institucion v
      JOIN instituciones i ON i.id = v.institucion_id
      WHERE v.token_hash = ${hashDelToken(token)} AND v.usada_el IS NULL AND v.vence_el > NOW()
      LIMIT 1
    `) as { nombre: string }[]
  }
  return filas[0] ? { nombre: filas[0].nombre, ...(filas[0].rol === 'coordinacion' ? { coordinacion: true as const } : {}) } : null
}

/**
 * CW2 · ¿Esta cuenta puede sumarse como docente? Sí si su rol en la base es DOCENTE o todavía no eligió
 * (NULL: una docente nueva que llegó por el link, antes de la bienvenida). Una cuenta de alumno, no, ni una de invitado (`is_guest`, que también tiene role NULL).
 * Lee la base, no el JWT. La sentencia de `unirseConInvitacion` repite la condición: esto solo sirve
 * para decidir qué mostrar (página y ruta).
 */
export async function puedeSumarseComoDocente(userId: string): Promise<boolean> {
  const filas = (await sql`SELECT role, is_guest FROM users WHERE id = ${userId} LIMIT 1`) as { role: string | null; is_guest: boolean }[]
  const f = filas[0]
  return !!f && f.is_guest === false && (f.role === 'DOCENTE' || f.role === null)
}

/** CX2 · El rol de una cuenta (no invitado), leído de la base. `null` si no tiene rol o si no existe. Solo para decidir qué mostrar. */
export async function rolDeLaCuenta(userId: string): Promise<string | null> {
  const filas = (await sql`SELECT role FROM users WHERE id = ${userId} AND is_guest = false LIMIT 1`) as { role: string | null }[]
  return filas[0]?.role ?? null
}

/**
 * Aceptar una invitación: en una sola sentencia se gasta el token (si sigue vigente y sin
 * usar) y se suma al docente. Si ya integra una institución, el token no se gasta. CW2: una cuenta
 * de alumno tampoco lo gasta, y a una sin rol se le completa `DOCENTE` en la MISMA sentencia
 * (sin pasar por /api/user/profile: no hay mail de bienvenida ni evento de Meta).
 * L10-2 · Si no se sumó porque la cuenta es de alumno y la invitación sigue vigente, el motivo es
 * `cuenta_de_alumno` (el rol no se cambia solo: la persona cambia de vista y vuelve al link).
 */
export async function unirseConInvitacion(userId: string, token: string): Promise<ResultadoDeUnirse> {
  try {
    return await intentarUnirse(userId, token)
  } catch (error) {
    // L57 · Dos aceptaciones de coordinación que se vencen el link la una a la otra se traban: Postgres corta una. De nuevo,
    // ya con la otra confirmada, contesta el motivo.
    if ((error as { code?: string } | null)?.code !== '40P01') throw error
    return intentarUnirse(userId, token)
  }
}

async function intentarUnirse(userId: string, token: string): Promise<ResultadoDeUnirse> {
  if (!(await institucionesDisponibles())) return { ok: false, motivo: 'apagado' }
  if (!tokenConForma(token)) return { ok: false, motivo: 'invalido' }
  let filas: { nombre: string; rol?: RolEnInstitucion }[]
  try {
    try {
      // L57 (C681) · Con la 093: entra con el rol de la invitación. La de coordinación, con una ya asignada, ni se gasta.
      filas = (await sql`
    WITH gastada AS (
      UPDATE invitaciones_institucion AS v
      SET usada_el = NOW(), usada_por = ${userId}
      WHERE v.token_hash = ${hashDelToken(token)}
        AND v.usada_el IS NULL
        AND v.vence_el > NOW()
        AND NOT EXISTS (SELECT 1 FROM miembros_institucion WHERE user_id = ${userId})
        AND EXISTS (SELECT 1 FROM users WHERE id = ${userId} AND is_guest = false AND (role = 'DOCENTE' OR role IS NULL))
        AND (v.rol <> 'coordinacion' OR NOT EXISTS (SELECT 1 FROM miembros_institucion c WHERE c.institucion_id = v.institucion_id AND c.rol = 'coordinacion'))
      RETURNING institucion_id, rol
    ),
    sumado AS (
      INSERT INTO miembros_institucion (institucion_id, user_id, rol)
      SELECT institucion_id, ${userId}, rol FROM gastada
      RETURNING institucion_id, rol
    ),
    vencidas AS (
      UPDATE invitaciones_institucion SET vence_el = NOW()
      WHERE rol = 'coordinacion' AND usada_el IS NULL AND vence_el > NOW() AND token_hash <> ${hashDelToken(token)}
        AND institucion_id IN (SELECT institucion_id FROM sumado WHERE rol = 'coordinacion')
    ),
    rol_completado AS (
      UPDATE users SET role = 'DOCENTE', is_onboarded = TRUE
      WHERE id = ${userId} AND role IS NULL AND EXISTS (SELECT 1 FROM sumado)
      RETURNING id
    )
    SELECT i.nombre, s.rol FROM sumado s JOIN instituciones i ON i.id = s.institucion_id
  `) as { nombre: string; rol: RolEnInstitucion }[]
    } catch (error) {
      // Solo si falta la columna: con cualquier otro error, la sentencia vieja sumaría como docente un link de coordinación.
      if (!esFaltaDeMigracion(error)) throw error
      filas = (await sql`
    WITH gastada AS (
      UPDATE invitaciones_institucion
      SET usada_el = NOW(), usada_por = ${userId}
      WHERE token_hash = ${hashDelToken(token)}
        AND usada_el IS NULL
        AND vence_el > NOW()
        AND NOT EXISTS (SELECT 1 FROM miembros_institucion WHERE user_id = ${userId})
        AND EXISTS (SELECT 1 FROM users WHERE id = ${userId} AND is_guest = false AND (role = 'DOCENTE' OR role IS NULL))
      RETURNING institucion_id
    ),
    sumado AS (
      INSERT INTO miembros_institucion (institucion_id, user_id, rol)
      SELECT institucion_id, ${userId}, 'docente' FROM gastada
      RETURNING institucion_id
    ),
    rol_completado AS (
      UPDATE users SET role = 'DOCENTE', is_onboarded = TRUE
      WHERE id = ${userId} AND role IS NULL AND EXISTS (SELECT 1 FROM sumado)
      RETURNING id
    )
    SELECT i.nombre FROM sumado s JOIN instituciones i ON i.id = s.institucion_id
  `) as { nombre: string }[]
    }
  } catch (error) {
    // Dos aceptaciones a la vez (u otro token del mismo docente): el índice único frena la segunda y,
    // como es una sola sentencia, su token no se gasta.
    if (esDuplicado(error)) {
      const indice = (error as { constraint?: string }).constraint
      return { ok: false, motivo: indice === INDICE_DE_UNA_COORDINACION ? 'ya_tiene_coordinacion' : 'ya_integra' }
    }
    throw error
  }
  if (filas[0]) return { ok: true, institucion: filas[0].nombre, ...(filas[0].rol === 'coordinacion' ? { coordinacion: true as const } : {}) }
  if (await miInstitucion(userId)) return { ok: false, motivo: 'ya_integra' }
  const esAlumno = (await rolDeLaCuenta(userId)) === 'ALUMNO' && (await institucionDeLaInvitacion(token)) !== null
  if (esAlumno) return { ok: false, motivo: 'cuenta_de_alumno' }
  return { ok: false, motivo: (await linkDeCoordinacionSinLugar(token)) ? 'ya_tiene_coordinacion' : 'invalido' }
}

/** ¿El link sigue sin usar y no sirvió porque el instituto ya tiene coordinación? Sin la 093, no. */
async function linkDeCoordinacionSinLugar(token: string): Promise<boolean> {
  try {
    const filas = (await sql`
      SELECT 1 AS hay /* link-de-coordinacion-sin-lugar */ FROM invitaciones_institucion v
      WHERE v.token_hash = ${hashDelToken(token)} AND v.usada_el IS NULL AND v.rol = 'coordinacion'
        AND EXISTS (SELECT 1 FROM miembros_institucion c WHERE c.institucion_id = v.institucion_id AND c.rol = 'coordinacion')
      LIMIT 1
    `) as unknown[]
    return filas.length > 0
  } catch (error) {
    if (esFaltaDeMigracion(error)) return false
    throw error
  }
}

/**
 * Los agregados de la coordinación. Solo para quien es coordinación de esa institución:
 * si no, null (la página responde 404). Las consultas devuelven conteos, nunca personas.
 */
export async function vistaDeCoordinacion(
  userId: string,
  conTemasPorCurso: boolean = TEMAS_POR_CURSO_EN_LA_COORDINACION,
): Promise<VistaDeCoordinacion | null> {
  const mia = await miInstitucion(userId)
  if (!mia || mia.rol !== 'coordinacion') return null

  // Nota 22 de B (EQD8.2): la docente sumada a su propio curso desde «Ver como alumno» no cuenta como alumna, ni en los temas.
  const cursos = (await sql`
    SELECT c.id,
           c.name AS curso,
           tp.subject_name AS materia,
           COALESCE(NULLIF(TRIM(u.name), ''), 'Docente') AS docente,
           (SELECT COUNT(*) FROM classroom_members m WHERE m.classroom_id = c.id AND m.status = 'active' AND m.user_id <> c.teacher_id) AS alumnos,
           (SELECT COUNT(*) FROM classroom_assignments a WHERE a.classroom_id = c.id) AS tareas,
           (SELECT COUNT(*) FROM quiz_attempts q WHERE q.classroom_id = c.id AND q.assignment_id IS NOT NULL AND q.user_id <> c.teacher_id) AS entregas,
           (SELECT COUNT(DISTINCT q.user_id) FROM quiz_attempts q WHERE q.classroom_id = c.id AND q.assignment_id IS NOT NULL AND q.user_id <> c.teacher_id) AS alumnos_con_entrega
    FROM classrooms c
    JOIN miembros_institucion mi ON mi.user_id = c.teacher_id AND mi.institucion_id = ${mia.id}
    JOIN teacher_programs tp ON tp.id = c.teacher_program_id
    JOIN users u ON u.id = c.teacher_id
    WHERE c.status = 'open'
    ORDER BY c.name
  `) as { id: number; curso: string; materia: string; docente: string; alumnos: string | number; tareas: string | number; entregas: string | number; alumnos_con_entrega: string | number }[]

  const crudosCursos: CursoCrudo[] = cursos.map((f) => ({
    id: Number(f.id),
    curso: f.curso,
    materia: f.materia,
    docente: f.docente,
    alumnos: Number(f.alumnos),
    tareas: Number(f.tareas),
    entregas: Number(f.entregas),
    alumnosConEntrega: Number(f.alumnos_con_entrega),
  }))

  // BG2 · Temas por curso: solo de los cursos con alumnos suficientes (los demás ni se consultan).
  const idsConAlumnos = idsDeCursosVisibles(crudosCursos)
  // CG3 · Con `TEMAS_POR_CURSO_EN_LA_COORDINACION` apagada esta consulta no se ejecuta.
  const temasDeCursos = !conTemasPorCurso || idsConAlumnos.length === 0 ? [] : (await sql`
    SELECT c.id AS curso_id,
           ra.topic_name AS tema,
           COUNT(DISTINCT q.user_id) AS alumnos,
           COUNT(*) AS respuestas,
           COUNT(*) FILTER (WHERE ra.is_correct) AS correctas
    FROM quiz_attempts q
    JOIN quiz_answers ra ON ra.quiz_attempt_id = q.id
    JOIN classrooms c ON c.id = q.classroom_id
    JOIN miembros_institucion mi ON mi.user_id = c.teacher_id AND mi.institucion_id = ${mia.id}
    WHERE c.status = 'open' AND c.id = ANY(${idsConAlumnos}) AND q.user_id <> c.teacher_id
    GROUP BY c.id, ra.topic_name
  `) as { curso_id: string | number; tema: string; alumnos: string | number; respuestas: string | number; correctas: string | number }[]
  const crudosTemasPorCurso: TemaPorCursoCrudo[] = temasDeCursos.map((f) => ({
    cursoId: Number(f.curso_id),
    tema: f.tema,
    alumnos: Number(f.alumnos),
    respuestas: Number(f.respuestas),
    correctas: Number(f.correctas),
  }))

  // Solo los cursos con alumnos suficientes aportan a los temas de la institución: ver
  // `idsDeCursosVisibles` (la defensa contra la resta). Los que la supresión complementaria oculta
  // en la grilla tienen 5 alumnos o más, así que su aporte no delata a ningún curso chico.
  const idsVisibles = idsConAlumnos
  const temas = idsVisibles.length === 0 ? [] : (await sql`
    SELECT ra.topic_name AS tema,
           COUNT(DISTINCT q.user_id) AS alumnos,
           COUNT(*) AS respuestas,
           COUNT(*) FILTER (WHERE ra.is_correct) AS correctas
    FROM quiz_attempts q
    JOIN quiz_answers ra ON ra.quiz_attempt_id = q.id
    JOIN classrooms c ON c.id = q.classroom_id
    JOIN miembros_institucion mi ON mi.user_id = c.teacher_id AND mi.institucion_id = ${mia.id}
    WHERE c.status = 'open' AND c.id = ANY(${idsVisibles}) AND q.user_id <> c.teacher_id
    GROUP BY ra.topic_name
  `) as { tema: string; alumnos: string | number; respuestas: string | number; correctas: string | number }[]

  const crudosTemas: TemaCrudo[] = temas.map((f) => ({
    tema: f.tema,
    alumnos: Number(f.alumnos),
    respuestas: Number(f.respuestas),
    correctas: Number(f.correctas),
  }))
  return armarVistaDeCoordinacion({ id: mia.id, nombre: mia.nombre }, crudosCursos, crudosTemas, crudosTemasPorCurso, conTemasPorCurso)
}

/**
 * BG2 · Gestión de la institución: invitaciones pendientes, docentes y quitar. Todo es solo de la
 * coordinación de ESA institución: se comprueba acá, con la institución de quien llama (nunca una
 * que venga del pedido). Revocar una invitación borra su fila y quitar a un
 * docente borra su membresía (el trade-off: no queda registro de quién se quitó ni cuándo).
 */
export interface InvitacionPendiente {
  id: number
  creadaEl: Date
  venceEl: Date
  estado: Extract<EstadoDeInvitacion, 'vigente' | 'vencida'>
}

/** Las invitaciones sin usar (vigentes y vencidas), de la más nueva a la más vieja. Nunca el token ni su hash. */
export async function invitacionesPendientes(userId: string, ahora: Date = new Date()): Promise<InvitacionPendiente[] | null> {
  const mia = await miInstitucion(userId)
  if (!mia || !puedeQuitar(mia.rol)) return null
  const filas = (await sql`
    SELECT id, creada_el, vence_el
    FROM invitaciones_institucion
    WHERE institucion_id = ${mia.id} AND usada_el IS NULL
    ORDER BY creada_el DESC
    LIMIT 50
  `) as { id: number; creada_el: string | Date; vence_el: string | Date }[]
  return filas.map((f) => {
    const venceEl = new Date(f.vence_el)
    return {
      id: Number(f.id),
      creadaEl: new Date(f.creada_el),
      venceEl,
      estado: estadoDeInvitacion({ usadaEl: null, venceEl }, ahora) === 'vencida' ? 'vencida' : 'vigente',
    }
  })
}

/** Revoca (borra) una invitación sin usar de la institución de quien llama. false si no existe o es de otra. */
export async function revocarInvitacion(userId: string, invitacionId: number): Promise<boolean | null> {
  const mia = await miInstitucion(userId)
  if (!mia || !puedeQuitar(mia.rol)) return null
  if (!Number.isInteger(invitacionId) || invitacionId <= 0) return false
  const filas = (await sql`
    DELETE FROM invitaciones_institucion
    WHERE id = ${invitacionId} AND institucion_id = ${mia.id} AND usada_el IS NULL
    RETURNING id
  `) as { id: number }[]
  return filas.length > 0
}

export interface DocenteDeLaInstitucion {
  userId: string
  nombre: string
  rol: RolEnInstitucion
  seSumoEl: Date
}

/** Quiénes integran la institución (docentes, no alumnos). Solo para la coordinación. */
export async function docentesDeLaInstitucion(userId: string): Promise<DocenteDeLaInstitucion[] | null> {
  const mia = await miInstitucion(userId)
  if (!mia || !puedeQuitar(mia.rol)) return null
  const filas = (await sql`
    SELECT m.user_id, COALESCE(NULLIF(TRIM(u.name), ''), 'Docente') AS nombre, m.rol, m.se_sumo_el
    FROM miembros_institucion m
    JOIN users u ON u.id = m.user_id
    WHERE m.institucion_id = ${mia.id}
    ORDER BY m.rol, m.se_sumo_el
  `) as { user_id: string; nombre: string; rol: RolEnInstitucion; se_sumo_el: string | Date }[]
  return filas.map((f) => ({ userId: f.user_id, nombre: f.nombre, rol: f.rol, seSumoEl: new Date(f.se_sumo_el) }))
}

export type ResultadoDeQuitar = 'quitada' | 'no_existe' | 'no_permitido' | null

/**
 * Quita a una docente de la institución. Sus grupos (aulas) y sus alumnos siguen siendo suyos (la institución es solo una
 * vista). Con la 076, además, sus CURSOS del instituto se cierran y sueltan a sus alumnos en la MISMA transacción que borra
 * la membresía (BZ2). No se puede quitar a la coordinación (ni a una misma).
 *
 * `quien` es la cuenta que llama (su coordinación; null si no lo es) o, desde el admin, el instituto: ver
 * `quitarDocenteComoAdmin`. Las dos entradas terminan acá para que los cursos se toquen en un solo lugar.
 */
export async function quitarDocente(quien: string | { institucionId: number }, docenteId: string): Promise<ResultadoDeQuitar> {
  let institucionId: number
  if (typeof quien === 'string') {
    const mia = await miInstitucion(quien)
    if (!mia || !puedeQuitar(mia.rol)) return null
    if (typeof docenteId !== 'string' || !docenteId) return 'no_existe'
    const filas = (await sql`
      SELECT user_id, rol FROM miembros_institucion
      WHERE institucion_id = ${mia.id} AND user_id = ${docenteId}
      LIMIT 1
    `) as { user_id: string; rol: RolEnInstitucion }[]
    const objetivo = filas[0] ? { userId: filas[0].user_id, rol: filas[0].rol } : null
    if (!objetivo) return 'no_existe'
    if (!sePuedeQuitarA({ userId: quien, rol: mia.rol }, objetivo)) return 'no_permitido'
    institucionId = mia.id
  } else {
    if (!institucionesActivas() || !(await tieneLa066())) return 'no_existe'
    const [fila] = (await sql`
      SELECT user_id, rol FROM miembros_institucion
      WHERE institucion_id = ${quien.institucionId} AND user_id = ${docenteId}
      LIMIT 1
    `) as { user_id: string; rol: RolEnInstitucion }[]
    if (!fila) return 'no_existe'
    if (fila.rol !== 'docente') return 'no_permitido'
    institucionId = quien.institucionId
  }

  // BZ2 · Con la 076, irse del instituto cierra los cursos de la docente: UNA transacción (el driver HTTP de Neon no tiene
  // transacciones interactivas, así que va como lista), para que no quede un curso abierto sin docente del instituto ni
  // materias con un consentimiento hacia alguien que ya no está. Sin la 076, solo la membresía, como antes.
  let borradas: { user_id: string }[]
  if (await tieneLa076()) {
    const resultados = (await sql.transaction([
      sql`
        UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE,
          retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END
        WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${docenteId} AND institucion_id = ${institucionId})
      `,
      sql`
        UPDATE cursos_institucion SET cerrado_el = NOW(), revocado_el = NOW()
        WHERE docente_id = ${docenteId} AND institucion_id = ${institucionId} AND cerrado_el IS NULL
      `,
      sql`
        DELETE FROM miembros_institucion
        WHERE institucion_id = ${institucionId} AND user_id = ${docenteId} AND rol = 'docente'
        RETURNING user_id
      `,
    ])) as { user_id: string }[][]
    borradas = resultados[2] ?? []
  } else {
    borradas = (await sql`
      DELETE FROM miembros_institucion
      WHERE institucion_id = ${institucionId} AND user_id = ${docenteId} AND rol = 'docente'
      RETURNING user_id
    `) as { user_id: string }[]
  }
  return borradas.length > 0 ? 'quitada' : 'no_existe'
}

/**
 * L59 (O1) · Lo mismo, hecho por el admin desde la ficha del instituto (la ruta ya chequeó que lo sea). `no_existe` si esa
 * cuenta no es de ESE instituto; a la coordinación tampoco la quita.
 */
export async function quitarDocenteComoAdmin(institucionId: number, docenteId: string): Promise<Exclude<ResultadoDeQuitar, null>> {
  // Con el instituto en vez de una cuenta, nunca da null.
  return (await quitarDocente({ institucionId }, docenteId)) ?? 'no_existe'
}
