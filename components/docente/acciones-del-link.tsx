'use client'

import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { useOrigen } from '@/hooks/use-origen'
import { primerNombreDe } from '@/lib/nombres-cortos'
import { ONBOARDING_DOCENTE } from '@/lib/textos'
import { cn } from '@/lib/utils'

const L = ONBOARDING_DOCENTE.link

/**
 * EQB23.1 · «Mandarle el link» y «Copiar el link» de quien todavía no entró: se le reenvía, sin abrir su pantalla.
 * Es el link de la materia, el mismo que da «Agregar alumno».
 */
export function AccionesDelLink({
  nombre,
  codigo,
  mensaje,
}: {
  nombre: string
  codigo: string
  /** EQB25.1 · El mensaje de «Mandarle el link», si no es el genérico (ya trae el link). «Copiar el link» no cambia. */
  mensaje?: string
}) {
  const [estado, setEstado] = useState<'nada' | 'copiado' | 'fallo'>('nada')
  const origen = useOrigen()
  const link = `${origen}/aula/${codigo}`
  const primero = primerNombreDe(nombre).trim() || nombre
  // Como «Mandarle el link»: a los 3 s el botón vuelve a decir «Copiar el link».
  useEffect(() => {
    if (estado !== 'copiado') return
    const t = window.setTimeout(() => setEstado('nada'), 3000)
    return () => window.clearTimeout(t)
  }, [estado])

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setEstado('copiado')
    } catch {
      setEstado('fallo')
    }
  }

  return (
    // EQB21.2 · Sin el dominio todavía (servidor e hidratación) ocupa su lugar pero no se ve ni se toca.
    <span className={cn('flex flex-wrap items-center gap-2', !origen && 'invisible')} data-acciones-del-link>
      <BotonWhatsApp sinCopiar etiqueta={L.whatsApp} para={nombre} mensaje={mensaje ?? L.mensajeWhatsApp(primero, link)} />
      <Boton variante="secundario" onClick={() => void copiar()}>
        {estado === 'copiado' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
        <span aria-live="polite">{estado === 'copiado' ? L.copiado : L.copiar}</span>
        <span className="sr-only">: {nombre}</span>
      </Boton>
      {estado === 'fallo' && (
        <span role="alert" className="nota w-full break-all text-flojo">
          {L.noSeCopio} {link}
        </span>
      )}
    </span>
  )
}
