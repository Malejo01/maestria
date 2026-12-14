import type { ReactNode } from 'react'
import { TITULOS } from '@/lib/textos'

/** BD11 · Las páginas de «Me preparo solo» son de cliente: el título va en este layout. */
export const metadata = { title: TITULOS.autodidacta }

export default function AutodidactaLayout({ children }: { children: ReactNode }) {
  return children
}
