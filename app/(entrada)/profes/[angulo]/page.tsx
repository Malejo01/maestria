import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PaginaProfes } from '@/components/profes/pagina-profes'
import { ANGULOS, esAngulo } from '@/lib/profes'
import { PROFES as T } from '@/lib/textos'

/**
 * BU2 · /profes por ángulo, sin volverla dinámica. Son tres páginas estáticas (`/profes/a1`, `/a2`, `/a3`) que se arman en
 * el build; el proxy reescribe `/profes?utm_content=a1-…` (o `?a=1`) a la que corresponde SIN cambiar la URL del
 * navegador y con la misma query, así que las UTM y el origen siguen su camino de siempre (cookie, botón «Empezar»).
 * Entrar directo a `/profes/a1` también anda, pero no se indexa: la página canónica es `/profes`.
 */
export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return ANGULOS.map((angulo) => ({ angulo }))
}

/** El título de la pestaña es el del ángulo (sin el punto): distinto del de `/profes`, para que el cambio de página se anuncie. */
export async function generateMetadata({ params }: { params: Promise<{ angulo: string }> }): Promise<Metadata> {
  const { angulo } = await params
  if (!esAngulo(angulo)) return {}
  return {
    title: T.angulos[angulo].titulo.replace(/\.$/, ''),
    description: T.descripcion,
    alternates: { canonical: '/profes' },
    robots: { index: false, follow: true },
  }
}

export default async function ProfesPorAngulo({ params }: { params: Promise<{ angulo: string }> }) {
  const { angulo } = await params
  if (!esAngulo(angulo)) notFound()
  return <PaginaProfes angulo={angulo} />
}
