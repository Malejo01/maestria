'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { MATERIAS_PARA_EL_BUSCADOR, textoParaBuscar, type CarreraDelPortal, type MateriaDelPortal } from '@/lib/portal-institucion'
import { PORTAL } from '@/lib/textos'

/** El paso en la URL: `?carrera=<nombre>&anio=<N>`. `anio=sin` es «Otras materias» (el programa no dice el año). */
export interface PasoDelPortal {
  carrera: string | null
  anio: string | null
}

export const CARRERA_SIN_NOMBRE = 'otras'
export const ANIO_SIN_DATO = 'sin'

export const claveDeCarrera = (c: CarreraDelPortal) => c.nombre || CARRERA_SIN_NOMBRE
const claveDeAnio = (anio: number | null) => (anio === null ? ANIO_SIN_DATO : String(anio))

/** El link de «Tu materia no está»: lo recibe la página de pedido (BW1b). */
export function linkDePedido(slug: string, paso: PasoDelPortal, hayVariasCarreras: boolean): string {
  const q = new URLSearchParams()
  if (paso.anio && paso.anio !== ANIO_SIN_DATO) q.set('anio', paso.anio)
  if (hayVariasCarreras && paso.carrera && paso.carrera !== CARRERA_SIN_NOMBRE) q.set('carrera', paso.carrera)
  const resto = q.toString()
  return `/i/${slug}/pedir${resto ? `?${resto}` : ''}`
}

/** LS171 · Deshabilitado sigue viéndose como botón (el patrón de `components/sistema/boton.tsx`), sin bajarle la opacidad. */
const APAGADO = 'disabled:border-borde disabled:bg-superficie-base disabled:hover:border-borde'

const boton = 'flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-borde-control bg-superficie-tarjeta px-4 py-3 text-left hover:border-texto disabled:border-borde disabled:bg-superficie-base disabled:hover:border-borde'

/**
 * BW1 · La portada paso a paso. Con más de una carrera: carrera → año → materias; con una sola: año → materias. Solo hay años
 * que tienen materias (el temario del instituto son sus programas asignados). El paso vive en la URL, pero lo guarda quien
 * llama (`paso` / `alCambiar`). Siempre abajo, el link para pedir una materia que no está.
 * El orden es fácil de cambiar: son los tres bloques de `cuerpo` (carrera, año, materias).
 */
export function ListaDeCarreras({
  slug,
  carreras,
  paso,
  alCambiar: cambiar,
  alElegir,
  abriendo = null,
  fallo = null,
  soloMirar = false,
}: {
  slug: string
  carreras: CarreraDelPortal[]
  paso: PasoDelPortal
  alCambiar: (paso: PasoDelPortal) => void
  alElegir: (materia: MateriaDelPortal) => void
  /** L19-a · El slug de la materia que se está abriendo: las demás quedan deshabilitadas. */
  abriendo?: string | null
  /** L19-a · El error de abrir una materia: sale en su fila. */
  fallo?: { slug: string; texto: string } | null
  /** L50 (C606) · Las materias se ven pero no se abren (una docente mirando el portal). */
  soloMirar?: boolean
}) {
  const id = useId()
  const alCambiar = (p: PasoDelPortal) => {
    setBusqueda('')
    cambiar(p)
  }
  const [busqueda, setBusqueda] = useState('')
  const variasCarreras = carreras.length > 1
  const carrera = variasCarreras
    ? (carreras.find((c) => claveDeCarrera(c) === paso.carrera) ?? null)
    : (carreras[0] ?? null)
  const anios = useMemo(() => carrera?.anios ?? [], [carrera])
  // Con un solo año en la carrera se salta directo a las materias.
  const unSoloAnio = anios.length === 1
  const anioElegido = carrera ? (paso.anio ?? (unSoloAnio ? claveDeAnio(anios[0].anio) : null)) : null
  // L19-a · Mientras se abre una materia no se cambia de vista: moverse descarta la navegación pendiente y esconde el error.
  const ocupada = abriendo !== null
  const materias = useMemo(() => anios.find((a) => claveDeAnio(a.anio) === anioElegido)?.materias ?? [], [anios, anioElegido])
  const conBuscador = materias.length > MATERIAS_PARA_EL_BUSCADOR
  const q = conBuscador ? textoParaBuscar(busqueda) : ''
  const visibles = q ? materias.filter((m) => textoParaBuscar(m.nombre).includes(q)) : materias

  // L20-d · Al cambiar de paso (también con «atrás»), el foco va al título del paso. Al entrar no se mueve.
  const titulo = useRef<HTMLHeadingElement>(null)
  const pasoALaVista = `${carrera ? claveDeCarrera(carrera) : ''}|${anioElegido ?? ''}`
  const pasoAnterior = useRef(pasoALaVista)
  useEffect(() => {
    if (pasoAnterior.current === pasoALaVista) return
    pasoAnterior.current = pasoALaVista
    titulo.current?.focus()
  }, [pasoALaVista])

  if (carreras.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="cuerpo text-texto">{PORTAL.portada.vacio}</p>
        <Boton variante="principal" asChild className="self-start">
          <Link href={linkDePedido(slug, { carrera: null, anio: null }, false)}>{PORTAL.pasos.pedirAnioVacio}</Link>
        </Boton>
      </div>
    )
  }

  const nombreDelAnio = (anio: string) => (anio === ANIO_SIN_DATO ? PORTAL.portada.otrasMaterias : PORTAL.portada.anio(Number(anio)))
  const pie = (
    <p className="cuerpo-s text-texto">
      <Link href={linkDePedido(slug, { carrera: paso.carrera, anio: anioElegido }, variasCarreras)} className="inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover">
        {PORTAL.pedirMateria}
      </Link>
    </p>
  )
  const volver = (atras: PasoDelPortal, destino: 'carrera' | 'anio') => (
    <button type="button" aria-label={PORTAL.pasos.volverA(destino)} disabled={ocupada} onClick={() => alCambiar(atras)} className="inline-flex min-h-11 items-center gap-2 self-start rounded-sm font-semibold text-accion hover:text-accion-hover disabled:text-texto-suave">
      <ArrowLeft className="size-[18px]" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      {PORTAL.pasos.volver}
    </button>
  )

  let cuerpo: React.ReactNode
  if (variasCarreras && !carrera) {
    // Paso 0: la carrera.
    cuerpo = (
      <>
        <h2 ref={titulo} tabIndex={-1} className="titulo-m text-texto">{PORTAL.pasos.carrera}</h2>
        <ul role="list" className="flex flex-col gap-3">
          {carreras.map((c) => {
            const nombre = c.nombre || PORTAL.portada.otrasMaterias
            return (
              <li key={claveDeCarrera(c)}>
                <button type="button" disabled={ocupada} onClick={() => alCambiar({ carrera: claveDeCarrera(c), anio: null })} className={boton}>
                  <span className="cuerpo min-w-0 break-words font-semibold text-texto">{nombre}</span>
                  <span className="nota shrink-0 whitespace-nowrap text-texto-suave">{PORTAL.portada.materias(c.anios.reduce((n, a) => n + a.materias.length, 0))}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </>
    )
  } else if (anioElegido === null) {
    // Paso 1: el año.
    cuerpo = (
      <>
        {variasCarreras && volver({ carrera: null, anio: null }, 'carrera')}
        {variasCarreras && carrera && <p className="cuerpo-s break-words text-texto-suave">{carrera.nombre || PORTAL.portada.otrasMaterias}</p>}
        <h2 ref={titulo} tabIndex={-1} className="titulo-m text-texto">{PORTAL.pasos.anio}</h2>
        <ul role="list" className="grid grid-cols-2 gap-3">
          {anios.map((a) => (
            <li key={claveDeAnio(a.anio)}>
              <button type="button" disabled={ocupada} onClick={() => alCambiar({ carrera: paso.carrera, anio: claveDeAnio(a.anio) })} className={boton}>
                <span className="cuerpo font-semibold text-texto">{a.anio === null ? PORTAL.portada.otrasMaterias : PORTAL.portada.anio(a.anio)}</span>
              </button>
            </li>
          ))}
        </ul>
      </>
    )
  } else {
    // Paso 2: las materias del año.
    const nombre = nombreDelAnio(anioElegido)
    cuerpo = (
      <>
        {!unSoloAnio ? volver({ carrera: paso.carrera, anio: null }, 'anio') : variasCarreras && volver({ carrera: null, anio: null }, 'carrera')}
        <h2 ref={titulo} tabIndex={-1} className="titulo-m text-texto break-words">{PORTAL.pasos.dondeEstas(variasCarreras && carrera ? carrera.nombre || PORTAL.portada.otrasMaterias : null, nombre)}</h2>
        {materias.length === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="cuerpo text-texto">{PORTAL.pasos.anioVacio(nombre)}</p>
            <Link href={linkDePedido(slug, { carrera: paso.carrera, anio: anioElegido }, variasCarreras)} className="inline-flex min-h-11 items-center self-start rounded-sm font-semibold text-accion hover:text-accion-hover">
              {PORTAL.pasos.pedirAnioVacio}
            </Link>
          </div>
        ) : (
          <>
            {conBuscador && (
              <Campo
                id={`${id}-buscar`}
                etiqueta={PORTAL.buscador.etiqueta}
                placeholder={PORTAL.buscador.placeholder}
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                autoComplete="off"
                enterKeyHint="search"
                disabled={ocupada}
              />
            )}
            {/* Siempre montada: una región viva que nace con su texto no se anuncia. */}
            <div role="status" className="empty:sr-only">
              {q && visibles.length === 0 && <p className="cuerpo-s text-texto-suave">{PORTAL.buscador.sinResultado(busqueda.trim())}</p>}
            </div>
            <ul role="list" className="flex flex-col gap-2">
              {visibles.map((m) => {
                const abre = abriendo === m.slug
                const error = fallo?.slug === m.slug ? fallo.texto : null
                return (
                  <li key={m.slug} className="flex flex-col gap-1">
                    {soloMirar ? (
                      <p className="flex min-h-11 w-full flex-col items-start rounded-md border border-borde bg-superficie-base px-3 py-2">
                        <span className="cuerpo-s min-w-0 max-w-full break-words font-semibold text-texto">{m.nombre}</span>
                        <span className="nota text-texto-suave">{PORTAL.portada.nota(m.unidades, m.temas)}</span>
                      </p>
                    ) : (
                    <button
                      type="button"
                      onClick={() => alElegir(m)}
                      aria-busy={abre || undefined}
                      aria-describedby={error ? `${id}-fallo` : undefined}
                      disabled={ocupada && !abre}
                      className={`group flex min-h-11 w-full flex-col items-start rounded-md border border-borde-control bg-superficie-base px-3 py-2 text-left hover:border-texto ${APAGADO}`}
                    >
                      <span className="cuerpo-s min-w-0 max-w-full break-words font-semibold text-texto group-disabled:text-texto-suave">{m.nombre}</span>
                      <span className="nota text-texto-suave">{abre ? PORTAL.portada.abriendo : PORTAL.portada.nota(m.unidades, m.temas)}</span>
                    </button>
                    )}
                    {error && (
                      <p id={`${id}-fallo`} role="alert" className="cuerpo-s text-flojo">
                        {error}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {cuerpo}
      {pie}
    </div>
  )
}
