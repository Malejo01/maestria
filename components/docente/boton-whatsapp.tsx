'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { linkDeWhatsAppA } from '@/lib/mensajes-whatsapp'
import { MENSAJES_WHATSAPP } from '@/lib/textos'

const T = MENSAJES_WHATSAPP.botones

/**
 * AO5 · «WhatsApp» abre el chat con el mensaje ya escrito (con el número si se
 * conoce, sin él si no); «Copiar el mensaje» sirve a quien no tiene teléfono.
 * Nada se manda solo: el docente toca y manda.
 */
export function BotonWhatsApp({
  mensaje,
  telefono = null,
  etiqueta,
  para,
}: {
  mensaje: string
  telefono?: string | null
  /** Qué hace el botón («Recordarle», «Contarle cómo le fue»): va en el nombre accesible. */
  etiqueta: string
  /** A quién: lo lee el lector de pantalla cuando hay varios botones iguales. */
  para?: string
}) {
  const [estado, setEstado] = useState<'nada' | 'copiado' | 'fallo'>('nada')
  // El «copiado» vuelve solo a los 3 s, o enseguida si el mensaje cambia.
  useEffect(() => {
    if (estado === 'nada') return
    const espera = setTimeout(() => setEstado('nada'), 3000)
    return () => clearTimeout(espera)
  }, [estado])
  useEffect(() => setEstado('nada'), [mensaje])
  const nombre = para ? T.de(etiqueta, para) : etiqueta

  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensaje)
      setEstado('copiado')
    } catch {
      setEstado('fallo')
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Boton variante="secundario" asChild>
        <a href={linkDeWhatsAppA(mensaje, telefono)} target="_blank" rel="noopener noreferrer" aria-label={`${nombre} (${T.whatsapp})`}>
          <MessageCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {etiqueta}
        </a>
      </Boton>
      <Boton variante="secundario" onClick={() => void copiar()}>
        {estado === 'copiado' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
        {estado === 'copiado' ? T.copiado : estado === 'fallo' ? T.noSePudoCopiar : T.copiar}
        {para && <span className="sr-only">: {para}</span>}
      </Boton>
      <span role="status" className="sr-only">
        {estado === 'copiado' ? T.copiado : estado === 'fallo' ? T.noSePudoCopiar : ''}
      </span>
    </span>
  )
}
