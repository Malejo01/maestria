import Link from 'next/link'
import { TraerDeExamenViejo } from '@/components/docente/traer-de-examen-viejo'
import { EXAMEN_VIEJO as T } from '@/lib/textos'

/** Tanda BB · BB1 — De mis exámenes viejos al banco. */
export default function TraerExamenViejoPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6">
      <Link href="/teacher/banco" className="cuerpo-s font-semibold text-texto underline underline-offset-2">
        {T.volver}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </header>
      <section className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <TraerDeExamenViejo />
      </section>
    </div>
  )
}
