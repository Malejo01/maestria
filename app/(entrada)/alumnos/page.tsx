import type { Metadata } from 'next'
import { PaginaAlumnos } from '@/components/alumnos/pagina-alumnos'
import { ALUMNOS_LANDING as T } from '@/lib/textos'

/**
 * L61-2 (M2) · /alumnos: la página a la que llega del anuncio quien se prepara solo para un examen. Estática, como /profes; el
 * origen de la URL lo suma el botón en el navegador.
 */
export const dynamic = 'force-static'

export const metadata: Metadata = {
  title: T.titulo,
  description: T.descripcion,
  alternates: { canonical: '/alumnos' },
  openGraph: { type: 'website', locale: 'es_AR', siteName: 'MaestrIA', url: '/alumnos', title: T.titulo, description: T.descripcion },
  twitter: { card: 'summary', title: T.titulo, description: T.descripcion },
}

export default function AlumnosPage() {
  return <PaginaAlumnos />
}
