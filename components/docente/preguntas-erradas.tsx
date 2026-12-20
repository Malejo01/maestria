import { useId } from 'react'
import type { PreguntaErrada } from '@/lib/preguntas-erradas'
import { REVISION_DEL_ALUMNO } from '@/lib/textos'

const T = REVISION_DEL_ALUMNO.erradas

/** CE7a · «Lo que erró en esta tarea»: la consigna, lo que marcó y la correcta. Solo lectura, la arma el servidor. */
export function PreguntasErradas({ preguntas }: { preguntas: PreguntaErrada[] }) {
  const idDelTitulo = useId()
  if (preguntas.length === 0) return null
  return (
    <section aria-labelledby={idDelTitulo} className="flex flex-col gap-3" data-preguntas-erradas>
      <header className="flex flex-col gap-1">
        <h2 id={idDelTitulo} className="titulo-l text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        <p className="nota font-semibold text-texto">{T.cuenta(preguntas.length)}</p>
      </header>
      <ul role="list" className="flex flex-col gap-3">
        {preguntas.map((p) => (
          <li key={p.id} className="flex flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-pregunta-errada={p.id}>
            <p className="cuerpo-s whitespace-pre-line font-semibold text-texto">{p.consigna}</p>
            {p.tema && <p className="nota text-texto-suave">{T.tema(p.tema)}</p>}
            <dl className="grid gap-2 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5 rounded-md border border-borde bg-superficie-suave p-3">
                <dt className="nota font-semibold text-texto">{T.marco}</dt>
                <dd className="cuerpo-s whitespace-pre-line text-texto" data-marco>
                  {p.marco || (p.sinDato ? T.sinDato : T.sinRespuesta)}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 rounded-md border border-borde bg-superficie-suave p-3">
                <dt className="nota font-semibold text-texto">{T.correcta}</dt>
                <dd className="cuerpo-s whitespace-pre-line text-texto" data-correcta>
                  {p.correcta || '—'}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  )
}
