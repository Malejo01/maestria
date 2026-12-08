'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { INSTITUCION as T } from '@/lib/textos'

/** BC2 · El botón «Sumarme» de la invitación. */
export function AceptarInvitacion({ token }: { token: string }) {
  const [estado, setEstado] = useState<'quieto' | 'sumando' | 'error' | 'ya_integra' | 'invalida'>('quieto')
  const [institucion, setInstitucion] = useState<string | null>(null)

  async function sumarme() {
    setEstado('sumando')
    try {
      const res = await fetch('/api/teacher/institucion/unirse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      if (res.ok) {
        const datos = (await res.json()) as { institucion: string }
        setInstitucion(datos.institucion)
        setEstado('quieto')
        return
      }
      setEstado(res.status === 409 ? 'ya_integra' : res.status === 410 ? 'invalida' : 'error')
    } catch {
      setEstado('error')
    }
  }

  if (institucion) {
    return (
      <div className="space-y-3" aria-live="polite">
        <p className="cuerpo-s text-texto">{T.unirse.listo(institucion)}</p>
        <Boton variante="principal" asChild>
          <Link href="/teacher">{T.unirse.irAlPanel}</Link>
        </Boton>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <Boton variante="principal" onClick={sumarme} disabled={estado === 'sumando'}>
        {estado === 'sumando' ? T.unirse.sumando : T.unirse.boton}
      </Boton>
      {estado === 'error' && <p role="alert" className="cuerpo-s text-texto">{T.unirse.error}</p>}
      {estado === 'ya_integra' && <p role="alert" className="cuerpo-s text-texto">{T.unirse.yaIntegra}</p>}
      {estado === 'invalida' && <p role="alert" className="cuerpo-s text-texto">{T.unirse.invalida.detalle}</p>}
    </div>
  )
}
