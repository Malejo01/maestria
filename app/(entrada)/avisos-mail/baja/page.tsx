import type { Metadata } from 'next'
import Link from 'next/link'
import { AccionesDeBaja } from '@/components/avisos-mail/acciones-de-baja'
import { Boton } from '@/components/sistema/boton'
import { leerBaja } from '@/lib/email/baja'
import { tieneLa054 } from '@/lib/email/preferencias-server'
import { MAILS_DOCENTE } from '@/lib/textos'

const T = MAILS_DOCENTE.baja

export const dynamic = 'force-dynamic'
// El token va en la URL: que no viaje en el Referer ni se indexe.
export const metadata: Metadata = { title: T.pregunta('todo'), robots: { index: false, follow: false }, referrer: 'no-referrer' }

/**
 * AI1 · El link «No quiero recibir estos mails». Abrirlo NO escribe nada (los
 * escáneres de los clientes de mail abren los links): pregunta y da de baja con
 * un botón (POST /api/avisos-mail/baja, con el mismo token firmado, sin login).
 * Apaga sólo ese tipo; después ofrece volver atrás o pedir que no llegue ningún mail.
 */
export default async function BajaDeMailsPage({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const { t } = await searchParams
  const token = Array.isArray(t) ? t[0] : t
  const leido = leerBaja(token)

  if (!leido.ok || !token) {
    return (
      <div className="w-full max-w-md space-y-4" data-baja-invalida>
        <h1 className="titulo-l text-texto">{T.linkVencido}</h1>
        <p className="cuerpo-s text-texto-suave">{T.linkVencidoDetalle}</p>
        <Boton asChild>
          <Link href="/cuenta/avisos">{T.entrar}</Link>
        </Boton>
      </div>
    )
  }

  let disponible = false
  try {
    disponible = await tieneLa054()
  } catch {
    disponible = false
  }
  if (!disponible) {
    return (
      <div className="w-full max-w-md space-y-3" data-baja-no-disponible>
        <h1 className="titulo-l text-texto">{T.sinDisponible}</h1>
      </div>
    )
  }

  return (
    <div className="w-full max-w-md" data-baja-lista>
      <AccionesDeBaja token={token} tipo={leido.tipo} />
    </div>
  )
}
