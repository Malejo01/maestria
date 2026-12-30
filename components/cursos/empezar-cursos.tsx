'use client'

import Link from 'next/link'
import { Suspense } from 'react'
import { Boton } from '@/components/sistema/boton'
import { useParametrosTrasHidratar } from '@/hooks/use-parametros-tras-hidratar'
import { linkParaElCurso } from '@/lib/cursos-landing'

/** L61-4 (M2) · El botón de /cursos. La página es estática: las UTM de la URL se suman acá, en el navegador. */
export function EmpezarCursos({ texto }: { texto: string }) {
  return (
    <Suspense fallback={<BotonEmpezar texto={texto} href={linkParaElCurso(null)} />}>
      <ConLaUrl texto={texto} />
    </Suspense>
  )
}

function ConLaUrl({ texto }: { texto: string }) {
  return <BotonEmpezar texto={texto} href={linkParaElCurso(useParametrosTrasHidratar())} />
}

function BotonEmpezar({ texto, href }: { texto: string; href: string }) {
  return (
    <Boton asChild ancho>
      <Link href={href} data-empezar-cursos>
        {texto}
      </Link>
    </Boton>
  )
}
