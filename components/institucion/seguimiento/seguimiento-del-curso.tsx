'use client'

import { focoDejadoPorElRescate } from '@/lib/foco-al-navegar'
import { useEffect, useId, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Clock } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import { QuitarAlumno } from '@/components/institucion/quitar-alumno'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { ArmarConTemas } from '@/components/institucion/seguimiento/armar-con-temas'
import { Boton } from '@/components/sistema/boton'
import { CLASES_DE_CAMPO, Etiqueta } from '@/components/sistema/campo'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { ReforzarVisible } from '@/components/institucion/seguimiento/sugerir-al-curso'
import { actividadDe, Chips, ListaDeTemas } from '@/components/institucion/seguimiento/temas-del-alumno'
import { cursoPorUnidad, filtrarAlumnosDelCurso, ordenarAlumnosDelCurso, type AlumnoDelCurso, type CriterioDeOrdenDelCurso, type VistaDelCurso } from '@/lib/vista-del-curso'
import { MIN_ALUMNOS_QUE_COMPARTEN, type EstadoDelLinkDelCurso } from '@/lib/cursos-institucion'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { CURSOS_INSTITUTO, INSTITUCION, SEGUIMIENTO_CURSO as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/** CG7a: «Ver temas» / «Ocultar temas» con chevron; el mismo botón en la tabla y en la tarjeta. */
function VerTemas({ abierto, idPanel, alAlternar }: { abierto: boolean; idPanel: string; alAlternar: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={abierto}
      aria-controls={idPanel}
      onClick={alAlternar}
      className="cuerpo-s inline-flex min-h-11 items-center gap-1 font-semibold text-accion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
    >
      {abierto ? T.ocultarTemas : T.verTemas}
      <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0 motion-safe:transition-transform', abierto && 'rotate-180')} />
    </button>
  )
}

type Abierto = { abierto: boolean; alAlternar: () => void }

/** BZ5 (P1-2): un alumno en el celular: nombre, «N prácticas · tramo», chips, y «Ver temas» y «Quitar» en la misma línea. */
function TarjetaDeAlumno({ a, nombre, quitar, abierto, alAlternar, idPanel }: { a: AlumnoDelCurso; nombre: string; quitar: React.ReactNode; idPanel: string } & Abierto) {
  return (
    <li className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-alumno={a.materiaId} data-tramo={a.tramo}>
      <p className="cuerpo break-words font-semibold text-texto">{nombre}</p>
      <p className="cuerpo-s text-texto">{T.practicasYTramo(a.practicas, actividadDe(a))}</p>
      {a.practicas === 0 && a.temas.length === 0 && !a.soloHizo ? (
        <div className="flex items-center justify-between gap-3">
          <p className="nota text-texto-suave">{T.sinPracticas}</p>
          {quitar}
        </div>
      ) : (
        <>
          {a.practicas === 0 && a.temas.length > 0 && <p className="nota text-texto-suave">{T.soloOtras}</p>}
          <Chips a={a} />
          <div className="flex items-center justify-between gap-3">
            <VerTemas abierto={abierto} idPanel={idPanel} alAlternar={alAlternar} />
            {quitar}
          </div>
          <div id={idPanel} hidden={!abierto}>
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
/** CN2: con más de 8 que comparten aparece «Buscar por nombre» (el umbral del buscador de la portada). */
const MIN_PARA_BUSCAR = 8

export function SeguimientoDelCurso({ vista, sugerir, puedeArmar = false, linkDelCurso }: { vista: VistaDelCurso; /** L22-d (C424) · Cómo está el link del curso, calculado en el servidor. */ linkDelCurso?: { estado: EstadoDelLinkDelCurso; venceEl: string | null }; /** L13.2 (C345) · La página lo pone solo con el puente a Armar disponible para este curso. */ puedeArmar?: boolean; /** CI3 · «Sugerir temas para practicar» (la página lo arma si hay 077): va debajo de «Temas para reforzar». */ sugerir?: React.ReactNode }) {
  const [alumnos, setAlumnos] = useState(vista.alumnos)
  const [aviso, setAviso] = useState('')
  const [link, setLink] = useState<{ url: string; vence: string; /** L22-d: generado con «Nuevo link» del encabezado: se muestra ahí. */ delEncabezado?: boolean } | null>(null)
  const router = useRouter()
  // L22-d (C424): con un link nuevo en pantalla (desde acá o desde «Quitar») el aviso del viejo se va.
  const estadoDelLink = link ? 'vigente' : (linkDelCurso?.estado ?? 'vigente')
  const avisaDelLink = estadoDelLink === 'vencePronto' || estadoDelLink === 'vencido'
  const [generando, setGenerando] = useState(false)
  // L28-c (C453): con el link vigente, «Nuevo link» pregunta antes. El botón se guarda para devolverle el foco si se cancela.
  const [confirmando, setConfirmando] = useState(false)
  const botonQueAbrio = useRef<HTMLButtonElement | null>(null)
  const confirmado = useRef(false)
  const [errorDeLink, setErrorDeLink] = useState(false)
  /** Dónde queda el foco al terminar «Nuevo link» (un objeto nuevo en cada intento). */
  const [enfocar, setEnfocar] = useState<{ destino: 'campo' | 'boton' } | null>(null)
  const idCurso = useId()
  const idAvisoDelLink = useId()
  // CK3 (C71): «Temas para reforzar» se calcula en el servidor (el cliente no tiene los conteos por tema). Al quitar se esconde en el momento,
  // atada a la `vista` con la que se escondió: cuando `router.refresh()` trae una vista nueva, vuelve solo si la lectura nueva la trae.
  const [escondidaPara, setEscondidaPara] = useState<VistaDelCurso | null>(null)
  const escondida = escondidaPara === vista
  const reforzar = escondida ? undefined : vista.temasParaReforzar
  // CK7b (P2-2a): mientras corre el `refresh`, el lugar de la sección se conserva (alto medido antes de esconderla) sin mostrar nada de la quitada.
  const [refrescando, empezarRefresh] = useTransition()
  const seccionReforzar = useRef<HTMLElement>(null)
  const [alto, setAlto] = useState(0)
  const habiaReforzar = (vista.temasParaReforzar ?? []).length > 0
  const esperandoReforzar = escondida && refrescando && habiaReforzar
  const idReforzar = useId()
  const idPorUnidad = useId()
  // CJ3: se recalcula con las filas que quedan en pantalla (al «Quitar» baja sin recargar); nada nuevo del servidor salvo los nombres de las unidades.
  const porUnidad = useMemo(() => cursoPorUnidad(vista.unidades ?? [], alumnos), [vista.unidades, alumnos])
  const [copiado, setCopiado] = useState(false)
  // L37 (C514): si copiar falla, se dice cómo copiarlo a mano.
  const [noSeCopio, setNoSeCopio] = useState(false)
  const base = useId()
  // CG7a: qué alumnos tienen los temas abiertos vive acá y lo comparten la tabla y la tarjeta: cambiar de ancho no lo pierde.
  // CM2: el criterio es solo estado (no va a la URL ni a la base) y arranca por nombre, como llega del servidor: el primer dibujo no salta.
  const [criterio, setCriterio] = useState<CriterioDeOrdenDelCurso>('nombre')
  const idOrden = useId()
  const ordenados = useMemo(() => ordenarAlumnosDelCurso(alumnos, criterio), [alumnos, criterio])
  const sortDe = (columna: CriterioDeOrdenDelCurso): 'ascending' | 'descending' | undefined => (criterio === columna ? (columna === 'flojos' ? 'descending' : 'ascending') : undefined)
  // CN2: la búsqueda es solo estado y arranca vacía (el primer dibujo no salta). Filtra después de ordenar: conserva el orden elegido.
  // Solo se aplica mientras el campo está a la vista (al quitar hasta 8 el campo se va y el filtro con él). Los conteos del curso salen de `alumnos`.
  const [busqueda, setBusqueda] = useState('')
  const idBusqueda = useId()
  const campoBusqueda = useRef<HTMLInputElement>(null)
  const campoDelLink = useRef<HTMLInputElement>(null)
  const conBusqueda = alumnos.length > MIN_PARA_BUSCAR
  const textoBuscado = conBusqueda ? busqueda.trim() : ''
  const visibles = useMemo(() => (textoBuscado ? filtrarAlumnosDelCurso(ordenados, textoBuscado) : ordenados), [ordenados, textoBuscado])
  const sinMovimiento = useReducedMotion()
  const [abiertos, setAbiertos] = useState<ReadonlySet<number>>(new Set())
  const alternar = (id: number) =>
    setAbiertos((previos) => {
      const sig = new Set(previos)
      if (!sig.delete(id)) sig.add(id)
      return sig
    })

  // CM6c: al reordenar, la primera fila con «Ver temas» abierto que se ve (tabla o tarjetas) se acerca a la vista.
  const reordenado = useRef(false)
  const cambiarCriterio = (c: CriterioDeOrdenDelCurso) => {
    reordenado.current = true
    setCriterio(c)
  }
  useEffect(() => {
    if (!reordenado.current) return
    reordenado.current = false
    for (const id of abiertos) {
      const fila = [...document.querySelectorAll<HTMLElement>(`[data-seguimiento-del-curso="${vista.cursoId}"] [data-alumno="${id}"]`)].find((el) => el.getClientRects().length > 0)
      if (fila) {
        // jsdom no tiene `scrollIntoView`.
        fila.scrollIntoView?.({ block: 'nearest', behavior: sinMovimiento ? 'auto' : 'smooth' })
        break
      }
    }
  }, [criterio, abiertos, vista.cursoId, sinMovimiento])

  useEffect(() => {
    if (enfocar === null) return
    const boton = document.querySelector<HTMLButtonElement>(`[data-seguimiento-del-curso="${vista.cursoId}"] [data-nuevo-link]`)
    // El foco solo se mueve si está en ese botón o en `body` (el botón deshabilitado lo pierde): si ya está en otro control, no se toca.
    const activo = document.activeElement
    // El diálogo de confirmación todavía puede estar cerrándose: su botón no es «otro control» que ella eligió.
    // L37 (C520): con el servidor lento, el rescate ya lo llevó al encabezado; ese tampoco es un lugar que ella eligió.
    if (activo && activo !== document.body && activo !== boton && !activo.closest('[role="alertdialog"]') && !focoDejadoPorElRescate(activo)) return
    if (enfocar.destino === 'boton') boton?.focus()
    else campoDelLink.current?.focus()
  }, [enfocar, vista.cursoId])

  async function renovarElLink() {
    setGenerando(true)
    setErrorDeLink(false)
    const res = await pedirJson<{ token: string; slug: string; venceEl: string }>(`/api/teacher/institucion/cursos/${vista.cursoId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'renovar_link' }),
    })
    setGenerando(false)
    if ('error' in res) {
      setErrorDeLink(true)
      return setEnfocar({ destino: 'boton' })
    }
    setCopiado(false)
    setLink({ url: `${window.location.origin}/i/${res.data.slug}/c/${res.data.token}`, vence: fechaLargaAR(res.data.venceEl), delEncabezado: true })
    setEnfocar({ destino: 'campo' })
    // Para que al volver con «atrás» no reaparezca el aviso del link viejo; la `key` no cambia y el link nuevo queda en pantalla.
    router.refresh()
  }

  async function copiar(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopiado(true)
      setNoSeCopio(false)
    } catch {
      setCopiado(false)
      setNoSeCopio(true)
      campoDelLink.current?.focus()
    }
  }

  const quitarDe = (a: AlumnoDelCurso, nombre: string) => (
    <QuitarAlumno
      cursoId={vista.cursoId}
      suave
      materiaId={a.materiaId}
      nombre={nombre}
      alLinkNuevo={(l) => {
        setCopiado(false)
        setNoSeCopio(false)
        setLink(l)
      }}
      alQuitar={(id) => {
        setAlumnos((previos) => previos.filter((x) => x.materiaId !== id))
        setAviso(T.quitado(nombre))
        setAlto(seccionReforzar.current?.offsetHeight ?? 0)
        setEscondidaPara(vista)
        empezarRefresh(() => router.refresh())
      }}
    />
  )

  const bloqueDelLink = link && (
    <div className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-link-nuevo>
      <p className="cuerpo-l text-texto">{T.linkNuevo.titulo}</p>
      <p className="cuerpo-s text-texto-suave">{T.linkNuevo.detalle}</p>
      <input ref={campoDelLink} readOnly value={link.url} aria-label={T.linkNuevo.etiqueta} onFocus={(e) => e.currentTarget.select()} className="cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-base px-3 text-texto" />
      <p className="nota text-texto-suave">{T.linkNuevo.vence(link.vence)}</p>
      <Boton variante="principal" onClick={() => void copiar(link.url)}>
        {copiado ? T.linkNuevo.copiado : T.linkNuevo.copiar}
      </Boton>
      {noSeCopio && <p role="alert" className="cuerpo-s text-texto">{INSTITUCION.noPudimosCopiar}</p>}
    </div>
  )

  return (
    <div className="space-y-4" data-seguimiento-del-curso={vista.cursoId}>
      <header className="space-y-1">
        <h2 id={idCurso} className="titulo-m break-words text-texto">{vista.curso}</h2>
        <p className="cuerpo-s break-words text-texto-suave">{vista.programa}</p>
        <p className="cuerpo-s font-semibold text-texto" data-comparten>{T.comparten(alumnos.length)}</p>
        <p className="nota text-texto-suave">{vista.coordina ? T.noEsAnonimoSiCoordina : vista.coordinacionVeTotales ? T.noEsAnonimoConTotales : T.noEsAnonimo}</p>
      </header>

      {link?.delEncabezado && bloqueDelLink}

      {estadoDelLink !== 'vigente' && (
        <div className="space-y-2">
          <p className={cn('cuerpo-s flex items-start gap-2', avisaDelLink ? 'text-texto' : 'text-texto-suave')} data-link-del-curso={estadoDelLink}>
            {avisaDelLink && <Clock aria-hidden="true" data-icono-link className="mt-0.5 size-4 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />}
            <span>
              {estadoDelLink === 'vencePronto' && linkDelCurso?.venceEl
                ? CURSOS_INSTITUTO.docente.link.porVencer(fechaLargaAR(linkDelCurso.venceEl))
                : CURSOS_INSTITUTO.docente.link.vencido}
            </span>
          </p>
          {/* L23-a (C427): el link todavía sirve, así que antes del botón se dice que uno nuevo lo mata. */}
          {estadoDelLink === 'vencePronto' && <p id={idAvisoDelLink} className="nota text-texto-suave">{CURSOS_INSTITUTO.docente.link.aviso}</p>}
          {errorDeLink && <p role="alert" className="cuerpo-s text-flojo">{CURSOS_INSTITUTO.docente.link.error}</p>}
          <Boton variante="secundario" aria-describedby={estadoDelLink === 'vencePronto' ? `${idCurso} ${idAvisoDelLink}` : idCurso} data-nuevo-link disabled={generando} onClick={(e) => {
            // Un link vencido ya no sirve: no hay nada que perder y no se pregunta.
            if (estadoDelLink !== 'vencePronto') return void renovarElLink()
            botonQueAbrio.current = e.currentTarget
            confirmado.current = false
            setConfirmando(true)
          }}>
            {generando ? CURSOS_INSTITUTO.docente.link.generando : CURSOS_INSTITUTO.docente.link.nuevo}
          </Boton>
        </div>
      )}

      {esperandoReforzar && (
        <div aria-busy="true" style={alto > 0 ? { minHeight: alto } : undefined} data-temas-para-reforzar-pendiente />
      )}

      {!esperandoReforzar && !reforzar?.length && alumnos.length > 0 && alumnos.length < MIN_ALUMNOS_QUE_COMPARTEN && (
        <p className="cuerpo-s text-texto-suave">{T.reforzarConPocos(MIN_ALUMNOS_QUE_COMPARTEN, puedeArmar)}</p>
      )}

      {reforzar && reforzar.length > 0 && (
        <section ref={seccionReforzar} aria-labelledby={idReforzar} className="space-y-1 rounded-lg border border-accion-tenue-borde bg-accion-tenue p-4" data-temas-para-reforzar>
          <h3 id={idReforzar} className="cuerpo-l text-texto">{T.reforzarTitulo}</h3>
          <p className="cuerpo-s text-texto-suave">{T.reforzarDetalle}</p>
          <ul role="list" className="list-disc space-y-0.5 pl-5">
            {reforzar.map((t) => (
              <li key={`${t.unidadOrden}-${t.tema}`} className="cuerpo-s text-texto">
                {t.tema}
                <span className="nota block text-texto-suave">{t.unidad}</span>
              </li>
            ))}
          </ul>
          {puedeArmar && (
            <div className="pt-2">
              <ArmarConTemas cursoId={vista.cursoId} curso={vista.curso} temas={reforzar.map((t) => t.tema)} />
            </div>
          )}
        </section>
      )}

      {porUnidad && (porUnidad.lineas.length > 0 || porUnidad.conPocos.length > 0) && (
        <section aria-labelledby={idPorUnidad} className="space-y-1 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-curso-por-unidad>
          <h3 id={idPorUnidad} className="cuerpo-l text-texto">{T.porUnidad.titulo}</h3>
          <p className="cuerpo-s text-texto-suave">{T.porUnidad.detalle}</p>
          {porUnidad.lineas.length > 0 && (
            <ul role="list" className="space-y-0.5">
              {porUnidad.lineas.map((l) => (
                <li key={l.orden} className="cuerpo-s text-texto" data-unidad-del-curso={l.orden}>
                  {T.porUnidad.linea(l.titulo, l.practicaron, l.conFlojo)}
                </li>
              ))}
            </ul>
          )}
          {porUnidad.conPocos.length > 0 && <p className="nota text-texto-suave">{T.porUnidad.conPocos(porUnidad.conPocos)}</p>}
        </section>
      )}

      <ReforzarVisible.Provider value={!escondida}>{sugerir}</ReforzarVisible.Provider>

      <div role="status" className={cn('cuerpo-s text-texto empty:sr-only', aviso && 'border-l-2 border-accion pl-3')}>{aviso}</div>

      {!link?.delEncabezado && bloqueDelLink}

      {alumnos.length === 0 ? (
        <EstadoVacio titulo={T.sinNadie} detalle={T.sinNadieDetalle} nivel="h3" />
      ) : (
        <>
          {alumnos.length > 1 && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex flex-col gap-1 sm:w-64" data-orden-del-curso>
                <Etiqueta htmlFor={idOrden}>{T.orden.etiqueta}</Etiqueta>
                <select id={idOrden} className={CLASES_DE_CAMPO} value={criterio} onChange={(e) => cambiarCriterio(e.target.value as CriterioDeOrdenDelCurso)}>
                  {(Object.keys(T.orden.opciones) as CriterioDeOrdenDelCurso[]).map((c) => (
                    <option key={c} value={c}>{T.orden.opciones[c]}</option>
                  ))}
                </select>
              </div>
              {conBusqueda && (
                <div className="flex flex-col gap-1 sm:w-64" data-buscar-en-el-curso>
                  <Etiqueta htmlFor={idBusqueda}>{T.buscar.etiqueta}</Etiqueta>
                  <input
                    ref={campoBusqueda}
                    id={idBusqueda}
                    type="search"
                    autoComplete="off"
                    enterKeyHint="search"
                    maxLength={80}
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    aria-describedby={`${idBusqueda}-ayuda`}
                    className={CLASES_DE_CAMPO}
                  />
                  <p id={`${idBusqueda}-ayuda`} className="nota text-texto-suave">{T.buscar.ayuda}</p>
                </div>
              )}
            </div>
          )}
          {conBusqueda && (
            <p role="status" className="cuerpo-s text-texto empty:sr-only" data-buscar-mostrando>
              {textoBuscado ? T.buscar.mostrando(visibles.length, alumnos.length) : ''}
            </p>
          )}
          {textoBuscado && visibles.length === 0 && (
            <div className="space-y-2" data-buscar-ninguno>
              <p className="cuerpo text-texto">{T.buscar.ninguno(textoBuscado)}</p>
              <Boton
                variante="secundario"
                onClick={() => {
                  setBusqueda('')
                  campoBusqueda.current?.focus()
                }}
              >
                {T.buscar.borrar}
              </Boton>
            </div>
          )}
          {!(textoBuscado && visibles.length === 0) && (
            <>
            {/* CG7a: las dos vistas están en el DOM y se alternan con CSS (sin matchMedia): sin cambio de árbol al hidratar. La oculta es display:none: fuera del árbol accesible. Ids con prefijo por vista. */}
            <ul role="list" aria-label={T.listaEtiqueta(vista.curso)} className="space-y-3 sm:hidden" data-vista="tarjetas">
              {visibles.map((a) => {
                const nombre = a.nombre || T.sinNombre
                return <TarjetaDeAlumno key={a.materiaId} a={a} nombre={nombre} quitar={quitarDe(a, nombre)} abierto={abiertos.has(a.materiaId)} alAlternar={() => alternar(a.materiaId)} idPanel={`${base}-tarjeta-${a.materiaId}`} />
              })}
            </ul>
            <div className="hidden sm:block" data-vista="tabla">
              <TablaConScroll etiqueta={T.tablaEtiqueta(vista.curso)}>
                <table className="w-full border-collapse text-left">
                  <caption className="sr-only">{T.tablaEtiqueta(vista.curso)}</caption>
                  <thead>
                    <tr className="border-b border-borde">
                      <th scope="col" aria-sort={sortDe('nombre') ?? undefined} className="cuerpo px-3 py-2 text-texto">{T.columnas.alumno}</th>
                      <th scope="col" className="cuerpo px-3 py-2 text-texto">{T.columnas.practicas}</th>
                      <th scope="col" aria-sort={sortDe('actividad')} className="cuerpo px-3 py-2 text-texto">{T.columnas.actividad}</th>
                      <th scope="col" aria-sort={sortDe('flojos')} className="cuerpo px-3 py-2 text-texto">{T.columnas.temas}</th>
                      <th scope="col" className="cuerpo px-3 py-2 text-texto">{T.columnas.acciones}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((a) => {
                      const nombre = a.nombre || T.sinNombre
                      const idPanel = `${base}-tabla-${a.materiaId}`
                      return (
                        <tr key={a.materiaId} className="border-b border-borde align-top last:border-b-0" data-alumno={a.materiaId}>
                          <th scope="row" className="cuerpo break-words wrap-anywhere px-3 py-2 text-left font-semibold text-texto">{nombre}</th>
                          <td className="cuerpo whitespace-nowrap px-3 py-2 text-texto">{T.practicas(a.practicas)}</td>
                          <td className="cuerpo whitespace-nowrap px-3 py-2 text-texto" data-tramo={a.tramo}>{actividadDe(a)}</td>
                          <td className="space-y-1 px-3 py-2">
                            {a.practicas === 0 && a.temas.length === 0 && !a.soloHizo ? (
                              <p className="nota text-texto-suave">{T.sinPracticas}</p>
                            ) : (
                              <>
                                {a.practicas === 0 && a.temas.length > 0 && <p className="nota text-texto-suave">{T.soloOtras}</p>}
                                <Chips a={a} />
                                <div>
                                  <VerTemas abierto={abiertos.has(a.materiaId)} idPanel={idPanel} alAlternar={() => alternar(a.materiaId)} />
                                </div>
                                <div id={idPanel} hidden={!abiertos.has(a.materiaId)}>
                                  <ListaDeTemas a={a} />
                                </div>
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
            </div>
            </>
          )}
        </>
      )}

      <ConfirmarAccion
        abierto={confirmando}
        titulo={CURSOS_INSTITUTO.docente.link.confirmar.titulo(vista.curso)}
        detalle={CURSOS_INSTITUTO.docente.link.confirmar.detalle}
        textoConfirmar={CURSOS_INSTITUTO.docente.link.confirmar.si}
        textoCancelar={CURSOS_INSTITUTO.docente.link.confirmar.no}
        alConfirmar={() => {
          confirmado.current = true
          setConfirmando(false)
          void renovarElLink()
        }}
        alCancelar={() => setConfirmando(false)}
        // Sin `Trigger`, Radix no sabe a dónde volver. Si confirmó, el foco lo lleva el efecto de arriba al link nuevo.
        alCerrarFoco={(evento) => {
          evento.preventDefault()
          if (!confirmado.current) botonQueAbrio.current?.focus()
        }}
      />
    </div>
  )
}
