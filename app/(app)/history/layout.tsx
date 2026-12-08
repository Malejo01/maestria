import type { ReactNode } from 'react'
import { TITULOS } from '@/lib/textos'

/** BD11 · La página es de cliente y no puede exportar `metadata`: el título va en este layout. */
export const metadata = { title: TITULOS.progreso }

export default function HistoryLayout({ children }: { children: ReactNode }) {
  return children
}
