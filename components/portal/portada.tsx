'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Anuncio } from '@/components/sistema/anuncio'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { CompartirElPortal } from '@/components/portal/compartir-el-portal'
import { EntrarAlPortal } from '@/components/portal/entrar-al-portal'
import { GuardarAlVolver, olvidarElCierre } from '@/components/portal/guardar-al-volver'
import type { IngresoEnApp } from '@/lib/app-de-meta'
import { ListaDeCarreras, type PasoDelPortal } from '@/components/portal/lista-de-carreras'
import type { MateriaDelPortal, PortalDeInstituto } from '@/lib/portal-institucion'
import { CUESTIONARIO_EMPEZADO, PEDIDO_LISTO, PORTAL, REPASO } from '@/lib/textos'
import { almacenDelNavegador } from '@/lib/borrador-cuestionario'
import { empezadoDeLaMateria } from '@/lib/empezado-de-la-materia'
import { borrarBorradoresDelNavegador } from '@/lib/borrador-tp'
import { mensajeDeFalla } from '@/lib/falla-de-red'

const sinSuscripcion = () => () => {}

/**
 * BV3 y BV4 · La portada de un instituto, en una columna (una pantalla de celular y una de 1280).
 *
 * BW1: debajo, paso a paso (carrera si hay varias, año, materias). Arriba: nombre (el `h1`), descripción y «No hace falta cuenta». Si ya entró alguien, «Hola, {nombre}» y «¿No sos vos? Empezar de nuevo» (borra
 * la cookie del invitado: clave en una compu compartida o en el proyector). Tocar una materia: con la cookie va directo; sin ella
 * pide el nombre. En los dos casos termina en `POST /api/i/<slug>/materias` y en `/autodidacta/<id>`.
 */
export function Portada({
  portal,
  quien: quienInicial,
  viewerId = null,
  empezadas = [],
  practicoEnOtro = false,
  repasar = {},
  pedidas = [],
  recuperado = null,
  traspaso = null,
  paso: pasoInicial = { carrera: null, anio: null },
  miPanel = '/teacher',
  ingresoEnApp = null,
}: {
  /** L60-7b · Si la abrieron adentro de Instagram o Facebook, los ingresos con Google cambian. */
  ingresoEnApp?: IngresoEnApp
  portal: PortalDeInstituto
  quien: { nombre: string; esInvitado: boolean; rol?: string | null } | null
  /** L53 (C654) · Para leer lo que dejó a medias en este navegador. */
  viewerId?: string | null
  /** BY5 · Materias que esta persona ya empezó en este instituto (hasta 3). */
  empezadas?: { id: number; nombre: string; unidades?: number; temas?: number }[]
  /** L50 (C604) · Un invitado sin materias acá pero con algo en otro lado (otro instituto o un grupo): «Empezar de nuevo» también lo borra. */
  practicoEnOtro?: boolean
  /** CW4 · Cuántas preguntas toca repasar hoy en cada materia empezada, por nombre. */
  repasar?: Record<string, number>
  /** DB1 · Los slugs de las materias que esta persona pidió y ya están publicadas (hasta 3). Sin ellos, la portada no cambia. */
  pedidas?: string[]
  /** CX6 · La línea «Progreso recuperado» (de una cuenta): va entre el encabezado y «Seguí con…», para no mover el título. */
  recuperado?: ReactNode
  /** DC2 · El traspaso de un invitado a la cuenta y su pregunta «¿Es tuya?»: va después del encabezado, donde va `recuperado`, para no empujar el título ni la descripción. */
  traspaso?: ReactNode
  /** BW1 · El paso que vino en la URL (`?carrera=…&anio=…`). */
  paso?: PasoDelPortal
  /** L56 (C680) · A dónde lleva «Volver a mi panel»: la coordinación vuelve a la coordinación. */
  miPanel?: string
}) {
  const router = useRouter()
  const [quien, setQuien] = useState(quienInicial)
  const [confirmarSalida, setConfirmarSalida] = useState(false)
  const [elegida, setElegida] = useState<MateriaDelPortal | null>(null)
  const [errorDirecto, setErrorDirecto] = useState<string | null>(null)
  // L19-a · El error de abrir una materia sale en la fila que se tocó (la misma materia puede estar en «pedidas» y en la lista).
  const [fallo, setFallo] = useState<{ slug: string; texto: string; enPedidas: boolean } | null>(null)
  const [abriendo, setAbriendo] = useState<string | null>(null)
  const idSeguiCon = useId()
  const idPedidas = useId()
  const idFalloPedida = useId()
  const [paso, setPaso] = useState<PasoDelPortal>(pasoInicial)
  const armando = useRef(false)
  const saliendo = useRef(false)
  // L19-a · Cada vez que la persona vuelve atrás cambia el turno: lo que estaba en camino ya no navega ni avisa, y el diálogo nace de nuevo.
  const turno = useRef(0)
  const [vuelta, setVuelta] = useState(0)

  const abandonar = useCallback(() => {
    turno.current += 1
    armando.current = false
    setAbriendo(null)
    setElegida(null)
    setVuelta(turno.current)
  }, [])

  // BW1 · El paso vive en la URL: cada paso es una entrada del historial, así «atrás» vuelve al paso anterior y no saca del portal.
  useEffect(() => {
    const alVolver = () => {
      // Con un `push` pendiente, Next lo descarta al moverse por el historial: sin soltar, la portada quedaría trabada.
      abandonar()
      const q = new URLSearchParams(window.location.search)
      setPaso({ carrera: q.get('carrera'), anio: q.get('anio') })
    }
    window.addEventListener('popstate', alVolver)
    return () => window.removeEventListener('popstate', alVolver)
  }, [abandonar])

  // L19-a · Volver «atrás» desde la materia puede restaurar esta página tal como quedó (bfcache): se suelta el «Abriendo…».
  useEffect(() => {
    const alMostrar = (e: PageTransitionEvent) => {
      if (e.persisted) abandonar()
    }
    window.addEventListener('pageshow', alMostrar)
    return () => window.removeEventListener('pageshow', alMostrar)
  }, [abandonar])

  function cambiarPaso(nuevo: PasoDelPortal) {
    setFallo(null)
    const q = new URLSearchParams()
    if (nuevo.carrera) q.set('carrera', nuevo.carrera)
    if (nuevo.anio) q.set('anio', nuevo.anio)
    const resto = q.toString()
    window.history.pushState(null, '', `${window.location.pathname}${resto ? `?${resto}` : ''}`)
    setPaso(nuevo)
  }

  /** Arma la materia y va a ella. Devuelve el texto del error, o null si salió bien (y queda «Abriendo…» hasta que cambia la pantalla). */
  async function irALaMateria(materia: MateriaDelPortal): Promise<string | null> {
    if (armando.current) return null
    armando.current = true
    setAbriendo(materia.slug)
    const mio = turno.current
    const soltar = (texto: string) => {
      if (mio !== turno.current) return null
      armando.current = false
      setAbriendo(null)
      return texto
    }
    try {
      const r = await fetch(`/api/i/${encodeURIComponent(portal.slug)}/materias`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ programa: materia.slug }),
      })
      const datos = (await r.json().catch(() => null)) as { id?: number; error?: string } | null
      if (mio !== turno.current) return null
      if (!r.ok || typeof datos?.id !== 'number') return soltar(datos?.error ?? PORTAL.errores.noSePudo)
      router.push(`/autodidacta/${datos.id}`)
      return null
    } catch (causa) {
      return soltar(mensajeDeFalla(causa, PORTAL.errores.noSePudo, PORTAL.errores.sinRed))
    }
  }

  async function elegir(materia: MateriaDelPortal, enPedidas = false) {
    if (armando.current) return
    setErrorDirecto(null)
    setFallo(null)
    if (!quien) {
      setElegida(materia)
      return
    }
    const texto = await irALaMateria(materia)
    if (texto) setFallo({ slug: materia.slug, texto, enPedidas })
  }

  async function noSoy() {
    if (saliendo.current) return
    saliendo.current = true
    try {
      const r = await fetch(`/api/i/${encodeURIComponent(portal.slug)}/salir`, { method: 'POST' })
      if (!r.ok) {
        setErrorDirecto(PORTAL.errores.noPudimosSalir)
        return
      }
      borrarBorradoresDelNavegador() // DA2: lo que escribió esta persona no queda para la siguiente
      olvidarElCierre(portal.slug)
      setErrorDirecto(null)
      setQuien(null)
      router.refresh()
    } catch {
      setErrorDirecto(PORTAL.errores.noPudimosSalir)
    } finally {
      saliendo.current = false
    }
  }

  // DB1 · Solo se muestran las que están en la portada (si no, no hay a dónde ir).
  const todas = portal.carreras.flatMap((c) => c.anios.flatMap((a) => a.materias))
  const listas = pedidas.slice(0, 3).flatMap((slug) => todas.find((m) => m.slug === slug) ?? [])

  const nombreAbriendo = todas.find((m) => m.slug === abriendo)?.nombre

  const primerNombre = quien?.nombre.trim().split(/\s+/)[0] ?? ''

  // L53 (C654): lo guardado en el navegador se lee recién después de hidratar.
  const montado = useSyncExternalStore(sinSuscripcion, () => true, () => false)
  const aMedias = useMemo(() => {
    const mapa = new Map<number, string>()
    if (!montado) return mapa
    const almacen = almacenDelNavegador()
    for (const m of empezadas) {
      const e = empezadoDeLaMateria(almacen, viewerId, m.id, new Date())
      if (e?.tipo === 'cuestionario') mapa.set(m.id, CUESTIONARIO_EMPEZADO.progreso(e.respondidas, e.total))
    }
    return mapa
  }, [montado, viewerId, empezadas])

  // L50 (C606) · Una docente (o la coordinación) mira cómo lo ven sus alumnos: sin crear materias propias.
  const esDocente = Boolean(quien && !quien.esInvitado && quien.rol === 'DOCENTE')
  const sinMaterias = portal.carreras.length === 0

  return (
    <div className="flex w-full max-w-xl flex-col gap-6 self-start md:max-w-3xl md:self-center">
      <header className="flex flex-col gap-2">
        <h1 className="titulo-l break-words text-texto">{portal.nombre}</h1>
        {/* COM9b: una sola frase en el color principal. La descripción del instituto manda; la genérica, que la repite, queda suave (sin descripción, ella es la principal). */}
        {portal.descripcion && <p className="cuerpo-s break-words text-texto">{portal.descripcion}</p>}
        {/* COM9b: con cuenta no se dice «No hace falta cuenta»: la alumna ve «Ir a mis materias»; el docente, nada de las dos. */}
        {quien && !quien.esInvitado ? (
          quien.rol === 'ALUMNO' && (
            <Link href="/autodidacta" className="inline-flex min-h-11 w-fit items-center rounded-sm cuerpo-s font-semibold text-accion hover:text-accion-hover">
              {PORTAL.portada.irAMisMaterias}
            </Link>
          )
        ) : (
          // C607: sin materias, el texto de abajo es el único.
          !sinMaterias && <p className={portal.descripcion ? 'cuerpo-s text-texto-suave' : 'cuerpo-s text-texto'}>{PORTAL.portada.sinCuenta}</p>
        )}
        {quien && primerNombre && (
          <p className="flex flex-wrap items-center gap-x-3 cuerpo-s text-texto">
            <span className="min-w-0 [overflow-wrap:anywhere]">{PORTAL.portada.hola(primerNombre)}</span>
            {quien.esInvitado && (
              <button type="button" onClick={() => (empezadas.length > 0 || practicoEnOtro ? setConfirmarSalida(true) : void noSoy())} className="inline-flex min-h-11 items-center rounded-sm cuerpo-s font-semibold text-accion hover:text-accion-hover">
                {PORTAL.portada.noSoy}
              </button>
            )}
          </p>
        )}
      </header>

      {esDocente && (
        <p className="flex flex-wrap items-center gap-x-3 rounded-lg border border-accion-tenue-borde bg-accion-tenue px-3 cuerpo-s text-texto">
          <span>{PORTAL.portada.asiLoVen}</span>
          <Link href={miPanel} className="inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover">
            {PORTAL.portada.volverAMiPanel}
          </Link>
        </p>
      )}

      {traspaso}

      {recuperado}

      <Anuncio data-abriendo="" texto={nombreAbriendo && PORTAL.portada.abriendoMateria(nombreAbriendo)} />

      {errorDirecto && (
        <p role="alert" className="cuerpo-s text-flojo">
          {errorDirecto}
        </p>
      )}

      {!esDocente && listas.length > 0 && (
        <section aria-labelledby={idPedidas} className="flex flex-col gap-2">
          <h2 id={idPedidas} className="titulo-m text-texto">
            {PEDIDO_LISTO.titulo}
          </h2>
          <ul role="list" className="flex flex-col gap-2">
            {listas.map((m) => {
              const abre = abriendo === m.slug
              const error = fallo?.enPedidas && fallo.slug === m.slug ? fallo.texto : null
              return (
                <li key={m.slug} className="flex min-h-11 flex-col rounded-lg border border-l-4 border-accion-tenue-borde border-l-accion bg-accion-tenue p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 flex-col">
                      <span className="cuerpo-s break-words font-semibold text-texto">{m.nombre}</span>
                      {m.unidades > 0 && <span className="nota text-texto-suave">{PORTAL.portada.nota(m.unidades, m.temas)}</span>}
                    </span>
                    <button
                      type="button"
                      aria-label={abre ? PORTAL.portada.abriendoMateria(m.nombre) : PEDIDO_LISTO.practicarMateria(m.nombre)}
                      aria-busy={abre || undefined}
                      aria-describedby={error ? idFalloPedida : undefined}
                      disabled={abriendo !== null && !abre}
                      onClick={() => void elegir(m, true)}
                      className="inline-flex min-h-11 shrink-0 items-center rounded-sm cuerpo-s font-semibold text-accion hover:text-accion-hover disabled:text-texto-suave"
                    >
                      {abre ? PORTAL.portada.abriendo : PEDIDO_LISTO.practicar}
                    </button>
                  </div>
                  {error && (
                    <p id={idFalloPedida} role="alert" className="cuerpo-s text-flojo">
                      {error}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {quien && empezadas.length > 0 && (
        <section aria-labelledby={idSeguiCon} className="flex flex-col gap-2">
          <h2 id={idSeguiCon} className="titulo-m text-texto">
            {PORTAL.portada.seguiCon}
          </h2>
          <ul role="list" className="flex flex-col gap-2">
            {empezadas.slice(0, 3).map((m, i) => (
              <li key={m.id}>
                <Link
                  href={`/autodidacta/${m.id}`}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-3 hover:border-texto"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="cuerpo-s break-words font-semibold text-texto">{m.nombre}</span>
                    {(m.unidades ?? 0) > 0 && <span className="nota text-texto-suave">{PORTAL.portada.nota(m.unidades ?? 0, m.temas ?? 0)}</span>}
                    {aMedias.has(m.id) && <span className="nota font-semibold text-texto">{aMedias.get(m.id)}</span>}
                    {(repasar[m.nombre] ?? 0) > 0 && <span className="nota text-texto">{REPASO.aviso(repasar[m.nombre])}</span>}
                  </span>
                  {/* ux66: al volver, seguir es la acción principal (una sola: la de la última que tocó). */}
                  <span data-principal={i === 0 || undefined} className={i === 0 ? 'inline-flex min-h-11 shrink-0 items-center rounded-md bg-accion px-4 cuerpo-s font-bold text-texto-sobre-accion' : 'shrink-0 cuerpo-s font-semibold text-accion'}>
                    {aMedias.has(m.id) ? CUESTIONARIO_EMPEZADO.seguir : PORTAL.portada.seguir}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {quien?.esInvitado && empezadas.length > 0 && <GuardarAlVolver ingresoEnApp={ingresoEnApp} slug={portal.slug} />}

      <ListaDeCarreras slug={portal.slug} carreras={portal.carreras} paso={paso} alCambiar={cambiarPaso} alElegir={(m) => void elegir(m)} abriendo={abriendo} fallo={fallo?.enPedidas ? null : fallo} soloMirar={esDocente} />

      <CompartirElPortal slug={portal.slug} instituto={portal.nombre} />

      {/* L50 (C604): lo que no borra es lo principal, y es donde queda el foco. */}
      <ConfirmarAccion
        abierto={confirmarSalida}
        titulo={PORTAL.portada.empezarDeNuevo.titulo(primerNombre)}
        detalle={PORTAL.portada.empezarDeNuevo.detalle}
        textoConfirmar={PORTAL.portada.empezarDeNuevo.confirmar}
        textoCancelar={PORTAL.portada.empezarDeNuevo.seguir(primerNombre)}
        confirmarComo="secundario"
        cancelarComo="principal"
        alCancelar={() => setConfirmarSalida(false)}
        alConfirmar={() => {
          setConfirmarSalida(false)
          void noSoy()
        }}
      />

      <EntrarAlPortal
        key={vuelta}
        ingresoEnApp={ingresoEnApp}
        abierto={elegida !== null}
        slug={portal.slug}
        materia={elegida?.nombre ?? ''}
        alCerrar={() => setElegida(null)}
        alEntrar={async (nombre) => {
          if (!elegida) return null
          // Ya entró (hay cookie): si la materia falla, el reintento no vuelve a pedir el nombre.
          setQuien({ nombre, esInvitado: true })
          return irALaMateria(elegida)
        }}
      />
    </div>
  )
}
