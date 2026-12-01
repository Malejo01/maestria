'use client'

import { useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import type { TipoDeBaja } from '@/lib/email/baja'
import { MAILS_DOCENTE } from '@/lib/textos'

const T = MAILS_DOCENTE.baja

type Estado = 'pregunta' | 'guardando' | 'baja' | 'volvio' | 'todo' | 'error'
type Accion = 'baja' | 'volver' | 'todo'

/**
 * AI1 · La pantalla de la baja. Abrir el link NO da de baja a nadie (los
 * escáneres de los clientes de mail abren los links): primero pregunta, y la
 * baja se da con un botón (POST). Ya dada, ofrece volver atrás o pedir que no
 * llegue ningún mail. El token del link autoriza todo; el servidor saca al
 * docente del token, no de acá.
 */
export function AccionesDeBaja({ token, tipo }: { token: string; tipo: TipoDeBaja }) {
  const [estado, setEstado] = useState<Estado>('pregunta')
  // El estado al que se vuelve si el pedido falla (y dónde se muestran los botones mientras se guarda).
  const [desde, setDesde] = useState<Exclude<Estado, 'guardando' | 'error'>>('pregunta')

  async function pedir(accion: Accion) {
    setEstado('guardando')
    try {
      const res = await fetch(`/api/avisos-mail/baja?t=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(accion === 'baja' ? {} : { accion }),
      })
      if (!res.ok) {
        setEstado('error')
        return
      }
      const nuevo = accion === 'baja' ? 'baja' : accion === 'volver' ? 'volvio' : 'todo'
      setDesde(nuevo)
      setEstado(nuevo)
    } catch {
      setEstado('error')
    }
  }

  const ocupado = estado === 'guardando'
  const mira = estado === 'guardando' || estado === 'error' ? desde : estado
  const titulo = mira === 'baja' ? (tipo === 'todo' ? T.listoTodo : T.listoDe(tipo)) : mira === 'todo' ? T.listoTodo : mira === 'volvio' ? T.volvioListo : T.pregunta(tipo)

  return (
    <div className="space-y-5" data-baja-estado={estado}>
      <header className="space-y-2">
        <h1 className="titulo-l text-texto" role="status">
          {titulo}
        </h1>
        <p className="cuerpo-s text-texto-suave">{mira === 'pregunta' ? T.preguntaDetalle : T.detalle}</p>
        {estado === 'error' && <p className="cuerpo-s text-texto">{T.sinDisponible}</p>}
        {ocupado && <p className="nota text-texto-suave">{T.guardando}</p>}
      </header>

      {mira === 'pregunta' && (
        <Boton disabled={ocupado} onClick={() => void pedir('baja')}>
          {T.darmeDeBaja}
        </Boton>
      )}

      {(mira === 'baja' || mira === 'todo') && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Boton variante="secundario" disabled={ocupado} onClick={() => void pedir('volver')}>
            {T.volver}
          </Boton>
          {mira === 'baja' && tipo !== 'todo' && (
            <Boton variante="secundario" disabled={ocupado} onClick={() => void pedir('todo')}>
              {T.ningunMail}
            </Boton>
          )}
        </div>
      )}
    </div>
  )
}
