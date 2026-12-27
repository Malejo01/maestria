'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { linkDeWhatsAppA } from '@/lib/mensajes-whatsapp'
import { MENSAJES_WHATSAPP } from '@/lib/textos'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'

const T = MENSAJES_WHATSAPP.botones

/** EQD3.4 · Con la letra al 200 % el texto no entraba en una fila: parte en renglones. */
const PARTE_EN_RENGLONES = 'max-w-full shrink whitespace-normal text-center'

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
  compacto = false,
  copiarAria,
  sinCopiar = false,
}: {
  mensaje: string
  telefono?: string | null
  /** Qué hace el botón («Recordarle», «Contarle cómo le fue»): va en el nombre accesible. */
  etiqueta: string
  /** A quién: lo lee el lector de pantalla cuando hay varios botones iguales. */
  para?: string
  /** AO7 · «Copiar» como ícono de 44 px con nombre accesible, para listas y barras de acciones. */
  compacto?: boolean
  /** AO7 · El nombre accesible del ícono (por defecto, «Copiar lo que le cuento»). */
  copiarAria?: string
  /** EQB23.1 · Solo el envío, cuando quien lo usa ya ofrece copiar otra cosa (el link). */
  sinCopiar?: boolean
}) {
  const [estado, setEstado] = useState<'nada' | 'copiado' | 'fallo'>('nada')
  // El «copiado» vuelve solo a los 3 s, o enseguida si el mensaje cambia.
  useEffect(() => {
    if (estado === 'nada') return
    const espera = setTimeout(() => setEstado('nada'), 3000)
    return () => clearTimeout(espera)
  }, [estado])
  const [mensajeVisto, setMensajeVisto] = useState(mensaje)
  if (mensajeVisto !== mensaje) {
    setMensajeVisto(mensaje)
    setEstado('nada')
  }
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
    <span className="inline-flex max-w-full flex-wrap items-center gap-2">
      <Boton variante="secundario" className={PARTE_EN_RENGLONES} asChild>
        <EnlaceExterno href={linkDeWhatsAppA(mensaje, telefono)} conIcono={false} aria-label={`${nombre} (${T.whatsapp})`}>
          <MessageCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {etiqueta}
        </EnlaceExterno>
      </Boton>
      {sinCopiar ? null : compacto ? (
        <Boton variante="icono" onClick={() => void copiar()} aria-label={copiarAria ?? T.copiarAria} title={copiarAria ?? T.copiarAria}>
          {estado === 'copiado' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
        </Boton>
      ) : (
        <Boton variante="secundario" className={PARTE_EN_RENGLONES} onClick={() => void copiar()}>
          {estado === 'copiado' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
          {estado === 'copiado' ? T.copiado : estado === 'fallo' ? T.noSePudoCopiar : T.copiar}
          {para && <span className="sr-only">: {para}</span>}
        </Boton>
      )}
      <span role="status" className="sr-only">
        {estado === 'copiado' ? T.copiado : estado === 'fallo' ? T.noSePudoCopiar : ''}
      </span>
    </span>
  )
}
