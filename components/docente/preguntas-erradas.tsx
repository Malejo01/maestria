import { useId } from 'react'
import { Info } from 'lucide-react'
import Link from 'next/link'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { Boton } from '@/components/sistema/boton'
import { IrAlAncla } from '@/components/docente/ir-al-ancla'
import { urlDeArmarConClaves } from '@/lib/banco-a-tarea'
import { agruparErradas, clavesDeLasErradas, ID_DE_LO_QUE_ERRO, temasDeLasErradas, type PreguntaErrada } from '@/lib/preguntas-erradas'
import { REVISION_DEL_ALUMNO } from '@/lib/textos'

const T = REVISION_DEL_ALUMNO.erradas

/** CH8b · «Sin dato» va con otro tono: borde punteado sobre la tarjeta, sin el relleno de las respuestas. */
const CAJA_SIN_DATO = 'border-dashed border-borde bg-superficie-tarjeta'
const CAJA_COMUN = 'border-borde bg-superficie-suave'

/** CE7a · «Lo que erró en esta tarea»: la consigna, lo que marcó y la correcta. Solo lectura, la arma el servidor. */
export function PreguntasErradas({ preguntas, repaso }: { preguntas: PreguntaErrada[]; repaso?: { materiaId: number; alumnoId: string; alumno: string | null } }) {
  const idDelTitulo = useId()
  const idDeLaAyuda = useId()
  if (preguntas.length === 0) return null
  // L17-c · Una tarjeta por pregunta: el encabezado y el botón cuentan preguntas, no respuestas.
  const tarjetas = agruparErradas(preguntas)
  // CO3 · Solo las que tienen clave (cuestionario de la docente y consigna sin cambios).
  const claves = repaso ? clavesDeLasErradas(preguntas) : []
  return (
    <section id={ID_DE_LO_QUE_ERRO} aria-labelledby={idDelTitulo} className="flex scroll-mt-24 flex-col gap-3" data-preguntas-erradas>
      <IrAlAncla id={ID_DE_LO_QUE_ERRO} />
      <header className="flex flex-col gap-1">
        <h2 id={idDelTitulo} className="titulo-l text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        <p className="nota font-semibold text-texto">{T.cuenta(tarjetas.length)}</p>
      </header>
      {repaso && claves.length > 0 && (
        <div className="flex flex-col gap-1">
          <p id={idDeLaAyuda} className="nota text-texto-suave">
            {T.armarRepasoAyuda(repaso.alumno)}
          </p>
          {claves.length < tarjetas.length && (
            <p className="nota text-texto-suave" data-repaso-distintas>
              {T.seAbreCon(claves.length, tarjetas.length)}
            </p>
          )}
          <Boton variante="secundario" asChild>
            <Link href={urlDeArmarConClaves(repaso.materiaId, claves, temasDeLasErradas(preguntas), 'repaso', repaso.alumnoId)} data-armar-repaso-alumno aria-describedby={idDeLaAyuda}>
              {T.armarRepaso(claves.length)}
            </Link>
          </Boton>
        </div>
      )}
      <ul role="list" className="flex flex-col gap-3">
        {tarjetas.map((p) => (
          <li key={p.id} className="flex min-w-0 flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4 [overflow-wrap:anywhere]" data-pregunta-errada={p.id}>
            <p className="cuerpo-s whitespace-pre-line font-semibold text-texto">
              <LaTeXRenderer content={p.consigna} />
            </p>
            {p.tema && <p className="nota text-texto-suave">{T.tema(p.tema)}</p>}
            {p.veces > 1 && <p className="nota font-semibold text-texto">{T.veces(p.veces)}</p>}
            <dl className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
              <div
                className={`flex flex-col gap-0.5 rounded-md border p-3 ${p.sinDato ? CAJA_SIN_DATO : CAJA_COMUN}`}
                data-sin-dato={p.sinDato ? '' : undefined}
              >
                <dt className="nota font-semibold text-texto">{p.veces > 1 ? T.marcoLaUltima : T.marco}</dt>
                <dd className={`cuerpo-s whitespace-pre-line ${p.sinDato ? 'flex items-start gap-2 text-texto-suave' : 'text-texto'}`} data-marco>
                  {p.sinDato && <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
                  {p.marco ? <LaTeXRenderer content={p.marco} /> : p.sinDato ? T.sinDato : T.sinRespuesta}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 rounded-md border border-borde bg-superficie-suave p-3">
                <dt className="nota font-semibold text-texto">{T.correcta}</dt>
                <dd className="cuerpo-s whitespace-pre-line text-texto" data-correcta>
                  {p.correcta ? <LaTeXRenderer content={p.correcta} /> : T.correctaNoDisponible}
                </dd>
              </div>
            </dl>
            {p.claveCorregida && (
              <p className="nota text-texto" data-clave-corregida>
                {T.claveCorregida}
              </p>
            )}
            {p.sinDato && !p.correcta && (
              <p className="nota text-texto-suave" data-sin-dato-nota>
                {T.sinDatoNota}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
