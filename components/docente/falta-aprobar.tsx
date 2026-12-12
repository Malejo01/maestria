import Link from 'next/link'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Boton } from '@/components/sistema/boton'
import { rutaDeRevisarYAprobar } from '@/lib/revisa-y-aproba'
import { REVISA_Y_APROBA } from '@/lib/textos'

/**
 * AC2 / LS229c / LS229d · El aviso «Falta aprobarla» con el camino a «Revisá y aprobá». Va adentro de un `DialogContent`:
 * lo usan «Mandar la tarea» (`share-quiz-dialog`) y «Mandarle una tarea» de la ficha (`mandar-a-un-alumno`), tanto cuando la
 * tarea ya se sabía sin aprobar como cuando lo dijo el servidor (409 `sin_aprobar`).
 */
export function FaltaAprobar({ tareaId, alIr }: { tareaId: number; alIr: () => void }) {
  return (
    <>
      <DialogTitle className="text-texto">{REVISA_Y_APROBA.faltaAprobar.titulo}</DialogTitle>
      <DialogDescription className="text-texto-suave">{REVISA_Y_APROBA.faltaAprobar.detalle}</DialogDescription>
      <Boton asChild ancho>
        <Link href={rutaDeRevisarYAprobar(tareaId)} onClick={alIr}>
          {REVISA_Y_APROBA.titulo}
        </Link>
      </Boton>
    </>
  )
}
