'use client'

import { useId, useState } from 'react'
import { AlertCircle, Check, CloudOff } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DIAGNOSTICO_TERMINADO as T, PANTALLA_DE_RESULTADOS as PR, SESION_VENCIDA } from '@/lib/textos'

/**
 * AD1: la pantalla final de un DIAGNÓSTICO. No es una nota: sin puntaje, sin
 * porcentaje, sin aciertos y sin racha. Sólo dice que se entregó y vuelve a
 * las tareas. El resultado lo ve la docente, tema por tema.
 */
export function DiagnosticoTerminado({
  alVolver,
  volverAEntrar,
  pendiente,
  enViaje = false,
  rechazo,
}: {
  alVolver: () => void
  /** EQD5.3 · La sesión venció y lo terminado quedó en el equipo: entrar de nuevo, acá mismo. */
  volverAEntrar?: () => void
  /** EQD3.1 · Todavía no se mandó: se dice eso y no se agradece. */
  pendiente?: { title: string; subtitle: string }
  /** El primer envío está en viaje: no se anuncia hasta saber cómo termina. */
  enViaje?: boolean
  /** EQD3.1 · El servidor no lo aceptó: el motivo. */
  rechazo?: string
}) {
  const idDelTitulo = useId()
  const entregado = !pendiente && !rechazo
  const [estuvoPendiente, setEstuvoPendiente] = useState(false)
  if (pendiente && !estuvoPendiente) setEstuvoPendiente(true)
  const Icono = pendiente ? CloudOff : rechazo ? AlertCircle : Check
  const anuncio = enViaje ? '' : pendiente ? pendiente.title : rechazo ? `${PR.noEntregada.titulo}. ${rechazo}` : estuvoPendiente ? T.entregada : ''
  return (
    <section aria-labelledby={idDelTitulo} className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <span className={`flex size-12 items-center justify-center rounded-full ${entregado ? 'bg-logrado-fondo text-logrado' : 'bg-superficie-tarjeta text-texto'}`}>
        <Icono aria-hidden="true" className="size-6" strokeWidth={TRAZO_ICONO} />
      </span>
      <h1 id={idDelTitulo} className="titulo-m text-texto">{pendiente?.title ?? (rechazo ? PR.noEntregada.titulo : T.titulo)}</h1>
      {pendiente && <p className="cuerpo-s text-texto-suave">{pendiente.subtitle}</p>}
      {entregado && (
        <>
          <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
          <p className="cuerpo-s text-texto-suave">{T.cuandoCierre}</p>
        </>
      )}
      {rechazo && <p className="cuerpo-s text-flojo">{rechazo}</p>}
      {/* Siempre montada: cada paso se anuncia una vez. */}
      <p role="status" className="sr-only">{anuncio}</p>
      {volverAEntrar && <Boton onClick={volverAEntrar}>{SESION_VENCIDA.accion}</Boton>}
      <Boton variante={volverAEntrar ? 'secundario' : undefined} onClick={alVolver}>{T.volver}</Boton>
    </section>
  )
}
