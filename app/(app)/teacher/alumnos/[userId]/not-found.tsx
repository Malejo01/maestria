import type { Metadata } from 'next'
import { LISTA_DE_LA_DOCENTE, PaginaNoEncontrada } from '@/components/layout/pagina-no-encontrada'
import { NO_ENCONTRADA, NO_ENCONTRADA_DOCENTE } from '@/lib/textos'

/** L44 · C569: un alumno quitado, o que nunca fue de esta docente (es lo mismo). */
export const metadata: Metadata = { title: NO_ENCONTRADA.tituloPestana }

export default function AlumnoNoEncontrado() {
  return <PaginaNoEncontrada inicio={LISTA_DE_LA_DOCENTE.alumno} propia={NO_ENCONTRADA_DOCENTE.alumno} />
}
