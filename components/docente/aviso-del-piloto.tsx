import Link from 'next/link'

import type { AvisoDelFinDelPiloto } from '@/lib/aviso-piloto-instituto'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { CURSOS_INSTITUTO } from '@/lib/textos'

/** L48-7 (J4) · «Hoy»: desde 15 días antes, los cursos del instituto van a contar en el plan personal. */
export function AvisoDelPiloto({ aviso }: { aviso: AvisoDelFinDelPiloto }) {
  const T = CURSOS_INSTITUTO.docente.finDelPiloto
  const fecha = (dia: string) => fechaLargaAR(`${dia}T12:00:00Z`)
  return (
    <div data-aviso-del-piloto className="rounded-lg border border-borde bg-superficie-tarjeta px-4 py-3">
      <p className="cuerpo font-semibold text-texto">{T.titulo}</p>
      <p className="cuerpo-s text-texto-suave">{T.detalle(fecha(aviso.ultimoDiaGratis), fecha(aviso.primerDiaEnElPlan))}</p>
      <Link href="/precios" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-4">
        {T.verPlanes}
      </Link>
    </div>
  )
}
