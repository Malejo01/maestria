import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { TraerDeExamenViejo } from '@/components/docente/traer-de-examen-viejo'
import { EXAMEN_VIEJO as T } from '@/lib/textos'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.traerAlBanco }

/** Tanda BB · BB1 — De mis exámenes viejos al banco. */
export default function TraerExamenViejoPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6">
      <div>
        <Boton asChild variante="secundario">
          <Link href="/teacher/banco">{T.volver}</Link>
        </Boton>
      </div>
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
