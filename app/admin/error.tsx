'use client'

import { PantallaDeError } from '@/components/layout/pantalla-de-error'

/** LS390 · Un error de render en esta sección se muestra acá, dentro de su marco (ver PantallaDeError). */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <PantallaDeError error={error} reset={reset} seccion="admin" inicio="/admin" />
}
