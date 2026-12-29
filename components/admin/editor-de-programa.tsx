'use client'

import { useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { CampoDeUnaLinea } from '@/components/admin/campo-de-una-linea'
import { CompartirPrograma } from '@/components/admin/compartir-programa'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { moverElemento, NIVELES_DE_PROGRAMA, TOPE_NOMBRE, TOPE_NOMBRE_MATERIA, type EstadoDePrograma, type UnidadDePrograma } from '@/lib/programas-compartidos'
import type { CodigoDeDescuento } from '@/lib/codigos-descuento'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

const E = T.editor
const CAMPO = 'cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-texto'

export interface ProgramaParaEditar {
  id: number
  slug: string | null
  estado: EstadoDePrograma
  nombre: string
  carrera: string
  anio: number | null
  nivel: string
  archivoNombre: string | null
  /** Para detectar que otra persona guardó mientras tanto (texto de Postgres, no una fecha). */
  version: string
  temario: UnidadDePrograma[]
}

interface TemaEditable {
  clave: string
  name: string
}
interface UnidadEditable {
  clave: string
  name: string
  caracter?: UnidadDePrograma['caracter']
  topics: TemaEditable[]
}

/** Las claves de React son locales: los ids del programa los vuelve a numerar el servidor al guardar. */
function aEditable(temario: UnidadDePrograma[]): UnidadEditable[] {
  return temario.map((u) => ({ clave: u.id, name: u.name, caracter: u.caracter, topics: u.topics.map((t) => ({ clave: t.id, name: t.name })) }))
}

/** Una huella de lo que se ve en el formulario (sin las claves locales de React). */
const firmaDelFormulario = (nombre: string, carrera: string, anio: string, nivel: string, unidades: UnidadEditable[]) =>
  JSON.stringify([nombre, carrera, anio, nivel, unidades.map((u) => [u.name, u.caracter ?? null, u.topics.map((t) => t.name)])])

const aTemario = (unidades: UnidadEditable[]) =>
  unidades.map((u) => ({ id: u.clave, name: u.name, ...(u.caracter ? { caracter: u.caracter } : {}), topics: u.topics.map((t) => ({ id: t.clave, name: t.name })) }))

/**
 * BR1 · El editor de un programa compartido: datos de la materia, unidades y temas (editar, sumar, borrar y
 * reordenar con botones), y el estado (publicar, archivar). Al publicar se guardan antes los cambios.
 * La región de estado está siempre montada.
 */
export function EditorDePrograma({
  programa,
  base,
  codigos = null,
  portal = null,
  cursosAbiertos = 0,
}: {
  programa: ProgramaParaEditar
  base: string
  codigos?: CodigoDeDescuento[] | null
  /** L19-d · El instituto al que está asignado y si hoy su portal se ve. null: en ninguno (o no se pudo saber). */
  portal?: { nombre: string; visible: boolean } | null
  /** L37-a (C509): cursos del instituto abiertos sobre este programa. null: la cuenta falló. */
  cursosAbiertos?: number | null
}) {
  const router = useRouter()
  const prefijo = useId()
  const contador = useRef(0)
  const nueva = () => `nuevo-${(contador.current += 1)}`

  const [nombre, setNombre] = useState(programa.nombre)
  const [carrera, setCarrera] = useState(programa.carrera)
  const [anio, setAnio] = useState(programa.anio === null ? '' : String(programa.anio))
  const [nivel, setNivel] = useState(programa.nivel)
  const [unidades, setUnidades] = useState<UnidadEditable[]>(() => aEditable(programa.temario))
  const [estado, setEstado] = useState(programa.estado)
  const [slug, setSlug] = useState(programa.slug)
  const [version, setVersion] = useState(programa.version)
  const [nombreGuardado, setNombreGuardado] = useState(programa.nombre)
  const [anuncio, setAnuncio] = useState('')
  const [conflicto, setConflicto] = useState(false)
  const [trabajando, setTrabajando] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string; donde: 'guardar' | 'estado' } | null>(null)
  const [pidiendoArchivar, setPidiendoArchivar] = useState(false)
  const [pidiendoCambiarNivel, setPidiendoCambiarNivel] = useState(false)
  const [nivelGuardado, setNivelGuardado] = useState(programa.nivel)
  /** Lo último que se guardó (o con lo que se abrió el editor), para saber si hay algo sin guardar. */
  const [guardado, setGuardado] = useState(() => firmaDelFormulario(programa.nombre, programa.carrera, programa.anio === null ? '' : String(programa.anio), programa.nivel, aEditable(programa.temario)))

  const cambiarUnidad = (i: number, cambio: Partial<UnidadEditable>) => setUnidades((us) => us.map((u, j) => (j === i ? { ...u, ...cambio } : u)))
  const cambiarTema = (i: number, k: number, name: string) =>
    cambiarUnidad(i, { topics: unidades[i].topics.map((t, m) => (m === k ? { ...t, name } : t)) })

  /** Tras mover o borrar, el foco vuelve a algo que sigue existiendo (no se pierde en el <body>). */
  const enfocar = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus())
  /** Tras subir/bajar: si el elemento quedó en el borde, su botón se desactivó; el foco pasa al botón opuesto. */
  const enfocarTrasMover = (nuevoIndice: number, total: number, sentido: -1 | 1, idMismo: string, idOpuesto: string) =>
    enfocar((sentido === -1 && nuevoIndice === 0) || (sentido === 1 && nuevoIndice === total - 1) ? idOpuesto : idMismo)

  /** `soloEstado`: archivar manda únicamente el estado, sin guardar lo que haya en el formulario. */
  async function enviar(extra: { estado?: EstadoDePrograma }, soloEstado = false) {
    setTrabajando(true)
    setAviso(null)
    setConflicto(false)
    const res = await pedirJson<{ programa: { slug: string | null; estado: EstadoDePrograma; nombre: string; version: string } | null }>(
      `/api/admin/programas/${programa.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          soloEstado
            ? { ...extra, version }
            : {
                nombre,
                carrera,
                anio: anio === '' ? null : Number(anio),
                nivel,
                temario: aTemario(unidades),
                version,
                ...extra,
              },
        ),
      },
    )
    setTrabajando(false)
    if ('error' in res) {
      const texto = errorParaMostrar(res)
      setConflicto(res.codigo === 'conflicto')
      setAviso(texto === null ? null : { tipo: 'error', texto: res.error, donde: extra.estado ? 'estado' : 'guardar' })
      return
    }
    const nuevo = res.data.programa
    if (nuevo) {
      setEstado(nuevo.estado)
      setSlug(nuevo.slug)
      setVersion(nuevo.version)
      setNombreGuardado(nuevo.nombre)
      // Todo menos «archivar» manda el formulario entero: lo que se mandó es lo guardado.
      if (!soloEstado) {
        setGuardado(firmaDelFormulario(nombre, carrera, anio, nivel, unidades))
        setNivelGuardado(nivel)
      }
    }
    const publicado = !portal
      ? T.estado.publicado
      : portal.visible
        ? T.estado.publicadoEnPortal(portal.nombre)
        : T.estado.publicadoPortalApagado(portal.nombre)
    setAviso({
      tipo: 'ok',
      texto: extra.estado === 'publicado' ? publicado : extra.estado === 'archivado' ? T.estado.archivado : E.guardado,
      donde: extra.estado ? 'estado' : 'guardar',
    })
    router.refresh()
  }

  /** L38-a (C521): guardar un publicado que deja de ser Superior cierra sus cursos para siempre; con cursos (o sin la cuenta) se pregunta antes. */
  function guardar() {
    if (estado === 'publicado' && nivelGuardado === 'Superior' && nivel !== 'Superior' && cursosAbiertos !== 0) setPidiendoCambiarNivel(true)
    else enviar({})
  }

  /**
   * L38-a: los diálogos no tienen disparador propio, así que sin esto el foco cae en el <body>. Vuelve al botón que lo abrió; si
   * ya no está o está deshabilitado (se está guardando), va al destino de reserva.
   */
  const devolverElFoco = (idBoton: string, idReserva: string) => (evento: Event) => {
    evento.preventDefault()
    const boton = document.getElementById(idBoton) as HTMLButtonElement | null
    const destino = boton && !boton.disabled ? boton : document.getElementById(idReserva)
    destino?.focus()
  }

  // El mensaje de WhatsApp lleva el nombre GUARDADO (el que publica el link), no lo que se está tecleando.
  const nombreDeLaMateria = nombreGuardado

  const publicadoConLink = estado === 'publicado' && slug !== null && slug !== '' // sin link no hay qué compartir
  // BR11 · ¿Hay algo escrito que todavía no se guardó? Archivar manda solo el estado: lo no guardado se perdería.
  const hayCambiosSinGuardar = firmaDelFormulario(nombre, carrera, anio, nivel, unidades) !== guardado

  return (
    <div className="space-y-6">
      {/* BR9 · Con el programa publicado, el link es lo que se viene a buscar: va arriba de todo. */}
      {publicadoConLink && <CompartirPrograma slug={slug} nombre={nombreDeLaMateria} base={base} codigos={codigos} />}

      <section aria-labelledby={`${prefijo}-datos`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${prefijo}-datos`} className="titulo-m text-texto">
          {E.datos}
        </h2>
        {programa.archivoNombre && <p className="nota text-texto-suave">{E.archivoDeOrigen(programa.archivoNombre)}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 sm:col-span-2">
            <span className="nota font-semibold text-texto">{E.nombre}</span>
            <CampoDeUnaLinea className={CAMPO} value={nombre} onChange={setNombre} maxLength={TOPE_NOMBRE_MATERIA} />
          </label>
          <label className="block space-y-1">
            <span className="nota font-semibold text-texto">{E.carrera}</span>
            <CampoDeUnaLinea className={CAMPO} value={carrera} onChange={setCarrera} maxLength={TOPE_NOMBRE_MATERIA} />
          </label>
          <label className="block space-y-1">
            <span className="nota font-semibold text-texto">{E.anio}</span>
            <select className={CAMPO} value={anio} onChange={(e) => setAnio(e.target.value)}>
              <option value="">{E.anioVacio}</option>
              {Array.from({ length: 10 }, (_, n) => (
                <option key={n + 1} value={String(n + 1)}>
                  {n + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="nota font-semibold text-texto">{E.nivel}</span>
            <select className={CAMPO} value={nivel} onChange={(e) => setNivel(e.target.value)}>
              {NIVELES_DE_PROGRAMA.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section aria-labelledby={`${prefijo}-temario`} className="space-y-3">
        <div className="space-y-1">
          <h2 id={`${prefijo}-temario`} className="titulo-m text-texto">
            {E.temario}
          </h2>
          <p className="cuerpo-s text-texto-suave">{E.temarioDetalle}</p>
        </div>
        <ol role="list" className="space-y-4">
          {unidades.map((u, i) => (
            <li key={u.clave} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-unidad={i + 1}>
              <div className="flex flex-wrap items-center gap-2">
                <CampoDeUnaLinea
                  id={`${prefijo}-u-${u.clave}`}
                  aria-label={E.nombreDeUnidad(i + 1)}
                  className={`${CAMPO} min-w-0 flex-[1_1_100%] font-bold sm:flex-[1_1_0%]`}
                  value={u.name}
                  onChange={(valor) => cambiarUnidad(i, { name: valor })}
                  maxLength={TOPE_NOMBRE}
                />
                <Boton
                  variante="icono"
                  aria-label={E.subirUnidad(i + 1)}
                  disabled={i === 0}
                  onClick={() => {
                    setUnidades(moverElemento(unidades, i, -1))
                    setAnuncio(E.unidadSubio(i + 1, i))
                    enfocarTrasMover(i - 1, unidades.length, -1, `${prefijo}-su-${u.clave}`, `${prefijo}-bu-${u.clave}`)
                  }}
                  id={`${prefijo}-su-${u.clave}`}
                >
                  <ArrowUp aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                </Boton>
                <Boton
                  variante="icono"
                  aria-label={E.bajarUnidad(i + 1)}
                  disabled={i === unidades.length - 1}
                  onClick={() => {
                    setUnidades(moverElemento(unidades, i, 1))
                    setAnuncio(E.unidadBajo(i + 1, i + 2))
                    enfocarTrasMover(i + 1, unidades.length, 1, `${prefijo}-bu-${u.clave}`, `${prefijo}-su-${u.clave}`)
                  }}
                  id={`${prefijo}-bu-${u.clave}`}
                >
                  <ArrowDown aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                </Boton>
                <Boton
                  variante="icono"
                  aria-label={E.borrarUnidad(i + 1)}
                  onClick={() => {
                    setUnidades(unidades.filter((_, j) => j !== i))
                    setAnuncio(E.unidadBorrada(u.name))
                    enfocar(`${prefijo}-sumar-unidad`)
                  }}
                >
                  <Trash2 aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                </Boton>
              </div>
              <ul role="list" className="space-y-2">
                {u.topics.map((t, k) => (
                  <li key={t.clave} className="flex flex-wrap items-center gap-2">
                    <CampoDeUnaLinea
                      id={`${prefijo}-t-${t.clave}`}
                      aria-label={E.nombreDeTema(i + 1, k + 1)}
                      className={`${CAMPO} min-w-0 flex-[1_1_100%] sm:flex-[1_1_0%]`}
                      value={t.name}
                      onChange={(valor) => cambiarTema(i, k, valor)}
                      maxLength={TOPE_NOMBRE}
                    />
                    <Boton
                      variante="icono"
                      aria-label={E.subirTema(i + 1, k + 1)}
                      disabled={k === 0}
                      id={`${prefijo}-st-${t.clave}`}
                      onClick={() => {
                        cambiarUnidad(i, { topics: moverElemento(u.topics, k, -1) })
                        setAnuncio(E.temaSubio(k + 1, k))
                        enfocarTrasMover(k - 1, u.topics.length, -1, `${prefijo}-st-${t.clave}`, `${prefijo}-bt-${t.clave}`)
                      }}
                    >
                      <ArrowUp aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                    <Boton
                      variante="icono"
                      aria-label={E.bajarTema(i + 1, k + 1)}
                      disabled={k === u.topics.length - 1}
                      id={`${prefijo}-bt-${t.clave}`}
                      onClick={() => {
                        cambiarUnidad(i, { topics: moverElemento(u.topics, k, 1) })
                        setAnuncio(E.temaBajo(k + 1, k + 2))
                        enfocarTrasMover(k + 1, u.topics.length, 1, `${prefijo}-bt-${t.clave}`, `${prefijo}-st-${t.clave}`)
                      }}
                    >
                      <ArrowDown aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                    <Boton
                      variante="icono"
                      aria-label={E.borrarTema(i + 1, k + 1)}
                      onClick={() => {
                        cambiarUnidad(i, { topics: u.topics.filter((_, m) => m !== k) })
                        setAnuncio(E.temaBorrado)
                        enfocar(`${prefijo}-sumar-tema-${u.clave}`)
                      }}
                    >
                      <Trash2 aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                  </li>
                ))}
              </ul>
              <Boton
                variante="secundario"
                id={`${prefijo}-sumar-tema-${u.clave}`}
                onClick={() => {
                  const clave = nueva()
                  cambiarUnidad(i, { topics: [...u.topics, { clave, name: E.temaNuevo }] })
                  setAnuncio(E.temaSumado)
                  enfocar(`${prefijo}-t-${clave}`)
                }}
              >
                <Plus aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
                {E.sumarTema(i + 1)}
              </Boton>
            </li>
          ))}
        </ol>
        <Boton
          variante="secundario"
          id={`${prefijo}-sumar-unidad`}
          onClick={() => {
            const clave = nueva()
            setUnidades([...unidades, { clave, name: E.unidadNueva, topics: [{ clave: nueva(), name: E.temaNuevo }] }])
            setAnuncio(E.unidadSumada)
            enfocar(`${prefijo}-u-${clave}`)
          }}
        >
          <Plus aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
          {E.sumarUnidad}
        </Boton>
      </section>

      <section id={`${prefijo}-zona-guardar`} tabIndex={-1} aria-labelledby={`${prefijo}-guardar`} className="space-y-3">
        <h2 id={`${prefijo}-guardar`} className="sr-only">
          {E.guardar}
        </h2>
        <Boton id={`${prefijo}-boton-guardar`} variante={estado === 'publicado' ? 'secundario' : 'principal'} disabled={trabajando} onClick={guardar}>
          {trabajando ? E.guardando : E.guardar}
        </Boton>
        {estado === 'publicado' && <p className="nota text-texto-suave">{T.estado.guardarPublicado}</p>}
        {/* Siempre montada: anuncia subir, bajar, borrar y sumar. */}
        <div role="status" aria-live="polite" className="sr-only" data-anuncio-del-editor>
          {anuncio}
        </div>
        <div role="status" aria-live="polite" className={`cuerpo-s ${aviso?.tipo === 'error' ? 'text-flojo' : 'text-texto-suave'}`} data-aviso-de-guardar>
          {aviso?.donde === 'guardar' ? aviso.texto : ''}
        </div>
        {conflicto && aviso?.donde === 'guardar' && (
          <Boton variante="secundario" onClick={() => window.location.reload()}>
            {E.recargar}
          </Boton>
        )}
      </section>

      <section aria-labelledby={`${prefijo}-estado`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${prefijo}-estado`} tabIndex={-1} className="titulo-m text-texto">
          {T.estado.titulo}: {T.estados[estado]}
        </h2>
        <div className="flex flex-wrap gap-3">
          {estado !== 'publicado' && (
            <Boton disabled={trabajando} onClick={() => enviar({ estado: 'publicado' })}>
              {estado === 'archivado' ? T.estado.publicarDeNuevo : T.estado.publicar}
            </Boton>
          )}
          {estado !== 'archivado' && (
            <Boton id={`${prefijo}-boton-archivar`} variante="secundario" disabled={trabajando} onClick={() => setPidiendoArchivar(true)}>
              {T.estado.archivar}
            </Boton>
          )}
        </div>
        <div role="status" aria-live="polite" className={`cuerpo-s ${aviso?.tipo === 'error' ? 'text-flojo' : 'text-texto-suave'}`} data-aviso-de-estado>
          {aviso?.donde === 'estado' ? aviso.texto : ''}
        </div>
        {conflicto && aviso?.donde === 'estado' && (
          <Boton variante="secundario" onClick={() => window.location.reload()}>
            {E.recargar}
          </Boton>
        )}
      </section>

      <ConfirmarAccion
        abierto={pidiendoArchivar}
        titulo={T.estado.archivarTitulo(nombreGuardado)}
        // L19-d · La línea del portal va en el detalle: es lo que el lector de pantalla lee al abrir (y ya parte los nombres largos).
        detalle={[T.estado.archivarDetalle, portal ? T.estado.archivarEnPortal(portal.nombre) : '', cursosAbiertos === null ? T.estado.archivarCursosSinCuenta : cursosAbiertos > 0 ? T.estado.archivarCursos(cursosAbiertos) : ''].filter(Boolean).join(' ')}
        textoConfirmar={T.estado.archivarConfirmar}
        textoCancelar={T.estado.archivarCancelar}
        alCancelar={() => setPidiendoArchivar(false)}
        alConfirmar={() => {
          setPidiendoArchivar(false)
          enviar({ estado: 'archivado' }, true)
        }}
        alCerrarFoco={devolverElFoco(`${prefijo}-boton-archivar`, `${prefijo}-estado`)}
      >
        {hayCambiosSinGuardar && (
          <p className="cuerpo-s font-semibold text-texto" data-cambios-sin-guardar>
            {T.estado.archivarSinGuardar}
          </p>
        )}
      </ConfirmarAccion>

      <ConfirmarAccion
        abierto={pidiendoCambiarNivel}
        titulo={T.estado.cambiarNivelTitulo(nombreGuardado, nivel)}
        detalle={T.estado.cambiarNivelCursos(cursosAbiertos)}
        textoConfirmar={T.estado.cambiarNivelConfirmar}
        textoCancelar={T.estado.cambiarNivelCancelar}
        alCancelar={() => setPidiendoCambiarNivel(false)}
        alConfirmar={() => {
          setPidiendoCambiarNivel(false)
          enviar({})
        }}
        alCerrarFoco={devolverElFoco(`${prefijo}-boton-guardar`, `${prefijo}-zona-guardar`)}
      />

      {!publicadoConLink && <p className="cuerpo-s text-texto-suave">{T.compartir.sinPublicar}</p>}
    </div>
  )
}
