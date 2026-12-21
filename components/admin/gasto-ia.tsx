import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { armarPanelDeGasto, formatearUsd, umbralDeAlerta, type FilaDeGastoPorDia } from '@/lib/gasto-ia'
import { GASTO_IA as T, etiquetaDeTabla } from '@/lib/textos'
import { cn } from '@/lib/utils'

/** BA1 · «Gasto de IA por día» (14 días) y por docente activo. Server component: sólo muestra. */
export function GastoDeIA({ filas, hoy }: { filas: FilaDeGastoPorDia[]; hoy: string }) {
  const panel = armarPanelDeGasto(filas, hoy)
  const umbral = umbralDeAlerta()
  return (
    <section aria-labelledby="gasto-ia" className="space-y-3">
      <h2 id="gasto-ia" className="titulo-m text-texto">{T.panel.titulo}</h2>
      <p className="cuerpo-s text-texto-suave">{T.panel.detalle}</p>
      <TablaConScroll etiqueta={etiquetaDeTabla(T.panel.titulo)} className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <table className="w-full min-w-[34rem] border-collapse text-left">
          <caption className="sr-only">{T.panel.titulo}</caption>
          <thead>
            <tr className="nota text-texto-suave">
              <th scope="col" className="py-2 pr-3 font-semibold">{T.panel.columnas.dia}</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.panel.columnas.total}</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.panel.columnas.llamadas}</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.panel.columnas.docentes}</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.panel.columnas.porDocente}</th>
              <th scope="col" className="py-2 text-right font-semibold">{T.panel.columnas.alumnos}</th>
            </tr>
          </thead>
          <tbody>
            {panel.map((f) => (
              <tr key={f.dia} className={cn('cuerpo-s border-t border-borde text-texto', f.usd > umbral && 'font-semibold text-flojo')}>
                <th scope="row" className="py-2 pr-3 font-normal tabular-nums">{f.dia}</th>
                <td className="py-2 pr-3 text-right tabular-nums">{formatearUsd(f.usd)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{f.llamadas}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{f.docentesActivos}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{f.porDocente === null ? '—' : formatearUsd(f.porDocente)}</td>
                <td className="py-2 text-right tabular-nums">{formatearUsd(f.deAlumnos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaConScroll>
      <p className="nota text-texto-suave">{T.panel.umbral(formatearUsd(umbral))}</p>
    </section>
  )
}
