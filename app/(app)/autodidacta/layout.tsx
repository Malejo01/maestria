import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/auth-session'
import { destinoDelInvitado, INGRESO_DE_AUTODIDACTA } from '@/lib/portal-materia-server'
import { SoloEnLaMateria } from '@/components/autodidacta/solo-en-la-materia'
import { TITULOS } from '@/lib/textos'

/** BD11 · Las páginas de «Me preparo solo» son de cliente: el título va en este layout. */
export const metadata = { title: TITULOS.autodidacta }

export const dynamic = 'force-dynamic'

/**
 * BV5 · El proxy deja pasar `/autodidacta` sin sesión (el invitado del portal entra a su materia sin cuenta), así que la protección
 * es de acá: quien no es nadie va al ingreso; un invitado en la lista exacta `/autodidacta` va a la portada de su instituto (o a
 * `/aulas`). Dentro de una materia, cada pantalla y cada ruta verifican de quién es.
 */
export default async function AutodidactaLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer()
  if (!viewer) redirect(INGRESO_DE_AUTODIDACTA)
  if (viewer.isGuest) return <SoloEnLaMateria destino={await destinoDelInvitado(viewer.id)}>{children}</SoloEnLaMateria>
  return children
}
