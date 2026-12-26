import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { CURSO_POR_LINK, PLANES_GRATIS, type Vocabulario } from '@/lib/textos'
import { cn } from '@/lib/utils'

/** EQB28.2 · El curso que no recibe por link en el plan gratis: dice cuál sí y lleva a los planes. */
export function AvisoSinLink({
  cursoQueRecibe,
  vocabulario,
  conInvitados = false,
  alIr,
  className,
}: {
  cursoQueRecibe: string
  vocabulario: Vocabulario
  /** El curso ya tiene alumnos cargados por nombre: a ellos sí los deja entrar. */
  conInvitados?: boolean
  /** Antes de ir a los planes (un diálogo se cierra). */
  alIr?: () => void
  className?: string
}) {
  return (
    <div className={cn('flex w-full flex-col items-start gap-2 rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3', className)} data-sin-link>
      <p className="cuerpo-s max-w-prose text-texto">
        {CURSO_POR_LINK.noRecibe(cursoQueRecibe, vocabulario)}
        {conInvitados && ` ${CURSO_POR_LINK.porNombreSiEntran}`}
      </p>
      <Boton variante="secundario" asChild>
        <Link href="/precios" onClick={alIr}>{PLANES_GRATIS.irAPrecios}</Link>
      </Boton>
    </div>
  )
}
