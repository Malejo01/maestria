'use client'

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { almacenDelNavegador, cargarBorrador, evaluarBorrador } from '@/lib/borrador-cuestionario'
import { AUTODIDACTA as T } from '@/lib/textos'

const sinSuscripcion = () => () => {}

/** La práctica libre (sin programa) a medio hacer que todavía sirve. Las de una materia se siguen en la materia. */
function hayPracticaSuelta(viewerId: string): boolean {
  const borrador = cargarBorrador(almacenDelNavegador(), viewerId, 'practica')
  return Boolean(borrador && !borrador.config.autodidacta && evaluarBorrador(borrador, { ahora: new Date() }).valido)
}

/**
 * L58 (C687) · Con materias propias, «Practicar» de la barra va a ellas: este es el camino a la práctica libre por nivel (y a la que
 * haya quedado a medias). Va al pie de la lista y de la materia.
 */
export function PracticarSinPrograma() {
  // El id sale de la sesión (solo lo ven cuentas): sin un pedido más.
  const viewerId = useSession().data?.user?.id ?? null
  // Lo guardado en el navegador se lee recién después de hidratar.
  const montado = useSyncExternalStore(sinSuscripcion, () => true, () => false)
  const empezada = montado && viewerId !== null && hayPracticaSuelta(viewerId)
  return (
    <p className="nota">
      <Link href="/practicar" className="inline-flex min-h-11 items-center text-accion underline underline-offset-2 hover:text-accion-hover">
        {empezada ? T.seguirPracticaSuelta : T.practicarSinPrograma}
      </Link>
    </p>
  )
}
