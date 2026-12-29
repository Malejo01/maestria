'use client'

import { useCuentasDeCorrecciones } from '@/components/docente/pendientes-del-alumno'
import { ANCLAS_DE_CORRECCIONES as T } from '@/lib/textos'

/** L15-c · Con largas y cortas, los saltos a cada sección (`#<id>`), con el foco en su título (`<id>-titulo`). */
export function AnclasDeCorrecciones({ largas, cortas }: { largas: number; cortas: number }) {
  // EQE3 · Con la cuenta de lo que se ve ahora; lo que ya se corrigió entero deja de ofrecerse.
  const ahora = useCuentasDeCorrecciones()?.aLaVista
  const quedanLargas = ahora?.largas ?? largas
  const quedanCortas = ahora?.cortas ?? cortas
  const destinos = [
    ...(quedanLargas > 0 ? [{ id: 'largas', texto: T.largas(quedanLargas) }] : []),
    ...(quedanCortas > 0 ? [{ id: 'cortas', texto: T.cortas(quedanCortas) }] : []),
  ]
  if (destinos.length === 0) return null
  function ir(evento: React.MouseEvent, id: string) {
    // Con Ctrl, Cmd, Shift o el botón del medio, el enlace hace lo de siempre (otra pestaña o ventana).
    if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey) return
    // Sin la navegación del navegador: al ir al ancla se llevaría el foco del título.
    evento.preventDefault()
    document.getElementById(`${id}-titulo`)?.focus({ preventScroll: true })
    document.getElementById(id)?.scrollIntoView?.({ block: 'start' })
  }
  return (
    <nav aria-label={T.irA} className="flex flex-wrap gap-2">
      {destinos.map((d) => (
        <a key={d.id} href={`#${d.id}`} onClick={(e) => ir(e, d.id)} className="cuerpo-s inline-flex min-h-11 items-center rounded-md border border-borde-control bg-superficie-tarjeta px-3 font-semibold text-accion hover:text-accion-hover hover:underline">
          {d.texto}
        </a>
      ))}
    </nav>
  )
}
