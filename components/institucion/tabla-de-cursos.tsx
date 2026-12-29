import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { EyeOff } from 'lucide-react'
import { resumenDeOcultos, TEMAS_POR_CURSO_EN_LA_COORDINACION } from '@/lib/coordinacion-vista'
import type { CursoVisible, RangoDeConteo, VistaDeCoordinacion } from '@/lib/instituciones'
import { INSTITUCION as T, REGIONES } from '@/lib/textos'

const c = T.coordinacion

function Oculto() {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-texto-suave">
      <EyeOff size={14} aria-hidden="true" />
      <span aria-hidden="true">{c.oculto}</span>
      <span className="sr-only">{c.ocultoAccesible}</span>
    </span>
  )
}

function EnRango({ rango }: { rango: RangoDeConteo }) {
  return (
    <span className="whitespace-nowrap text-texto-suave" data-en-rango>
      <span aria-hidden="true">{c.rango(rango.desde, rango.hasta, rango.conTope)}</span>
      <span className="sr-only">{c.rangoAccesible(rango.desde, rango.hasta, rango.conTope)}</span>
    </span>
  )
}

/** CG7c · «Total visible» y, en un desplegable de ayuda, qué suma (y qué no). */
function TotalVisible() {
  return (
    <details className="font-normal" data-total-visible>
      <summary className="cursor-pointer font-semibold">{c.totalVisible}</summary>
      <p className="nota mt-1 max-w-prose">{c.totalVisibleAyuda}</p>
    </details>
  )
}

/** BG4 · La tabla de cursos de la coordinación, sin base de datos: solo recibe la vista ya armada. */
export function TablaDeCursos({
  vista,
  conTemasPorCurso = TEMAS_POR_CURSO_EN_LA_COORDINACION,
  filas,
  sinTemas = false,
}: {
  vista: Pick<VistaDeCoordinacion, 'cursos' | 'totales'>
  /** CG3 · Sin la columna «Temas flojos» (pregunta 9 del corte 3). */
  conTemasPorCurso?: boolean
  /**
   * CP2 · Las filas que se dibujan, si hay una búsqueda puesta. Todo lo que resume sale de `vista`
   * entera, y con `filas` la fila «Total visible» no se dibuja (es la suma de toda la institución).
   */
  filas?: CursoVisible[]
  /** L28-c (C452): la pantalla no muestra los temas de la institución: no se manda a leerlos. */
  sinTemas?: boolean
}) {
  const resumen = resumenDeOcultos(vista.cursos, conTemasPorCurso)
  const porQue = conTemasPorCurso ? c.porQueOcultos : c.porQueOcultosSinTemas
  return (
    <>
      {(resumen.ocultos > 0 || resumen.enRango > 0) && (
        <div className="space-y-2">
          {resumen.enRango > 0 && <p className="cuerpo-s text-texto-suave" data-en-rango-conteo>{c.enRangoConteo(resumen.enRango, resumen.total)}</p>}
          {resumen.ocultos > 0 && <p className="cuerpo-s text-texto-suave" data-ocultos-conteo>{c.ocultosConteo(resumen.ocultos, resumen.total)}</p>}
          {resumen.masDeLaMitad && !sinTemas && (
            <p className="cuerpo-s text-texto" data-casi-todo-oculto>
              {c.casiTodoOculto}{' '}
              <a href="#coordinacion-temas" className="font-semibold text-accion underline-offset-2 hover:underline">{c.irATemas}</a>
            </p>
          )}
          <details className="nota text-texto-suave">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold text-texto">{porQue.titulo}</summary>
            <p>{porQue.detalle}</p>
          </details>
        </div>
      )}
      <TablaConScroll etiqueta={REGIONES.cursosDeLaInstitucion} primeraFija className="rounded-lg border border-borde bg-superficie-tarjeta">
        <table className="cuerpo-s w-full text-left">
          <caption className="sr-only">{REGIONES.cursosDeLaInstitucion}</caption>
          <thead>
            <tr className="border-b border-borde text-texto-suave">
              {Object.entries(c.columnasAgregadas).filter(([clave]) => conTemasPorCurso || clave !== 'temasFlojos').map(([clave, nombre]) => (
                <th key={nombre} scope="col" className={`px-4 py-3 font-semibold${clave === 'materia' || clave === 'docente' ? ' hidden sm:table-cell' : ''}`}>{nombre}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {(filas ?? vista.cursos).map((curso) => (
              <tr key={curso.id} data-curso={curso.id}>
                <th scope="row" className="px-4 py-3 font-semibold text-texto">
                  {curso.curso}
                  {/* C515 · A 390 px no están las columnas Materia ni Docente: el subtítulo es solo visual. */}
                  <span aria-hidden="true" className="nota block font-normal text-texto-suave sm:hidden">{curso.materia} · {curso.docente}</span>
                </th>
                <td className="hidden px-4 py-3 text-texto sm:table-cell">{curso.materia}</td>
                <td className="hidden px-4 py-3 text-texto sm:table-cell">{curso.docente}</td>
                <td className="whitespace-nowrap px-4 py-3 text-texto">{curso.alumnos ?? (curso.enRango?.alumnos ? <EnRango rango={curso.enRango.alumnos} /> : <Oculto />)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-texto">{curso.tareas}</td>
                <td className="whitespace-nowrap px-4 py-3 text-texto">{curso.entregas ?? (curso.enRango?.entregas ? <EnRango rango={curso.enRango.entregas} /> : <Oculto />)}</td>
                {conTemasPorCurso && (
                <td className="px-4 py-3 text-texto">
                  {curso.temasFlojos ? (
                    <>
                      {c.temasFlojosDelCurso(curso.temasFlojos.cantidad)}
                      {curso.temasFlojos.nombres.length > 0 && (
                        <span className="nota block text-texto-suave">{curso.temasFlojos.nombres.map((t) => t.tema).join(', ')}</span>
                      )}
                    </>
                  ) : curso.enRango?.temasFlojos ? (
                    <EnRango rango={curso.enRango.temasFlojos} />
                  ) : (
                    <Oculto />
                  )}
                </td>
                )}
              </tr>
            ))}
          </tbody>
          {!filas && (vista.totales.alumnos !== null || vista.totales.entregas !== null) && (
            <tfoot>
              <tr className="border-t border-borde text-texto-suave">
                <th scope="row" className="px-4 py-3 font-semibold text-texto-suave sm:hidden"><TotalVisible /></th>
                <th scope="row" colSpan={3} className="hidden px-4 py-3 font-semibold text-texto-suave sm:table-cell"><TotalVisible /></th>
                <td className="whitespace-nowrap px-4 py-3 text-texto-suave">{vista.totales.alumnos ?? ''}</td>
                <td aria-hidden="true" className="px-4 py-3 text-texto-suave">{c.sinTotal}</td>
                <td className="whitespace-nowrap px-4 py-3 text-texto-suave">{vista.totales.entregas ?? ''}</td>
                {conTemasPorCurso && <td aria-hidden="true" className="px-4 py-3 text-texto-suave">{c.sinTotal}</td>}
              </tr>
            </tfoot>
          )}
        </table>
      </TablaConScroll>
    </>
  )
}
