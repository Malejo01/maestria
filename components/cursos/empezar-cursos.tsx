'use client'

import Link from 'next/link'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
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
  const params = useSearchParams()
  return <BotonEmpezar texto={texto} href={linkParaElCurso(params ? new URLSearchParams(params.toString()) : null)} />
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
