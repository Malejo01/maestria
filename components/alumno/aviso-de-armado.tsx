import { MIS_TAREAS_ALUMNO } from '@/lib/textos'

/**
 * BE6 · El aviso de «estoy armando tu práctica». La región `role="status"` queda siempre
 * montada y sólo cambia el texto: así los lectores de pantalla anuncian el cambio.
 * Va arriba de la lista de temas, a la vista sin bajar.
 */
export function AvisoDeArmado({ preguntas }: { /** Cuántas preguntas se están armando; sin definir, no se arma nada. */ preguntas?: number }) {
  const armando = preguntas !== undefined
  return (
    <p
      role="status"
      data-armando-aviso=""
      className={armando ? 'cuerpo-s rounded-md border border-accion bg-accion-tenue p-3 text-texto' : 'sr-only'}
    >
      {armando ? MIS_TAREAS_ALUMNO.secciones.armandoAviso(preguntas) : ''}
    </p>
  )
}
