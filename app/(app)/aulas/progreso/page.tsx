import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ProgresoPorTema } from '@/components/alumno/progreso/progreso-por-tema'
import { Boton } from '@/components/sistema/boton'
import { getViewer } from '@/lib/auth-session'
import { PROGRESO_POR_TEMA as T } from '@/lib/textos'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.progresoPorTema }

export const dynamic = 'force-dynamic'

/**
 * AZ2 · «Mi progreso» del invitado. Cuelga de /aulas (ruta pública del middleware)
 * porque el invitado no tiene sesión de cuenta y /history se la pide. Muestra
 * sólo «Por tema», con los datos del propio viewer.
 */
export default async function ProgresoDelInvitadoPage() {
  const viewer = await getViewer()
  if (!viewer) redirect('/aulas')
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="titulo-l text-texto">{T.pantalla.titulo}</h1>
        <Boton asChild variante="secundario">
          <Link href="/aulas">{T.pantalla.volver}</Link>
        </Boton>
      </div>
      <ProgresoPorTema invitado={viewer.isGuest} />
    </div>
  )
}
