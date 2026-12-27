import { sql } from '@/lib/db'
import { normalizarNombre } from '@/lib/alumnos-docente'
import { captureRouteFailure } from '@/lib/observability'
import { leerPreparacion, type Preparacion } from '@/lib/preparacion'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * AE1 · Qué prepara el alumno (migración 051), del lado del servidor.
 *
 * LA VÁLVULA: sin la 051 las columnas no existen. Se leen siempre con
 * `to_jsonb(fila) ->> 'preparacion'`, que sin la columna da NULL; se escriben
 * sólo si `tieneLa051()`. Sin ella, «Agregar alumno» funciona como antes (texto
 * libre y una materia existente) y «Otra materia» no aparece.
 */

type Fila = Record<string, unknown>

let confirmada = false

/** Si la 051 corrió en esta base. Recuerda sólo el sí: así, al correrla, se nota sin reiniciar. */
export async function tieneLa051(): Promise<boolean> {
  if (confirmada) return true
  // Si la consulta falla, el error sube y no se cachea nada: «no pude saberlo»
  // no es «no hay 051». Así usarInvitacion falla antes de borrar la invitación.
  try {
    const filas = (await sql`
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'classroom_invitations' AND column_name = 'preparacion'
      LIMIT 1
    `) as Fila[]
    confirmada = filas.length > 0
    return confirmada
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/preparacion-server', operation: 'tieneLa051' })
    throw error
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa051(): void {
  confirmada = false
}

/** De una fila leída con las tres columnas `preparacion`, `preparacion_otro`, `fecha_examen` (por to_jsonb). */
export function preparacionDeFila(fila: Fila): Preparacion | null {
  const p = leerPreparacion({ tipo: fila.preparacion, otro: fila.preparacion_otro, fecha: fila.fecha_examen })
  return p.tipo || p.fecha ? p : null
}

export const faltaLaColumna = (error: unknown) => esFaltaDeMigracion(error)

/**
 * EQD5.1 · Quiénes del curso ya se llaman así, con el criterio de «Importar una lista» (lib/importar-alumnos.ts): sin
 * tildes ni mayúsculas y sin importar el orden. El curso ya viene comprobado como de esta docente.
 */
export async function mismoNombreEnElCurso(teacherId: string, grupoId: number, nombre: string): Promise<{ invitaciones: number[]; esMiembro: boolean }> {
  const [invitaciones, miembros] = (await Promise.all([
    sql`SELECT id, nombre FROM classroom_invitations WHERE classroom_id = ${grupoId}`,
    sql`SELECT display_name FROM classroom_members WHERE classroom_id = ${grupoId} AND status = 'active' AND user_id <> ${teacherId}`,
  ])) as [Fila[], Fila[]]
  const clave = normalizarNombre(nombre)
  return {
    invitaciones: invitaciones.filter((f) => normalizarNombre(String(f.nombre ?? '')) === clave).map((f) => Number(f.id)),
    esMiembro: miembros.some((f) => normalizarNombre(String(f.display_name ?? '')) === clave),
  }
}

/** EQD5.1 · El candado de quien suma invitaciones a un curso: va primero en la transacción. */
export const candadoDelCurso = (grupoId: number) => sql`SELECT pg_advisory_xact_lock(hashtextextended(${`alta-alumno:${grupoId}`}::text, 0))`

/**
 * Crea la invitación. Con la 051 guarda además qué prepara; sin ella (o si la
 * columna falta en el momento), sólo nombre y contexto, como siempre.
 *
 * EQD5.1: `conocidas` son las invitaciones con ese nombre que ya se habían visto. Bajo un candado por curso, si apareció
 * otra (dos envíos a la vez) no crea nada y devuelve null.
 */
export async function insertarInvitacion(
  grupoId: number,
  nombre: string,
  contexto: string,
  preparacion: Preparacion | null,
  conocidas: number[],
): Promise<number | null> {
  const insertar = async (consulta: ReturnType<typeof sql>) => {
    const [, filas] = (await sql.transaction([candadoDelCurso(grupoId), consulta])) as [unknown, Fila[]]
    return filas.length > 0 ? Number(filas[0].id) : null
  }
  if (preparacion && (preparacion.tipo || preparacion.fecha) && (await tieneLa051())) {
    try {
      return await insertar(sql`
        INSERT INTO classroom_invitations (classroom_id, nombre, contexto, preparacion, preparacion_otro, fecha_examen)
        SELECT ${grupoId}::int, ${nombre}::text, ${contexto || null}::text, ${preparacion.tipo}::text, ${preparacion.otro || null}::text, ${preparacion.fecha}::date
        WHERE NOT EXISTS (
          SELECT 1 FROM classroom_invitations
          WHERE classroom_id = ${grupoId}::int AND NOT (id = ANY(${conocidas}::int[]))
            AND ARRAY(SELECT palabra FROM regexp_split_to_table(regexp_replace(normalize(lower(nombre), NFD), '[\\u0300-\\u036f]', '', 'g'), '\\s+') AS palabra WHERE palabra <> '' ORDER BY palabra)
              = ARRAY(SELECT palabra FROM regexp_split_to_table(regexp_replace(normalize(lower(${nombre}::text), NFD), '[\\u0300-\\u036f]', '', 'g'), '\\s+') AS palabra WHERE palabra <> '' ORDER BY palabra)
        )
        RETURNING id
      `)
    } catch (error) {
      if (!faltaLaColumna(error)) throw error
      olvidarLa051()
    }
  }
  return insertar(sql`
    INSERT INTO classroom_invitations (classroom_id, nombre, contexto)
    SELECT ${grupoId}::int, ${nombre}::text, ${contexto || null}::text
    WHERE NOT EXISTS (
      SELECT 1 FROM classroom_invitations
      WHERE classroom_id = ${grupoId}::int AND NOT (id = ANY(${conocidas}::int[]))
        AND ARRAY(SELECT palabra FROM regexp_split_to_table(regexp_replace(normalize(lower(nombre), NFD), '[\\u0300-\\u036f]', '', 'g'), '\\s+') AS palabra WHERE palabra <> '' ORDER BY palabra)
          = ARRAY(SELECT palabra FROM regexp_split_to_table(regexp_replace(normalize(lower(${nombre}::text), NFD), '[\\u0300-\\u036f]', '', 'g'), '\\s+') AS palabra WHERE palabra <> '' ORDER BY palabra)
    )
    RETURNING id
  `)
}

/**
 * La sentencia que pasa qué prepara de la invitación a la membresía, para ir
 * en la transacción de `usarInvitacion` ANTES de borrar la invitación. Sin la
 * 051, ninguna. No pisa lo que el miembro ya tenía.
 */
export async function consultaDeTraspasoDePreparacion(invitacionId: number, classroomId: number, userId: string) {
  if (!(await tieneLa051())) return []
  return [
    sql`
      UPDATE classroom_members m
      SET preparacion = i.preparacion,
          preparacion_otro = i.preparacion_otro,
          fecha_examen = i.fecha_examen
      FROM classroom_invitations i
      WHERE i.id = ${invitacionId} AND i.classroom_id = ${classroomId}
        AND m.classroom_id = ${classroomId} AND m.user_id = ${userId}
        AND m.preparacion IS NULL AND m.fecha_examen IS NULL
    `,
  ]
}

/**
 * AE4 · Guarda qué prepara un alumno en UN grupo de este docente (cada materia
 * tiene su examen y su fecha). Devuelve si tocó la membresía: false si el grupo
 * no es del docente, el alumno no está en él, o no hay 051.
 */
export async function guardarPreparacion(teacherId: string, userId: string, p: Preparacion, classroomId: number): Promise<boolean> {
  if (!(await tieneLa051())) return false
  const filas = (await sql`
    UPDATE classroom_members m
    SET preparacion = ${p.tipo}, preparacion_otro = ${p.tipo === 'otro' ? p.otro || null : null},
        fecha_examen = ${p.fecha}, updated_at = NOW()
    FROM classrooms c
    WHERE c.id = m.classroom_id AND c.teacher_id = ${teacherId} AND c.id = ${classroomId}
      AND m.user_id = ${userId} AND m.status = 'active'
    RETURNING m.id
  `) as Fila[]
  return filas.length > 0
}

/** AE4 · Lo mismo para una invitación (alguien que todavía no entró). */
export async function guardarPreparacionDeInvitacion(teacherId: string, invitacionId: number, p: Preparacion): Promise<boolean> {
  if (!(await tieneLa051())) return false
  const filas = (await sql`
    UPDATE classroom_invitations i
    SET preparacion = ${p.tipo}, preparacion_otro = ${p.tipo === 'otro' ? p.otro || null : null}, fecha_examen = ${p.fecha}
    FROM classrooms c
    WHERE c.id = i.classroom_id AND c.teacher_id = ${teacherId} AND i.id = ${invitacionId}
    RETURNING i.id
  `) as Fila[]
  return filas.length > 0
}
