'use client'

import { Check, CloudOff, AlertCircle } from 'lucide-react'
import { Cargando } from '@/components/sistema/cargando'
import { GUARDADO_DEL_RESULTADO as T, SESION_VENCIDA } from '@/lib/textos'
import type { EstadoDeGuardado } from '@/lib/guardado-pendiente'

/**
 * M1: en la pantalla de resultados, si el intento llegó al servidor.
 * Guardando… / Guardado / Sin conexión: lo guardamos apenas vuelva internet.
 */
export function EstadoDelGuardado({
  estado,
  onReintentar,
  invitado = false,
  conCierre = false,
  cerro = false,
}: {
  estado: EstadoDeGuardado | undefined
  onReintentar?: () => void
  /** LS479b · Un invitado no tiene cuenta a la que volver: no se le promete que se mande solo. */
  invitado?: boolean
  /** La tarea tiene fecha: la promesa de mandarla vale hasta el cierre. */
  conCierre?: boolean
  /** EQD4.4 · La tarea ya cerró. */
  cerro?: boolean
}) {
  // LS118b · La región viva está siempre montada (vacía no ocupa lugar) y el estado entra adentro: una región que nace con el
  // texto no se anuncia.
  return (
    <div role="status" aria-live="polite" className="empty:sr-only">
      {estado && <Guardado estado={estado} onReintentar={onReintentar} invitado={invitado} conCierre={conCierre} cerro={cerro} />}
    </div>
  )
}

function Guardado({ estado, onReintentar, invitado, conCierre, cerro }: { estado: EstadoDeGuardado; onReintentar?: () => void; invitado: boolean; conCierre: boolean; cerro: boolean }) {
  return (
    <div className="cuerpo-s flex flex-wrap items-center justify-center gap-2 text-center">
      {estado.tipo === 'guardando' && (
        <span className="flex items-center gap-2 text-texto-suave">
          <Cargando /> {T.guardando}
        </span>
      )}
      {estado.tipo === 'guardado' && (
        <span className="flex items-center gap-1.5 text-logrado">
          <Check className="h-4 w-4" aria-hidden="true" /> {T.guardado}
        </span>
      )}
      {estado.tipo === 'sin-conexion' && (
        <>
          <span className="flex items-center gap-1.5 text-texto">
            <CloudOff className="h-4 w-4" aria-hidden="true" /> {T.sinConexion}
          </span>
          {onReintentar && (
            <button type="button" onClick={onReintentar} className="font-semibold text-accion underline underline-offset-2">
              {T.reintentar}
            </button>
          )}
        </>
      )}
      {estado.tipo === 'sesion-vencida' && (
        <span className="flex items-center gap-1.5 text-texto">
          <CloudOff className="h-4 w-4" aria-hidden="true" /> {cerro ? SESION_VENCIDA.tareaCerrada(1) : invitado ? T.sesionVencidaInvitado : conCierre ? T.sesionVencidaConCierre : T.sesionVencida}
        </span>
      )}
      {estado.tipo === 'de-otra-cuenta' && (
        <span className="flex items-center gap-1.5 text-texto">
          <CloudOff className="h-4 w-4" aria-hidden="true" /> {T.deOtraCuenta}
        </span>
      )}
      {estado.tipo === 'error' && (
        <span className="flex items-center gap-1.5 text-flojo">
          <AlertCircle className="h-4 w-4" aria-hidden="true" /> {T.error(estado.mensaje)}
        </span>
      )}
    </div>
  )
}
