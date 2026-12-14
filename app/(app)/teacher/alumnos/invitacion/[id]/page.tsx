import { notFound } from 'next/navigation'
import { FichaInvitacion } from '@/components/docente/ficha-invitacion'
import { modalidadEInicioDelDocente } from '@/lib/navegacion-del-docente-server'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.invitacion }

/** J2: la ficha de un alumno que el docente agregó y todavía no entró. */
export default async function FichaInvitacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const invitacionId = idPositivoDeRuta(id)
  if (invitacionId === null) notFound()
  const { modalidad, inicio } = await modalidadEInicioDelDocente()
  return <FichaInvitacion invitacionId={invitacionId} modalidad={modalidad} inicio={inicio} />
}
