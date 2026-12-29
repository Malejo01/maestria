import type { Metadata } from 'next'
import { LISTA_DE_LA_DOCENTE, PaginaNoEncontrada } from '@/components/layout/pagina-no-encontrada'
import { NO_ENCONTRADA, NO_ENCONTRADA_DOCENTE } from '@/lib/textos'

/** L44 · C569: lo mismo, en las pantallas de imprimir. */
export const metadata: Metadata = { title: NO_ENCONTRADA.tituloPestana }

export default function TareaParaImprimirNoEncontrada() {
  return <PaginaNoEncontrada inicio={LISTA_DE_LA_DOCENTE.tarea} propia={NO_ENCONTRADA_DOCENTE.tarea} />
}
