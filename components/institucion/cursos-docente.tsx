'use client'

import type { AlCerrarElCurso } from '@/lib/cierre-de-curso-en-el-plan-server'
import { focoDejadoPorElRescate } from '@/lib/foco-al-navegar'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Clock } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useEffect, useId, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Campo, CLASES_DE_CAMPO, Etiqueta } from '@/components/sistema/campo'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import type { CursoCerrado, CursoDeLaDocente, ProgramaParaCurso } from '@/lib/cursos-institucion-server'
import { estadoDelLinkDelCurso, LARGO_MAXIMO_NOMBRE_DE_CURSO, type EstadoDeLaSugerencia } from '@/lib/cursos-institucion'
import { fechaLargaAR, fechaLargaConAnioAR } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { cn } from '@/lib/utils'
import { BANCO_EN_ARMAR, CURSOS_INSTITUTO as T, INSTITUCION, SEGUIMIENTO_CURSO as S } from '@/lib/textos'

/**
 * BZ2 · La docente arma sus cursos del instituto: crea uno sobre un programa de su instituto (Superior, publicado), copia el link
 * (se muestra UNA vez: después solo «Nuevo link»), lo renueva y cierra el curso.
 *
 * Acá NO se muestra quién se sumó ni cuántos son: eso es el seguimiento (BZ3) y solo de quienes comparten con ella.
 */
type LinkNuevo = { url: string; vence: string }

export function CursosDocente({ cursosIniciales, cerradosIniciales = [], programas, sugerencias = {}, programasParaArmar = [], programasSoloImprimir = [], ahoraDelServidor, coordinacionVeTotales = false }: { cursosIniciales: CursoDeLaDocente[]; /** L37-a (C510). */ cerradosIniciales?: CursoCerrado[]; programas: ProgramaParaCurso[]; /** CR2: el estado de la sugerencia de temas por id de curso (solo los que tienen). */ sugerencias?: Record<number, EstadoDeLaSugerencia>; /** L11-3: los programas cuyos cursos llevan el botón hacia Armar; lo decide el servidor. */ programasParaArmar?: readonly number[]; /** ux79: los programas sin un grupo con miembros al que mandarle. */ programasSoloImprimir?: readonly number[]; /** L21-b: la hora del servidor (ISO) para el aviso del link, igual en el HTML y en la hidratación. */ ahoraDelServidor?: string; /** L54 (C663): la coordinación ve totales de los cursos con link (lo decide el servidor). */ coordinacionVeTotales?: boolean }) {
  const router = useRouter()
  const [cursos, setCursos] = useState(cursosIniciales)
  const [cerrados, setCerrados] = useState(cerradosIniciales)
  const [links, setLinks] = useState<Record<number, LinkNuevo>>({})
  const [copiado, setCopiado] = useState<number | null>(null)
  const [noSeCopio, setNoSeCopio] = useState<number | null>(null)
  const [nombre, setNombre] = useState('')
  const [programaId, setProgramaId] = useState('')
  const [errorDeCrear, setErrorDeCrear] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)
  const [ocupados, setOcupados] = useState<ReadonlySet<number>>(new Set())
  /** La última renovación pedida por curso: la respuesta que vuelve y no es esa se descarta. */
  const ultimoPedido = useRef<Record<number, number>>({})
  /** El curso cuyo link recién renovado recibe el foco (un objeto nuevo en cada renovación). */
  const [enfocar, setEnfocar] = useState<{ id: number; destino: 'campo' | 'boton' } | null>(null)
  const [errorDeLink, setErrorDeLink] = useState<{ id: number; texto: string } | null>(null)
  const [aCerrar, setACerrar] = useState<CursoDeLaDocente | null>(null)
  const [cerrando, setCerrando] = useState(false)
  const [errorDeCerrar, setErrorDeCerrar] = useState<string | null>(null)
  /** L48-8 (J5): qué pasa con el plan al cerrar; la respuesta de otro curso no se muestra. */
  const [alPlan, setAlPlan] = useState<(AlCerrarElCurso & { cursoId: number }) | null>(null)
  /** L29 (C454): el «Cerrar curso» que abrió el diálogo, y si de verdad se cerró (entonces la tarjeta desaparece). */
  const botonDeCerrar = useRef<HTMLButtonElement | null>(null)
  const seCerro = useRef(false)
  /** L37 (C514): el título que recibe el foco cuando la tarjeta cerrada desaparece. */
  const destinoTrasCerrar = useRef('')
  const [aviso, setAviso] = useState('')
  /** L28-c (C453): el curso con link vigente cuyo «Nuevo link» espera confirmación. */
  const [aRenovar, setARenovar] = useState<CursoDeLaDocente | null>(null)
  /** El «Nuevo link» que abrió el diálogo, para devolverle el foco si se cancela. */
  const botonQueAbrio = useRef<HTMLButtonElement | null>(null)
  const confirmado = useRef(false)
  /** El curso recién creado: se resalta y el foco va a su link. */
  const [nuevoId, setNuevoId] = useState<number | null>(null)
  const campoDelLink = useRef<HTMLInputElement>(null)
  /** L21-b: el «ahora» de esta visita, el del servidor. */
  const [ahora] = useState(() => (ahoraDelServidor ? new Date(ahoraDelServidor) : new Date()))
  /** L21-b: los que llegaron con el link por vencer o recién vencido. Se calcula una vez: al renovar, la tarjeta no cambia de lugar. */
  const [conLinkUrgente] = useState<ReadonlySet<number>>(() => new Set(cursosIniciales.filter((c) => ['vencePronto', 'vencido'].includes(estadoDelLinkDelCurso(c, ahora))).map((c) => c.id)))
  /** Primero el link (sin él no entra nadie), después la sugerencia vencida. */
  const urgencia = (id: number) => (conLinkUrgente.has(id) ? 2 : Number(sugerencias[id]?.estado === 'vencida'))
  const enOrden = [...cursos].sort((a, b) => urgencia(b.id) - urgencia(a.id))
  /** L11-3: el curso cuya materia se está preparando (una a la vez) y el que falló. */
  const [preparandoId, setPreparandoId] = useState<number | null>(null)
  const preparando = useRef(false)
  const [errorDeArmar, setErrorDeArmar] = useState<number | null>(null)

  const idNombre = useId()
  const idPrograma = useId()
  const idCrear = useId()
  const idTitulo = useId()
  const tituloDe = (id: number) => `${idTitulo}-${id}`
  const urlDe = (slug: string, token: string) => `${window.location.origin}/i/${slug}/c/${token}`

  // P0-1: al crear, el foco va al link nuevo (su onFocus lo selecciona) y se lo lleva a la vista.
  useEffect(() => {
    if (nuevoId === null) return
    const campo = campoDelLink.current
    if (!campo) return
    campo.focus()
    campo.scrollIntoView?.({ block: 'center' })
  }, [nuevoId])

  const campoDe = (id: number) => document.querySelector<HTMLInputElement>(`[data-curso="${id}"] input[readonly]`)

  const botonNuevoDe = (id: number) => document.querySelector<HTMLButtonElement>(`[data-curso="${id}"] [data-nuevo-link]`)

  useEffect(() => {
    if (enfocar === null) return
    const boton = botonNuevoDe(enfocar.id)
    // El foco solo se mueve si está en el botón de ese curso o en `body` (el botón deshabilitado lo pierde): si ya está en otro control, no se toca.
    const activo = document.activeElement
    // El diálogo de confirmación todavía puede estar cerrándose: su botón no es «otro control» que ella eligió.
    // L37 (C520): con el servidor lento, el rescate ya lo llevó al encabezado; ese tampoco es un lugar que ella eligió.
    if (activo && activo !== document.body && activo !== boton && !activo.closest('[role="alertdialog"]') && !focoDejadoPorElRescate(activo)) return
    if (enfocar.destino === 'boton') return boton?.focus()
    const campo = campoDe(enfocar.id)
    if (!campo) return
    campo.focus()
    campo.scrollIntoView?.({ block: 'center' })
  }, [enfocar])

  function enfocarElCampoInvalido(idDelCampo: string) {
    document.getElementById(idDelCampo)?.focus()
  }

  async function crear(evento: React.FormEvent) {
    evento.preventDefault()
    setErrorDeCrear(null)
    if (!nombre.trim()) {
      setErrorDeCrear(T.docente.crear.errorNombre)
      return enfocarElCampoInvalido(idNombre)
    }
    if (!programaId) {
      setErrorDeCrear(T.docente.crear.errorPrograma)
      return enfocarElCampoInvalido(idPrograma)
    }
    setCreando(true)
    const res = await pedirJson<{ id: number; token: string; slug: string; venceEl: string }>('/api/teacher/institucion/cursos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: nombre.trim(), programaId: Number(programaId) }),
    })
    setCreando(false)
    if ('error' in res) return setErrorDeCrear(res.noEncontrado ? T.docente.crear.error : res.error)
    const programa = programas.find((p) => p.id === Number(programaId))
    setCursos((previos) => [{ id: res.data.id, nombre: nombre.trim(), programaId: Number(programaId), programa: programa?.nombre ?? '', linkVigente: true, venceEl: res.data.venceEl, creadoEl: new Date().toISOString() }, ...previos])
    setLinks((previos) => ({ ...previos, [res.data.id]: { url: urlDe(res.data.slug, res.data.token), vence: fechaLargaAR(res.data.venceEl) } }))
    setNuevoId(res.data.id)
    setAviso(T.docente.crear.listo(nombre.trim()))
    setNombre('')
    setProgramaId('')
  }

  async function renovar(curso: CursoDeLaDocente) {
    const pedido = (ultimoPedido.current[curso.id] ?? 0) + 1
    ultimoPedido.current[curso.id] = pedido
    setOcupados((previos) => new Set(previos).add(curso.id))
    setErrorDeLink((previo) => (previo?.id === curso.id ? null : previo))
    setAviso('')
    setCopiado(null)
    setNoSeCopio(null)
    setNuevoId(null)
    const res = await pedirJson<{ token: string; slug: string; venceEl: string }>(`/api/teacher/institucion/cursos/${curso.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'renovar_link' }),
    })
    if (ultimoPedido.current[curso.id] !== pedido) return
    setOcupados((previos) => {
      const sig = new Set(previos)
      sig.delete(curso.id)
      return sig
    })
    if ('error' in res) {
      setErrorDeLink({ id: curso.id, texto: T.docente.link.error })
      return setEnfocar({ id: curso.id, destino: 'boton' })
    }
    setLinks((previos) => ({ ...previos, [curso.id]: { url: urlDe(res.data.slug, res.data.token), vence: fechaLargaAR(res.data.venceEl) } }))
    setCursos((previos) => previos.map((c) => (c.id === curso.id ? { ...c, linkVigente: true, venceEl: res.data.venceEl } : c)))
    setAviso(T.docente.link.listo)
    setEnfocar({ id: curso.id, destino: 'campo' })
  }

  async function copiar(id: number, url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopiado(id)
      setNoSeCopio(null)
      setAviso(T.docente.link.copiado)
    } catch {
      setCopiado(null)
      setNoSeCopio(id)
      setAviso('')
      campoDe(id)?.focus()
    }
  }

  async function armar(cursoId: number) {
    if (preparando.current) return
    preparando.current = true
    setPreparandoId(cursoId)
    setErrorDeArmar(null)
    setAviso(BANCO_EN_ARMAR.curso.preparando)
    const res = await pedirJson<{ materiaId: number }>(`/api/teacher/institucion/cursos/${cursoId}/materia`, { method: 'POST' })
    if ('error' in res) {
      preparando.current = false
      setPreparandoId(null)
      setAviso('')
      return setErrorDeArmar(cursoId)
    }
    // Queda ocupado hasta que cambia la pantalla: un segundo clic no vuelve a pedir.
    router.push(`/teacher?seccion=tareas&armar=1&materia=${res.data.materiaId}`)
  }

  async function leerAlPlan(cursoId: number) {
    const res = await pedirJson<AlCerrarElCurso>(`/api/teacher/institucion/cursos/${cursoId}`)
    // Si la lectura falla, el diálogo queda como siempre: no traba el cierre.
    if (res && 'data' in res && res.data) setAlPlan({ ...res.data, cursoId })
  }

  async function cerrar() {
    if (!aCerrar) return
    setCerrando(true)
    setErrorDeCerrar(null)
    const res = await pedirJson<{ ok: true }>(`/api/teacher/institucion/cursos/${aCerrar.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'cerrar' }),
    })
    setCerrando(false)
    if ('error' in res) return setErrorDeCerrar(T.docente.cerrar.error)
    const cerrado = aCerrar
    seCerro.current = true
    const lugar = enOrden.findIndex((c) => c.id === cerrado.id)
    const vecino = enOrden[lugar + 1] ?? enOrden[lugar - 1]
    destinoTrasCerrar.current = vecino ? tituloDe(vecino.id) : idCrear
    setCursos((previos) => previos.filter((c) => c.id !== cerrado.id))
    setCerrados((previos) => [{ id: cerrado.id, nombre: cerrado.nombre, programa: cerrado.programa, cerradoEl: new Date().toISOString(), motivo: 'vos' }, ...previos])
    setACerrar(null)
    setAviso(T.docente.cerrar.listo(cerrado.nombre))
  }

  return (
    <div className="space-y-6" data-cursos-docente>
      <section aria-labelledby={idCrear} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={idCrear} tabIndex={-1} className="titulo-m text-texto outline-none">{T.docente.crear.titulo}</h2>
        {programas.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.docente.sinProgramas}</p>
        ) : (
          <form onSubmit={crear} className="space-y-3" noValidate>
            <Campo id={idNombre} autoComplete="off" required aria-invalid={Boolean(errorDeCrear) && !nombre.trim()} etiqueta={T.docente.crear.nombre} ayuda={T.docente.crear.nombreAyuda} maxLength={LARGO_MAXIMO_NOMBRE_DE_CURSO} value={nombre} onChange={(e) => {
              setNombre(e.target.value)
              // L54 (C666): el error del nombre se va apenas se escribe.
              if (e.target.value.trim()) setErrorDeCrear((previo) => (previo === T.docente.crear.errorNombre ? null : previo))
            }} />
            <div className="space-y-1">
              <Etiqueta htmlFor={idPrograma}>{T.docente.crear.programa}</Etiqueta>
              <select id={idPrograma} required aria-required="true" aria-invalid={Boolean(errorDeCrear) && !programaId} className={CLASES_DE_CAMPO} value={programaId} onChange={(e) => setProgramaId(e.target.value)}>
                <option value="">{T.docente.crear.elegirPrograma}</option>
                {programas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>
            </div>
            {errorDeCrear && <p role="alert" className="cuerpo-s text-flojo">{errorDeCrear}</p>}
            <Boton type="submit" variante="principal" disabled={creando}>{creando ? T.docente.crear.creando : T.docente.crear.boton}</Boton>
          </form>
        )}
      </section>

      <div role="status" className="sr-only">{aviso}</div>

      {cursos.length === 0 ? (
        cerrados.length === 0 ? (
          <EstadoVacio titulo={T.docente.vacio.titulo} detalle={T.docente.vacio.detalle} nivel="h2" />
        ) : (
          <EstadoVacio titulo={T.docente.cerrados.sinAbiertos.titulo} detalle={programas.length > 0 ? T.docente.cerrados.sinAbiertos.detalle : undefined} nivel="h2" />
        )
      ) : (
        <ul role="list" className="space-y-4">
          {enOrden.map((curso) => {
            const link = links[curso.id]
            const reciente = curso.id === nuevoId
            const hayLink = Boolean(link)
            const sugerencia = sugerencias[curso.id]
            const estadoDelLink = estadoDelLinkDelCurso(curso, ahora)
            const avisaDelLink = estadoDelLink === 'vencePronto' || estadoDelLink === 'vencido'
            // L23-a (C427): con el link por vencer o recién vencido, «Nuevo link» sube junto a la línea del reloj.
            const linkUrgente = !link && avisaDelLink
            const porVencer = linkUrgente && estadoDelLink === 'vencePronto'
            // Un link vencido no tiene anterior que matar: ahí el aviso no va (igual que en el seguimiento).
            const conAviso = estadoDelLink !== 'vencido' && estadoDelLink !== 'vencidoViejo'
            const idAviso = `${tituloDe(curso.id)}-aviso`
            const avisoDelLinkNuevo = (
              <p id={idAviso} className="nota text-texto-suave">{T.docente.link.aviso}</p>
            )
            const alertaDelLink = errorDeLink?.id === curso.id && <p role="alert" className="cuerpo-s text-flojo">{errorDeLink.texto}</p>
            const botonNuevo = (
              <Boton variante="secundario" aria-describedby={porVencer ? `${tituloDe(curso.id)} ${idAviso}` : tituloDe(curso.id)} data-nuevo-link disabled={ocupados.has(curso.id)} onClick={(e) => {
                // Un link vencido ya no sirve: no hay nada que perder y no se pregunta.
                if (!conAviso) return void renovar(curso)
                botonQueAbrio.current = e.currentTarget
                confirmado.current = false
                setARenovar(curso)
              }}>
                {ocupados.has(curso.id) ? T.docente.link.generando : T.docente.link.nuevo}
              </Boton>
            )
            const lineaDelLink = (
              <p className={cn('cuerpo-s flex items-start gap-2', avisaDelLink ? 'text-texto' : 'text-texto-suave')} data-link-del-curso={estadoDelLink}>
                {avisaDelLink && <Clock aria-hidden="true" data-icono-link className="mt-0.5 size-4 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />}
                <span>
                  {curso.linkVigente && curso.venceEl
                    ? T.docente.link[estadoDelLink === 'vencePronto' ? 'porVencer' : 'vigente'](fechaLargaAR(curso.venceEl))
                    : T.docente.link.vencido}
                </span>
              </p>
            )
            return (
              <li key={curso.id} className={cn('space-y-3 rounded-lg border p-4', reciente ? 'border-accion-tenue-borde bg-accion-tenue' : 'border-borde bg-superficie-tarjeta')} data-curso={curso.id} data-curso-nuevo={reciente ? '' : undefined}>
                <div className="min-w-0">
                  <h2 id={tituloDe(curso.id)} tabIndex={-1} className="cuerpo-l break-words wrap-anywhere text-texto outline-none">{curso.nombre}</h2>
                  <p className="nota break-words text-texto-suave">{curso.programa}</p>
                </div>
                {link ? (
                  <div key="link-nuevo" className="space-y-2">
                    <p className="cuerpo-s text-texto">{T.docente.link.listo}</p>
                    <input ref={reciente ? campoDelLink : undefined} readOnly value={link.url} aria-label={T.docente.link.etiqueta} onFocus={(e) => e.currentTarget.select()} className="cuerpo-s min-h-11 w-full min-w-0 rounded-md border border-borde-control bg-superficie-base px-3 text-texto" />
                    <p className="nota text-texto-suave">{T.docente.link.vigente(link.vence)}</p>
                    <Boton variante="principal" aria-describedby={tituloDe(curso.id)} onClick={() => void copiar(curso.id, link.url)}>
                      {copiado === curso.id ? T.docente.link.copiado : T.docente.link.copiar}
                    </Boton>
                    {noSeCopio === curso.id && <p role="alert" className="cuerpo-s text-texto">{INSTITUCION.noPudimosCopiar}</p>}
                  </div>
                ) : linkUrgente ? (
                  // Las `key`: sin ellas React reusa el botón enfocado como «Copiar link» y el foco no llega al campo.
                  <div key="link-urgente" className="space-y-2">
                    {lineaDelLink}
                    {porVencer && avisoDelLinkNuevo}
                    {alertaDelLink}
                    {botonNuevo}
                  </div>
                ) : (
                  lineaDelLink
                )}
                {!porVencer && conAviso && avisoDelLinkNuevo}
                {sugerencia && (
                  <p className={cn('nota flex items-start gap-2', sugerencia.estado === 'vencida' ? 'text-texto' : 'text-texto-suave')} data-sugerencia-del-curso={sugerencia.estado}>
                    {sugerencia.estado === 'vencida' && <Clock aria-hidden="true" data-icono-vencida className="mt-0.5 size-4 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />}
                    <span>
                      {sugerencia.estado === 'vigente'
                        ? T.docente.sugerencia.vigente(fechaLargaAR(sugerencia.venceEl))
                        : T.docente.sugerencia.vencida(fechaLargaAR(sugerencia.vencioEl))}
                    </span>
                  </p>
                )}
                {!linkUrgente && alertaDelLink}
                {errorDeArmar === curso.id && <p role="alert" className="cuerpo-s text-flojo">{BANCO_EN_ARMAR.curso.error}</p>}
                <div className="flex flex-wrap gap-2">
                  {programasParaArmar.includes(curso.programaId) && (
                    <Boton variante="secundario" aria-label={preparandoId === curso.id ? BANCO_EN_ARMAR.curso.preparando : BANCO_EN_ARMAR.curso.armarDe(curso.nombre)} aria-disabled={preparandoId !== null} className="aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave" onClick={() => void armar(curso.id)}>
                      {preparandoId === curso.id ? BANCO_EN_ARMAR.curso.preparando : BANCO_EN_ARMAR.curso.armar}
                    </Boton>
                  )}
                  <Boton variante={hayLink ? 'secundario' : 'principal'} asChild>
                    <Link href={`/teacher/institucion/seguimiento?curso=${curso.id}`} aria-label={S.verSeguimientoDe(curso.nombre)}>{S.verSeguimiento}</Link>
                  </Boton>
                  {sugerencia?.estado === 'vencida' && (
                    <Boton variante="secundario" asChild>
                      <Link href={`/teacher/institucion/seguimiento?curso=${curso.id}#sugerir`} aria-label={T.docente.sugerencia.deNuevoDe(curso.nombre)}>{T.docente.sugerencia.deNuevo}</Link>
                    </Boton>
                  )}
                  {!linkUrgente && botonNuevo}
                  <Boton variante="secundario" aria-describedby={tituloDe(curso.id)} onClick={(e) => {
                    botonDeCerrar.current = e.currentTarget
                    seCerro.current = false
                    setACerrar(curso)
                    void leerAlPlan(curso.id)
                  }}>{T.docente.cerrar.boton}</Boton>
                </div>
                {programasSoloImprimir.includes(curso.programaId) && <p className="nota text-texto-suave">{BANCO_EN_ARMAR.curso.seImprimen}</p>}
              </li>
            )
          })}
        </ul>
      )}

      {cerrados.length > 0 && (
        <details className="rounded-lg border border-borde bg-superficie-tarjeta px-4" data-cursos-cerrados>
          <summary className="cuerpo-s min-h-11 cursor-pointer content-center font-semibold text-texto">{T.docente.cerrados.titulo(cerrados.length)}</summary>
          <ul role="list" className="divide-y divide-borde border-t border-borde">
            {cerrados.map((c) => (
              <li key={c.id} className="py-3" data-curso-cerrado={c.id}>
                <p className="cuerpo-s break-words wrap-anywhere text-texto">{c.nombre}</p>
                <p className="nota break-words text-texto-suave">{c.programa}</p>
                <p className="nota text-texto-suave">{T.docente.cerrados.cerrado(fechaLargaConAnioAR(c.cerradoEl), c.motivo ? T.docente.cerrados.motivos[c.motivo] : undefined)}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <ConfirmarAccion
        abierto={aRenovar !== null}
        titulo={T.docente.link.confirmar.titulo(aRenovar?.nombre ?? '')}
        detalle={T.docente.link.confirmar.detalle}
        textoConfirmar={T.docente.link.confirmar.si}
        textoCancelar={T.docente.link.confirmar.no}
        alConfirmar={() => {
          if (!aRenovar) return
          confirmado.current = true
          setARenovar(null)
          void renovar(aRenovar)
        }}
        alCancelar={() => setARenovar(null)}
        // Sin `Trigger`, Radix no sabe a dónde volver. Si confirmó, el foco lo lleva el efecto de arriba al link nuevo.
        alCerrarFoco={(evento) => {
          evento.preventDefault()
          if (!confirmado.current) botonQueAbrio.current?.focus()
        }}
      />

      <ConfirmarAccion
        abierto={aCerrar !== null}
        titulo={T.docente.cerrar.titulo(aCerrar?.nombre ?? '')}
        detalle={coordinacionVeTotales ? `${T.docente.cerrar.detalle} ${T.docente.cerrar.sigueContando}` : T.docente.cerrar.detalle}
        textoConfirmar={T.docente.cerrar.confirmar}
        textoCancelar={T.docente.cerrar.cancelar}
        textoOcupado={T.docente.cerrar.cerrando}
        ocupado={cerrando}
        error={errorDeCerrar}
        alConfirmar={() => void cerrar()}
        alCancelar={() => {
          setACerrar(null)
          setErrorDeCerrar(null)
        }}
        // L29 (C454): al cancelar vuelve al botón. L37 (C514): si se cerró, la tarjeta ya no está y va al título vecino.
        alCerrarFoco={(evento) => {
          evento.preventDefault()
          if (seCerro.current) document.getElementById(destinoTrasCerrar.current)?.focus()
          else botonDeCerrar.current?.focus()
        }}
      >
        <div aria-live="polite" data-al-plan>
          {alPlan && alPlan.pasan > 0 && alPlan.cursoId === (aCerrar?.id ?? alPlan.cursoId) && (
            <div className="space-y-1">
              <p className="cuerpo-s text-texto">{T.docente.cerrar.pasanAlPlan(alPlan.pasan, alPlan.materia)}</p>
              {alPlan.corto && (
                <>
                  {/* ux74: primero el cupo y después quién queda afuera; en el gratis con un curso, en una sola frase. */}
                  {alPlan.corto.tipo === 'gratis' && alPlan.corto.porCurso !== null && alPlan.fuera > 0 ? (
                    <p className="cuerpo-s font-semibold text-texto">
                      {`${T.docente.cerrar.cortoEnElGratisConAfuera(alPlan.corto.particulares, alPlan.corto.porCurso, alPlan.fuera)} ${alPlan.conOtrosCursos ? T.docente.cerrar.sinTareasFueraDelInstituto : T.docente.cerrar.sinTareas}`}
                    </p>
                  ) : (
                    <>
                      <p className="cuerpo-s font-semibold text-texto">
                        {alPlan.corto.tipo === 'cupo'
                          ? T.docente.cerrar.cortoPorCupo(alPlan.corto.cupo, alPlan.total)
                          : alPlan.corto.tipo === 'porCurso'
                            ? T.docente.cerrar.cortoPorCurso(alPlan.corto.porCurso)
                            : alPlan.corto.porCurso === null
                              ? T.docente.cerrar.cortoPorCupo(alPlan.corto.particulares, alPlan.total)
                              : T.docente.cerrar.cortoEnElGratis(alPlan.corto.particulares, alPlan.corto.porCurso)}
                      </p>
                      {alPlan.fuera > 0 && (
                        <p className="cuerpo-s font-semibold text-texto">
                          {T.docente.cerrar.fueraDelCupo(alPlan.fuera)}
                          {alPlan.corto.tipo === 'gratis'
                            ? ` ${alPlan.conOtrosCursos ? T.docente.cerrar.sinTareasFueraDelInstituto : T.docente.cerrar.sinTareas}`
                            : ` ${T.docente.cerrar.sinTareasParaLosDeAfuera(alPlan.fuera)}`}
                        </p>
                      )}
                    </>
                  )}
                  <Link href="/precios" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-4">
                    {T.docente.cerrar.verPlanes}
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
      </ConfirmarAccion>
    </div>
  )
}
