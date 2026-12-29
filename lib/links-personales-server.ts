import { sql } from '@/lib/db'
import { tieneLa079 } from '@/lib/valvulas-institucion'
import { hashDelToken, nuevoTokenDeInvitacion, tokenConForma } from '@/lib/instituciones'
import { destinatarioDisponible } from '@/lib/destinatario-server'
import { tieneLa080 } from '@/lib/programas-compartidos-banco-server'
import { tieneLa082 } from '@/lib/resultados-de-examen-server'
import { tieneLa052 } from '@/lib/destinatarios-server'
import {
  clavePar,
  MAXIMO_DE_LINKS_VIGENTES,
  nombreParaComparar,
  paresDeNombreRepetido,
  venceElDelLinkPersonal,
  type MiembroParaComparar,
} from '@/lib/links-personales'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * BS0b · El link personal de un alumno invitado y «el mismo nombre en el grupo» (migración 075).
 *
 * LA VÁLVULA: sin la 075 (`tieneLa075()` en falso) no se crea ni se canjea ningún link, no hay pares «entró de nuevo» y entrar con
 * un nombre repetido funciona como hoy. Nada de esto toca otra cosa que `links_personales`, `duplicados_descartados` y, al unir,
 * las filas de la persona nueva.
 *
 * QUIÉN PUEDE: crear, revocar, unir y descartar son de la docente DUEÑA del grupo (`classrooms.teacher_id`); cualquier otra
 * persona recibe lo mismo que si no existiera (null / 'no_encontrado': las rutas responden 404 uniforme).
 */

let confirmada = false
let sinTablaDesde = 0
let fallo = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS = 10 * 1000

/** Si la 075 corrió (las dos tablas). Recuerda el sí para siempre y el no unos 5 minutos. */
export async function tieneLa075(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinTablaDesde && ahora - sinTablaDesde < RECORDAR_EL_NO_MS) return false
  if (fallo && ahora - fallo < RECORDAR_EL_FALLO_MS) return false
  try {
    const filas = (await sql`
      SELECT to_regclass('links_personales') AS links, to_regclass('duplicados_descartados') AS descartados
    `) as { links: string | null; descartados: string | null }[]
    confirmada = Boolean(filas[0]?.links && filas[0]?.descartados)
    sinTablaDesde = confirmada ? 0 : ahora
    fallo = 0
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa075', error)
    fallo = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa075(): void {
  confirmada = false
  sinTablaDesde = 0
  fallo = 0
}

type Fila = Record<string, unknown>

// ─── BS0b1 · el link personal ────────────────────────────────────────────────

export type ResultadoDeCrearLink = { ok: true; token: string; venceEl: Date } | { ok: false; motivo: 'apagado' | 'no_encontrado' }

/**
 * Un link nuevo para un alumno invitado de un grupo de la docente. Devuelve el token UNA vez (en la base queda su hash).
 * Solo sirve para un miembro invitado, activo y sin cuenta: una cuenta con Google entra con su login.
 * Los links anteriores siguen valiendo (ya se mandaron por WhatsApp) hasta el tope de `MAXIMO_DE_LINKS_VIGENTES`: pasado eso se
 * revoca el más viejo.
 */
export async function crearLinkPersonal(
  docenteId: string,
  classroomId: number,
  userId: string,
  ahora: Date = new Date(),
): Promise<ResultadoDeCrearLink> {
  if (!(await tieneLa075())) return { ok: false, motivo: 'apagado' }
  const miembro = await miembroInvitadoDeMiGrupo(docenteId, classroomId, userId)
  if (!miembro) return { ok: false, motivo: 'no_encontrado' }
  // Deja lugar para el nuevo (se queda con los tope - 1 más recientes) y lo crea, todo junto: dos «Copiar» a la vez no pasan del tope.
  const token = nuevoTokenDeInvitacion()
  const venceEl = venceElDelLinkPersonal(ahora)
  await sql.transaction([
    sql`
    UPDATE links_personales SET revocado_el = NOW()
    WHERE id IN (
      SELECT id FROM links_personales
      WHERE member_id = ${miembro} AND revocado_el IS NULL AND vence_el > NOW()
      ORDER BY creado_el DESC, id DESC
      OFFSET ${MAXIMO_DE_LINKS_VIGENTES - 1}
    )
  `,
    sql`
    INSERT INTO links_personales (member_id, token_hash, vence_el)
    VALUES (${miembro}, ${hashDelToken(token)}, ${venceEl.toISOString()})
  `,
  ])
  return { ok: true, token, venceEl }
}

/**
 * Revoca todos los links vigentes de un alumno, en todos sus grupos con esta docente: cualquiera abre la misma entrada (EQC8.4). `null` si no es un alumno de un grupo propio (o sin la 075).
 */
export async function revocarLinksPersonales(docenteId: string, classroomId: number, userId: string): Promise<number | null> {
  if (!(await tieneLa075())) return null
  const miembro = await miembroInvitadoDeMiGrupo(docenteId, classroomId, userId)
  if (!miembro) return null
  const filas = (await sql`
    UPDATE links_personales SET revocado_el = NOW()
    WHERE member_id IN (
        SELECT m.id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
        WHERE m.user_id = ${userId} AND c.teacher_id = ${docenteId}
      )
      AND revocado_el IS NULL AND vence_el > NOW()
    RETURNING id
  `) as Fila[]
  return filas.length
}

/** El id del miembro si es un invitado (sin cuenta) activo de un grupo de esta docente; si no, null. */
async function miembroInvitadoDeMiGrupo(docenteId: string, classroomId: number, userId: string): Promise<number | null> {
  const filas = (await sql`
    SELECT m.id
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN users u ON u.id = m.user_id
    WHERE m.classroom_id = ${classroomId} AND m.user_id = ${userId} AND m.status = 'active'
      AND c.teacher_id = ${docenteId}
      AND u.is_guest = TRUE AND u.claimed_by_user_id IS NULL
    LIMIT 1
  `) as Fila[]
  return filas[0] ? Number(filas[0].id) : null
}

/**
 * Canjea un token: el invitado al que reconoce, o null. Null por CUALQUIER motivo (token mal formado, desconocido, vencido,
 * revocado, miembro quitado, grupo cerrado, el alumno ya tiene cuenta, otra base sin la 075): la ruta responde un 404 igual para todos.
 */
export async function canjearLinkPersonal(token: unknown): Promise<{ guestId: string; classroomId: number } | null> {
  if (!tokenConForma(token) || !(await tieneLa075())) return null
  const filas = (await sql`
    SELECT m.user_id, m.classroom_id
    FROM links_personales l
    JOIN classroom_members m ON m.id = l.member_id
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN users u ON u.id = m.user_id
    WHERE l.token_hash = ${hashDelToken(token)}
      AND l.revocado_el IS NULL AND l.vence_el > NOW()
      AND m.status = 'active' AND c.status <> 'closed'
      AND u.is_guest = TRUE AND u.claimed_by_user_id IS NULL
    LIMIT 1
  `) as Fila[]
  return filas[0] ? { guestId: String(filas[0].user_id), classroomId: Number(filas[0].classroom_id) } : null
}

// ─── BS0b2 · el mismo nombre en el grupo ─────────────────────────────────────

/** ¿Ya hay un invitado activo con ese nombre en el grupo? (para preguntarle a quien entra «¿Ya entraste antes?»). Sin la 075, nunca. */
export async function hayInvitadoConEseNombre(classroomId: number, nombre: string): Promise<boolean> {
  if (!(await tieneLa075())) return false
  const buscado = nombreParaComparar(nombre)
  if (!buscado) return false
  const filas = (await sql`
    SELECT m.display_name
    FROM classroom_members m
    JOIN users u ON u.id = m.user_id
    WHERE m.classroom_id = ${classroomId} AND m.status = 'active' AND u.is_guest = TRUE AND u.claimed_by_user_id IS NULL
    ORDER BY m.id ASC
  `) as Fila[]
  return filas.some((f) => nombreParaComparar(String(f.display_name ?? '')) === buscado)
}

export interface DuplicadoDelGrupo {
  classroomId: number
  grupo: string
  viejo: { memberId: number; nombre: string }
  nuevo: { memberId: number; nombre: string }
}

/**
 * Los pares «entró de nuevo» de los grupos ABIERTOS de la docente (o de uno, con `classroomId`). Solo cuenta invitados activos sin
 * cuenta; los pares ya descartados no salen. Sin la 075, vacío.
 */
export async function duplicadosDeLaDocente(docenteId: string, classroomId?: number): Promise<DuplicadoDelGrupo[]> {
  if (!(await tieneLa075())) return []
  const miembros = (await sql`
    SELECT m.id, m.classroom_id, m.display_name, c.name AS grupo
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN users u ON u.id = m.user_id
    WHERE c.teacher_id = ${docenteId} AND c.status = 'open' AND m.status = 'active'
      AND u.is_guest = TRUE AND u.claimed_by_user_id IS NULL
      AND (${classroomId ?? null}::int IS NULL OR c.id = ${classroomId ?? null}::int)
    ORDER BY m.id ASC
    LIMIT 2000
  `) as Fila[]
  if (miembros.length < 2) return []
  const descartados = (await sql`
    SELECT miembro_viejo, miembro_nuevo FROM duplicados_descartados d
    JOIN classrooms c ON c.id = d.classroom_id
    WHERE c.teacher_id = ${docenteId}
  `) as Fila[]
  const claves = new Set(descartados.map((d) => clavePar(Number(d.miembro_viejo), Number(d.miembro_nuevo))))

  const porGrupo = new Map<number, { nombre: string; miembros: MiembroParaComparar[] }>()
  for (const f of miembros) {
    const id = Number(f.classroom_id)
    const g = porGrupo.get(id) ?? { nombre: String(f.grupo), miembros: [] }
    g.miembros.push({ memberId: Number(f.id), nombre: String(f.display_name) })
    porGrupo.set(id, g)
  }
  const salida: DuplicadoDelGrupo[] = []
  for (const [id, g] of porGrupo) {
    for (const par of paresDeNombreRepetido(g.miembros, claves)) {
      salida.push({ classroomId: id, grupo: g.nombre, viejo: par.viejo, nuevo: par.nuevo })
    }
  }
  return salida
}

export type ResultadoDeResolver = 'ok' | 'no_encontrado' | 'apagado'

interface ParDeMiembros {
  viejo: { memberId: number; userId: string }
  nuevo: { memberId: number; userId: string }
}

/** Los dos miembros, si ambos son invitados activos sin cuenta del MISMO grupo y ese grupo es de esta docente. */
async function leerPar(docenteId: string, classroomId: number, viejoMemberId: number, nuevoMemberId: number): Promise<ParDeMiembros | null> {
  if (viejoMemberId === nuevoMemberId) return null
  const filas = (await sql`
    SELECT m.id, m.user_id
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN users u ON u.id = m.user_id
    WHERE c.id = ${classroomId} AND c.teacher_id = ${docenteId}
      AND m.id IN (${viejoMemberId}, ${nuevoMemberId}) AND m.status = 'active'
      AND u.is_guest = TRUE AND u.claimed_by_user_id IS NULL
  `) as Fila[]
  const viejo = filas.find((f) => Number(f.id) === viejoMemberId)
  const nuevo = filas.find((f) => Number(f.id) === nuevoMemberId)
  if (!viejo || !nuevo) return null
  return { viejo: { memberId: viejoMemberId, userId: String(viejo.user_id) }, nuevo: { memberId: nuevoMemberId, userId: String(nuevo.user_id) } }
}

/** «Son dos personas»: el par no vuelve a salir. Idempotente. */
export async function descartarDuplicado(docenteId: string, classroomId: number, viejoMemberId: number, nuevoMemberId: number): Promise<ResultadoDeResolver> {
  if (!(await tieneLa075())) return 'apagado'
  const par = await leerPar(docenteId, classroomId, viejoMemberId, nuevoMemberId)
  if (!par) return 'no_encontrado'
  await sql`
    INSERT INTO duplicados_descartados (classroom_id, miembro_viejo, miembro_nuevo)
    VALUES (${classroomId}, ${viejoMemberId}, ${nuevoMemberId})
    ON CONFLICT (miembro_viejo, miembro_nuevo) DO NOTHING
  `
  return 'ok'
}

/**
 * Las consultas que pasan TODO lo de la persona nueva (`nuevo`) a la vieja (`viejo`). Van SIN await, para meterlas en una sola
 * transacción: o pasa todo, o no pasa nada. Solo MUEVEN (`UPDATE ... SET user_id`): lo único que se borra son filas que ya
 * están repetidas en la persona vieja (la misma tarea en la lista, la misma membresía) y la membresía de la persona nueva.
 * Una clave que ya existe en la vieja (la misma clave de aviso, la ficha de la misma docente) gana la vieja: la nueva queda
 * donde estaba (la persona nueva no se borra, queda unida: `claimed_by_user_id`).
 *
 * LA CARRERA: `sql.transaction` del driver manda todas las sentencias juntas y no se puede abortar a mitad según un resultado.
 * Por eso la PRIMERA es una guarda que reclama a la persona nueva (`claimed_by_user_id = viejo`, solo si ambas son invitadas
 * sin reclamar), y CADA sentencia de datos lleva `AND EXISTS (... claimed_by_user_id = viejo)`: si la guarda no pudo (otra unión,
 * un claim a Google o un borrado se adelantaron), ninguna mueve nada. Dos uniones a la vez sobre la misma persona nueva: la
 * segunda guarda no actualiza y la persona nueva queda reclamada por otra, así que sus `EXISTS` dan falso.
 *
 * TAMBIÉN MUEVE las membresías de la persona nueva en grupos de OTRA docente: es la misma persona, no un grupo. Esa docente
 * ve, en su grupo, a la persona vieja con el progreso de las dos entradas.
 *
 * Las materias personales (portal, `teacher_programs.personal`) y sus resultados siguen el mismo orden que el claim a Google
 * (`traspasarMateriasPersonales`, lib/destinatario-server.ts): primero se ARCHIVAN las de la nueva cuyo programa compartido la
 * vieja ya tiene activo (índice único de la 073) y después se mueven.
 *
 * BZ1 (076, `conCursos`) · Sobre la materia de la persona nueva: si estaba en un curso, antes de moverla suelta el curso y apaga el
 * consentimiento (`curso_id = NULL, compartir_con_profe = FALSE`); archivar una repetida también lo suelta. El consentimiento de
 * BR3 de una materia sin curso (hacia el admin) no se toca.
 */
export function consultasDeUnion(
  viejo: string,
  nuevo: string,
  opciones: { opcionales: ReadonlySet<string>; conLa052: boolean; conLa028: boolean; conMateriasPersonales?: boolean; conCursos?: boolean; conBanco?: boolean; conResultadosDeExamen?: boolean; conMovidoDe?: boolean },
) {
  const q = [
    // 1. La guarda.
    sql`
      UPDATE users SET claimed_by_user_id = ${viejo}, updated_at = NOW()
      WHERE id = ${nuevo} AND is_guest = TRUE AND claimed_by_user_id IS NULL
        AND EXISTS (SELECT 1 FROM users v WHERE v.id = ${viejo} AND v.is_guest = TRUE AND v.claimed_by_user_id IS NULL)
    `,
    sql`UPDATE quiz_attempts SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`,
    sql`UPDATE student_misconceptions SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`,
    sql`UPDATE ai_usage_log SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`,
    sql`UPDATE diagnostico_resultados_impresos SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`,
    sql`
      UPDATE fichas_alumno SET user_id = ${viejo}
      WHERE user_id = ${nuevo}
        AND NOT EXISTS (SELECT 1 FROM fichas_alumno e WHERE e.teacher_id = fichas_alumno.teacher_id AND e.user_id = ${viejo})
        AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
    `,
  ]
  const o = opciones.opcionales
  if (o.has('rachas_alumno')) {
    q.push(sql`
      INSERT INTO rachas_alumno (user_id, racha, mejor, migrada_de_local, actualizada_el)
      SELECT ${viejo}, racha, mejor, migrada_de_local, NOW() FROM rachas_alumno
      WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
      ON CONFLICT (user_id) DO NOTHING
    `)
  }
  if (o.has('avisos_lectura')) {
    q.push(sql`UPDATE avisos_lectura SET user_id = ${viejo} WHERE user_id = ${nuevo} AND NOT EXISTS (SELECT 1 FROM avisos_lectura e WHERE e.user_id = ${viejo}) AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  if (o.has('avisos_guardados')) {
    q.push(sql`UPDATE avisos_guardados g SET user_id = ${viejo} WHERE g.user_id = ${nuevo} AND NOT EXISTS (SELECT 1 FROM avisos_guardados e WHERE e.user_id = ${viejo} AND e.clave = g.clave) AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  if (o.has('practicas_extra')) q.push(sql`UPDATE practicas_extra SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  if (o.has('respuestas_reveladas')) {
    q.push(sql`UPDATE respuestas_reveladas g SET user_id = ${viejo} WHERE g.user_id = ${nuevo} AND NOT EXISTS (SELECT 1 FROM respuestas_reveladas e WHERE e.user_id = ${viejo} AND e.assignment_id = g.assignment_id AND e.question_id = g.question_id AND e.intento_clave = g.intento_clave) AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  if (o.has('progreso_en_vivo')) {
    q.push(sql`UPDATE progreso_en_vivo g SET user_id = ${viejo} WHERE g.user_id = ${nuevo} AND NOT EXISTS (SELECT 1 FROM progreso_en_vivo e WHERE e.user_id = ${viejo} AND e.assignment_id = g.assignment_id AND e.question_id = g.question_id AND e.intento_clave = g.intento_clave) AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  if (o.has('pistas_en_tareas')) {
    q.push(sql`UPDATE pistas_en_tareas g SET user_id = ${viejo} WHERE g.user_id = ${nuevo} AND NOT EXISTS (SELECT 1 FROM pistas_en_tareas e WHERE e.user_id = ${viejo} AND e.assignment_id = g.assignment_id AND e.question_id = g.question_id AND e.intento_clave = g.intento_clave) AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  if (opciones.conLa052) {
    q.push(sql`UPDATE classroom_assignment_alumnos g SET user_id = ${viejo} WHERE g.user_id = ${nuevo} AND NOT EXISTS (SELECT 1 FROM classroom_assignment_alumnos e WHERE e.assignment_id = g.assignment_id AND e.user_id = ${viejo}) AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
    // Lo que quedó es la misma tarea que la persona vieja ya tenía en su lista: no se pierde nada.
    q.push(sql`DELETE FROM classroom_assignment_alumnos WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  if (opciones.conLa028) {
    q.push(sql`UPDATE classroom_assignments SET solo_user_id = ${viejo}, updated_at = NOW() WHERE solo_user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
    q.push(sql`UPDATE diagnosticos SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  if (opciones.conMateriasPersonales) {
    if (opciones.conCursos) {
      q.push(sql`
        UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END, updated_at = NOW()
        WHERE user_id = ${nuevo} AND personal = TRUE AND curso_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
      `)
    }
    // C667: antes de archivar, los resultados de la materia repetida pasan a la activa de la que queda (con `movido_de`, 079), para que
    // los vea en su materia. Sin la 079 se quedan en la archivada, como antes.
    if (opciones.conMovidoDe && o.has('autodidacta_resultados')) {
      q.push(sql`
        UPDATE autodidacta_resultados r SET program_id = e.id, movido_de = g.id
        FROM teacher_programs g, teacher_programs e
        WHERE r.user_id = ${nuevo} AND r.program_id = g.id
          AND g.user_id = ${nuevo} AND g.personal = TRUE AND g.programa_compartido_id IS NOT NULL
          AND e.user_id = ${viejo} AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id
          AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
      `)
    }
    q.push(opciones.conCursos
      ? sql`
      UPDATE teacher_programs g SET status = 'archived', curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END, updated_at = NOW()
      WHERE g.user_id = ${nuevo} AND g.personal = TRUE AND g.status = 'active' AND g.programa_compartido_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM teacher_programs e WHERE e.user_id = ${viejo} AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id)
        AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
    `
      : sql`
      UPDATE teacher_programs g SET status = 'archived', updated_at = NOW()
      WHERE g.user_id = ${nuevo} AND g.personal = TRUE AND g.status = 'active' AND g.programa_compartido_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM teacher_programs e WHERE e.user_id = ${viejo} AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id)
        AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
    `)
    q.push(sql`UPDATE teacher_programs SET user_id = ${viejo}, updated_at = NOW() WHERE user_id = ${nuevo} AND personal = TRUE AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  if (o.has('autodidacta_resultados')) q.push(sql`UPDATE autodidacta_resultados SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  if (o.has('autodidacta_usos')) q.push(sql`UPDATE autodidacta_usos SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  if (o.has('trabajos_entregados')) q.push(sql`UPDATE trabajos_entregados SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  if (o.has('opiniones_materia')) q.push(sql`UPDATE opiniones_materia SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  // 047: el informe para la familia de un alumno (la docente lo creó para la persona nueva; puede ser un invitado).
  if (o.has('informes_compartidos')) q.push(sql`UPDATE informes_compartidos SET alumno_id = ${viejo} WHERE alumno_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  // 019: «Reportar un problema» lo escribe también el invitado (/api/feedback, lib/reportes-server.ts): el reporte queda con la persona vieja.
  if (o.has('feedback_reports')) q.push(sql`UPDATE feedback_reports SET user_id = ${viejo} WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  // Los repartos de práctica de la docente guardan los alumnos en un arreglo (`user_ids`, sin clave a users): si la persona nueva
  // quedara en el arreglo, al dejar de ser miembro perdería la práctica asignada (lib/reparto-practica-server.ts filtra por membresía).
  if (o.has('reparto_practicas')) q.push(sql`UPDATE reparto_practicas SET user_ids = ARRAY(SELECT DISTINCT unnest(array_replace(user_ids, ${nuevo}, ${viejo}))) WHERE ${nuevo} = ANY(user_ids) AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  // COM2e (080): lo que le salió del banco del programa pasa a la persona vieja (una sola fila si las dos ya tenían la misma pregunta).
  if (opciones.conBanco) {
    q.push(sql`
      INSERT INTO banco_programa_servidas (user_id, pregunta_id, servida_el)
      SELECT ${viejo}, pregunta_id, servida_el FROM banco_programa_servidas
      WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
      ON CONFLICT (user_id, pregunta_id) DO NOTHING
    `)
    q.push(sql`DELETE FROM banco_programa_servidas WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  // COM6a (082): las respuestas de «¿Cómo te fue?» pasan a la persona vieja (una sola fila si las dos ya tenían el mismo turno de la misma materia).
  if (opciones.conResultadosDeExamen) {
    q.push(sql`
      INSERT INTO resultados_de_examen (user_id, materia_id, turno, resultado, creado_el)
      SELECT ${viejo}, materia_id, turno, resultado, creado_el FROM resultados_de_examen
      WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
      ON CONFLICT (user_id, materia_id, turno) DO NOTHING
    `)
    q.push(sql`DELETE FROM resultados_de_examen WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  }
  // Las membresías: las que la persona vieja no tiene pasan a ella; las que ya tiene (el grupo de siempre) se sueltan, y con la
  // membresía se va su link personal (cascada): el link de la persona nueva ya no existe, el de la vieja sigue valiendo.
  q.push(sql`
    UPDATE classroom_members g SET user_id = ${viejo}, updated_at = NOW()
    WHERE g.user_id = ${nuevo}
      AND NOT EXISTS (SELECT 1 FROM classroom_members e WHERE e.classroom_id = g.classroom_id AND e.user_id = ${viejo})
      AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})
  `)
  q.push(sql`DELETE FROM classroom_members WHERE user_id = ${nuevo} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${nuevo} AND u.claimed_by_user_id = ${viejo})`)
  return q
}

const TABLAS_OPCIONALES = ['rachas_alumno', 'avisos_lectura', 'avisos_guardados', 'practicas_extra', 'respuestas_reveladas', 'progreso_en_vivo', 'pistas_en_tareas', 'autodidacta_resultados', 'autodidacta_usos', 'trabajos_entregados', 'opiniones_materia', 'informes_compartidos', 'feedback_reports', 'reparto_practicas']

/**
 * ¿Están las columnas de las materias personales (073: `personal`, `programa_compartido_id`)? Sin ellas esas materias no existen.
 * Y la de los cursos (076: `curso_id`): la válvula de soltar el curso al unir, que mira la columna misma.
 */
async function columnasDeLasMaterias(): Promise<{ materiasPersonales: boolean; cursos: boolean }> {
  const filas = (await sql`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'teacher_programs' AND column_name IN ('personal', 'programa_compartido_id', 'curso_id')
  `) as Fila[]
  const hay = new Set(filas.map((f) => String(f.column_name)))
  return { materiasPersonales: hay.has('personal') && hay.has('programa_compartido_id'), cursos: hay.has('curso_id') }
}

/**
 * Unir: «es la misma persona». Todo lo de la persona nueva pasa a la vieja en UNA transacción. Solo la docente dueña del grupo.
 * Repetirlo no hace nada: la membresía nueva ya no existe y el segundo pedido es `no_encontrado` sin escribir.
 */
export async function unirMiembros(docenteId: string, classroomId: number, viejoMemberId: number, nuevoMemberId: number): Promise<ResultadoDeResolver> {
  if (!(await tieneLa075())) return 'apagado'
  const par = await leerPar(docenteId, classroomId, viejoMemberId, nuevoMemberId)
  if (!par) return 'no_encontrado'
  const hay = (await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = current_schema() AND table_name = ANY(${TABLAS_OPCIONALES})
  `) as Fila[]
  const columnas = await columnasDeLasMaterias()
  const consultas = consultasDeUnion(par.viejo.userId, par.nuevo.userId, {
    opcionales: new Set(hay.map((f) => String(f.table_name))),
    conLa052: await tieneLa052(),
    conLa028: await destinatarioDisponible(),
    conMateriasPersonales: columnas.materiasPersonales,
    conCursos: columnas.materiasPersonales && columnas.cursos,
    conBanco: await tieneLa080(),
    conResultadosDeExamen: await tieneLa082(),
    conMovidoDe: await tieneLa079(),
  })
  await sql.transaction(consultas)
  return 'ok'
}
