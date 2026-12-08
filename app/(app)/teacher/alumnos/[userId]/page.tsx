import type { Metadata } from 'next'
import { getTeacherViewer } from '@/lib/auth-session'
import { leerMiembros } from '@/lib/alumnos-docente-server'
import { TITULOS } from '@/lib/textos'
import { tituloConNombre } from '@/lib/titulos'
import { FichaAlumno } from '@/components/docente/ficha-alumno'

/**
 * BD11 · «Sofía Ramírez» en la pestaña, solo si quien mira es el docente dueño
 * (el alumno está en alguno de sus grupos): la misma regla que la API de la ficha.
 * Cualquier otro caso, o un fallo de lectura, da el título genérico.
 */
export async function generateMetadata({ params }: { params: Promise<{ userId: string }> }): Promise<Metadata> {
  try {
    const { userId } = await params
    const docente = await getTeacherViewer()
    if (!docente) return { title: TITULOS.ficha }
    const id = decodeURIComponent(userId)
    const miembro = (await leerMiembros(docente.id)).find((m) => m.userId === id)
    return { title: tituloConNombre(miembro?.nombre, TITULOS.ficha) }
  } catch {
    return { title: TITULOS.ficha }
  }
}

/** La ficha de un alumno. El proxy ya deja pasar sólo a docentes en /teacher/*. */
export default async function FichaAlumnoPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params
  return <FichaAlumno userId={decodeURIComponent(userId)} />
}
