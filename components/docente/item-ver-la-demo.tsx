'use client'

import { useRef } from 'react'
import { useRouter } from 'next/navigation'
import { PlayCircle } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { CLAVE_FALLO_DEMO, EVENTO_FALLO_DEMO } from '@/lib/demo-pasos'
import { DEMO as T } from '@/lib/textos'

/**
 * El ítem «Ver la demo» del menú de la cuenta (sólo docentes). EQC14.1: el menú está en todas las pantallas, así que
 * el código de la demo (con las materias de ejemplo) se baja recién al elegirlo; el renglón está desde el principio.
 */
export function ItemVerLaDemo({ className }: { className?: string }) {
  const router = useRouter()
  const armando = useRef(false)
  async function alElegir() {
    try {
      const { arrancarLaDemo } = await import('@/components/docente/demo-guiada')
      await arrancarLaDemo((ruta) => router.push(ruta), armando)
    } catch {
      // Desde otra pantalla no se vería el error: se lleva al docente al inicio, donde se muestra.
      try {
        window.sessionStorage.setItem(CLAVE_FALLO_DEMO, '1')
      } catch {
        // Sin almacenamiento, el evento alcanza si ya está en el inicio.
      }
      window.dispatchEvent(new Event(EVENTO_FALLO_DEMO))
      router.push('/teacher')
    }
  }
  return (
    <DropdownMenuItem className={className} onSelect={() => void alElegir()} data-menu-demo>
      <PlayCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      <span>
        {T.menu}
        <span className="nota block text-texto-suave">{T.menuDetalle}</span>
      </span>
    </DropdownMenuItem>
  )
}
