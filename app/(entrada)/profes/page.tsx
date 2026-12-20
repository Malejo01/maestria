import type { Metadata } from 'next'
import { PaginaProfes } from '@/components/profes/pagina-profes'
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
  title: 'Empezá gratis con 2 alumnos',
  description: T.descripcion,
  alternates: { canonical: '/profes' },
  // BF1: la imagen de 1200 × 630 sale de opengraph-image.tsx y twitter-image.tsx de esta carpeta.
  openGraph: { type: 'website', locale: 'es_AR', siteName: 'MaestrIA', url: '/profes', title: 'Empezá gratis con 2 alumnos', description: T.descripcion },
  twitter: { card: 'summary_large_image', title: 'Empezá gratis con 2 alumnos', description: T.descripcion },
}

export default function ProfesPage() {
  return <PaginaProfes />
}
