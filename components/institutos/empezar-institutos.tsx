'use client'

import Link from 'next/link'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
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
  const params = useSearchParams()
  return <BotonEmpezar texto={texto} href={linkParaElInstituto(params ? new URLSearchParams(params.toString()) : null)} />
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
