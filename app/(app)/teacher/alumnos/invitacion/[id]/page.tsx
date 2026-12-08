import { FichaInvitacion } from '@/components/docente/ficha-invitacion'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.invitacion }

/** J2: la ficha de un alumno que el docente agregó y todavía no entró. */
export default async function FichaInvitacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <FichaInvitacion invitacionId={Number(id)} />
}
