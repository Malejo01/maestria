import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { InterruptoresDeAvisos } from '@/components/cuenta/interruptores-de-avisos'
import { getTeacherViewer } from '@/lib/auth-session'
import { avisoDeLaCuenta } from '@/lib/email/avisos-de-la-cuenta'
import { leerPreferencias, tieneEmailVerificado, tieneLa054 } from '@/lib/email/preferencias-server'
import { PREFERENCIAS_POR_DEFECTO, type Preferencias } from '@/lib/email/tipos'
import { emailDisponible } from '@/lib/ingreso-email'
import { MAILS_DOCENTE } from '@/lib/textos'

const T = MAILS_DOCENTE.avisos

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: T.titulo }

/**
 * AI1 · /cuenta/avisos: qué mails le llegan al docente (bienvenida, resumen de
 * los lunes, «tu alumno practicó»). Apagar uno no apaga la campanita.
 *
 * Las preferencias dependen sólo de la migración 054: con los mails apagados
 * (variable o Resend) los interruptores funcionan igual y se guardan, con el
 * aviso «Por ahora no mandamos mails». Sin la 054 quedan deshabilitados.
 * Sin email verificado dice qué falta.
 */
export default async function AvisosDeLaCuentaPage() {
  const viewer = await getTeacherViewer()
  if (!viewer) redirect('/')

  let preferencias: Preferencias = { ...PREFERENCIAS_POR_DEFECTO }
  let conMigracion = false
  let verificado = true
  try {
    conMigracion = await tieneLa054()
    if (conMigracion) {
      // LS489: las dos lecturas juntas, después de saber que existe la migración.
      ;[preferencias, verificado] = await Promise.all([leerPreferencias(viewer.id), tieneEmailVerificado(viewer.id)])
    }
  } catch {
    conMigracion = false
  }
  const enviando = process.env.MAESTRIA_MAILS_ACTIVOS === '1' && emailDisponible()
  const aviso = avisoDeLaCuenta({ conMigracion, enviando, verificado })

  return (
    // El padding de abajo deja pasar la barra inferior del celular por encima del último interruptor.
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 pb-28 pt-8 sm:px-6 md:pb-8" data-cuenta-avisos>
      <Link href="/teacher" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
        {T.volver}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle(viewer.email)}</p>
      </header>
      {aviso === 'no-disponible' && (
        <section role="status" className="space-y-1 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-avisos-no-disponible>
          <h2 className="titulo-s text-texto">{T.noDisponible}</h2>
          <p className="cuerpo-s text-texto-suave">{T.noDisponibleDetalle}</p>
        </section>
      )}
      {(aviso === 'apagados' || aviso === 'apagados-y-sin-verificar') && (
        <section role="status" className="space-y-1 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-avisos-apagados>
          <h2 className="titulo-s text-texto">{T.apagados}</h2>
          <p className="cuerpo-s text-texto-suave">{aviso === 'apagados' ? T.apagadosDetalle : T.sinEmailVerificado}</p>
        </section>
      )}
      {aviso === 'sin-verificar' && <p className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-4 text-texto">{T.sinEmailVerificadoCorto}</p>}
      <InterruptoresDeAvisos inicial={preferencias} deshabilitado={!conMigracion} />
    </div>
  )
}
