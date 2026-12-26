import { sql } from '@/lib/db'
import type { WeakPoint } from '@/lib/types'

/**
 * P7 · "A reforzar" de un alumno, leído de la base. Es la misma función para
 * Mi progreso (/history) y para la ficha que ve el docente: así muestran los
 * mismos temas (antes Mi progreso leía lo que guardaba el navegador).
 *
 * "A reforzar" = sus `student_misconceptions` sin resolver, una fila por
 * materia y tema, con cuántas veces apareció y el último tipo de error y tip.
 * Lo superado (O2) no está acá: va en "Ya lo dominás".
 */
export async function temasAReforzar(userId: string, materia?: string): Promise<WeakPoint[]> {
  const filas = (await sql`
    SELECT subject, topic_id, topic_name, COUNT(*)::int AS veces,
      (ARRAY_AGG(misconception_type ORDER BY created_at DESC))[1] AS tipo,
      (ARRAY_AGG(NULLIF(tip, '') ORDER BY created_at DESC) FILTER (WHERE tip <> ''))[1] AS ultimo_tip,
      MAX(created_at) AS ultima
    FROM student_misconceptions
    WHERE user_id = ${userId}
      AND resolved = FALSE
      AND (${materia ?? null}::text IS NULL OR subject = ${materia ?? null})
    GROUP BY subject, topic_id, topic_name
    ORDER BY ultima DESC
  `) as { subject: string; topic_id: string; topic_name: string; veces: number; tipo: string | null; ultimo_tip: string | null }[]
  return filas.map((f) => ({
    topic: f.topic_id,
    topicName: f.topic_name,
    subject: f.subject,
    count: Number(f.veces),
    ...(f.tipo ? { misconceptionType: f.tipo } : {}),
    ...(f.ultimo_tip ? { lastTip: f.ultimo_tip } : {}),
  }))
}

/** El tipo con el que entran los temas que venían del navegador (sin tip escrito). */
export const TIPO_DEL_NAVEGADOR = 'Error en la práctica'

const texto = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/** Lo que manda el navegador, validado: sólo materia, tema y (si hay) tipo y tip. Hasta 100. */
export function debilesValidos(crudo: unknown): { subject: string; topic: string; topicName: string; tipo: string; tip: string }[] {
  if (!Array.isArray(crudo)) return []
  const salida: { subject: string; topic: string; topicName: string; tipo: string; tip: string }[] = []
  for (const d of crudo.slice(0, 100)) {
    const v = d as Record<string, unknown>
    const subject = texto(v?.subject, 200)
    const topicName = texto(v?.topicName, 300) ?? texto(v?.topic, 300)
    if (!subject || !topicName) continue
    salida.push({
      subject,
      topicName,
      topic: texto(v?.topic, 200) ?? topicName.toLowerCase().replace(/\s+/g, '-'),
      tipo: texto(v?.misconceptionType, 200) ?? TIPO_DEL_NAVEGADOR,
      tip: texto(v?.lastTip, 2000) ?? '',
    })
  }
  return salida
}

/**
 * EQC1.3 · Versiones anteriores guardaban en el navegador el id interno (`classroom-2`) en vez de la materia. Se cambia por su nombre
 * solo si el grupo o la materia son de este alumno; `null` = no se sabe de qué materia es, y no entra. Un nombre común pasa tal cual.
 */
async function nombreDeLaMateria(userId: string, subject: string): Promise<string | null> {
  if (subject.startsWith('repaso-')) return subject.slice('repaso-'.length) || null
  if (subject === 'repaso' || /^teacher-\d+/.test(subject)) return null
  const [, tipo, numero] = /^(classroom|autodidacta)-(\d{1,9})$/.exec(subject) ?? []
  if (!tipo) return subject
  const filas = (tipo === 'classroom'
    ? await sql`
        SELECT p.subject_name FROM classrooms c
        JOIN teacher_programs p ON p.id = c.teacher_program_id
        JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = ${userId}
        WHERE c.id = ${Number(numero)} LIMIT 1
      `
    : await sql`SELECT subject_name FROM teacher_programs WHERE id = ${Number(numero)} AND user_id = ${userId} AND personal = TRUE`) as { subject_name: string }[]
  return filas[0]?.subject_name ?? null
}

/**
 * P7 · Lo que tenía el navegador pasa a la base, como la racha en O4. Un tema
 * que la base ya conoce para ese alumno y esa materia (pendiente O superado)
 * no se toca: manda la base. Devuelve cuántos entraron.
 */
export async function migrarDebilesDelNavegador(userId: string, crudo: unknown): Promise<number> {
  let migrados = 0
  const nombres = new Map<string, string | null>()
  for (const v of debilesValidos(crudo)) {
    if (!nombres.has(v.subject)) nombres.set(v.subject, await nombreDeLaMateria(userId, v.subject))
    const subject = nombres.get(v.subject)
    if (!subject) continue
    const d = { ...v, subject }
    const filas = (await sql`
      INSERT INTO student_misconceptions (user_id, subject, topic_id, topic_name, misconception_type, tip)
      SELECT ${userId}, ${d.subject}, ${d.topic}, ${d.topicName}, ${d.tipo}, ${d.tip}
      WHERE NOT EXISTS (
        SELECT 1 FROM student_misconceptions
        WHERE user_id = ${userId} AND subject = ${d.subject}
          AND (topic_id = ${d.topic} OR lower(topic_name) = lower(${d.topicName}))
      )
      RETURNING id
    `) as { id: number }[]
    migrados += filas.length
  }
  return migrados
}
