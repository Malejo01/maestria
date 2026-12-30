import type { Metadata } from 'next'
import { PaginaCursos } from '@/components/cursos/pagina-cursos'
import { CURSOS_LANDING as T } from '@/lib/textos'

/** L61-4 (M2) · /cursos: la página para quien da clases en un curso de secundaria. Estática, como /profes. */
export const dynamic = 'force-static'

export const metadata: Metadata = {
  title: T.titulo,
  description: T.descripcion,
  alternates: { canonical: '/cursos' },
  openGraph: { type: 'website', locale: 'es_AR', siteName: 'MaestrIA', url: '/cursos', title: T.titulo, description: T.descripcion },
  twitter: { card: 'summary', title: T.titulo, description: T.descripcion },
}

export default function CursosPage() {
  return <PaginaCursos />
}
