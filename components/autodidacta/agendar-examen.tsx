import { CalendarPlus } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { diasHastaElExamen, examenYaPaso } from '@/lib/autodidacta'
import { AUTODIDACTA as T } from '@/lib/textos'

/** Sin botón para agendar (portal, vista previa, invitado, sin fecha o examen pasado) tampoco hay aviso. */
function sePuedeAgendar(fechaExamen: string | null, portal: boolean, vistaPrevia: boolean, conCuenta: boolean): boolean {
  return !portal && !vistaPrevia && conCuenta && Boolean(fechaExamen) && !examenYaPaso(diasHastaElExamen(new Date(), fechaExamen as string))
}

/**
 * CK2 · CK7a · L18-a: «agendalo de nuevo», solo si la fecha cambió en esta visita. Va junto a la fecha, fuera del plegado.
 * La región `role="status"` queda siempre montada: así el texto que aparece se anuncia.
 */
export function AvisoDeAgendar({
  fechaExamen,
  vistaPrevia = false,
  conCuenta = true,
  fechaCambiada = false,
  fechaNueva = false,
}: {
  fechaExamen: string | null
  vistaPrevia?: boolean
  conCuenta?: boolean
  fechaCambiada?: boolean
  /** CK7a: la fecha nueva vino de «¿Cómo te fue?»; puede que nunca la haya agendado, así que no dice «de nuevo». */
  fechaNueva?: boolean
}) {
  const hayAviso = (fechaCambiada || fechaNueva) && sePuedeAgendar(fechaExamen, false, vistaPrevia, conCuenta)
  return (
    <div role="status" data-aviso-de-agendar="">
      {hayAviso && <p className="cuerpo-s text-texto">{fechaNueva ? T.calendario.agendarNueva : T.calendario.agendarDeNuevo}</p>}
    </div>
  )
}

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
  className,
}: {
  materiaId: number
  fechaExamen: string | null
  portal?: boolean
  vistaPrevia?: boolean
  /** Un invitado no tiene sesión de NextAuth y la ruta le responde 401: sin cuenta, no se dibuja. */
  conCuenta?: boolean
  className?: string
}) {
  if (!sePuedeAgendar(fechaExamen, portal, vistaPrevia, conCuenta)) return null
  return (
    <div className={`flex flex-col items-start gap-1 ${className ?? ''}`} data-agendar-examen="">
      <Boton asChild variante="secundario">
        <a href={`/api/autodidacta/${materiaId}/calendario`} download>
          <CalendarPlus className="size-4 shrink-0" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.calendario.boton}
        </a>
      </Boton>
    </div>
  )
}
