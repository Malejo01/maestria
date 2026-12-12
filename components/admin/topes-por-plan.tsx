import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import type { TopesObservados } from '@/lib/topes-por-plan-server'
import { USO_TOTAL, type PasosPorGrupoYUso } from '@/lib/topes-por-plan'
import { TOPES_POR_PLAN as T } from '@/lib/textos'

function Tabla({ titulo, filas }: { titulo: string; filas: PasosPorGrupoYUso[] }) {
  return (
    <TablaConScroll etiqueta={titulo} className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <h3 className="titulo-s mb-2 text-texto">{titulo}</h3>
      {filas.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
      ) : (
        <table className="w-full min-w-[28rem] border-collapse text-left">
          <caption className="sr-only">{titulo}</caption>
          <thead>
            <tr className="nota text-texto-suave">
              <th scope="col" className="py-2 pr-3 font-semibold">{T.columnas.plan}</th>
              <th scope="col" className="py-2 pr-3 font-semibold">{T.columnas.uso}</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.activos}</th>
              <th scope="col" className="py-2 text-right font-semibold">{T.columnas.pasarian}</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={`${f.grupo}-${f.uso}`} className="cuerpo-s border-t border-borde text-texto">
                <th scope="row" className="py-2 pr-3 font-normal">{T.plan[f.grupo]}</th>
                <td className="py-2 pr-3">{f.uso === USO_TOTAL ? T.usoTotal : f.uso}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{f.docentesActivos}</td>
                <td className="py-2 text-right tabular-nums">{f.pasarian}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </TablaConScroll>
  )
}

/** BG1 · Cuántos docentes pasarían cada tope por plan y uso (sólo observación: no bloquea a nadie). */
export function TopesPorPlan({ datos }: { datos: TopesObservados }) {
  return (
    <section aria-labelledby="topes-por-plan" className="space-y-3">
      <h2 id="topes-por-plan" className="titulo-m text-texto">{T.titulo}</h2>
      <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      <div className="grid gap-3 lg:grid-cols-2">
        <Tabla titulo={T.ventanas.dias7} filas={datos.dias7} />
        <Tabla titulo={T.ventanas.dias28} filas={datos.dias28} />
      </div>
    </section>
  )
}
