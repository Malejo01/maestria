'use client'

import Link from 'next/link'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { linkParaPrepararse } from '@/lib/alumnos'

/** L61-2 · El botón de /alumnos. La página es estática: el `origen`, el `ref` y las UTM se suman en el navegador. */
export function EmpezarAlumnos({ texto }: { texto: string }) {
  return (
    <Suspense fallback={<BotonEmpezar texto={texto} href={linkParaPrepararse(null)} />}>
      <ConLaUrl texto={texto} />
    </Suspense>
  )
}

function ConLaUrl({ texto }: { texto: string }) {
  const params = useSearchParams()
  return <BotonEmpezar texto={texto} href={linkParaPrepararse(params ? new URLSearchParams(params.toString()) : null)} />
}

function BotonEmpezar({ texto, href }: { texto: string; href: string }) {
  return (
    <Boton asChild ancho>
      <Link href={href} data-empezar-alumnos>
        {texto}
      </Link>
    </Boton>
  )
}
