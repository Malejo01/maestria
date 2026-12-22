'use client'

import { useRef } from 'react'
import { MessageSquareWarning } from 'lucide-react'
import { EVENTO_ABRIR_REPORTE } from '@/lib/algo-no-anduvo'
import { REPORTAR } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * COM9f · Con el cuestionario abierto (`role="dialog"` + `aria-modal`), los lectores de pantalla limitan el cursor virtual al
 * diálogo, y el botón flotante de reportar queda afuera: no se lo encuentra con flechas ni con la lista de botones. Este control
 * vive ADENTRO de la capa y abre el mismo formulario que el flotante: no tiene estado propio, pide la apertura con el evento que
 * ya existe (`EVENTO_ABRIR_REPORTE`) y le pasa a quién devolver el foco al cerrar. Se descartó `aria-owns` (VoiceOver de Safari lo
 * soporta mal) y montar el flotante dentro de la capa (se desmonta y pierde el formulario abierto).
 */
export function ReportarDesdeElCuestionario({ className }: { className?: string }) {
  const boton = useRef<HTMLButtonElement>(null)
  return (
    <button
      ref={boton}
      type="button"
      data-reportar-en-el-cuestionario=""
      aria-label={REPORTAR.abrir}
      onClick={() => window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_REPORTE, { detail: { volverA: boton.current } }))}
      className={cn(
        'flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-texto-suave transition-colors hover:bg-superficie-suave hover:text-texto print:hidden',
        className,
      )}
    >
      <MessageSquareWarning className="h-5 w-5" aria-hidden="true" />
    </button>
  )
}
