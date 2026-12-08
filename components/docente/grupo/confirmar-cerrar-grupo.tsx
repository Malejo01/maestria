'use client'

import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { CONFIRMAR, type Vocabulario } from '@/lib/textos'

/**
 * AG5 · «Cerrar grupo» pregunta antes: dice qué pasa con los alumnos y las
 * tareas, y cómo se vuelve atrás. Sirve para la página del grupo y para la lista.
 */
// El nombre del grupo lo escribe el docente: se cambia la palabra en el texto fijo y después se pone el nombre tal cual.
const MARCA = '@@nombre@@'

export function ConfirmarCerrarGrupo({
  nombre,
  ocupado = false,
  alConfirmar,
  alCancelar,
  alCerrarFoco,
  vocabulario = (texto) => texto,
}: {
  /** El grupo que se va a cerrar, o null con el diálogo cerrado. */
  nombre: string | null
  ocupado?: boolean
  alConfirmar: () => void
  alCancelar: () => void
  /** A dónde vuelve el foco al cerrar (por defecto, lo decide Radix). */
  alCerrarFoco?: (evento: Event) => void
  /** LS5 · «curso» en lugar de «grupo» para quien tiene modalidad curso. */
  vocabulario?: Vocabulario
}) {
  return (
    <Dialog open={nombre !== null} onOpenChange={(abierto) => !abierto && alCancelar()}>
      <DialogContent className="rounded-lg border-borde sm:max-w-[460px]" onCloseAutoFocus={alCerrarFoco}>
        <DialogTitle className="titulo-m text-texto">{vocabulario(CONFIRMAR.cerrarGrupo.titulo(MARCA)).replace(MARCA, nombre ?? '')}</DialogTitle>
        <DialogDescription className="cuerpo-s text-texto-suave">{vocabulario(CONFIRMAR.cerrarGrupo.detalle)}</DialogDescription>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="secundario" autoFocus onClick={alCancelar}>
            {CONFIRMAR.cerrarGrupo.no}
          </Boton>
          <Boton disabled={ocupado} onClick={alConfirmar}>
            {vocabulario(CONFIRMAR.cerrarGrupo.si)}
          </Boton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
