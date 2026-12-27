'use client'

import { useId, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { CampoDeCierre } from '@/components/docente/campo-de-cierre'
import { aFecha, aValorLocal, type ClaveDeAtajo } from '@/lib/fechas-de-tarea'
import { cierreYaPasado } from '@/lib/fecha-de-cierre'
import { fechaYHoraNumAR } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { FECHA_DE_LA_TAREA as T } from '@/lib/textos'
import type { TareaDelInforme } from './use-informe-del-grupo'

/** EQC12.1 · Cambiar el «Hasta» de una tarea ya mandada; en una cerrada, es la forma de reabrirla con plazo. */
export function CambiarLaFecha({
  grupoId,
  tarea,
  cerrada,
  seReabre,
  cancelar,
  alCerrar,
  alGuardar,
  devolverElFoco,
  legible,
}: {
  grupoId: number
  tarea: TareaDelInforme
  cerrada: boolean
  seReabre: string
  cancelar: string
  alCerrar: () => void
  alGuardar: (aviso: string) => void
  devolverElFoco: () => void
  /** El mensaje del servidor si se puede leer; si no, el propio. */
  legible: (error: string, propio: string) => string
}) {
  const id = useId()
  const [ahora] = useState(() => new Date())
  const [valor, setValor] = useState(() => (cerrada ? '' : aValorLocal(tarea.dueAt)))
  const [atajo, setAtajo] = useState<ClaveDeAtajo | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const elegida = aFecha(valor)
  const yaPaso = cierreYaPasado(elegida, null, ahora, 0)

  async function guardar() {
    if (!elegida || guardando) return
    if (cierreYaPasado(elegida, null, new Date(), 0)) return setError(T.yaPaso)
    setGuardando(true)
    setError(null)
    const res = await pedirJson(`/api/teacher/classrooms/${grupoId}/assignments/${tarea.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dueAt: elegida.toISOString() }),
    })
    setGuardando(false)
    if ('error' in res) return setError(legible(res.error, T.noSePudo))
    alGuardar((cerrada ? T.reabierta : T.cambiada)(tarea.title, fechaYHoraNumAR(elegida.toISOString())))
  }

  return (
    <Dialog open onOpenChange={(abre) => !abre && !guardando && alCerrar()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto rounded-lg border-borde sm:max-w-[440px]"
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          devolverElFoco()
        }}
      >
        <DialogTitle className="break-words text-texto">{T.titulo(tarea.title)}</DialogTitle>
        <DialogDescription className="text-texto-suave">
          {cerrada && `${seReabre} `}
          {T.detalle}
        </DialogDescription>
        <div>
          <CampoDeCierre
            id={`${id}-hasta`}
            valor={valor}
            desde={aValorLocal(tarea.opensAt)}
            ahora={ahora}
            atajo={atajo}
            // EQC12.4 · Con el año a medio escribir (0002, 0020…) todavía no se avisa.
            error={yaPaso && !valor.startsWith('0') ? T.yaPaso : error}
            onCambiar={(nuevo, clave) => {
              setValor(nuevo)
              setAtajo(clave)
              setError(null)
            }}
          />
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="secundario" disabled={guardando} onClick={alCerrar}>
            {cancelar}
          </Boton>
          <Boton disabled={guardando || !elegida || yaPaso} onClick={() => void guardar()}>
            {guardando && <Cargando />}
            {guardando ? T.guardando : T.guardar}
          </Boton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
