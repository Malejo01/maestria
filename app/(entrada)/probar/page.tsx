import Link from 'next/link'
import { Logo } from '@/components/sistema/logo'
import { NIVELES_DE_MUESTRA, segmentoDeNivel } from '@/lib/muestra'
import { PRACTICA_SIN_CUENTA, TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.probar }

const T = PRACTICA_SIN_CUENTA.muestra

/**
 * AG8: «Probá cómo es». Pública, sin cuenta y sin IA: se elige un nivel y se
 * resuelven cinco preguntas fijas con las mismas pantallas de respuesta que
 * usan los alumnos.
 */
export default function ProbarPage() {
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-6">
      <Logo />
      <div className="flex flex-col gap-2 text-center">
        <h1 className="titulo-l text-balance text-texto">{T.titulo}</h1>
        <p className="cuerpo text-pretty text-texto-suave">{T.bajada}</p>
      </div>
      <ul role="list" className="flex w-full flex-col gap-3">
        {NIVELES_DE_MUESTRA.map((nivel) => (
          <li key={nivel}>
            <Link
              href={`/probar/${segmentoDeNivel(nivel)}`}
              className="flex min-h-11 flex-col gap-0.5 rounded-lg border border-borde bg-superficie-tarjeta p-4 transition-colors hover:border-borde-fuerte"
            >
              <span className="cuerpo font-bold text-texto">{T.niveles[nivel].titulo}</span>
              <span className="cuerpo-s text-texto-suave">{T.niveles[nivel].detalle}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="nota text-center text-texto-suave">{T.sinGuardar}</p>
      <noscript>
        <p className="cuerpo-s text-center font-semibold text-texto">{T.sinJs}</p>
      </noscript>
      <Link href="/" className="cuerpo-s font-semibold text-texto underline underline-offset-4">
        {T.volver}
      </Link>
    </div>
  )
}
