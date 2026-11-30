'use client'

import { useRef, useState } from 'react'
import { MAILS_DOCENTE } from '@/lib/textos'
import { noLeLlegaNingunMail, PREFERENCIAS, type Preferencia, type Preferencias } from '@/lib/email/tipos'

const T = MAILS_DOCENTE.avisos

type Estado = 'quieto' | 'guardando' | 'guardado' | 'error'

/**
 * AI1 · Los tres interruptores de /cuenta/avisos. Cada uno es una casilla con su
 * etiqueta (se activa con el teclado, el foco se ve) y guarda al tocarla. Si
 * no se puede guardar, vuelve a como estaba y lo dice.
 */
export function InterruptoresDeAvisos({ inicial, deshabilitado = false }: { inicial: Preferencias; deshabilitado?: boolean }) {
  const [prefs, setPrefs] = useState<Preferencias>(inicial)
  const [estado, setEstado] = useState<Estado>('quieto')
  const pedido = useRef(0)

  async function cambiar(clave: Preferencia, valor: boolean) {
    const anterior = prefs
    const numero = ++pedido.current
    // Prender cualquiera levanta la baja total (lo mismo que hace el servidor).
    setPrefs({ ...prefs, [clave]: valor, bajaTotalEl: valor ? null : prefs.bajaTotalEl })
    setEstado('guardando')
    try {
      const res = await fetch('/api/cuenta/avisos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [clave]: valor }),
      })
      if (!res.ok) throw new Error('no se guardó')
      const cuerpo = (await res.json()) as { preferencias?: Preferencias }
      if (numero !== pedido.current) return
      if (cuerpo.preferencias) setPrefs(cuerpo.preferencias)
      setEstado('guardado')
    } catch {
      if (numero !== pedido.current) return
      setPrefs(anterior)
      setEstado('error')
    }
  }

  return (
    <div className="space-y-4">
      {prefs.bajaTotalEl && <p className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-4 text-texto">{T.bajaTotal}</p>}
      <fieldset className="space-y-3">
        <legend className="titulo-s mb-3 text-texto">{T.grupo}</legend>
        {PREFERENCIAS.map((clave) => {
          const id = `aviso-${clave}`
          const textos = T.interruptores[clave]
          return (
            <label
              key={clave}
              htmlFor={id}
              className={`flex min-h-11 items-start gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foco ${deshabilitado ? 'opacity-60' : 'cursor-pointer'}`}
            >
              <input
                id={id}
                type="checkbox"
                role="switch"
                disabled={deshabilitado}
                checked={prefs[clave] && !prefs.bajaTotalEl}
                onChange={(e) => void cambiar(clave, e.target.checked)}
                aria-describedby={`${id}-detalle`}
                className="mt-1 size-5 shrink-0 accent-accion"
              />
              <span className="space-y-1">
                <span className="cuerpo-s block font-bold text-texto">{textos.titulo}</span>
                <span id={`${id}-detalle`} className="cuerpo-s block text-texto-suave">
                  {textos.detalle}
                </span>
              </span>
            </label>
          )
        })}
      </fieldset>
      {noLeLlegaNingunMail(prefs) && (
        <p role="status" className="cuerpo-s font-semibold text-texto" data-ningun-mail>
          {T.ningunMail}
        </p>
      )}
      <p role="status" className="nota min-h-5 text-texto-suave">
        {estado === 'guardando' && T.guardando}
        {estado === 'guardado' && T.guardado}
        {estado === 'error' && <span className="text-texto">{T.noSeGuardo}</span>}
      </p>
    </div>
  )
}
