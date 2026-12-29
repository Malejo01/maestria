'use client'

import { fechaLargaAR } from '@/lib/fecha-ar'
import { useEffect, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { INSTITUCION as T } from '@/lib/textos'

/**
 * DE3 · El origen con el que se arma el link: el que llega solo si es `https://` o coincide con el de la ventana; si no
 * (por ejemplo un `http://localhost` que cayó de `urlDelPedido`), el de la ventana.
 */
export function origenDelLink(origen: string | undefined, ventana: string): string {
  if (origen && (/^https:\/\//.test(origen) || origen === ventana)) return origen
  return ventana
}

/** BC2 · La coordinación genera un link de invitación. El token se muestra una vez. */
export function InvitarDocente({
  endpoint = '/api/teacher/institucion/invitaciones',
  idDelTitulo,
  alGenerar,
  origen,
}: {
  /** CW1 · El admin genera el link por su propia ruta. Por defecto, la de la coordinación. */
  endpoint?: string
  /** El id del título para `aria-labelledby`: distinto si hubiera dos en la página. */
  idDelTitulo?: string
  /** CW7 · Se llama después de un POST que salió bien (el admin recarga su lista de invitaciones sin usar). */
  alGenerar?: () => void
  /** DE3 · El origen con el que se arma el link. Sin él, el de esta ventana. */
  origen?: string
} = {}) {
  const [estado, setEstado] = useState<'quieto' | 'generando' | 'error' | 'tope'>('quieto')
  const [link, setLink] = useState<{ url: string; vence: string } | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [noSeCopio, setNoSeCopio] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const botonDeGenerar = useRef<HTMLButtonElement>(null)
  // L37 (C514) · Si falló, el botón estuvo deshabilitado y el foco cayó al body: vuelve a él, salvo que ya esté en otro control.
  useEffect(() => {
    if (estado !== 'error' && estado !== 'tope') return
    const activo = document.activeElement
    if (!activo || activo === document.body) botonDeGenerar.current?.focus()
  }, [estado])
  // DE3 · «Generando…» deja el botón deshabilitado y el foco caía al body: cuando el link llega, el foco va al campo.
  useEffect(() => {
    if (!link) return
    campo.current?.focus()
    campo.current?.select()
  }, [link])

  async function generar() {
    setEstado('generando')
    setCopiado(false)
    setNoSeCopio(false)
    try {
      const res = await fetch(endpoint, { method: 'POST' })
      if (res.status === 409) {
        setLink(null)
        setEstado('tope')
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      const datos = (await res.json()) as { token: string; venceEl: string }
      setLink({
        url: `${origenDelLink(origen, window.location.origin)}/teacher/institucion/unirse/${datos.token}`,
        vence: fechaLargaAR(datos.venceEl),
      })
      setEstado('quieto')
      alGenerar?.()
    } catch {
      setLink(null)
      setEstado('error')
    }
  }

  async function copiar() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      setCopiado(true)
      setNoSeCopio(false)
    } catch {
      setCopiado(false)
      setNoSeCopio(true)
      campo.current?.focus()
      campo.current?.select()
    }
  }

  return (
    <section aria-labelledby={idDelTitulo ?? 'invitar-docente'} className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-invitar-docente>
      <h2 id={idDelTitulo ?? 'invitar-docente'} className="cuerpo-l text-texto">{T.invitar.titulo}</h2>
      <p className="cuerpo-s text-texto-suave">{T.invitar.detalle}</p>
      <Boton ref={botonDeGenerar} variante="secundario" className="self-start" onClick={generar} disabled={estado === 'generando'}>
        {estado === 'generando' ? T.invitar.generando : T.invitar.boton}
      </Boton>
      {estado === 'error' && <p role="alert" className="cuerpo-s text-texto">{T.invitar.error}</p>}
      {estado === 'tope' && <p role="alert" className="cuerpo-s text-texto">{T.invitar.tope}</p>}
      {/* LS118b · La región viva está siempre montada (vacía no ocupa lugar) y el link entra adentro: una región que nace con el texto no se anuncia. */}
      <div aria-live="polite" className="empty:sr-only">
      {link && (
        <div className="space-y-2">
          <p className="cuerpo-s text-texto">{T.invitar.listo}</p>
          <input
            ref={campo}
            readOnly
            value={link.url}
            aria-label={T.invitar.copiar}
            onFocus={(e) => e.currentTarget.select()}
            className="cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-base px-3 text-texto"
          />
          <p className="nota text-texto-suave">{T.invitar.vence(link.vence)}</p>
          <Boton variante="principal" onClick={copiar}>{copiado ? T.invitar.copiado : T.invitar.copiar}</Boton>
          {noSeCopio && <p className="cuerpo-s text-texto">{T.noPudimosCopiar}</p>}
        </div>
      )}
      </div>
    </section>
  )
}
