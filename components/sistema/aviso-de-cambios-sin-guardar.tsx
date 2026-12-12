'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { destinoDeLaSalida, registroDeCambios } from '@/lib/cambios-sin-guardar'
import { CAMBIOS_SIN_GUARDAR as T } from '@/lib/textos'

/**
 * LS446 · Si algún formulario tiene cambios sin guardar (`useCambiosSinGuardar`), un clic en un link que sale de esta pantalla no
 * navega: pregunta antes. Se monta una sola vez, en el caparazón. El App Router no deja bloquear una navegación, así que se mira el clic
 * en el `<a>` en la fase de captura, antes de que llegue a Next. No cubre el botón «atrás» del navegador.
 */
export function AvisoDeCambiosSinGuardar() {
  const router = useRouter()
  const pathname = usePathname()
  const busqueda = useSearchParams().toString()
  const hayCambios = useSyncExternalStore(registroDeCambios.suscribir, registroDeCambios.hayCambios, () => false)
  const [destino, setDestino] = useState<string | null>(null)

  useEffect(() => {
    if (!hayCambios) return
    const alHacerClic = (evento: MouseEvent) => {
      const link = (evento.target as Element | null)?.closest?.('a')
      if (!link) return
      const salida = destinoDeLaSalida(
        evento,
        { href: link.getAttribute('href'), target: link.getAttribute('target'), download: link.hasAttribute('download') },
        { origen: window.location.origin, ruta: `${pathname}${busqueda ? `?${busqueda}` : ''}` },
      )
      if (!salida) return
      evento.preventDefault()
      evento.stopPropagation()
      setDestino(salida)
    }
    document.addEventListener('click', alHacerClic, true)
    return () => document.removeEventListener('click', alHacerClic, true)
  }, [hayCambios, pathname, busqueda])

  // Si los cambios se guardan con el aviso abierto, no queda nada que preguntar.
  const abierto = destino !== null && hayCambios

  return (
    <Dialog open={abierto} onOpenChange={(abre) => !abre && setDestino(null)}>
      <DialogContent className="rounded-lg border-borde sm:max-w-[440px]">
        <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
        <DialogDescription className="text-texto-suave">{T.detalle}</DialogDescription>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="secundario" onClick={() => setDestino(null)}>
            {T.seguir}
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              const ir = destino
              setDestino(null)
              if (ir) router.push(ir)
            }}
          >
            {T.salir}
          </Boton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
