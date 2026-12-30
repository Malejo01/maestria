'use client'

import { fechaLargaConAnioAR } from '@/lib/fecha-ar'
import { useMemo } from 'react'
import Link from 'next/link'
import { ArrowLeft, Printer } from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { formatScore } from '@/components/classroom-report-parts'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { descripcionDelEstado, tareasParaImprimir, temasParaImprimir } from '@/lib/informe-para-imprimir'
import { filasVisibles } from '@/lib/planilla-grupo'
import type { Modalidad } from '@/lib/modalidad'
import { UMBRAL_TEMA_FLOJO_DEL_GRUPO } from '@/lib/origen-del-tema'
import { pendientesDelInforme } from '@/lib/nota-parcial'
import { INFORME_IMPRESO as T, NOTA_PARCIAL_EN_DETALLE, PAGINA_DEL_GRUPO, vocabularioDe } from '@/lib/textos'
import { useEstadoDePlanilla } from './controles-de-planilla'
import { filasDelCsv, filasDelGrupo, sueltasHechas } from './planilla-del-grupo'
import { informeConSueltas } from './informe-con-sueltas'
import { useInformeDelGrupo } from './use-informe-del-grupo'

/** Las columnas «Promedio de tareas» y «Mejor tarea» de `filasDelCsv`. */
const COLUMNAS_DE_NOTA = [3, 4]

/**
 * O9: el informe del grupo para imprimir (FASE 4). La planilla con el orden y
 * el filtro que el docente dejó en la página del grupo (vienen en la URL), los
 * temas flojos y las tareas con cuántos las hicieron. Como la hoja del
 * diagnóstico (J7): nada de PDF en el servidor; el navegador imprime a PDF
 * solo y `print:` saca lo que no va al papel.
 */
export function InformeParaImprimir({
  grupoId,
  nombre,
  materia,
  modalidad = null,
}: {
  grupoId: number
  nombre: string
  materia: string
  /** EQB20.1: «curso» para el curso, «la materia» para el particular; sin dato, «grupo». */
  modalidad?: Modalidad | null
}) {
  const particular = modalidad === 'particular'
  const v = vocabularioDe(modalidad)
  const temas = particular ? T.temasParticular : v(T.temas)
  const { informe: leido, error, leer } = useInformeDelGrupo(grupoId)
  const informe = useMemo(() => (particular && leido ? informeConSueltas(leido) : leido), [particular, leido])
  const { estado } = useEstadoDePlanilla()

  const planilla = useMemo(() => {
    if (!informe) return null
    const visibles = filasVisibles(filasDelGrupo(informe.students, informe.invitados), estado).map((f) => f.alumno)
    const [encabezado, ...filas] = filasDelCsv(visibles)
    // EQB40.1 · En el papel, la nota parcial lo dice al lado (promedio y mejor).
    const marcadas = filas.map((fila, i) => {
      const faltan = pendientesDelInforme([visibles[i]], informe.assignments, particular)
      if (faltan === 0) return fila
      return fila.map((celda, j) => (COLUMNAS_DE_NOTA.includes(j) && /\d/.test(celda) ? NOTA_PARCIAL_EN_DETALLE.enLaHoja(celda, faltan) : celda))
    })
    return [encabezado, ...marcadas]
  }, [informe, estado, particular])

  const hoy = fechaLargaConAnioAR(new Date())
  // EQB27.3b · Como en la pantalla: quien todavía no entró también es alumno del grupo.
  const invitados = informe?.invitados?.length ?? 0
  const alumnos = (informe?.summary?.studentCount ?? informe?.students.length ?? 0) + invitados
  const filtro = descripcionDelEstado(estado)
  const pendientesDelGrupo = informe ? pendientesDelInforme(informe.students, informe.assignments ?? [], particular) : 0
  const promedioDelGrupo = formatScore(informe?.summary?.groupAverage ?? null)
  const notaDelGrupo = pendientesDelGrupo > 0 && informe?.summary?.groupAverage != null ? NOTA_PARCIAL_EN_DETALLE.enLaHoja(promedioDelGrupo, pendientesDelGrupo) : promedioDelGrupo
  const flojos = temasParaImprimir(informe?.topics ?? [])
  const tareas = tareasParaImprimir(informe?.assignments ?? [], alumnos, undefined, particular)

  return (
    <div className="mx-auto max-w-[900px] px-4 py-6 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-col gap-3 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <Link href={`/teacher/grupos/${grupoId}`} className="nota inline-flex items-center gap-1 text-texto-suave hover:text-texto">
          <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} /> {particular ? T.volverParticular : v(T.volver)}
        </Link>
        <Boton disabled={!informe} onClick={() => window.print()}>
          <Printer aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.imprimir}
        </Boton>
      </div>
      <p className="nota mb-6 text-texto-suave print:hidden">{T.ayuda}</p>

      {error && !informe ? (
        <CargaFallida titular que={T.queCargamos} detalle={error} onReintentar={() => void leer()} />
      ) : !informe || !planilla ? (
        <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
          <Cargando /> {T.cargando}
        </p>
      ) : (
        <article className="hoja-impresa flex flex-col gap-6 text-texto">
          <header>
            <p className="nota text-texto-suave">{materia}</p>
            <h1 className="titulo-l break-after-avoid">{particular ? T.tituloParticular(nombre) : T.titulo(nombre, v)}</h1>
            <p className="nota mt-1 text-texto-suave">
              {T.fecha(hoy)}
              {informe.summary &&
                ` · ${T.resumen(alumnos, notaDelGrupo, informe.summary.tareasEntregadas ?? 0)}`}
            </p>
          </header>

          <section className="flex flex-col gap-2">
            <h2 className="titulo-m break-after-avoid">{T.planilla}</h2>
            {filtro && <p className="nota text-texto-suave">{filtro}</p>}
            {planilla.length <= 1 ? (
              <p className="cuerpo-s text-texto-suave">{T.sinAlumnos}</p>
            ) : (
              <Tabla etiqueta={T.planilla} filas={planilla} />
            )}
            {particular && sueltasHechas(informe.students, informe.assignments).length > 0 && (
              <p className="nota text-texto-suave">{PAGINA_DEL_GRUPO.planilla.sueltas}</p>
            )}
          </section>

          <section className="flex flex-col gap-2 break-inside-avoid">
            <h2 className="titulo-m break-after-avoid">{temas}</h2>
            <p className="nota text-texto-suave">{T.umbral(Math.round(UMBRAL_TEMA_FLOJO_DEL_GRUPO * 100))}</p>
            {flojos.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{(informe?.topics ?? []).length === 0 ? T.sinDatosDeTemas : T.sinTemas}</p>
            ) : (
              <Tabla etiqueta={temas} filas={[[...T.temasColumnas], ...flojos]} />
            )}
          </section>

          <section className="flex flex-col gap-2 break-inside-avoid">
            <h2 className="titulo-m break-after-avoid">{T.tareas}</h2>
            {tareas.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{T.sinTareas}</p>
            ) : (
              <Tabla
                etiqueta={T.tareas}
                filas={[[...T.tareasColumnas], ...tareas]}
              />
            )}
          </section>
        </article>
      )}
    </div>
  )
}

/** Una tabla para papel: la primera fila es el encabezado; las filas no se parten entre páginas. */
function Tabla({ etiqueta, filas }: { etiqueta: string; filas: string[][] }) {
  const [encabezado, ...cuerpo] = filas
  return (
    <div
      role="region"
      tabIndex={0}
      aria-label={T.tablaDesplazable(etiqueta)}
      className="overflow-x-auto rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco print:overflow-visible"
    >
      <table className="cuerpo-s w-full border-collapse text-left">
        <caption className="sr-only">{etiqueta}</caption>
        <thead className="table-header-group">
          <tr>
            {encabezado.map((c) => (
              <th key={c} scope="col" className="border-b-2 border-texto px-2 py-1 font-bold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cuerpo.map((fila, i) => (
            <tr key={i} className="break-inside-avoid border-b border-borde">
              {fila.map((c, j) =>
                // LS422 · La primera columna nombra la fila (el alumno, el tema, la tarea).
                j === 0 ? (
                  <th key={j} scope="row" className="px-2 py-1 text-left align-top font-normal">
                    {c}
                  </th>
                ) : (
                  <td key={j} className="px-2 py-1 align-top">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
