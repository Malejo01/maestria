import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { CURSO_POR_LINK, PLANES_GRATIS, type Vocabulario } from '@/lib/textos'
import { cn } from '@/lib/utils'

/** EQB28.2 · El curso que no recibe por link en el plan gratis: dice cuál sí y lleva a los planes. */
export function AvisoSinLink({ cursoQueRecibe, vocabulario, className }: { cursoQueRecibe: string; vocabulario: Vocabulario; className?: string }) {
  return (
    <div className={cn('flex w-full flex-col items-start gap-2 rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3', className)} data-sin-link>
      <p className="cuerpo-s max-w-prose text-texto">{CURSO_POR_LINK.noRecibe(cursoQueRecibe, vocabulario)}</p>
      <Boton variante="secundario" asChild>
        <Link href="/precios">{PLANES_GRATIS.irAPrecios}</Link>
      </Boton>
    </div>
  )
}
