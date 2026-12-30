import { formatearPesos } from '@/lib/numeros'
import { hayVideo } from '@/components/profes/hay-video'
import { emailDisponible } from '@/lib/ingreso-email'
import Image from 'next/image'
import { Logo } from '@/components/sistema/logo'
import { TarjetaDeEjemplo } from '@/components/profes/tarjeta-de-ejemplo'
import { VideoDelReel } from '@/components/profes/video-del-reel'
import { EmpezarProfes } from '@/components/entrada/empezar-profes'
import { ALUMNOS_POR_BLOQUE, cupoGratis, precioMensual } from '@/lib/planes'
import { PixelDeMeta } from '@/components/publico/pixel-de-meta'
import { pantallasDelAngulo, type Angulo } from '@/lib/profes'
import { PROFES as T } from '@/lib/textos'

/**
 * Tandas AA3 + AB2 + BU2 · El cuerpo de /profes, compartido por la página de siempre y por sus tres variantes por ángulo
 * (`/profes/a1`, `/a2`, `/a3`, que el proxy sirve cuando la URL trae `utm_content=a1-…` o `?a=1`). Server Component sin nada
 * dinámico: cada variante se arma en el build. Cambian el título, la bajada, los 3 pasos (L6) y la captura que va primero.
 */
const POSTER = '/profes/reel-poster.webp'
const PANTALLAS = [
  // AU1: capturas reales de staging con datos ficticios (scripts/qa/medios-profes.ts); el tamaño es el del archivo.
  // `celular`: un recorte legible de la misma captura (no hay capturas hechas en un celular).
  { clave: 'paraHoy', src: '/profes/para-hoy.webp', ancho: 1280, alto: 1100, celular: { ancho: 492, alto: 300 } },
  { clave: 'revision', src: '/profes/revision.webp', ancho: 1280, alto: 1100, celular: { ancho: 496, alto: 364 } },
  { clave: 'enVivo', src: '/profes/en-vivo.webp', ancho: 1280, alto: 1000, celular: { ancho: 384, alto: 416 } },
] as const
const VIDEO = '/profes/reel.mp4'

/** L60-2: con `images.unoptimized` no hay optimizador; las versiones chicas están en public/ (las genera medios-profes.ts). */
const conAnchosChicos = (src: string, ancho: number) =>
  `${src.replace('.webp', '-640.webp')} 640w, ${src.replace('.webp', '-960.webp')} 960w, ${src} ${ancho}w`
const TAMANO_DE_LA_CAPTURA = '(min-width: 640px) 576px, calc(100vw - 32px)'

export function PaginaProfes({ angulo = null }: { angulo?: Angulo | null }) {
  const gratis = cupoGratis()
  const bloque = precioMensual(1)
  const video = hayVideo()
  const titulo = angulo ? T.angulos[angulo].titulo : T.titulo(gratis)
  const bajada = angulo ? T.angulos[angulo].bajada : T.bajada
  const pasos: readonly string[] = angulo ? T.angulos[angulo].pasos : T.puntos

  return (
    <div className="flex w-full max-w-xl flex-col gap-6" data-profes>
      <PixelDeMeta pixelId={process.env.META_PIXEL_ID} />
      <header className="flex flex-col items-center gap-3 text-center">
        <Logo />
        <h1 className="titulo-l text-balance text-texto">{titulo}</h1>
        <p className="cuerpo-l font-semibold text-texto">{bajada}</p>
      </header>

      {/* ux65-c: arriba de los pasos, para que en un celular bajo (390×700, dentro de Instagram) el aviso de cookies no lo tape. */}
      <div className="flex flex-col gap-2">
        <EmpezarProfes texto={T.empezar(gratis)} />
        <p className="nota text-center text-texto-suave">{T.comoSeEntra(emailDisponible())}</p>
      </div>

      <ol role="list" className="flex flex-col gap-3" aria-label={titulo}>
        {pasos.map((punto, i) => (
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

      <TarjetaDeEjemplo />

      <section aria-labelledby="profes-pantallas" className="flex flex-col gap-4">
        <h2 id="profes-pantallas" className="titulo-m text-texto">
          {T.pantallas.titulo}
        </h2>
        {pantallasDelAngulo(angulo).map((c) => PANTALLAS.find((x) => x.clave === c)!).map(({ clave, src, ancho, alto, celular }) => {
          const p = T.pantallas[clave]
          return (
            <figure key={clave} className="flex flex-col gap-2">
              {/* Dos imágenes y no un <source>: el recorte necesita su propio alt. En el celular la de escritorio, oculta y lazy, no se pide. */}
              <Image
                src={src.replace('.webp', '-celular.webp')}
                alt={'altCelular' in p ? p.altCelular : p.alt}
                width={celular.ancho}
                height={celular.alto}
                className="h-auto w-full rounded-lg border border-borde sm:hidden dark:brightness-90"
                loading="lazy"
                unoptimized
                data-recorte-profes
              />
              <picture className="hidden sm:block">
                <source type="image/webp" srcSet={conAnchosChicos(src, ancho)} sizes={TAMANO_DE_LA_CAPTURA} />
                <Image
                  src={src}
                  alt={p.alt}
                  width={ancho}
                  height={alto}
                  className="h-auto w-full rounded-lg border border-borde dark:brightness-90"
                  loading="lazy"
                  data-captura-profes
                />
              </picture>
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
        <p className="nota text-center text-texto-suave" data-ancla>
          {T.ancla(bloque === null ? null : formatearPesos(bloque), gratis, ALUMNOS_POR_BLOQUE)}
        </p>
      </div>

      {/* L60-5: el mismo y único llamado, también al final de la página. */}
      <EmpezarProfes texto={T.empezar(gratis)} />
    </div>
  )
}
