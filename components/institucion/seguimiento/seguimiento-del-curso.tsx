'use client'

import { useId, useState } from 'react'
import { QuitarAlumno } from '@/components/institucion/quitar-alumno'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import type { VistaDelCurso } from '@/lib/vista-del-curso'
import { SEGUIMIENTO_CURSO as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

const CLASE_DE_NIVEL = {
  bien: 'bg-logrado-fondo text-logrado',
  regular: 'border border-borde bg-superficie-suave text-texto',
  flojo: 'bg-flojo-fondo text-flojo',
} as const
const CHIP = 'inline-flex min-h-6 items-center whitespace-nowrap rounded-sm px-2 py-0.5 cuerpo-s font-semibold'

/**
 * BZ3 · El seguimiento REAL de un curso: solo quienes comparten. Nombre, cuántas prácticas, tramo de actividad (nunca la fecha) y nivel
 * por tema. «N comparten» es lo único que se cuenta. Cada fila trae «Quitar» (BZ2); al quitar, la fila sale de la pantalla al instante.
 */
export function SeguimientoDelCurso({ vista }: { vista: VistaDelCurso }) {
  const [alumnos, setAlumnos] = useState(vista.alumnos)
  const [aviso, setAviso] = useState('')
  const [link, setLink] = useState<{ url: string; vence: string } | null>(null)
  const idReforzar = useId()

  return (
    <div className="space-y-4" data-seguimiento-del-curso={vista.cursoId}>
      <header className="space-y-1">
        <h2 className="titulo-m text-texto">{vista.curso}</h2>
        <p className="cuerpo-s text-texto-suave">{vista.programa}</p>
        <p className="cuerpo-s font-semibold text-texto" data-comparten>{T.comparten(alumnos.length)}</p>
        <p className="nota text-texto-suave">{T.noEsAnonimo}</p>
      </header>

      {vista.temasParaReforzar && vista.temasParaReforzar.length > 0 && (
        <section aria-labelledby={idReforzar} className="space-y-1 rounded-lg border border-accion-tenue-borde bg-accion-tenue p-4" data-temas-para-reforzar>
          <h3 id={idReforzar} className="titulo-s text-texto">{T.reforzarTitulo}</h3>
          <p className="cuerpo-s text-texto-suave">{T.reforzarDetalle}</p>
          <ul role="list" className="list-disc space-y-0.5 pl-5">
            {vista.temasParaReforzar.map((t) => (
              <li key={t} className="cuerpo-s text-texto">{t}</li>
            ))}
          </ul>
        </section>
      )}

      <div role="status" className="cuerpo-s text-texto empty:sr-only">{aviso}</div>

      {link && (
        <div className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-link-nuevo>
          <p className="titulo-s text-texto">{T.linkNuevo.titulo}</p>
          <p className="cuerpo-s text-texto-suave">{T.linkNuevo.detalle}</p>
          <input readOnly value={link.url} aria-label={T.linkNuevo.etiqueta} onFocus={(e) => e.currentTarget.select()} className="cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-base px-3 text-texto" />
          <p className="nota text-texto-suave">{T.linkNuevo.vence(link.vence)}</p>
        </div>
      )}

      {alumnos.length === 0 ? (
        <EstadoVacio titulo={T.sinNadie} detalle={T.sinNadieDetalle} nivel="h3" />
      ) : (
        <TablaConScroll etiqueta={T.tablaEtiqueta(vista.curso)}>
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">{T.tablaEtiqueta(vista.curso)}</caption>
            <thead>
              <tr className="border-b border-borde">
                <th scope="col" className="cuerpo px-3 py-2 text-texto">{T.columnas.alumno}</th>
                <th scope="col" className="cuerpo px-3 py-2 text-texto">{T.columnas.practicas}</th>
                <th scope="col" className="cuerpo px-3 py-2 text-texto">{T.columnas.actividad}</th>
                <th scope="col" className="cuerpo px-3 py-2 text-texto">{T.columnas.temas}</th>
                <th scope="col" className="cuerpo px-3 py-2 text-texto">{T.columnas.acciones}</th>
              </tr>
            </thead>
            <tbody>
              {alumnos.map((a) => {
                const nombre = a.nombre || T.sinNombre
                return (
                  <tr key={a.materiaId} className="border-b border-borde align-top last:border-b-0" data-alumno={a.materiaId}>
                    <th scope="row" className="cuerpo px-3 py-2 text-left font-semibold text-texto">{nombre}</th>
                    <td className="cuerpo whitespace-nowrap px-3 py-2 text-texto">{T.practicas(a.practicas)}</td>
                    <td className="cuerpo whitespace-nowrap px-3 py-2 text-texto" data-tramo={a.tramo}>{T.tramos[a.tramo]}</td>
                    <td className="space-y-1 px-3 py-2">
                      <span className="flex flex-wrap gap-1">
                        <span className={cn(CHIP, CLASE_DE_NIVEL.bien)}>{T.bien(a.bien)}</span>
                        <span className={cn(CHIP, CLASE_DE_NIVEL.regular)}>{T.regular(a.regular)}</span>
                        <span className={cn(CHIP, CLASE_DE_NIVEL.flojo)}>{T.flojos(a.flojos)}</span>
                      </span>
                      <details>
                        <summary className="cuerpo-s inline-flex min-h-11 cursor-pointer items-center font-semibold text-accion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">{T.verTemas}</summary>
                        {a.temas.length === 0 ? (
                          <p className="cuerpo-s text-texto-suave">{T.sinTemas}</p>
                        ) : (
                          <ul role="list" className="divide-y divide-borde">
                            {a.temas.map((t) => (
                              <li key={t.tema} className="flex items-center justify-between gap-3 py-1">
                                <span className="cuerpo-s min-w-0 text-texto">{t.tema}</span>
                                <span className={cn(CHIP, CLASE_DE_NIVEL[t.nivel])}>{T.nivel[t.nivel]}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </details>
                    </td>
                    <td className="px-3 py-2">
                      <QuitarAlumno
                        cursoId={vista.cursoId}
                        materiaId={a.materiaId}
                        nombre={nombre}
                        alLinkNuevo={setLink}
                        alQuitar={(id) => {
                          setAlumnos((previos) => previos.filter((x) => x.materiaId !== id))
                          setAviso(T.quitado(nombre))
                        }}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TablaConScroll>
      )}
    </div>
  )
}
