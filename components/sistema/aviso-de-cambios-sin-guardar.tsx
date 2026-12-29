'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { destinoDeLaSalida, registroDeCambios } from '@/lib/cambios-sin-guardar'
import { CAMBIOS_SIN_GUARDAR, GENERANDO_PREGUNTAS } from '@/lib/textos'

/**
 * LS446 · Si algún formulario tiene cambios sin guardar (`useCambiosSinGuardar`), un clic en un link que sale de esta pantalla no
 * navega: pregunta antes. Se monta una sola vez, en el caparazón. El App Router no deja bloquear una navegación, así que se mira el clic
 * en el `<a>` en la fase de captura, antes de que llegue a Next. No cubre el botón «atrás» del navegador.
 */
export function AvisoDeCambiosSinGuardar() {
  const router = useRouter()
  const pathname = usePathname()
  const busqueda = useSearchParams().toString()
  const motivo = useSyncExternalStore(registroDeCambios.suscribir, registroDeCambios.motivo, () => null)
  const hayCambios = motivo !== null
  const T = motivo === 'generando' ? GENERANDO_PREGUNTAS : CAMBIOS_SIN_GUARDAR
  const [destino, setDestino] = useState<{ ruta: string; reemplazar: boolean; sinScroll: boolean } | null>(null)

  useEffect(() => {
    if (!hayCambios) return
    const alHacerClic = (evento: MouseEvent) => {
      const link = (evento.target as Element | null)?.closest?.('a')
      if (!link) return
      // Un «link» que en verdad abre algo (menú, panel) o que pidió no avisar: no es una salida.
      if (link.getAttribute('role') === 'button' || link.hasAttribute('aria-haspopup') || link.hasAttribute('data-sin-aviso')) return
      const salida = destinoDeLaSalida(
        evento,
        { href: link.getAttribute('href'), target: link.getAttribute('target'), download: link.hasAttribute('download') },
        { origen: window.location.origin, ruta: `${pathname}${busqueda ? `?${busqueda}` : ''}` },
      )
      if (!salida) return
      // Se frena en captura (Next no navega si el clic ya llegó con preventDefault), pero SIN stopPropagation: el onClick propio del
      // link corre igual. Si ese onClick llama a preventDefault es que el link no navega (abre un panel, un menú): entonces no se
      // pregunta nada. Se mira en la fase siguiente, ya con todos los manejadores corridos.
      let loFrenaOtro = false
      const frenar = evento.preventDefault.bind(evento)
      evento.preventDefault = () => {
        loFrenaOtro = true
        frenar()
      }
      frenar()
      const opciones = { reemplazar: link.hasAttribute('data-reemplazar'), sinScroll: link.getAttribute('data-scroll') === 'false' }
      setTimeout(() => {
        if (!loFrenaOtro) setDestino({ ruta: salida, ...opciones })
      }, 0)
    }
    document.addEventListener('click', alHacerClic, true)
    return () => document.removeEventListener('click', alHacerClic, true)
  }, [hayCambios, pathname, busqueda])

  // Si los cambios se guardan (o la generación termina) con el aviso abierto, no queda nada que preguntar: se olvida el destino, sin
  // navegar, para que no reaparezca solo con la ruta vieja. Se ajusta al dibujar, no en un efecto.
  if (destino !== null && !hayCambios) setDestino(null)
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
              if (!ir) return
              const opciones = ir.sinScroll ? { scroll: false } : undefined
              if (ir.reemplazar) router.replace(ir.ruta, opciones)
              else router.push(ir.ruta, opciones)
            }}
          >
            {T.salir}
          </Boton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
