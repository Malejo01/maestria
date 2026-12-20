import { CalendarPlus } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { diasHastaElExamen, examenYaPaso } from '@/lib/autodidacta'
import { AUTODIDACTA as T } from '@/lib/textos'

/**
 * CG1 · «Agendar en mi calendario»: baja el `.ics` (el examen y «Practicar {materia}» a las 19:00) desde la ruta de la dueña.
 * Es un link con `download`, no un `Blob`: anda igual en Android e iOS. No se dibuja en el portal, sin fecha, con el examen
 * pasado ni en la vista previa de un docente.
 */
export function AgendarExamen({
  materiaId,
  fechaExamen,
  portal = false,
  vistaPrevia = false,
  className,
}: {
  materiaId: number
  fechaExamen: string | null
  portal?: boolean
  vistaPrevia?: boolean
  className?: string
}) {
  if (portal || vistaPrevia || !fechaExamen || examenYaPaso(diasHastaElExamen(new Date(), fechaExamen))) return null
  return (
    <div className={className} data-agendar-examen="">
      <Boton asChild variante="secundario">
        <a href={`/api/autodidacta/${materiaId}/calendario`} download>
          <CalendarPlus className="size-4 shrink-0" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.calendario.boton}
        </a>
      </Boton>
      <p className="nota mt-1 text-texto-suave">{T.calendario.ayuda}</p>
    </div>
  )
}
