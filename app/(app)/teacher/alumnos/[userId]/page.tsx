import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTeacherViewer } from '@/lib/auth-session'
import { idDeTextoDeRuta } from '@/lib/id-valido'
import { nombreDelAlumno } from '@/lib/alumnos-docente-server'
import { TITULOS } from '@/lib/textos'
import { tituloConNombre } from '@/lib/titulos'
import { FichaAlumno } from '@/components/docente/ficha-alumno'
import { leerFichaInicial } from '@/lib/ficha-inicial-server'
import { modalidadEInicioDelDocente } from '@/lib/navegacion-del-docente-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * BD11 · «Sofía Ramírez» en la pestaña, solo si quien mira es el docente dueño
 * (el alumno está en alguno de sus grupos): la misma regla que la API de la ficha.
 * Cualquier otro caso, o un fallo de lectura, da el título genérico.
 */
export async function generateMetadata({ params }: { params: Promise<{ userId: string }> }): Promise<Metadata> {
  try {
    const userId = idDeTextoDeRuta((await params).userId)
    const docente = await getTeacherViewer()
    if (!docente || userId === null) return { title: TITULOS.ficha }
    return { title: tituloConNombre(await nombreDelAlumno(docente.id, userId), TITULOS.ficha) }
  } catch {
    return { title: TITULOS.ficha }
  }
}

/**
 * La ficha de un alumno. El proxy ya deja pasar sólo a docentes en /teacher/*.
 *
 * BD4: la ficha, los botones de acción y el diagnóstico se leen acá, en el servidor, y
 * llegan en el primer pintado. Si algo falla, el componente los pide como antes.
 */
export default async function FichaAlumnoPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId: crudo } = await params
  const userId = idDeTextoDeRuta(crudo)
  if (userId === null) notFound()
  // LS458 · Que no exista y que sea de otro docente es lo mismo (la lectura da null): la 404 de siempre. Un fallo de lectura no: la pantalla lo pide de nuevo.
  const leerInicial = async () => {
    try {
      const docente = await getTeacherViewer()
      if (!docente) return { inicial: null, noEsDeEstaDocente: false }
      const ficha = await leerFichaInicial({ id: docente.id, email: docente.email }, userId)
      return { inicial: ficha, noEsDeEstaDocente: ficha === null }
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/teacher/alumnos/[userId]', operation: 'inicial' })
      return { inicial: null, noEsDeEstaDocente: false }
    }
  }
  // LS489: la modalidad del docente no depende de la ficha; la ficha sigue chequeando el permiso dentro de leerFichaInicial.
  const [{ inicial, noEsDeEstaDocente }, { modalidad, inicio }] = await Promise.all([leerInicial(), modalidadEInicioDelDocente()])
  if (noEsDeEstaDocente) notFound()
  return <FichaAlumno userId={userId} inicial={inicial ?? undefined} modalidad={modalidad} inicio={inicio} />
}
