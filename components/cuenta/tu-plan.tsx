import { useId } from 'react'
import Link from 'next/link'
import type { TuPlan as Datos } from '@/lib/tu-plan'
import { TU_PLAN as T } from '@/lib/textos'

/** EQE7.1 (K14) · El plan, cuándo vence y si hay un pago en revisión. */
export function TuPlan({ plan, enRevision }: { plan: Datos | null; enRevision: boolean }) {
  const idDelTitulo = useId()
  if (!plan && !enRevision) return null
  return (
    <section aria-labelledby={idDelTitulo} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-tu-plan="">
      <h2 id={idDelTitulo} className="cuerpo-l text-texto">
        {T.titulo}
      </h2>
      {plan && (
        <div className="space-y-1">
          <p className="cuerpo-s font-semibold text-texto">{plan.titulo}</p>
          {plan.lineas.map((l) => (
            <p key={l} className="cuerpo-s text-texto-suave">
              {l}
            </p>
          ))}
        </div>
      )}
      {enRevision && (
        <p className="cuerpo-s rounded-md border border-borde bg-superficie-suave p-3 text-texto" data-pago-en-revision="">
          {T.enRevision}
        </p>
      )}
      {/* Con un pago en revisión no se invita a pagar otra vez. */}
      {plan?.accion && !enRevision && (
        <Link href={plan.accion.href} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-2">
          {plan.accion.texto}
        </Link>
      )}
    </section>
  )
}
