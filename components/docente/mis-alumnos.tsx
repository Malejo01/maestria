'use client'

import { flushSync } from 'react-dom'
import { avisarCambioDelPlan } from '@/components/docente/use-plan-docente'
import { formatearNotaDeTareas } from '@/lib/dos-poblaciones'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BuscadorDeAlumnos } from '@/components/docente/buscador-de-alumnos'
import {
  agruparEnSecciones,
  buscar,
  CLAVE_DE_FILTRO,
  esParticular,
  filtroATexto,
  filtroDesdeTexto,
  gruposDe,
  hayFiltros,
  type Filtro,
} from '@/lib/buscar-alumno'
import Link from 'next/link'
import { UserMinus, X } from 'lucide-react'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { CargaFallida } from '@/components/carga-fallida'
import { AgregarAlumno } from '@/components/docente/agregar-alumno'
import { usePlanVencido } from '@/components/docente/use-plan-vencido'
import { SubirPrograma, propsDelBotonDeSubir, useSubirPrograma, useSubirProgramaCargando } from '@/components/docente/subir-programa-diferido'
import { avisoDeProgramaPendiente } from '@/lib/materia-pendiente'
import { EsqueletoMisAlumnos } from '@/components/docente/esqueletos'
import { ConfirmarQuitar, ListaQuitados, type AQuitar } from '@/components/docente/quitar-alumnos'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { ChipTema } from '@/components/sistema/chip-tema'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { haceCuanto, nuncaRespondieron, temaCorto, type FilaAlumno } from '@/lib/alumnos-docente'
import type { MisAlumnos as ListaDeAlumnos } from '@/lib/alumnos-docente-server'
import type { CursoAbierto } from '@/lib/agregar-alumno'
import { avisoDeExamen } from '@/lib/fichas'
import { hoyArgentino, ordenarPorExamen } from '@/lib/preparacion'
import { pedirJson } from '@/lib/pedir-json'
import type { Modalidad } from '@/lib/modalidad'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { BUSCAR_ALUMNO as B, CONFIRMAR, FICHA_ALUMNO, MIS_ALUMNOS as T, NOTA_PARCIAL, CHIP_TEMA, vocabularioDe, type Vocabulario, TEMA_CON_MATERIA } from '@/lib/textos'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import { ComoFunciona } from '@/components/sistema/como-funciona'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { AccionesDelLink } from '@/components/docente/acciones-del-link'

type Datos = ListaDeAlumnos & { cursos?: CursoAbierto[] }

type Vista = 'lista' | 'planilla'
type Orden = 'reciente' | 'examen'

/**
 * Mis alumnos: la pantalla de inicio del docente.
 *
 * Una fila por persona (design-reference/sistema/componentes/TarjetaAlumno):
 * inicial, quién es, qué prepara, cómo le va y cuándo fue la última vez. Cierra
 * con UNA sugerencia que termina en un botón, y con dos números de la semana.
 *
 * El mismo listado se puede ver como planilla: las mismas personas, con todos
 * sus números en columnas.
 */
export function MisAlumnos({
  agregarAbierto,
  onAgregarCambia,
  onArmarTarea,
  refrescarCon,
  alCambiarAlumnos,
  modalidad = null,
  accesos,
}: {
  /** EQB19.3 · Los links de la sección (calendario, link, grupos): van después del título, en el DOM y a la vista. */
  accesos?: React.ReactNode
  agregarAbierto: boolean
  onAgregarCambia: (abierto: boolean) => void
  /** Lleva a armar una tarea, con la materia ya elegida si se sabe cuál. */
  onArmarTarea: (materiaId: number | null) => void
  /**
   * I5: cuando cambia, se vuelve a leer. Al crear la primera materia la
   * tarjeta de hitos decía "2 de 4 pasos" y acá seguía "Primero armá tu
   * materia" hasta recargar: dos mensajes que se contradicen en el primer
   * logro del docente.
   */
  refrescarCon?: unknown
  /**
   * K4: agregar, quitar o volver a sumar cambia cuántos lugares del plan se
   * usan. La lista se relee sola; el contador del plan y los hitos son del
   * panel, y sin este aviso seguían con el número de antes hasta recargar.
   */
  alCambiarAlumnos?: () => void
  /** EQB18.3 · Al quitar a un alumno, la particular no lee «grupos» y en curso se lee «cursos». La modalidad la lee el panel. */
  modalidad?: Modalidad | null
}) {
  const particular = modalidad === 'particular'
  // L52 (C624): se lee al abrir «Sumar alumno». §36 de B: también el gratis que ya está en su tope.
  const vencido = usePlanVencido(agregarAbierto, { paraSumar: true })
  const vocabulario = vocabularioDe(modalidad)
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vista, setVista] = useState<Vista>('lista')
  // EQD5.2 · Con los cursos plegados: cuáles abrió la persona y qué está buscando.
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set())
  const [buscado, setBuscado] = useState('')
  // En el papel no se puede desplegar: al imprimir se abre todo.
  const [imprimiendo, setImprimiendo] = useState(false)
  useEffect(() => {
    const antes = () => flushSync(() => setImprimiendo(true))
    const despues = () => setImprimiendo(false)
    window.addEventListener('beforeprint', antes)
    window.addEventListener('afterprint', despues)
    return () => {
      window.removeEventListener('beforeprint', antes)
      window.removeEventListener('afterprint', despues)
    }
  }, [])
  // AE4: el orden de siempre (última práctica) o «Examen más cercano».
  const [orden, setOrden] = useState<Orden>('reciente')
  // AE3: la materia sin programa cuyo temario se está subiendo.
  const subirPrograma = useSubirPrograma()
  // Se fija al recibir los datos: "hace 2 d" no puede depender del reloj al dibujar.
  const [ahora, setAhora] = useState<Date | null>(null)
  // J1: a quién se está por quitar (uno, o el lote de los que nunca respondieron).
  const [aQuitar, setAQuitar] = useState<{ quienes: AQuitar[]; lote: boolean } | null>(null)

  const leer = useCallback(async (v?: Vigencia) => {
    const res = await pedirJson<Datos>('/api/teacher/alumnos')
    if (!sigueVigente(v)) return
    if ('error' in res) {
      setError(errorParaMostrar(res))
      return
    }
    setError(null)
    setDatos(res.data)
    useAppStore.getState().setHayLa051DelDocente(res.data.hayLa051 === true)
    setAhora(new Date())
  }, [])

  useCargaInicial(leer, { repetirCon: refrescarCon })

  /** Después de agregar, quitar o volver a sumar: la lista y el plan del panel. */
  const releerTrasCambio = useCallback(async () => {
    await leer()
    alCambiarAlumnos?.()
    // AT6b: el contador del plan se actualiza al instante, sin recargar.
    avisarCambioDelPlan()
  }, [leer, alCambiarAlumnos])

  // C554 · El alta se abre controlada: el foco vuelve a quien la abrió; desde Hoy (por la URL) o si ese botón
  // ya no está (el vacío, tras el primer alumno), a «Agregar otro alumno».
  const disparadorDelAlta = useRef<HTMLElement | null>(null)
  function abrirElAlta(disparador: HTMLElement) {
    disparadorDelAlta.current = disparador
    onAgregarCambia(true)
  }
  function volverElFoco(evento: Event) {
    const guardado = disparadorDelAlta.current
    disparadorDelAlta.current = null
    const destino = guardado?.isConnected ? guardado : document.querySelector<HTMLElement>('[data-agregar-otro]')
    if (!destino) return
    evento.preventDefault()
    destino.focus()
  }

  // AG5: quitar a quien todavía no entró también mata su link, así que se pregunta antes.
  const [invitacionAQuitar, setInvitacionAQuitar] = useState<{ id: number; nombre: string } | null>(null)
  const [fallaAlQuitar, setFallaAlQuitar] = useState(false)

  // LS359: un doble clic en «Sí, quitarlo» no manda dos DELETE (el segundo daría 404 y un aviso falso).
  const [quitando, setQuitando] = useState(false)

  // LS444 · Al terminar se avisa por voz con el nombre de a quién se quitó.
  const [avisoDeQuitada, setAvisoDeQuitada] = useState<string | null>(null)

  async function quitar(invitacionId: number) {
    if (quitando) return
    setQuitando(true)
    setFallaAlQuitar(false)
    const respuesta = await fetch(`/api/teacher/alumnos/invitaciones/${invitacionId}`, { method: 'DELETE' }).catch(() => null)
    setQuitando(false)
    if (!respuesta?.ok) return setFallaAlQuitar(true)
    setAvisoDeQuitada(CONFIRMAR.quitarInvitacion.listo(invitacionAQuitar?.nombre ?? ''))
    setInvitacionAQuitar(null)
    void releerTrasCambio()
  }

  // AN0: el filtro se recuerda en este navegador. Sin storage (modo privado, bloqueado), anda igual.
  const [guardado, setGuardado] = useState<string | null>(null)
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo se lee en el cliente, después de hidratar
      setGuardado(window.localStorage.getItem(CLAVE_DE_FILTRO))
    } catch {
      /* sin storage: queda en «Todos» */
    }
  }, [])
  const todosLosAlumnos = datos?.alumnos
  const grupos = useMemo(() => gruposDe(todosLosAlumnos ?? []), [todosLosAlumnos])
  const filtro = useMemo(
    () => filtroDesdeTexto(guardado, grupos.map((g) => g.id), (todosLosAlumnos ?? []).some(esParticular)),
    [guardado, grupos, todosLosAlumnos],
  )
  function elegirFiltro(nuevo: Filtro) {
    const texto = filtroATexto(nuevo)
    setGuardado(texto)
    try {
      window.localStorage.setItem(CLAVE_DE_FILTRO, texto)
    } catch {
      /* sin storage: vale en esta visita */
    }
  }

  const filaDeAccesos = accesos ? <div data-accesos-de-alumnos className="flex flex-wrap items-center gap-3">{accesos}</div> : null

  if (error && !datos) {
    return (
      <div className="flex flex-col gap-3">
        <CargaFallida que={T.queCargamos} detalle={error} onReintentar={leer} />
        {filaDeAccesos}
      </div>
    )
  }
  // Antes devolvía null: la pantalla de inicio del docente quedaba en blanco
  // mientras respondía el servidor.
  // EQB19.3b · Los links están desde el primer momento. Se llama como función, sin ser un componente aparte, para que el árbol
  // sea el mismo div que el de la lista (los links en el segundo lugar) y no se vuelvan a montar al llegar los datos.
  if (!datos || !ahora) return EsqueletoMisAlumnos({ accesos: filaDeAccesos, reservarCopiarLink: particular })

  const { alumnos, sugerencia, resumen, materias } = datos
  const hayLa051 = datos.hayLa051 === true
  const puedeAgregar = materias.length > 0 || hayLa051
  // AE3: las materias que todavía no tienen programa, y el aviso de cada fila.
  const sinPrograma = new Set(materias.filter((m) => m.pendiente).map((m) => m.id))
  const programaDe = (alumno: FilaAlumno): ProgramaPendiente | null => {
    const aviso = avisoDeProgramaPendiente(
      alumno.materias.map((m) => ({ id: m.id, nombre: m.nombre, pendiente: sinPrograma.has(m.id) })),
    )
    const materia = aviso && alumno.materias.find((m) => m.id === aviso.materiaId)
    return aviso && materia ? { ...aviso, nombre: materia.nombre } : null
  }
  // Con un servidor viejo (antes de J1) no viene: lista vacía.
  const quitados = datos.quitados ?? []
  // AE4: «Examen más cercano» sólo se ofrece si alguien tiene una fecha por venir.
  const hoy = hoyArgentino(ahora)
  const hayFechas = alumnos.some((a) => a.fechaExamen !== null && a.fechaExamen >= hoy)
  // AN0: secciones (particulares primero, después cada grupo); el orden se aplica dentro de cada una.
  const secciones = agruparEnSecciones(alumnos, filtro).map((seccion) => ({
    ...seccion,
    alumnos: hayFechas && orden === 'examen' ? ordenarPorExamen(seccion.alumnos, ahora) : seccion.alumnos,
  }))
  const ordenados = secciones.flatMap((seccion) => seccion.alumnos)
  const hayParticulares = alumnos.some(esParticular)
  const conFiltros = hayFiltros(alumnos)
  const conTitulos = conFiltros
  const sinRespuestas = nuncaRespondieron(alumnos)
  const plegar = secciones.length > 1 && ordenados.length > ALUMNOS_A_LA_VISTA
  // Quien busca ve lo que encontró: se abre todo curso con algún resultado.
  const porBusqueda = new Set(plegar ? buscar(ordenados, buscado).map((a) => a.clave) : [])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <h1 className="titulo-l text-texto">{T.titulo}</h1>
          <ComoFunciona guia="grupos-y-alumnos" soloIcono />
        </div>
        {alumnos.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {puedeAgregar && (
              <Boton variante="secundario" data-agregar-otro="" onClick={(e) => abrirElAlta(e.currentTarget)}>
                {T.agregarOtro}
              </Boton>
            )}
            <div role="group" aria-label={T.vista.etiqueta} className="flex gap-2">
              {(['lista', 'planilla'] as const).map((opcion) => (
                <Boton
                  key={opcion}
                  variante="secundario"
                  aria-pressed={vista === opcion}
                  className="aria-pressed:border-texto"
                  onClick={() => setVista(opcion)}
                >
                  {T.vista[opcion]}
                </Boton>
              ))}
            </div>
          </div>
        )}
      </div>

      {filaDeAccesos}

      {alumnos.length > 0 && <BuscadorDeAlumnos alumnos={alumnos} alBuscar={setBuscado} />}

      {/* AN0: sin grupos (sólo particulares) no hay filtros que no sirvan. */}
      {alumnos.length > 0 && conFiltros && (
        // Con nombres largos los chips se desplazan de costado en el celular: la página no se ensancha.
        <div role="group" aria-label={B.filtro.etiqueta} className="-mx-1 flex flex-nowrap items-center gap-2 overflow-x-auto px-1 py-1 sm:flex-wrap">
          <span className="nota shrink-0 text-texto-suave">{B.filtro.etiqueta}</span>
          {[
            { clave: 'todos', texto: B.filtro.todos, valor: { tipo: 'todos' } as Filtro },
            ...(hayParticulares ? [{ clave: 'particulares', texto: B.filtro.particulares, valor: { tipo: 'particulares' } as Filtro }] : []),
            ...grupos.map((g) => ({ clave: `grupo-${g.id}`, texto: g.titulo, valor: { tipo: 'grupo', id: g.id } as Filtro })),
          ].map((opcion) => (
            <Boton
              key={opcion.clave}
              variante="secundario"
              aria-pressed={filtroATexto(filtro) === filtroATexto(opcion.valor)}
              title={opcion.texto}
              className="max-w-[16rem] shrink-0 px-3 aria-pressed:border-accion aria-pressed:bg-accion-tenue"
              onClick={() => elegirFiltro(opcion.valor)}
            >
              <span title={opcion.texto} className="truncate">{opcion.texto}</span>
            </Boton>
          ))}
        </div>
      )}

      {hayFechas && (
        <div role="group" aria-label={T.orden.etiqueta} className="flex flex-nowrap items-center gap-2">
          <span className="nota shrink-0 text-texto-suave">{T.orden.etiqueta}</span>
          {(['reciente', 'examen'] as const).map((opcion) => (
            <Boton
              key={opcion}
              variante="secundario"
              aria-pressed={orden === opcion}
              aria-label={T.orden.completo[opcion]}
              className="px-3 aria-pressed:border-accion aria-pressed:bg-accion-tenue"
              onClick={() => setOrden(opcion)}
            >
              {T.orden[opcion]}
            </Boton>
          ))}
        </div>
      )}

      {alumnos.length === 0 ? (
        <Vacio hayMateria={materias.length > 0} hayLa051={hayLa051} onAgregar={abrirElAlta} />
      ) : vista === 'lista' ? (
        <div className="flex flex-col gap-5">
          {secciones.length === 0 && <p className="cuerpo-s text-texto-suave">{B.filtro.sinResultados}</p>}
          {secciones.map((seccion) => {
            const lista = (
              <ul role="list" className="flex flex-col gap-3">
                {seccion.alumnos.map((alumno) => (
                  <li key={alumno.clave}>
                    <Fila
                      alumno={alumno}
                      ahora={ahora}
                      particular={particular}
                      vocabulario={vocabulario}
                      onQuitar={(id, nombre) => { setFallaAlQuitar(false); setInvitacionAQuitar({ id, nombre }) }}
                      onQuitarAlumno={(quien) => setAQuitar({ quienes: [quien], lote: false })}
                      programa={programaDe(alumno)}
                      onSubirPrograma={subirPrograma.abrir}
                      invitarACargar={hayLa051 && !alumno.preparacion}
                    />
                  </li>
                ))}
              </ul>
            )
            return (
              <section key={seccion.clave} aria-labelledby={conTitulos ? `seccion-${seccion.clave}` : undefined} className="flex flex-col gap-3">
                {plegar ? (
                  <>
                  {/* El encabezado va fuera del summary: adentro, los lectores no lo listan. */}
                  <h2 id={`seccion-${seccion.clave}`} className="sr-only">
                    {seccion.titulo}
                  </h2>
                  <details
                    data-seccion-plegable=""
                    className="group"
                    open={imprimiendo || abiertas.has(seccion.clave) || seccion.alumnos.some((a) => porBusqueda.has(a.clave))}
                    onToggle={(e) => {
                      const abierta = e.currentTarget.open
                      // Lo que abrió la búsqueda no queda marcado como elegido.
                      if (imprimiendo || seccion.alumnos.some((a) => porBusqueda.has(a.clave))) return
                      setAbiertas((antes) => {
                        if (antes.has(seccion.clave) === abierta) return antes
                        const n = new Set(antes)
                        if (abierta) n.add(seccion.clave)
                        else n.delete(seccion.clave)
                        return n
                      })
                    }}
                  >
                    <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 rounded-lg border border-borde bg-superficie-tarjeta px-4 py-2 [overflow-wrap:anywhere]">
                      <span aria-hidden="true" className="titulo-m min-w-0 text-texto">
                        {seccion.titulo}
                      </span>
                      <span className="nota text-texto-suave">{B.cuantos(seccion.alumnos.length)}</span>
                    </summary>
                    <div className="pt-3">{lista}</div>
                  </details>
                  </>
                ) : (
                  <>
                    {conTitulos && (
                      <h2 id={`seccion-${seccion.clave}`} className="titulo-m break-words text-texto">
                        {seccion.titulo}
                      </h2>
                    )}
                    {lista}
                  </>
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <Planilla alumnos={ordenados} ahora={ahora} programaDe={programaDe} onSubirPrograma={subirPrograma.abrir} hayLa051={hayLa051} />
      )}

      {sinRespuestas.length > 0 && (
        <div>
          <Boton variante="secundario" onClick={() => setAQuitar({ quienes: sinRespuestas, lote: true })}>
            <UserMinus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.sinRespuestas.boton(sinRespuestas.length)}
          </Boton>
        </div>
      )}

      {sugerencia && (
        <Aparecer>
          <section className="mt-1 flex flex-col gap-3 rounded-lg border border-accion-tenue-borde bg-accion-tenue p-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <h2 className="cuerpo-s font-bold text-texto">
                {sugerencia.dias !== null
                  ? T.sugerencia.inactivo(sugerencia.nombre.split(' ')[0], sugerencia.dias)
                  : T.sugerencia.leCuesta(sugerencia.nombre.split(' ')[0], TEMA_CON_MATERIA(temaCorto(sugerencia.tema ?? ''), sugerencia.materia))}
              </h2>
              <p className="nota mt-0.5 text-texto-suave">
                {sugerencia.dias === null
                  ? T.sugerencia.reforzar
                  : sugerencia.tema
                    ? T.sugerencia.conTema(TEMA_CON_MATERIA(temaCorto(sugerencia.tema), sugerencia.materia))
                    : T.sugerencia.sinTema}
              </p>
            </div>
            <Boton className="shrink-0" onClick={() => onArmarTarea(sugerencia.materiaId)}>
              {T.sugerencia.boton}
            </Boton>
          </section>
        </Aparecer>
      )}

      {alumnos.length > 0 && (
        <div className="mt-1 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <p className="etiqueta uppercase text-texto-suave">{T.resumen.estaSemana}</p>
            <p className="mt-1 font-titulo text-[1.6875rem] font-extrabold leading-8 tracking-[-0.02em] text-texto">
              {resumen.tareasEstaSemana}
            </p>
            <p className="nota text-texto-suave">{T.resumen.tareasEntregadas(resumen.tareasEstaSemana)}</p>
          </div>
          <div className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <p className="etiqueta uppercase text-texto-suave">{T.resumen.temaMasFlojo}</p>
            {resumen.temaMasFlojo ? (
              <>
                <p className="titulo-m mt-2 text-flojo" title={TEMA_CON_MATERIA(resumen.temaMasFlojo.tema, resumen.temaMasFlojo.materia)}>
                  {TEMA_CON_MATERIA(temaCorto(resumen.temaMasFlojo.tema), resumen.temaMasFlojo.materia)}
                </p>
                <p className="nota text-texto-suave">
                  {T.resumen.deAlumnos(resumen.temaMasFlojo.alumnos, resumen.temaMasFlojo.deCuantos)}
                </p>
              </>
            ) : (
              <>
                <p className="titulo-m mt-2 text-texto">{T.resumen.sinTemaFlojo}</p>
                <p className="nota text-texto-suave">{T.resumen.sinTemaFlojoDetalle}</p>
              </>
            )}
          </div>
        </div>
      )}

      <ListaQuitados quitados={quitados} alCambiar={releerTrasCambio} materias={materias} />

      <Anuncio texto={avisoDeQuitada} />
      <Dialog open={invitacionAQuitar !== null} onOpenChange={(abierto) => !abierto && setInvitacionAQuitar(null)}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[440px]">
          <DialogTitle className="text-texto">{CONFIRMAR.quitarInvitacion.titulo(invitacionAQuitar?.nombre ?? '')}</DialogTitle>
          <DialogDescription className="text-texto-suave">{CONFIRMAR.quitarInvitacion.detalle}</DialogDescription>
          {fallaAlQuitar && (
            <p className="nota text-flojo" role="alert">
              {CONFIRMAR.quitarInvitacion.fallo}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" autoFocus onClick={() => setInvitacionAQuitar(null)}>
              {CONFIRMAR.quitarInvitacion.no}
            </Boton>
            <Boton variante="destructivo" disabled={quitando} aria-busy={quitando} onClick={() => invitacionAQuitar && void quitar(invitacionAQuitar.id)}>{CONFIRMAR.quitarInvitacion.si}</Boton>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmarQuitar
        quienes={aQuitar?.quienes ?? null}
        lote={aQuitar?.lote ?? false}
        particular={particular}
        vocabulario={vocabulario}
        onCerrar={() => setAQuitar(null)}
        alQuitar={releerTrasCambio}
      />

      <SubirPrograma
        {...subirPrograma.dialogoProps}
        alSubir={releerTrasCambio}
      />

      {puedeAgregar && (
        <AgregarAlumno
          abierto={agregarAbierto}
          onCambiar={onAgregarCambia}
          materias={materias}
          hayLa051={hayLa051}
          cursos={particular ? undefined : datos?.cursos}
          alAgregar={releerTrasCambio}
          alCerrarFoco={volverElFoco}
          vencido={vencido}
        />
      )}
    </div>
  )
}

/** EQD5.2 · Hasta acá, todos a la vista; con más y más de un curso, cada curso plegado. */
const ALUMNOS_A_LA_VISTA = 60

const CLASE_FILA = 'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4'

/** CU5 (P2-2): en celular «Quitar» baja a su renglón y el nombre ocupa todo el ancho; desde sm, todo en una fila. */
const CLASE_FILA_ALUMNO = 'flex flex-col items-start gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2'

function Inicial({ nombre }: { nombre: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-[42px] shrink-0 items-center justify-center rounded-md bg-superficie-suave font-titulo text-[1.0625rem] font-extrabold text-accion-hover"
    >
      {(nombre.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}

function Fila({
  alumno,
  ahora,
  onQuitar,
  onQuitarAlumno,
  programa,
  onSubirPrograma,
  invitarACargar,
  particular,
  vocabulario: v,
}: {
  particular: boolean
  vocabulario: Vocabulario
  alumno: FilaAlumno
  ahora: Date
  onQuitar: (invitacionId: number, nombre: string) => void
  onQuitarAlumno: (quien: AQuitar) => void
  programa: ProgramaPendiente | null
  onSubirPrograma: (materiaId: number) => void
  /** AE4: con la 051 y sin «qué prepara», un enlace a la ficha para cargarlo. */
  invitarACargar: boolean
}) {
  const rinde = avisoDeExamen(alumno.fechaExamen ?? null, ahora)
  const aviso = rinde && <span className="nota block font-semibold text-texto">{rinde}</span>
  const quien = (
    <span className="min-w-0 flex-1">
      <span title={alumno.nombre} className="cuerpo block break-words text-texto">{alumno.nombre}</span>
      <span title={alumno.contexto} className="nota block break-words text-texto-suave">{alumno.contexto}</span>
      {aviso}
    </span>
  )

  // J2: quien todavía no entró también tiene ficha (la de su invitación).
  if (alumno.pendiente || !alumno.userId) {
    return (
      <div className={cn(CLASE_FILA, 'relative')} data-fila-pendiente>
        {/* EQB1.4: el avatar y el nombre van en una fila; el estado y las acciones, debajo (sin el hueco de 390). */}
        <div className="flex w-full min-w-0 items-center gap-4 sm:w-auto sm:min-w-40 sm:flex-1 sm:basis-40" data-quien>
          <Inicial nombre={alumno.nombre} />
          {alumno.pendiente ? (
            <Link
              href={`/teacher/alumnos/invitacion/${alumno.pendiente.invitacionId}`}
              className="flex min-h-11 min-w-0 flex-1 basis-0 flex-col justify-center rounded-sm after:absolute after:inset-0 after:rounded-lg after:content-['']"
            >
              {/* O17: el nombre accesible empieza por lo que se lee en pantalla (WCAG 2.5.3). */}
              <span className="sr-only">{T.verFichaDe} </span>
              {quien}
            </Link>
          ) : (
            quien
          )}
        </div>
        <span className="nota text-texto-suave">{T.todaviaNoEntro}</span>
        {alumno.pendiente && (
          <span className="relative z-10 flex flex-wrap items-center gap-2">
            <AccionesDelLink nombre={alumno.nombre} codigo={alumno.pendiente.codigo} />
            <Boton
              variante="icono"
              aria-label={T.quitar(alumno.nombre)}
              onClick={() => onQuitar(alumno.pendiente!.invitacionId, alumno.nombre)}
            >
              <X aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            </Boton>
          </span>
        )}
        {programa && <AvisoDePrograma programa={programa} onSubir={onSubirPrograma} className="order-last w-full pl-[58px]" />}
        {invitarACargar && <CargarPreparacion alumno={alumno} className="order-last w-full pl-[58px]" />}
      </div>
    )
  }

  const userId = alumno.userId
  const cuando = haceCuanto(alumno.ultimaVez ? new Date(alumno.ultimaVez) : null, ahora)
  // La fila entera lleva a la ficha (el enlace se estira sobre la tarjeta con
  // `after:`), y el botón de quitar queda encima: un botón no puede ir dentro
  // de un enlace.
  return (
    <div className={cn(CLASE_FILA_ALUMNO, 'relative transition-colors hover:border-borde-fuerte')}>
      <div className="flex w-full min-w-0 items-center gap-4 sm:w-auto sm:flex-1 sm:basis-0">
      <Inicial nombre={alumno.nombre} />
      <Link
        href={`/teacher/alumnos/${encodeURIComponent(userId)}`}
        data-recorrido="ficha"
        className="min-w-0 flex-1 basis-0 rounded-sm after:absolute after:inset-0 after:rounded-lg after:content-['']"
      >
        {/* O17: sin aria-label, el nombre accesible incluye lo que se ve (WCAG 2.5.3). */}
        <span className="sr-only">{T.verFichaDe} </span>
        <span title={alumno.nombre} className="cuerpo block break-words text-texto">{alumno.nombre}</span>
        <span title={alumno.contexto} className="nota block break-words text-texto-suave">{alumno.contexto}</span>
        {aviso}
        {/* En celular la columna de la fecha no entra junto al botón de quitar:
            baja a un renglón propio, debajo de qué prepara. */}
        <span className="nota block text-texto-suave sm:hidden">{cuando}</span>
      </Link>
      </div>
      {/* K5: con dos temas de nombre largo, sin `flex-wrap` la fila se pasaba de 390 px. */}
      {alumno.chips.length > 0 && (
        <span className="flex w-full min-w-0 flex-wrap gap-2 pl-[58px] sm:w-auto sm:pl-0">
          {alumno.chips.map((chip) => (
            <ChipTema key={`${chip.materia ?? ''}|${chip.tema}`} tema={CHIP_TEMA.conNivel(CHIP_TEMA[chip.estado], TEMA_CON_MATERIA(temaCorto(chip.tema), chip.materia))} titulo={TEMA_CON_MATERIA(chip.tema, chip.materia)} estado={chip.estado} anuncio={null} />
          ))}
        </span>
      )}
      {/* LS163b: la columna mide 72 px; sin práctica va «Nunca» a la vista y la frase entera, para lectores y en el renglón de celular. */}
      <span className="nota hidden w-[72px] shrink-0 text-right text-texto-suave sm:block" data-ultima-vez>
        {alumno.ultimaVez ? (
          cuando
        ) : (
          <>
            <span aria-hidden="true">{FICHA_ALUMNO.nuncaPracticoCorto}</span>
            <span className="sr-only">{cuando}</span>
          </>
        )}
      </span>
      {/* CE6: con texto visible («Quitar») y un nombre accesible que dice a quién (empieza igual: WCAG 2.5.3). */}
      <Boton
        variante="secundario"
        className="relative z-10 shrink-0"
        aria-label={particular ? T.quitarAlumno.ariaParticular(alumno.nombre) : T.quitarAlumno.aria(alumno.nombre, v)}
        title={particular ? T.quitarAlumno.botonParticular : v(T.quitarAlumno.boton)}
        onClick={() => onQuitarAlumno({ userId, nombre: alumno.nombre, ultimaVez: alumno.ultimaVez })}
      >
        <UserMinus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {T.quitarAlumno.corto}
      </Boton>
      {programa && <AvisoDePrograma programa={programa} onSubir={onSubirPrograma} className="order-last w-full pl-[58px]" />}
      {invitarACargar && <CargarPreparacion alumno={alumno} className="order-last w-full pl-[58px]" />}
    </div>
  )
}

/** AE4 · Con la 051, una fila sin «qué prepara» invita a cargarlo: lleva a la ficha (o a la de la invitación). */
function CargarPreparacion({ alumno, className }: { alumno: FilaAlumno; className?: string }) {
  const href = alumno.pendiente
    ? `/teacher/alumnos/invitacion/${alumno.pendiente.invitacionId}?preparar=1`
    : alumno.userId
      ? `/teacher/alumnos/${encodeURIComponent(alumno.userId)}?preparar=1`
      : null
  if (!href) return null
  return (
    <span className={cn('relative z-10 block', className)}>
      <Link href={href} className="nota inline-flex min-h-11 items-center rounded-sm text-texto-suave underline underline-offset-2 hover:text-texto">
        {T.cargarPreparacion}
      </Link>
    </span>
  )
}

/** AE3 · «Falta el programa de Física · Subir»: el aviso va encima del enlace de la fila (z-10). */
type ProgramaPendiente = { materiaId: number; texto: string; nombre: string }

function AvisoDePrograma({
  programa,
  onSubir,
  className,
}: {
  programa: ProgramaPendiente
  onSubir: (materiaId: number) => void
  className?: string
}) {
  const [pedido, setPedido] = useState(false)
  const cargando = useSubirProgramaCargando(pedido)
  return (
    <span className={cn('relative z-10 flex flex-wrap items-center gap-2', className)}>
      <span className="nota font-semibold text-flojo">{programa.texto}</span>
      <Boton
        variante="secundario"
        aria-label={T.programaPendiente.subirDe(programa.nombre)}
        {...propsDelBotonDeSubir(cargando)}
        onClick={() => {
          setPedido(true)
          onSubir(programa.materiaId)
        }}
      >
        {T.programaPendiente.subir}
      </Boton>
    </span>
  )
}

function Vacio({ hayMateria, hayLa051, onAgregar }: { hayMateria: boolean; hayLa051: boolean; onAgregar: (disparador: HTMLElement) => void }) {
  // Con la 051 un docente sin materias igual puede cargar a su primer alumno («Otra materia»).
  const puedeAgregar = hayMateria || hayLa051
  const textos = hayMateria ? T.vacio : hayLa051 ? T.primerAlumno : T.sinMateria
  // AN4 · Un solo botón: agregar al primer alumno o, sin materia, armar la materia (su primer paso).
  return (
    <EstadoVacio
      titulo={textos.titulo}
      detalle={textos.detalle}
      accion={
        puedeAgregar ? (
          <Boton onClick={(e) => onAgregar(e.currentTarget)} data-recorrido="alumno">
            {T.agregar}
          </Boton>
        ) : (
          <Boton asChild>
            <Link href="/teacher?seccion=materias&crear=materia">{T.sinMateria.crear}</Link>
          </Boton>
        )
      }
    />
  )
}

function Planilla({
  alumnos,
  ahora,
  programaDe,
  onSubirPrograma,
  hayLa051,
}: {
  alumnos: (FilaAlumno & { preparacion?: unknown })[]
  ahora: Date
  programaDe: (alumno: FilaAlumno) => ProgramaPendiente | null
  onSubirPrograma: (materiaId: number) => void
  hayLa051: boolean
}) {
  const P = T.planilla
  const celda = 'px-3 py-3 align-top'
  const numero = 'tabular-nums text-texto'
  // EQC10.6: de esta lista salen el encabezado y las celdas, en el mismo orden. La nota y el tema flojo van junto al nombre.
  const columnas: { titulo: string; clase?: string; valor: (alumno: (typeof alumnos)[number]) => ReactNode }[] = [
    {
      titulo: P.notaDeTareas,
      clase: numero,
      valor: (alumno) => (
        <>
          {alumno.notaDeTareas != null ? formatearNotaDeTareas(alumno.notaDeTareas) : P.sinDato}
          {alumno.notaDeTareas != null && alumno.porCorregir ? <span className="nota block">{NOTA_PARCIAL.porCorregir(alumno.porCorregir)}</span> : null}
        </>
      ),
    },
    {
      titulo: P.flojo,
      clase: 'max-sm:min-w-36',
      valor: (alumno) =>
        alumno.temaMasFlojo ? (
          // EQC10.6: en el celular parte en renglones; entero en uno lo tapaba la franja de «hay más a la derecha».
          <ChipTema tema={TEMA_CON_MATERIA(temaCorto(alumno.temaMasFlojo), alumno.temaMasFlojoMateria)} titulo={TEMA_CON_MATERIA(alumno.temaMasFlojo, alumno.temaMasFlojoMateria)} estado="flojo" className="max-sm:max-w-32 max-sm:[&>span]:whitespace-normal" />
        ) : <span className="text-texto-suave">{P.sinDato}</span>,
    },
    {
      titulo: P.ultima,
      clase: 'text-texto-suave',
      valor: (alumno) => (alumno.pendiente ? T.todaviaNoEntro : haceCuanto(alumno.ultimaVez ? new Date(alumno.ultimaVez) : null, ahora)),
    },
    {
      titulo: P.prepara,
      clase: 'text-texto-suave',
      valor: (alumno) => {
        const programa = programaDe(alumno)
        return (
          <>
            {alumno.contexto}
            {programa && <AvisoDePrograma programa={programa} onSubir={onSubirPrograma} className="mt-1" />}
            {/* EQC10.6: en el celular alargaba cada fila a cuatro renglones; sigue en la Lista y en la ficha. */}
            {hayLa051 && !alumno.preparacion && <CargarPreparacion alumno={alumno} className="max-sm:hidden" />}
          </>
        )
      },
    },
    { titulo: P.practicas, clase: numero, valor: (alumno) => alumno.practicas ?? 0 },
    { titulo: P.tareas, clase: numero, valor: (alumno) => alumno.tareasEntregadas },
    {
      titulo: P.aciertos,
      clase: numero,
      valor: (alumno) =>
        alumno.calificadas > 0 ? `${alumno.correctas} de ${alumno.calificadas} (${Math.round((alumno.correctas / alumno.calificadas) * 100)} %)` : P.sinDato,
    },
  ]
  return (
    <TablaConScroll etiqueta={P.titulo} primeraFija className="rounded-lg border border-borde bg-superficie-tarjeta">
      <table className="cuerpo-s w-full min-w-[720px] border-collapse text-left">
        <caption className="sr-only">{P.titulo}</caption>
        <thead>
          <tr className="border-b border-borde">
            {[P.alumno, ...columnas.map((c) => c.titulo)].map((titulo) => (
              <th key={titulo} scope="col" className="etiqueta px-3 py-3 uppercase text-texto-suave">
                {titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {alumnos.map((alumno) => (
            <tr key={alumno.clave} className="border-b border-borde last:border-b-0">
              <th scope="row" className={cn(celda, 'font-semibold text-texto')}>
                {alumno.userId ? (
                  <Link
                    href={`/teacher/alumnos/${encodeURIComponent(alumno.userId)}`}
                    data-recorrido="ficha"
                    className="rounded-sm underline-offset-2 hover:underline"
                  >
                    {alumno.nombre}
                  </Link>
                ) : (
                  alumno.nombre
                )}
              </th>
              {columnas.map((columna) => (
                <td key={columna.titulo} className={cn(celda, columna.clase)}>
                  {columna.valor(alumno)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TablaConScroll>
  )
}
