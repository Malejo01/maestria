'use client'

import { useEffect, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Cargando } from '@/components/sistema/cargando'
import { PORTAL_MATERIA as T } from '@/lib/textos'

/**
 * BV5 · Un invitado no tiene «Mis materias»: en la lista exacta `/autodidacta` va a la portada de su instituto (o a `/aulas`). Dentro
 * de una materia (`/autodidacta/<id>`) no hace nada. El layout de servidor decide el destino; este componente solo mira la ruta,
 * porque un layout no conoce la dirección exacta.
 */
export function SoloEnLaMateria({ destino, children }: { destino: string; children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const enLaLista = pathname === '/autodidacta' || pathname === '/autodidacta/'
  useEffect(() => {
    if (enLaLista) router.replace(destino)
  }, [enLaLista, destino, router])
  if (enLaLista)
    return (
      <div className="cuerpo-s flex items-center gap-2 py-6 text-texto-suave">
        <Cargando />
        {T.llevando}
      </div>
    )
  return <>{children}</>
}
