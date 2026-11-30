import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CuestionarioDeMuestra } from '@/components/muestra/cuestionario-de-muestra'
import { NIVELES_DE_MUESTRA, nivelDeSegmento, segmentoDeNivel } from '@/lib/muestra'
import { PRACTICA_SIN_CUENTA } from '@/lib/textos'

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
      <CuestionarioDeMuestra nivel={nivel} />
      <Link href="/probar" className="cuerpo-s font-semibold text-texto underline underline-offset-4">
        {PRACTICA_SIN_CUENTA.muestra.otroNivel}
      </Link>
    </div>
  )
}
