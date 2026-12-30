import type { Metadata } from 'next'
import { PaginaInstitutos } from '@/components/institutos/pagina-institutos'
import { pilotoHastaParaMostrar } from '@/lib/aviso-piloto-instituto'
import { linkDeWhatsApp } from '@/lib/precios'
import { INSTITUTOS_LANDING as T } from '@/lib/textos'

/**
 * L61-3 (M2) · /institutos: la página para directivos. Estática como /profes, pero se rehace cada hora: la fecha del piloto sale
 * de `MAESTRIA_PILOTO_GRATIS_HASTA` y deja de decirse sola cuando pasa.
 */
export const dynamic = 'force-static'
export const revalidate = 3600

export const metadata: Metadata = {
  title: T.titulo,
  description: T.descripcion,
  alternates: { canonical: '/institutos' },
  openGraph: { type: 'website', locale: 'es_AR', siteName: 'MaestrIA', url: '/institutos', title: T.titulo, description: T.descripcion },
  twitter: { card: 'summary', title: T.titulo, description: T.descripcion },
}

export default function InstitutosPage() {
  return <PaginaInstitutos whatsapp={linkDeWhatsApp(T.mensajeWhatsApp)} pilotoHasta={pilotoHastaParaMostrar(process.env, new Date())} />
}
