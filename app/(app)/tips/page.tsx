import { redirect } from 'next/navigation'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.consejos }

/**
 * Los tips dejaron de ser una pantalla aparte: son una pestaña de Mi progreso.
 * Esta ruta queda para no romper links viejos.
 */
export default function TipsPage() {
  redirect('/history?tab=tips')
}
