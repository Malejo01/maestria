'use client'

import Link from 'next/link'
import { Suspense } from 'react'
import { Boton } from '@/components/sistema/boton'
import { useParametrosTrasHidratar } from '@/hooks/use-parametros-tras-hidratar'
import { linkParaElInstituto } from '@/lib/institutos-landing'

/** L61-3 (M2) · El botón de /institutos sin WhatsApp. La página es estática: las UTM de la URL se suman acá, en el navegador. */
export function EmpezarInstitutos({ texto }: { texto: string }) {
  return (
    <Suspense fallback={<BotonEmpezar texto={texto} href={linkParaElInstituto(null)} />}>
      <ConLaUrl texto={texto} />
    </Suspense>
  )
}

function ConLaUrl({ texto }: { texto: string }) {
  return <BotonEmpezar texto={texto} href={linkParaElInstituto(useParametrosTrasHidratar())} />
}

function BotonEmpezar({ texto, href }: { texto: string; href: string }) {
  return (
    <Boton asChild ancho>
      <Link href={href} data-empezar-institutos>
        {texto}
      </Link>
    </Boton>
  )
}
