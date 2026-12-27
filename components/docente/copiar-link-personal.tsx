'use client'

import { useState } from 'react'
import { Check, Link2 } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { urlDelLinkPersonal } from '@/lib/links-personales'
import { LINK_PERSONAL as T } from '@/lib/textos'

/**
 * BS0b1 · «Copiar link para {nombre}»: arma un link personal (30 días, se puede apagar) de UN alumno invitado y lo copia. Abierto en
 * otro navegador (el de WhatsApp, otro celular) reconoce al mismo alumno con sus tareas. El token se muestra una sola vez: cada toque
 * crea uno nuevo. Solo se dibuja si el servidor dijo que la 075 está (la ficha lee `linkPersonal`).
 *
 * `alCrear` le pasa el link a quien lo quiera usar (la ficha lo pone en el mensaje de WhatsApp de la tarea).
 */
export function CopiarLinkPersonal({
  classroomId,
  userId,
  nombre,
  alCrear,
  alApagar,
}: {
  classroomId: number
  userId: string
  nombre: string
  alCrear?: (link: string) => void
  /** EQC8.5: los links quedaron apagados: quien recordaba uno lo olvida. */
  alApagar?: () => void
}) {
  const [estado, setEstado] = useState<'nada' | 'armando' | 'copiado' | 'error'>('nada')
  const [dias, setDias] = useState<number | null>(null)
  const [apagado, setApagado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [apagando, setApagando] = useState(false)

  async function copiar() {
    setEstado('armando')
    setApagado(false)
    const respuesta = await pedirJson<{ token: string; dias: number }>('/api/teacher/links-personales', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classroomId, userId }),
    })
    if (!('data' in respuesta)) {
      setEstado('error')
      return
    }
    const link = urlDelLinkPersonal(window.location.origin, respuesta.data.token)
    setDias(respuesta.data.dias)
    alCrear?.(link)
    try {
      await navigator.clipboard.writeText(link)
      setEstado('copiado')
    } catch {
      setEstado('error')
    }
  }

  async function apagar() {
    if (apagando) return
    setApagando(true)
    const respuesta = await pedirJson<{ revocados: number }>('/api/teacher/links-personales', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classroomId, userId }),
    })
    setApagando(false)
    setConfirmando(false)
    if ('data' in respuesta) {
      setApagado(true)
      setEstado('nada')
      alApagar?.()
    } else {
      setEstado('error')
    }
  }

  return (
    <span className="inline-flex min-w-0 max-w-full flex-col gap-1" data-link-personal="">
      <span className="inline-flex flex-wrap items-center gap-2">
        <Boton
          variante="secundario"
          // EQC10.3: con un nombre largo parte en renglones en vez de cortarse.
          className="h-auto min-h-11 min-w-0 max-w-full shrink whitespace-normal py-2 text-left [overflow-wrap:anywhere]"
          onClick={() => void copiar()}
          disabled={estado === 'armando'}
          title={T.ayuda}
        >
          {estado === 'armando' ? <Cargando /> : estado === 'copiado' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Link2 aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
          {estado === 'armando' ? T.copiando : T.copiar(nombre)}
        </Boton>
        {(estado === 'copiado' || apagado) && (
          <button type="button" className="nota text-texto-suave underline underline-offset-2" onClick={() => setConfirmando(true)} hidden={apagado}>
            {T.apagar(nombre)}
          </button>
        )}
      </span>
      <ConfirmarAccion
        abierto={confirmando}
        titulo={T.apagarTitulo(nombre)}
        detalle={T.apagarDetalle}
        textoConfirmar={T.apagarConfirmar}
        textoCancelar={T.apagarCancelar}
        textoOcupado={T.apagando}
        ocupado={apagando}
        alConfirmar={() => void apagar()}
        alCancelar={() => setConfirmando(false)}
      />
      <span role="status" className="nota text-texto-suave">
        {estado === 'copiado' && dias !== null ? `${T.copiado} ${T.copiadoDetalle(dias)}` : apagado ? T.apagados : ''}
      </span>
      {estado === 'error' && (
        <span role="alert" className="nota text-flojo">
          {T.error}
        </span>
      )}
    </span>
  )
}
