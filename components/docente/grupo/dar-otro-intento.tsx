'use client'

import { useId, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { CampoDeCierre } from '@/components/docente/campo-de-cierre'
import { aFecha, type ClaveDeAtajo } from '@/lib/fechas-de-tarea'
import { cierreYaPasado } from '@/lib/fecha-de-cierre'
import { fechaYHoraNumAR } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { FECHA_DE_LA_TAREA, OTRO_INTENTO as T } from '@/lib/textos'

/** EQE6.1 (J11) · Otro intento de esta tarea para un solo alumno; si ya venció, con su propia fecha. El resto del curso no cambia. */
export function DarOtroIntento({
  grupoId,
  tareaId,
  tarea,
  alumno,
  vencida: vencidaAlAbrir,
  alCerrar,
  alDar,
  devolverElFoco,
}: {
  grupoId: number
  tareaId: number
  tarea: string
  alumno: { userId: string; nombre: string; intentos: number }
  vencida: boolean
  alCerrar: () => void
  alDar: (aviso: string) => void
  devolverElFoco: () => void
}) {
  const id = useId()
  const [ahora] = useState(() => new Date())
  const [valor, setValor] = useState('')
  const [atajo, setAtajo] = useState<ClaveDeAtajo | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Pudo vencer con la planilla abierta: el servidor lo dice y aparece la fecha.
  const [vencioRecien, setVencioRecien] = useState(false)
  const vencida = vencidaAlAbrir || vencioRecien
  const elegida = vencida ? aFecha(valor) : null
  const yaPaso = cierreYaPasado(elegida, null, ahora, 0)

  async function dar() {
    if (guardando || (vencida && !elegida)) return
    if (cierreYaPasado(elegida, null, new Date(), 0)) return setError(FECHA_DE_LA_TAREA.yaPaso)
    setGuardando(true)
    setError(null)
    const res = await pedirJson<{ yaPodia?: boolean }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}/otro-intento`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: alumno.userId, ...(elegida ? { hasta: elegida.toISOString() } : {}) }),
    })
    setGuardando(false)
    if ('error' in res) {
      if (res.codigo === 'falta-hasta') setVencioRecien(true)
      return setError(res.error || T.noSePudo)
    }
    alDar(res.data?.yaPodia ? T.yaPodia(alumno.nombre) : T.listo(alumno.nombre, elegida ? fechaYHoraNumAR(elegida.toISOString()) : null))
  }

  const errorDelCampo = yaPaso && !valor.startsWith('0') ? FECHA_DE_LA_TAREA.yaPaso : error
  return (
    <Dialog open onOpenChange={(abre) => !abre && !guardando && alCerrar()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto rounded-lg border-borde sm:max-w-[440px]"
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          devolverElFoco()
        }}
      >
        <DialogTitle className="break-words text-texto">{T.titulo(alumno.nombre)}</DialogTitle>
        <DialogDescription className="text-texto-suave">{T.detalle(tarea, alumno.intentos > 0, vencida)}</DialogDescription>
        {vencida ? (
          <div>
            <CampoDeCierre
              id={`${id}-hasta`}
              valor={valor}
              ahora={ahora}
              atajo={atajo}
              error={errorDelCampo}
              onCambiar={(nuevo, clave) => {
                setValor(nuevo)
                setAtajo(clave)
                setError(null)
              }}
            />
          </div>
        ) : (
          error && (
            <p role="alert" className="cuerpo-s text-flojo">
              {error}
            </p>
          )
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="secundario" disabled={guardando} onClick={alCerrar}>
            {T.cancelar}
          </Boton>
          <Boton disabled={guardando || (vencida && (!elegida || yaPaso))} onClick={() => void dar()}>
            {guardando && <Cargando />}
            {guardando ? T.dando : T.dar}
          </Boton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
