import { notFound } from 'next/navigation'
import { TITULOS } from '@/lib/textos'
import { tituloDeAdmin } from '@/lib/titulos'
import { AlumnosDelPrograma } from '@/components/admin/alumnos-del-programa'
import { getAdminViewer } from '@/lib/auth-session'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'
import { leerVistaDelPrograma } from '@/lib/progreso-compartido-server'
import { ALUMNOS_DEL_PROGRAMA as T } from '@/lib/textos'

/**
 * BR3 · /admin/programas/<clave>/alumnos (clave = id o slug): los números de todos (sin nombre) y el detalle de quienes aceptaron compartir.
 * Solo ADMIN_EMAILS (el layout de /admin y esta página dan 404 al resto). Sin la 071, avisa que falta.
 * Si /admin/programas/<slug> quiere mostrarlo adentro, monta <AlumnosDelPrograma vista={…} /> con `leerVistaDelPrograma`.
 */
export const metadata = { title: tituloDeAdmin(TITULOS.adminAlumnosDelPrograma) }

export const dynamic = 'force-dynamic'

export default async function AlumnosDelProgramaPage({ params }: { params: Promise<{ clave: string }> }) {
  const admin = await getAdminViewer()
  if (!admin) notFound()
  const programa = await obtenerPrograma((await params).clave)
  if (programa === 'sin_migracion') return <main className="mx-auto max-w-5xl px-4 py-8"><p className="cuerpo-s text-flojo">{T.faltaMigracion}</p></main>
  if (!programa) notFound()
  const vista = await leerVistaDelPrograma(programa.id, programa.temario)
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10">
      <h1 className="titulo-l text-texto">{programa.nombre}</h1>
      {vista === 'sin_migracion' ? <p className="cuerpo-s text-flojo">{T.faltaMigracion}</p> : <AlumnosDelPrograma vista={vista} />}
    </main>
  )
}
