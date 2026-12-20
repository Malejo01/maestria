'use client'

import { useId, useState, useSyncExternalStore } from 'react'
import { QuitarAlumno } from '@/components/institucion/quitar-alumno'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { temasPorUnidad, type AlumnoDelCurso, type VistaDelCurso } from '@/lib/vista-del-curso'
import { SEGUIMIENTO_CURSO as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

const CLASE_DE_NIVEL = {
  bien: 'bg-logrado-fondo text-logrado',
  regular: 'border border-borde bg-superficie-suave text-texto',
  flojo: 'bg-flojo-fondo text-flojo',
} as const
const CHIP = 'inline-flex min-h-6 items-center whitespace-nowrap rounded-sm px-2 py-0.5 cuerpo-s font-semibold'

/** BZ5 (P1-2): desde 640 px (`sm`) la lista es una tabla; por debajo, una tarjeta por alumno. Sin `matchMedia` (o sin cliente) se asume la tabla. */
function useDesdeSm() {
  return useSyncExternalStore(
    (avisar) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const m = window.matchMedia('(min-width: 640px)')
      m.addEventListener('change', avisar)
      return () => m.removeEventListener('change', avisar)
    },
    () => (typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 640px)').matches : true),
    () => true,
  )
}

export function Chips({ a }: { a: Pick<AlumnoDelCurso, 'bien' | 'regular' | 'flojos'> }) {
  return (
    <span className="flex flex-wrap gap-1" data-chips="">
      <span className={cn(CHIP, CLASE_DE_NIVEL.bien)}>{T.bien(a.bien)}</span>
      <span className={cn(CHIP, CLASE_DE_NIVEL.regular)}>{T.regular(a.regular)}</span>
      <span className={cn(CHIP, CLASE_DE_NIVEL.flojo)}>{T.flojos(a.flojos)}</span>
    </span>
  )
}

/** CG4: los temas del alumno por unidad, en el orden del programa; se abren solas las unidades con flojos. Solo reagrupa lo que ya se veía. */
export function ListaDeTemas({ a }: { a: AlumnoDelCurso }) {
  if (a.temas.length === 0) return <p className="cuerpo-s text-texto-suave">{T.sinTemas}</p>
  return (
    <div className="space-y-2">
      {temasPorUnidad(a.temas).map((g) => {
        const cuenta = (n: string) => g.temas.filter((t) => t.nivel === n).length
        const flojos = cuenta('flojo')
        return (
          <details key={g.unidadOrden} open={flojos > 0} data-unidad={g.unidadOrden} className="rounded-md border border-borde px-3">
            <summary className="cuerpo-s flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">
              <span className="min-w-0 font-semibold text-texto">{g.unidad}</span>
              <span className="nota text-texto-suave">{T.resumenDeUnidad(flojos, cuenta('regular'), cuenta('bien'))}</span>
            </summary>
            <ul role="list" className="divide-y divide-borde pb-1">
              {g.temas.map((t) => (
                <li key={`${t.unidadOrden}-${t.tema}`} className="flex items-center justify-between gap-3 py-1">
                  <span className="cuerpo-s min-w-0 text-texto">{t.tema}</span>
                  <span className={cn(CHIP, CLASE_DE_NIVEL[t.nivel])}>{T.nivel[t.nivel]}</span>
                </li>
              ))}
            </ul>
          </details>
        )
      })}
    </div>
  )
}

/** BZ5 (P1-2): un alumno en el celular: nombre, «N prácticas · tramo», chips, y «Ver temas» y «Quitar» en la misma línea. */
function TarjetaDeAlumno({ a, nombre, quitar }: { a: AlumnoDelCurso; nombre: string; quitar: React.ReactNode }) {
  const [abierto, setAbierto] = useState(false)
  const idTemas = useId()
  const sinPracticas = a.practicas === 0
  return (
    <li className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-alumno={a.materiaId} data-tramo={a.tramo}>
      <p className="cuerpo font-semibold text-texto">{nombre}</p>
      <p className="cuerpo-s text-texto">{T.practicasYTramo(a.practicas, T.tramos[a.tramo])}</p>
      {sinPracticas ? (
        <div className="flex items-center justify-between gap-3">
          <p className="nota text-texto-suave">{T.sinPracticas}</p>
          {quitar}
        </div>
      ) : (
        <>
          <Chips a={a} />
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              aria-expanded={abierto}
              aria-controls={idTemas}
              onClick={() => setAbierto((v) => !v)}
              className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
            >
              {T.verTemas}
            </button>
            {quitar}
          </div>
          <div id={idTemas} hidden={!abierto}>
            <ListaDeTemas a={a} />
          </div>
        </>
      )}
    </li>
  )
}

/**
 * BZ3 · El seguimiento REAL de un curso: solo quienes comparten. Nombre, cuántas prácticas, tramo de actividad (nunca la fecha) y nivel
 * por tema. «N comparten» es lo único que se cuenta. Cada fila trae «Quitar» (BZ2); al quitar, la fila sale de la pantalla al instante.
 */
export function SeguimientoDelCurso({ vista }: { vista: VistaDelCurso }) {
  const [alumnos, setAlumnos] = useState(vista.alumnos)
  const [aviso, setAviso] = useState('')
  const [link, setLink] = useState<{ url: string; vence: string } | null>(null)
  const idReforzar = useId()
  const [copiado, setCopiado] = useState(false)
  const desdeSm = useDesdeSm()

  async function copiar(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }

  const quitarDe = (a: AlumnoDelCurso, nombre: string) => (
    <QuitarAlumno
      cursoId={vista.cursoId}
      materiaId={a.materiaId}
      nombre={nombre}
      alLinkNuevo={(l) => {
        setCopiado(false)
        setLink(l)
      }}
      alQuitar={(id) => {
        setAlumnos((previos) => previos.filter((x) => x.materiaId !== id))
        setAviso(T.quitado(nombre))
      }}
    />
  )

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
              <li key={`${t.unidadOrden}-${t.tema}`} className="cuerpo-s text-texto">
                {t.tema}
                <span className="nota block text-texto-suave">{t.unidad}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div role="status" className={cn('cuerpo-s text-texto empty:sr-only', aviso && 'border-l-2 border-accion pl-3')}>{aviso}</div>

      {link && (
        <div className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-link-nuevo>
          <p className="titulo-s text-texto">{T.linkNuevo.titulo}</p>
          <p className="cuerpo-s text-texto-suave">{T.linkNuevo.detalle}</p>
          <input readOnly value={link.url} aria-label={T.linkNuevo.etiqueta} onFocus={(e) => e.currentTarget.select()} className="cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-base px-3 text-texto" />
          <p className="nota text-texto-suave">{T.linkNuevo.vence(link.vence)}</p>
          <Boton variante="principal" onClick={() => void copiar(link.url)}>
            {copiado ? T.linkNuevo.copiado : T.linkNuevo.copiar}
          </Boton>
        </div>
      )}

      {alumnos.length === 0 ? (
        <EstadoVacio titulo={T.sinNadie} detalle={T.sinNadieDetalle} nivel="h3" />
      ) : !desdeSm ? (
        <ul role="list" aria-label={T.listaEtiqueta(vista.curso)} className="space-y-3">
          {alumnos.map((a) => {
            const nombre = a.nombre || T.sinNombre
            return <TarjetaDeAlumno key={a.materiaId} a={a} nombre={nombre} quitar={quitarDe(a, nombre)} />
          })}
        </ul>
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
                      {a.practicas === 0 ? (
                        <p className="nota text-texto-suave">{T.sinPracticas}</p>
                      ) : (
                        <>
                          <Chips a={a} />
                          <details>
                            <summary className="cuerpo-s inline-flex min-h-11 cursor-pointer items-center font-semibold text-accion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">{T.verTemas}</summary>
                            <ListaDeTemas a={a} />
                          </details>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2">{quitarDe(a, nombre)}</td>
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
