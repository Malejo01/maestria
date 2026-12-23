import { notFound } from 'next/navigation'
import { getTeacherViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { leerModalidad } from '@/lib/modalidad-server'
import { armarTareaImpresa } from '@/lib/tarea-impresa'
import { TareaImpresa } from '@/components/docente/tarea-impresa'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.imprimirTarea }

export const dynamic = 'force-dynamic'

/**
 * AP2 — Una tarea guardada impresa en una sola versión, con la clave en otra hoja.
 * Va en (focus): sin la barra de la app, que no tiene que salir en el papel.
 */
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) notFound()
  const id = idPositivoDeRuta((await params).id)
  if (id === null) notFound()
  const [q] = (await sql`
    SELECT id, title, subject_name, questions FROM teacher_quizzes q
    WHERE id = ${id} AND user_id = ${teacher.id} AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false
  `) as { id: number; title: string; subject_name: string; questions: unknown }[]
  if (!q || !Array.isArray(q.questions) || q.questions.length === 0) notFound()
  const preguntas = q.questions as Record<string, unknown>[]
  const semilla = `tarea-${q.id}`
  const modalidad = await leerModalidad(teacher.id)
  return <TareaImpresa titulo={q.title} materia={q.subject_name} preguntas={armarTareaImpresa(preguntas, semilla)} modalidad={modalidad} />
}
