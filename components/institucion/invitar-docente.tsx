'use client'

import { ZONA_AR } from '@/lib/fecha-ar'
import { useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { INSTITUCION as T } from '@/lib/textos'

/** BC2 · La coordinación genera un link de invitación. El token se muestra una vez. */
export function InvitarDocente() {
  const [estado, setEstado] = useState<'quieto' | 'generando' | 'error' | 'tope'>('quieto')
  const [link, setLink] = useState<{ url: string; vence: string } | null>(null)
  const [copiado, setCopiado] = useState(false)

  async function generar() {
    setEstado('generando')
    setCopiado(false)
    try {
      const res = await fetch('/api/teacher/institucion/invitaciones', { method: 'POST' })
      if (res.status === 409) {
        setLink(null)
        setEstado('tope')
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      const datos = (await res.json()) as { token: string; venceEl: string }
      setLink({
        url: `${window.location.origin}/teacher/institucion/unirse/${datos.token}`,
        vence: new Date(datos.venceEl).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: ZONA_AR }),
      })
      setEstado('quieto')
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
    } catch {
      setCopiado(false)
    }
  }

  return (
    <section aria-labelledby="invitar-docente" className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-invitar-docente>
      <h2 id="invitar-docente" className="titulo-s text-texto">{T.invitar.titulo}</h2>
      <p className="cuerpo-s text-texto-suave">{T.invitar.detalle}</p>
      <Boton variante="secundario" className="self-start" onClick={generar} disabled={estado === 'generando'}>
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
            readOnly
            value={link.url}
            aria-label={T.invitar.copiar}
            onFocus={(e) => e.currentTarget.select()}
            className="cuerpo-s min-h-11 w-full rounded-md border border-borde-fuerte bg-superficie-base px-3 text-texto"
          />
          <p className="nota text-texto-suave">{T.invitar.vence(link.vence)}</p>
          <Boton variante="principal" onClick={copiar}>{copiado ? T.invitar.copiado : T.invitar.copiar}</Boton>
        </div>
      )}
      </div>
    </section>
  )
}
