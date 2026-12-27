import { CalendarPlus } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { diasHastaElExamen, examenYaPaso } from '@/lib/autodidacta'
import { AUTODIDACTA as T } from '@/lib/textos'

/**
 * CG1 · «Agendar en mi calendario»: baja el `.ics` (el examen y «Practicar {materia}» a las 19:00) desde la ruta de la dueña.
 * Es un link con `download`, no un `Blob`: anda igual en Android e iOS. No se dibuja en el portal, sin fecha, con el examen
 * pasado, sin cuenta (invitado) ni en la vista previa de un docente.
 */
export function AgendarExamen({
  materiaId,
  fechaExamen,
  portal = false,
  vistaPrevia = false,
  conCuenta = true,
  fechaCambiada = false,
  fechaNueva = false,
  className,
}: {
  materiaId: number
  fechaExamen: string | null
  portal?: boolean
  vistaPrevia?: boolean
  /** Un invitado no tiene sesión de NextAuth y la ruta le responde 401: sin cuenta, no se dibuja. */
  conCuenta?: boolean
  /** CK2: la fecha cambió en esta visita; la ayuda pide volver a agendar. Es texto, no una región viva. */
  fechaCambiada?: boolean
  /** CK7a: la fecha nueva vino de «¿Cómo te fue?»; puede que nunca la haya agendado, así que no dice «de nuevo». */
  fechaNueva?: boolean
  className?: string
}) {
  if (portal || vistaPrevia || !conCuenta || !fechaExamen || examenYaPaso(diasHastaElExamen(new Date(), fechaExamen))) return null
  return (
    <div className={`flex flex-col items-start gap-1 ${className ?? ''}`} data-agendar-examen="">
      <Boton asChild variante="secundario">
        <a href={`/api/autodidacta/${materiaId}/calendario`} download>
          <CalendarPlus className="size-4 shrink-0" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.calendario.boton}
        </a>
      </Boton>
      {/* L18-a: el aviso de volver a agendar, solo si la fecha cambió en esta visita. */}
      {(fechaNueva || fechaCambiada) && <p className="cuerpo-s text-texto">{fechaNueva ? T.calendario.agendarNueva : T.calendario.agendarDeNuevo}</p>}
    </div>
  )
}
