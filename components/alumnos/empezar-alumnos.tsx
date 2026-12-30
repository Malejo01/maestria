'use client'

import Link from 'next/link'
import { Suspense } from 'react'
import { Boton } from '@/components/sistema/boton'
import { useParametrosTrasHidratar } from '@/hooks/use-parametros-tras-hidratar'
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
  return <BotonEmpezar texto={texto} href={linkParaPrepararse(useParametrosTrasHidratar())} />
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
