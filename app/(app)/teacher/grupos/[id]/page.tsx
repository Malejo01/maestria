import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TITULOS } from '@/lib/textos'
import { tituloDelGrupo } from '@/lib/titulos'
import { PaginaDelGrupo } from '@/components/docente/grupo/pagina-del-grupo'
import { grupoDelDocente } from '@/lib/grupo-del-docente-server'
import { pestanaDeLaUrl } from '@/lib/grupo-del-docente'
import { etiquetaDeMateriaDe } from '@/lib/etiqueta-materia-server'

export const dynamic = 'force-dynamic'

/** La carga del grupo se comparte entre el título y la página: una sola consulta por pedido. */
const cargarGrupo = cache((id: string) => grupoDelDocente(id))

/** BD11 · El nombre del grupo en la pestaña, solo si es del docente que mira (el mismo control que la página). */
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<Metadata> {
  try {
    const grupo = await cargarGrupo((await params).id)
    const consulta = await searchParams
    // BD15: con la pestaña elegida («Lengua · Tareas»); un grupo ajeno o ausente da el genérico, sin nombre.
    return { title: grupo ? tituloDelGrupo(grupo.name, pestanaDeLaUrl(consulta['pestaña'] ?? consulta.pestana)) : TITULOS.grupo }
  } catch {
    return { title: TITULOS.grupo }
  }
}

/**
 * M3: todo un grupo en una página — alumnos, tareas, temas y diagnósticos —,
 * con la pestaña en la URL. Valida en el servidor que el grupo sea del docente:
 * para cualquier otro, 404.
 */
export default async function GrupoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { id } = await params
  const consulta = await searchParams
  const grupo = await cargarGrupo(id)
  if (!grupo) notFound()
  // La misma etiqueta que en Mis grupos (H6): "Matemática · 3.º Sec.".
  const materia = await etiquetaDeMateriaDe(grupo.teacher_id, Number(grupo.teacher_program_id), grupo.subject_name).catch(
    () => grupo.subject_name,
  )

  return (
    <PaginaDelGrupo
      grupo={{
        id: Number(grupo.id),
        nombre: grupo.name,
        codigo: grupo.join_code,
        estado: grupo.status,
        materiaId: Number(grupo.teacher_program_id),
        materia,
        nivel: grupo.nivel,
        grado: grupo.grado,
      }}
      pestana={pestanaDeLaUrl(consulta['pestaña'] ?? consulta.pestana)}
      nuevo={consulta.nuevo === '1'}
    />
  )
}
