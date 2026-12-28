import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { RevisarTarea } from '@/components/docente/revisar-tarea'
import { destinoDeVuelta } from '@/lib/tarea-docente'
import { TITULOS as TIT } from '@/lib/textos'
import { tituloConNombre } from '@/lib/titulos'
import { tituloDeTareaDelDocente } from '@/lib/titulo-de-tarea-server'

/** BD15 · El nombre de la tarea en la pestaña, solo si es del docente que mira; si no, el genérico. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  try {
    return { title: tituloConNombre(await tituloDeTareaDelDocente((await params).id), TIT.revisarTarea) }
  } catch {
    return { title: TIT.revisarTarea }
  }
}

/**
 * L1: revisar y editar una tarea fuera de *Mis tareas* (desde la ficha o desde
 * el final de "Armar diagnóstico"). Monta el mismo TeacherQuizReview y vuelve
 * a `?volver=` (sólo a una pantalla del docente).
 */
export default async function RevisarTareaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ volver?: string; pregunta?: string | string[] }>
}) {
  const { id } = await params
  const { volver, pregunta } = await searchParams
  const quizId = idPositivoDeRuta(id)
  if (quizId === null) notFound()
  const numero = typeof pregunta === 'string' ? idPositivoDeRuta(pregunta) : null
  return <RevisarTarea quizId={quizId} volver={destinoDeVuelta(volver)} editarPregunta={numero === null ? undefined : numero - 1} />
}
