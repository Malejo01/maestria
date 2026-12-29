import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CuestionarioDeMuestra } from '@/components/muestra/cuestionario-de-muestra'
import { NIVELES_DE_MUESTRA, nivelDeSegmento, segmentoDeNivel } from '@/lib/muestra'
import { PRACTICA_SIN_CUENTA, TITULOS as TIT } from '@/lib/textos'
import { tituloDeMuestra } from '@/lib/titulos'

export async function generateMetadata({ params }: { params: Promise<{ nivel: string }> }): Promise<Metadata> {
  const nivel = nivelDeSegmento((await params).nivel)
  return { title: nivel ? tituloDeMuestra(nivel) : TIT.probar }
}

export function generateStaticParams() {
  return NIVELES_DE_MUESTRA.map((nivel) => ({ nivel: segmentoDeNivel(nivel) }))
}

/** AG8: el cuestionario de muestra de un nivel (Primario, Secundario o Superior). */
export default async function MuestraPage({ params }: { params: Promise<{ nivel: string }> }) {
  const { nivel: segmento } = await params
  const nivel = nivelDeSegmento(segmento)
  if (!nivel) notFound()

  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-4">
      <noscript>
        <p className="cuerpo-s text-center font-semibold text-texto">{PRACTICA_SIN_CUENTA.muestra.sinJs}</p>
      </noscript>
      <CuestionarioDeMuestra nivel={nivel} />
    </div>
  )
}
