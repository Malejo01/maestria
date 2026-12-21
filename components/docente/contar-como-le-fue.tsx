'use client'

import { useId, useState } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { useAvisoTemporal } from '@/hooks/use-aviso-temporal'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { linkDeWhatsAppA } from '@/lib/mensajes-whatsapp'
import { MENSAJES_WHATSAPP } from '@/lib/textos'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'

const T = MENSAJES_WHATSAPP.dialogo

/**
 * BM2b · «Contarle cómo le fue»: antes de abrir WhatsApp se ve el mensaje, editable, con «Copiar» y «Abrir WhatsApp»
 * (como en «Mandar la tarea»). Nada se manda solo. El texto vuelve al armado cada vez que se abre.
 */
export function ContarComoLeFue({ mensaje, telefono = null, etiqueta, para }: { mensaje: string; telefono?: string | null; etiqueta: string; para?: string }) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState(mensaje)
  const [copiado, setCopiado] = useState<'nada' | 'si' | 'fallo'>('nada')
  const apagarAviso = useAvisoTemporal(2000)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado('si')
      apagarAviso(() => setCopiado('nada'))
    } catch {
      setCopiado('fallo')
    }
  }

  return (
    <>
      <Boton
        variante="secundario"
        aria-label={para ? `${etiqueta}: ${para}` : undefined}
        onClick={() => {
          setTexto(mensaje)
          setCopiado('nada')
          setAbierto(true)
        }}
      >
        <MessageCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {etiqueta}
      </Boton>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-w-lg" data-contar-como-le-fue>
          <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.detalle}</DialogDescription>
          <div>
            <label htmlFor={`${id}-mensaje`} className="nota mb-2 block font-semibold text-texto-suave">
              {T.mensaje}
            </label>
            <textarea autoComplete="off"
              id={`${id}-mensaje`}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={5}
              className="cuerpo-s min-h-28 w-full rounded-md border border-borde-control bg-superficie-tarjeta p-3 text-texto"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Boton variante="secundario" onClick={() => void copiar()}>
              {copiado === 'si' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
              {copiado === 'si' ? T.copiado : T.copiar}
            </Boton>
            <Boton asChild>
              <EnlaceExterno href={linkDeWhatsAppA(texto, telefono)}>
                {T.abrir}
              </EnlaceExterno>
            </Boton>
            <Boton variante="secundario" onClick={() => setAbierto(false)}>
              {T.cerrar}
            </Boton>
          </div>
          {copiado === 'fallo' && (
            <p className="nota text-flojo" role="alert">
              {T.noSeCopio}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
