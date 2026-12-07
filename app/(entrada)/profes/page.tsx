import { hayVideo } from '@/components/profes/hay-video'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { Logo } from '@/components/sistema/logo'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { TarjetaDeEjemplo } from '@/components/profes/tarjeta-de-ejemplo'
import { VideoDelReel } from '@/components/profes/video-del-reel'
import { EmpezarProfes } from '@/components/entrada/empezar-profes'
import { ALUMNOS_POR_BLOQUE, cupoGratis, formatearPesos, precioMensual } from '@/lib/planes'
import { linkDeWhatsApp } from '@/lib/precios'
import { PixelDeMeta } from '@/components/publico/pixel-de-meta'
import { PROFES as T } from '@/lib/textos'

/**
 * Tandas AA3 + AB2 · /profes: la página a la que llega el docente desde el
 * anuncio de Meta (`/profes?origen=meta&ref=AD-<nombre>`).
 *
 * Corta y para el celular: título, bajada, tres puntos y un botón, sin hacer
 * scroll de más. Es estática a propósito (Lighthouse en celular ≥ 85): se arma
 * en el build, con el precio del bloque y el número de WhatsApp de ese
 * momento, y el `origen`/`ref` de la URL los suma el botón en el navegador.
 *
 * AU1: tarjeta de ejemplo en código, tres capturas reales y el video
 * `public/profes/reel.mp4` (componente cliente: se carga al verse, sin
 * autorreproducción con movimiento reducido). Todo lo pesado va debajo del
 * pliegue y diferido. Si el mp4 no está, se muestra sólo el póster.
 */
export const dynamic = 'force-static'

export const metadata: Metadata = {
  title: 'Empezá gratis con 2 alumnos | MaestrIA',
  description: T.descripcion,
  openGraph: { title: 'Empezá gratis con 2 alumnos', description: T.descripcion },
}

const POSTER = '/profes/reel-poster.webp'
const PANTALLAS = [
  // AU1: capturas reales de staging con datos ficticios (scripts/qa/medios-profes.ts); el tamaño es el del archivo.
  { clave: 'paraHoy', src: '/profes/para-hoy.webp', ancho: 1280, alto: 1100 },
  { clave: 'revision', src: '/profes/revision.webp', ancho: 1280, alto: 1100 },
  { clave: 'enVivo', src: '/profes/en-vivo.webp', ancho: 1280, alto: 1000 },
] as const
const VIDEO = '/profes/reel.mp4'

export default function ProfesPage() {
  const gratis = cupoGratis()
  const bloque = precioMensual(1)
  const whatsapp = linkDeWhatsApp(T.mensajeCargamelo)
  const video = hayVideo()

  return (
    <div className="flex w-full max-w-xl flex-col gap-6" data-profes>
      <PixelDeMeta pixelId={process.env.META_PIXEL_ID} />
      <header className="flex flex-col items-center gap-3 text-center">
        <Logo />
        <h1 className="titulo-l text-balance text-texto">{T.titulo(gratis)}</h1>
        <p className="cuerpo-l font-semibold text-texto">{T.bajada}</p>
      </header>

      <ol className="flex flex-col gap-3" aria-label={T.titulo(gratis)}>
        {T.puntos.map((punto, i) => (
          <li key={punto} className="flex gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <span
              aria-hidden="true"
              className="etiqueta flex size-7 shrink-0 items-center justify-center rounded-full bg-accion text-texto-sobre-accion"
            >
              {i + 1}
            </span>
            <p className="cuerpo-s text-texto">{punto}</p>
          </li>
        ))}
      </ol>

      <EmpezarProfes texto={T.empezar(gratis)} />

      <TarjetaDeEjemplo />

      <section aria-labelledby="profes-pantallas" className="flex flex-col gap-4">
        <h2 id="profes-pantallas" className="titulo-m text-texto">
          {T.pantallas.titulo}
        </h2>
        {PANTALLAS.map(({ clave, src, ancho, alto }) => {
          const p = T.pantallas[clave]
          return (
            <figure key={clave} className="flex flex-col gap-2">
              <Image
                src={src}
                alt={p.alt}
                width={ancho}
                height={alto}
                sizes="(min-width: 640px) 576px, 100vw"
                className="h-auto w-full rounded-lg border border-borde"
                loading="lazy"
                data-captura-profes
              />
              <figcaption className="cuerpo-s text-texto">
                <span className="font-semibold">{p.titulo}.</span> {p.detalle}
              </figcaption>
            </figure>
          )
        })}
        <p className="nota text-center text-texto-suave">{T.datosDeEjemplo}</p>
      </section>

      <section aria-label={T.video} className="space-y-2">
        <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-borde bg-superficie-base">
          {video ? (
            <VideoDelReel src={VIDEO} poster={POSTER} etiqueta={T.video} />
          ) : (
            <Image src={POSTER} alt="" fill sizes="(min-width: 640px) 576px, 100vw" className="object-cover" loading="lazy" />
          )}
        </div>
        <p className="nota text-center text-texto-suave">{T.videoDetalle}</p>
      </section>

      <div className="flex flex-col items-center gap-3">
        {whatsapp && (
          <Boton asChild variante="secundario" ancho className="gap-1.5">
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" data-cargamelo>
              {T.cargamelo}
              <ExternalLink className="h-4 w-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            </a>
          </Boton>
        )}
        <Link href="/precios" className="cuerpo-s font-semibold text-accion underline-offset-4 hover:underline">
          {T.verPrecios}
        </Link>
        <p className="nota text-center text-texto-suave" data-ancla>
          {T.ancla(bloque === null ? null : formatearPesos(bloque), gratis, ALUMNOS_POR_BLOQUE)}
        </p>
      </div>
    </div>
  )
}
