'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { Copy, MessageCircle } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useAvisoTemporal } from '@/hooks/use-aviso-temporal'
import type { CodigoDeDescuento } from '@/lib/codigos-descuento'
import { estadoDelCodigoDelLink, linkDelPrograma, mensajeParaWhatsApp } from '@/lib/programas-compartidos'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

/**
 * BR1 · El link de un programa publicado, con un campo para sumarle `&codigo=` y los botones de copiar
 * (el link solo, o el mensaje listo para WhatsApp). La región de estado está siempre montada.
 */
export function CompartirPrograma({ slug, nombre, base, codigos = null }: { slug: string; nombre: string; base: string; codigos?: CodigoDeDescuento[] | null }) {
  const idCodigo = useId()
  const idAyuda = useId()
  const [codigo, setCodigo] = useState('')
  const [aviso, setAviso] = useState('')
  const apagarAviso = useAvisoTemporal(2500)
  const link = linkDelPrograma(base, slug, codigo)
  const estadoDelCodigo = estadoDelCodigoDelLink(codigo, codigos, new Date())

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto)
      setAviso(T.compartir.copiado)
    } catch {
      setAviso(T.compartir.noSePudoCopiar)
    }
    apagarAviso(() => setAviso(''))
  }

  return (
    <section aria-labelledby="programa-compartir" className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <h2 id="programa-compartir" className="titulo-m text-texto">
        {T.compartir.titulo}
      </h2>
      <p className="cuerpo-s text-texto-suave">{T.compartir.detalle}</p>
      <div className="space-y-1">
        <label htmlFor={idCodigo} className="nota block font-semibold text-texto">
          {T.compartir.codigo}
        </label>
        <input
          id={idCodigo}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          aria-describedby={idAyuda}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="cuerpo-s min-h-11 w-full max-w-xs rounded-md border border-borde-control bg-superficie-tarjeta px-3 uppercase text-texto"
        />
        <p id={idAyuda} className="nota text-texto-suave">
          {T.compartir.codigoAyuda}
        </p>
        {/* Siempre montada: la línea aparece y cambia mientras se escribe. */}
        <p
          role="status"
          aria-live="polite"
          className={`cuerpo-s ${estadoDelCodigo?.tipo === 'aviso' ? 'font-semibold text-flojo' : 'text-texto-suave'}`}
          data-estado-del-codigo={estadoDelCodigo?.tipo ?? ''}
        >
          {estadoDelCodigo?.texto ?? ''}
        </p>
        <Link href="/admin/codigos" className="nota inline-flex min-h-11 items-center font-semibold text-accion hover:underline">
          {T.compartir.codigoVer}
        </Link>
      </div>
      <p className="nota font-semibold text-texto">{T.compartir.link}</p>
      <p className="cuerpo-s break-all rounded-md bg-superficie-base p-3 text-texto" data-link-del-programa>
        {link}
      </p>
      <div className="flex flex-wrap gap-3">
        <Boton variante="secundario" onClick={() => copiar(link)}>
          <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
          {T.compartir.copiarLink}
        </Boton>
        <Boton variante="secundario" onClick={() => copiar(mensajeParaWhatsApp({ nombre, link }))}>
          <MessageCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
          {T.compartir.copiarMensaje}
        </Boton>
      </div>
      <div role="status" aria-live="polite" className="nota text-texto-suave">
        {aviso}
      </div>
    </section>
  )
}
