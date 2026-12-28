'use client'

import { useRouter } from 'next/navigation'
import { InvitarDocente } from '@/components/institucion/invitar-docente'

/** L28-c (C452) · Al generar el link, la pantalla se vuelve a pedir: «Invitaciones sin usar» la muestra sin recargar. */
export function InvitarYRefrescar() {
  const router = useRouter()
  return <InvitarDocente alGenerar={() => router.refresh()} />
}
