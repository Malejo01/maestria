'use client'

import Link from 'next/link'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, Copy, X } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { Campo, Etiqueta } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Insignia } from '@/components/sistema/insignia'
import { useAvisoTemporal } from '@/hooks/use-aviso-temporal'
import { normalizar } from '@/lib/buscar-alumno'
import { loQueVeElPortal, normalizarCarreras, slugDeInstitutoValido, sugerirSlugDeInstituto, type ProgramaNombrado } from '@/lib/portal-institucion'
import { ADMIN_INSTITUCIONES as T, PROGRAMAS_ADMIN } from '@/lib/textos'
import type { Nivel } from '@/lib/types'
import { pedirAlAdmin } from './pedido'
import { useDevolverElFoco } from './use-devolver-el-foco'

export interface ProgramaParaAsignar {
  id: number
  /** L20-c · La de `/admin/programas/<clave>`: el slug, o el id mientras no tiene. */
  clave: string
  nombre: string
  carrera: string
  /** L19-c · El año (un dato): sin año, la materia cae en «Otras materias» de la portada. */
  anio: number | null
  /** CZ3b · El nivel del programa (un dato): decide si sirve para un curso, que pide Superior (C206). */
  nivel: Nivel
  estado: 'publicado' | 'borrador' | 'archivado'
  /** El nombre del OTRO instituto que lo tiene asignado, si lo hay. */
  enOtro: string | null
}

export interface InstitucionParaEditar {
  id: number
  nombre: string
  slug: string | null
  descripcion: string
  portalActivo: boolean
  carreras: string[]
  programaIds: number[]
}

/** Mueve un elemento una posición (-1 arriba, 1 abajo); sin cambios si se sale del rango. */
function moverEn<T>(lista: readonly T[], i: number, paso: -1 | 1): T[] {
  const j = i + paso
  if (j < 0 || j >= lista.length) return [...lista]
  const copia = [...lista]
  ;[copia[i], copia[j]] = [copia[j], copia[i]]
  return copia
}

type Seccion = 'portal' | 'datos' | 'programas'
type Mensaje = { seccion: Seccion; texto: string } | null

/** L19-c · El aviso y el error de un bloque. Las dos regiones están siempre montadas: vacías no ocupan lugar. */
function Avisos({ seccion, aviso, error }: { seccion: Seccion; aviso: Mensaje; error: Mensaje }) {
  return (
    <>
      <div role="status" aria-live="polite" data-aviso className="nota text-texto-suave empty:sr-only">
        {aviso?.seccion === seccion ? aviso.texto : ''}
      </div>
      <p role="alert" data-error className="cuerpo-s text-flojo empty:sr-only">
        {error?.seccion === seccion ? error.texto : ''}
      </p>
    </>
  )
}

/** L20-c · Los programas que nombra una línea del resumen, cada uno con su enlace para arreglarlo. */
function ProgramasNombrados({ programas }: { programas: ProgramaNombrado[] }) {
  return (
    <ul role="list" className="nota flex flex-col">
      {programas.map((p) => (
        <li key={p.clave}>
          <Link href={`/admin/programas/${p.clave}`} className="inline-flex min-h-11 items-center break-words font-semibold text-accion hover:underline">
            {p.nombre}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * BV2 · El editor de un instituto: datos y carreras, programas asignados, la llave del portal y el link para copiar.
 * Cada bloque guarda por su cuenta. `base` es el origen del pedido (en staging, el link abre en staging).
 */
export function EditorDeInstitucion({ institucion, programas, base, portalGlobal = false, antesDeProgramas = null, cursosAbiertos = {} }: { institucion: InstitucionParaEditar; programas: ProgramaParaAsignar[]; base: string; /** L19-c · La variable global del portal. */ portalGlobal?: boolean; /** CX6 · Una sección de la página que va antes de la lista de programas (ej. «Cómo les va a los alumnos»). */ antesDeProgramas?: ReactNode; /** L37-a (C509): cursos del instituto abiertos por programa. L37-d (C519): null si la cuenta falló. */ cursosAbiertos?: Record<number, number> | null }) {
  const router = useRouter()
  const id = useId()
  const idNueva = `${id}-nueva`
  const idNombre = `${id}-nombre`
  const idSlug = `${id}-slug`
  const idDescripcion = `${id}-descripcion`
  const idCarreras = `${id}-carreras`
  // Un temporizador por cada uno: con uno solo, copiar dejaba fijo el aviso de guardado (y al revés).
  const apagarAviso = useAvisoTemporal(2500)
  const apagarCopia = useAvisoTemporal(2500)
  const [nombre, setNombre] = useState(institucion.nombre)
  const [slug, setSlug] = useState(institucion.slug ?? '')
  const [guardadoSlug, setGuardadoSlug] = useState(institucion.slug)
  const [descripcion, setDescripcion] = useState(institucion.descripcion)
  const [carreras, setCarreras] = useState(institucion.carreras)
  const [nueva, setNueva] = useState('')
  const [errorDeSlug, setErrorDeSlug] = useState('')
  const [asignados, setAsignados] = useState<number[]>(institucion.programaIds)
  const [activo, setActivo] = useState(institucion.portalActivo)
  const [aviso, setAviso] = useState<Mensaje>(null)
  const [copiado, setCopiado] = useState('')
  const [errorGeneral, setErrorGeneral] = useState<Mensaje>(null)
  const [ocupado, setOcupado] = useState(false)
  const volverA = useDevolverElFoco(ocupado)
  const [guardadosIds, setGuardadosIds] = useState<number[]>(institucion.programaIds)
  const [confirmando, setConfirmando] = useState<'apagar' | 'programas' | 'link' | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [otrosAbiertos, setOtrosAbiertos] = useState(false)
  const lista = useRef<HTMLOListElement>(null)
  const foco = useRef<{ carrera: string; boton: 'subir' | 'bajar' } | null>(null)

  // Tras subir o bajar una carrera, el foco vuelve al mismo botón de esa fila (o al otro si quedó deshabilitado, en un extremo).
  useEffect(() => {
    const pedido = foco.current
    if (!pedido) return
    foco.current = null
    const fila = [...(lista.current?.querySelectorAll<HTMLElement>('li') ?? [])].find((li) => li.dataset.carrera === pedido.carrera)
    const mismo = fila?.querySelector<HTMLButtonElement>(`[data-mover="${pedido.boton}"]`)
    const otro = fila?.querySelector<HTMLButtonElement>(`[data-mover="${pedido.boton === 'subir' ? 'bajar' : 'subir'}"]`)
    ;(mismo && !mismo.disabled ? mismo : otro)?.focus()
  }, [carreras])

  const quitados = guardadosIds.filter((x) => !asignados.includes(x)).length
  const movidos = programas.filter((p) => p.enOtro && asignados.includes(p.id) && !guardadosIds.includes(p.id)).length
  // L37-a (C509): lo que sale de este instituto o del otro cierra sus cursos.
  const conCursos = [...guardadosIds.filter((x) => !asignados.includes(x)), ...programas.filter((p) => p.enOtro && asignados.includes(p.id) && !guardadosIds.includes(p.id)).map((p) => p.id)].filter((x) => (cursosAbiertos?.[x] ?? 0) > 0)
  // C530: los cursos son del instituto que tiene el programa guardado (este, o el otro si se lo trae), y el aviso lo nombra.
  const porInstituto = new Map<string, { cursos: number; programas: number }>()
  for (const x of conCursos) {
    const de = guardadosIds.includes(x) ? institucion.nombre : (programas.find((p) => p.id === x)?.enOtro ?? institucion.nombre)
    const suma = porInstituto.get(de) ?? { cursos: 0, programas: 0 }
    porInstituto.set(de, { cursos: suma.cursos + (cursosAbiertos?.[x] ?? 0), programas: suma.programas + 1 })
  }
  // C519: sin la cuenta se avisa igual, sin número.
  const avisoDeCursos = cursosAbiertos === null ? (quitados > 0 || movidos > 0 ? T.confirmar.cursosSinCuenta : '') : [...porInstituto].map(([de, s]) => T.confirmar.cursos(s.cursos, s.programas, de)).join(' ')

  // C530: los grupos salen de lo guardado, así una fila no salta mientras se tilda. El buscador oculta filas, no destilda.
  const palabras = normalizar(busqueda).split(' ').filter(Boolean)
  const buscando = palabras.length > 0
  const coinciden = programas.filter((p) => palabras.every((palabra) => normalizar(p.nombre).includes(palabra)))
  const deEste = coinciden.filter((p) => guardadosIds.includes(p.id))
  // L63 (ux78) · Los archivados no se ofrecen para sumar: van aparte y sin casilla.
  const sinAsignar = coinciden.filter((p) => !guardadosIds.includes(p.id))
  const archivados = sinAsignar.filter((p) => p.estado === 'archivado')
  const libres = sinAsignar.filter((p) => p.estado !== 'archivado' && !p.enOtro)
  const deOtros = sinAsignar.filter((p) => p.estado !== 'archivado' && p.enOtro)
  const cambiaElLink = activo && !!guardadoSlug && slug.trim() !== guardadoSlug

  // L19-c · El resumen sale de lo guardado; los tildes sin guardar solo se avisan.
  const seVe = loQueVeElPortal({ programas, asignados: guardadosIds })
  const sinGuardar = asignados.length !== guardadosIds.length || asignados.some((x) => !guardadosIds.includes(x))

  const sugerido = sugerirSlugDeInstituto(nombre)
  const link = guardadoSlug ? `${base.replace(/\/+$/, '')}/i/${guardadoSlug}` : ''

  function avisar(seccion: Seccion, texto: string) {
    setAviso({ seccion, texto })
    apagarAviso(() => setAviso(null))
  }

  function avisarCopia(texto: string) {
    setCopiado(texto)
    apagarCopia(() => setCopiado(''))
  }

  async function guardar(seccion: Seccion, url: string, metodo: 'PATCH' | 'PUT', cuerpo: unknown, listo: string): Promise<boolean> {
    setErrorGeneral(null)
    setErrorDeSlug('')
    // Con un diálogo abierto el foco lo devuelve él, al cerrarse (C529).
    if (!confirmando) volverA(`${id}-boton-${seccion === 'portal' ? 'llave' : seccion}`)
    setOcupado(true)
    const r = await pedirAlAdmin(url, metodo, cuerpo, T.errores.noSePudoGuardar)
    setOcupado(false)
    if (!r.ok) {
      if (r.campo === 'slug' && seccion === 'datos') setErrorDeSlug(r.error ?? '')
      else setErrorGeneral({ seccion, texto: r.error ?? '' })
      return false
    }
    avisar(seccion, listo)
    router.refresh()
    return true
  }

  async function guardarDatos(e: React.FormEvent) {
    e.preventDefault()
    if (!slugDeInstitutoValido(slug.trim())) {
      setErrorDeSlug(T.errores.datos)
      return
    }
    if (cambiaElLink && confirmando !== 'link') {
      setConfirmando('link')
      return
    }
    // C529: el diálogo se cierra al terminar; antes, el botón está deshabilitado y no puede recibir el foco.
    const ok = await guardar('datos', `/api/admin/instituciones/portal/${institucion.id}`, 'PATCH', { nombre, slug: slug.trim(), descripcion, carreras }, T.datos.guardado)
    setConfirmando(null)
    if (ok) setGuardadoSlug(slug.trim())
  }

  function mover(i: number, paso: -1 | 1, boton: 'subir' | 'bajar') {
    const nombreDeLaCarrera = carreras[i]
    const j = i + paso
    foco.current = { carrera: nombreDeLaCarrera, boton }
    setCarreras(moverEn(carreras, i, paso))
    avisar('datos', T.carreras.quedo(nombreDeLaCarrera, j + 1))
  }

  async function guardarProgramas() {
    const ok = await guardar('programas', `/api/admin/instituciones/portal/${institucion.id}/programas`, 'PUT', { programaIds: asignados }, T.asignar.guardado)
    setConfirmando(null)
    if (ok) setGuardadosIds(asignados)
  }

  function agregarCarrera() {
    setCarreras(normalizarCarreras([...carreras, nueva]))
    setNueva('')
  }

  async function cambiarLlave(siguiente: boolean) {
    const ok = await guardar('portal', `/api/admin/instituciones/portal/${institucion.id}/llave`, 'PUT', { activo: siguiente }, T.llave.cambiado)
    setConfirmando(null)
    if (ok) setActivo(siguiente)
  }

  /** C529: los diálogos no tienen disparador propio, así que sin esto el foco cae en el <body>. */
  const devolverElFoco = (idBoton: string) => (evento: Event) => {
    evento.preventDefault()
    document.getElementById(idBoton)?.focus()
  }

  function filaDePrograma(p: ProgramaParaAsignar) {
    return (
      <li key={p.id}>
        <label className="flex min-h-11 items-start gap-3 rounded-md border border-borde p-3">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0"
            checked={asignados.includes(p.id)}
            onChange={(e) => setAsignados(e.target.checked ? [...asignados, p.id] : asignados.filter((x) => x !== p.id))}
          />
          <span className="min-w-0 flex-1">
            <span className="cuerpo-s block font-semibold text-texto">{p.nombre}</span>
            <span className="nota block text-texto-suave" data-nivel-del-programa={p.nivel}>
              {[p.carrera || PROGRAMAS_ADMIN.lista.sinCarrera, p.anio ? T.asignar.anio(p.anio) : T.asignar.sinAnio, p.nivel].join(' · ')}
            </span>
            {p.estado === 'borrador' && <span className="nota block font-semibold text-texto">{T.asignar.borrador}</span>}
            {p.enOtro && <span className="nota block font-semibold text-texto" data-en-otro>{T.asignar.enOtro(p.enOtro)}</span>}
          </span>
          <Insignia tono={p.estado === 'publicado' ? 'logrado' : p.estado === 'borrador' ? 'borrador' : 'apagado'}>{PROGRAMAS_ADMIN.estados[p.estado]}</Insignia>
        </label>
      </li>
    )
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      avisarCopia(T.link.copiado)
    } catch {
      avisarCopia(T.link.noSePudoCopiar)
    }
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby={`${id}-resumen`} className="flex flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-resumen`} className="titulo-m text-texto">
          {T.resumen.titulo}
        </h2>
        <p className="cuerpo-s font-semibold text-texto">{activo && portalGlobal ? T.resumen.seVen(seVe.visibles) : T.resumen.seVerian(seVe.visibles)}</p>
        {/* La variable global gana: con ella apagada el link da 404, esté como esté la llave del instituto. */}
        {!portalGlobal ? <p className="cuerpo-s font-semibold text-texto">{T.resumen.apagadoGlobal}</p> : !activo && <p className="cuerpo-s text-texto">{T.resumen.apagado}</p>}
        <div role="status" aria-live="polite" className="empty:sr-only">
          {activo && portalGlobal && seVe.visibles === 0 && <p className="cuerpo-s font-semibold text-texto">{T.resumen.sinMaterias}</p>}
        </div>
        {seVe.noSeVen > 0 && (
          <>
            <p className="nota text-texto-suave">{T.resumen.noSeVen(seVe.noSeVen)}</p>
            <ProgramasNombrados programas={seVe.noSeVenProgramas} />
          </>
        )}
        {seVe.otrasMaterias > 0 && (
          <>
            <p className="nota text-texto-suave">{T.resumen.otrasMaterias(seVe.otrasMaterias)}</p>
            <ProgramasNombrados programas={seVe.otrasProgramas} />
          </>
        )}
        <div role="status" aria-live="polite" className="empty:sr-only">
          {sinGuardar && <p className="nota font-semibold text-texto">{T.resumen.sinGuardar}</p>}
        </div>
      </section>

      <section aria-labelledby={`${id}-portal`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-portal`} className="titulo-m text-texto">
          {T.llave.titulo}
        </h2>
        <p className="cuerpo-s text-texto" data-portal-activo={activo}>
          {activo ? T.llave.prendido : T.llave.apagado}
        </p>
        {!guardadoSlug && <p className="nota text-texto-suave">{T.llave.necesitaSlug}</p>}
        <Boton id={`${id}-boton-llave`} variante={activo ? 'secundario' : 'principal'} disabled={ocupado || (!activo && !guardadoSlug)} onClick={() => (activo ? setConfirmando('apagar') : cambiarLlave(true))}>
          {activo ? T.llave.apagar : T.llave.prender}
        </Boton>
        <Avisos seccion="portal" aviso={aviso} error={errorGeneral} />
        {link && (
          <div className="space-y-2">
            <p className="nota font-semibold text-texto">{T.link.titulo}</p>
            <p className="cuerpo-s break-all rounded-md bg-superficie-base p-3 text-texto" data-link-del-portal>
              {link}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Boton variante="secundario" onClick={copiar}>
                <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
                {T.link.copiar}
              </Boton>
              {activo && portalGlobal && (
                <Boton asChild variante="secundario">
                  <EnlaceExterno href={`/i/${guardadoSlug}`}>{T.resumen.abrir}</EnlaceExterno>
                </Boton>
              )}
              {/* BV10: el aviso queda junto al botón (la región viva del final de la página no se ve desde acá). */}
              <span role="status" aria-live="polite" data-aviso-del-copiado className="nota text-texto-suave">
                {copiado}
              </span>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby={`${id}-datos`} className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-datos`} className="titulo-m text-texto">
          {T.datos.titulo}
        </h2>
        <form onSubmit={guardarDatos} className="space-y-4" noValidate>
          <Campo id={idNombre} required etiqueta={T.datos.nombre} value={nombre} maxLength={120} autoComplete="off" onChange={(e) => setNombre(e.target.value)} />
          <div className="space-y-2">
            <Campo
              id={idSlug} required
              etiqueta={T.datos.slug}
              ayuda={T.datos.slugAyuda}
              value={slug}
              maxLength={40}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              error={errorDeSlug}
              onChange={(e) => setSlug(e.target.value)}
            />
            {activo && <p className="nota font-semibold text-texto" data-aviso-del-link>{T.datos.avisoLink}</p>}
            {sugerido && sugerido !== slug && slugDeInstitutoValido(sugerido) && (
              <Boton type="button" variante="secundario" className="max-w-full whitespace-normal break-all text-left" onClick={() => setSlug(sugerido)}>
                {T.datos.slugUsar}: {sugerido}
              </Boton>
            )}
          </div>
          <Campo
            id={idDescripcion} autoComplete="off"
            etiqueta={T.datos.descripcion}
            multilinea
            rows={3}
            value={descripcion}
            maxLength={600}
            onChange={(e) => setDescripcion(e.target.value)}
          />

          <div className="space-y-2">
            <Etiqueta id={idCarreras}>{T.carreras.titulo}</Etiqueta>
            <p className="nota text-texto-suave">{T.carreras.detalle}</p>
            {carreras.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{T.carreras.vacia}</p>
            ) : (
              <ol ref={lista} role="list" aria-labelledby={idCarreras} className="space-y-2">
                {carreras.map((c, i) => (
                  <li key={c} className="flex items-center gap-2" data-carrera={c}>
                    <span className="cuerpo-s min-w-0 flex-1 break-words text-texto">{c}</span>
                    <Boton type="button" variante="icono" data-mover="subir" aria-label={T.carreras.subir(c)} disabled={i === 0} onClick={() => mover(i, -1, 'subir')}>
                      <ArrowUp aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                    <Boton type="button" variante="icono" data-mover="bajar" aria-label={T.carreras.bajar(c)} disabled={i === carreras.length - 1} onClick={() => mover(i, 1, 'bajar')}>
                      <ArrowDown aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                    <Boton type="button" variante="icono" aria-label={T.carreras.quitar(c)} onClick={() => setCarreras(carreras.filter((_, j) => j !== i))}>
                      <X aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                  </li>
                ))}
              </ol>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <Campo
                id={idNueva}
                className="min-w-0 flex-1"
                etiqueta={T.carreras.nueva}
                value={nueva}
                maxLength={120}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(e) => setNueva(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    agregarCarrera()
                  }
                }}
              />
              <Boton type="button" variante="secundario" disabled={!nueva.trim()} onClick={agregarCarrera}>
                {T.carreras.agregar}
              </Boton>
            </div>
          </div>

          <Boton id={`${id}-boton-datos`} type="submit" disabled={ocupado}>
            {ocupado ? T.datos.guardando : T.datos.guardar}
          </Boton>
        </form>
        <Avisos seccion="datos" aviso={aviso} error={errorGeneral} />
      </section>

      {antesDeProgramas}

      <section aria-labelledby={`${id}-programas`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-programas`} className="titulo-m text-texto">
          {T.asignar.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.asignar.detalle}</p>
        {programas.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.asignar.vacia}</p>
        ) : (
          <div className="space-y-4">
            <Campo id={`${id}-buscar`} type="search" etiqueta={T.asignar.buscar} value={busqueda} autoComplete="off" enterKeyHint="search" onChange={(e) => setBusqueda(e.target.value)} />
            <div role="status" aria-live="polite" className="empty:sr-only">
              {buscando && coinciden.length === 0 && <p className="cuerpo-s text-texto">{T.asignar.sinResultados}</p>}
            </div>
            <div role="group" aria-labelledby={`${id}-de-este`} className="space-y-2">
              <h3 id={`${id}-de-este`} className="cuerpo-s font-semibold text-texto">
                {T.asignar.deEste}
              </h3>
              {deEste.length > 0 ? (
                <ul role="list" className="space-y-2">{deEste.map(filaDePrograma)}</ul>
              ) : (
                !buscando && <p className="nota text-texto-suave">{T.asignar.sinDeEste}</p>
              )}
            </div>
            <div role="group" aria-labelledby={`${id}-para-sumar`} className="space-y-2">
              <h3 id={`${id}-para-sumar`} className="cuerpo-s font-semibold text-texto">
                {T.asignar.paraSumar}
              </h3>
              {libres.length > 0 && <ul role="list" className="space-y-2">{libres.map(filaDePrograma)}</ul>}
              {!buscando && libres.length === 0 && deOtros.length === 0 && <p className="nota text-texto-suave">{T.asignar.sinParaSumar}</p>}
              {deOtros.length > 0 && (
                // Mientras se busca se abre solo, para que lo que coincide no quede escondido.
                <details open={buscando || otrosAbiertos} onToggle={(e) => { if (!buscando) setOtrosAbiertos(e.currentTarget.open) }}>
                  <summary className="cuerpo-s min-h-11 cursor-pointer py-3 font-semibold text-accion">{T.asignar.enOtros(deOtros.length)}</summary>
                  <ul role="list" className="space-y-2">{deOtros.map(filaDePrograma)}</ul>
                </details>
              )}
              {archivados.length > 0 && (
                <details open={buscando || undefined}>
                  <summary className="cuerpo-s min-h-11 cursor-pointer py-3 font-semibold text-accion">{T.asignar.archivados(archivados.length)}</summary>
                  <ul role="list" className="space-y-2">
                    {archivados.map((p) => (
                      <li key={p.id} className="rounded-md border border-borde p-3">
                        <span className="cuerpo-s block text-texto">{p.nombre}</span>
                        <span className="nota block text-texto-suave">{[p.carrera || PROGRAMAS_ADMIN.lista.sinCarrera, p.anio ? T.asignar.anio(p.anio) : T.asignar.sinAnio, p.nivel].join(' · ')}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </div>
        )}
        <Boton id={`${id}-boton-programas`} disabled={ocupado} onClick={() => (quitados > 0 || movidos > 0 ? setConfirmando('programas') : guardarProgramas())}>
          {ocupado ? T.asignar.guardando : T.asignar.guardar}
        </Boton>
        <Avisos seccion="programas" aviso={aviso} error={errorGeneral} />
      </section>

      <ConfirmarAccion
        abierto={confirmando === 'apagar'}
        titulo={T.confirmar.apagarTitulo(institucion.nombre)}
        detalle={T.confirmar.apagarDetalle}
        textoConfirmar={T.confirmar.apagarBoton}
        textoCancelar={T.confirmar.cancelar}
        textoOcupado={T.confirmar.apagando}
        ocupado={ocupado}
        alConfirmar={() => cambiarLlave(false)}
        alCancelar={() => setConfirmando(null)}
        alCerrarFoco={devolverElFoco(`${id}-boton-llave`)}
      />
      <ConfirmarAccion
        abierto={confirmando === 'programas'}
        titulo={T.confirmar.programasTitulo(institucion.nombre)}
        detalle={[quitados > 0 ? T.confirmar.quitados(quitados) : '', movidos > 0 ? T.confirmar.movidos(movidos) : '', avisoDeCursos].filter(Boolean).join(' ')}
        textoConfirmar={T.confirmar.guardar}
        textoCancelar={T.confirmar.cancelar}
        textoOcupado={T.asignar.guardando}
        ocupado={ocupado}
        alConfirmar={guardarProgramas}
        alCancelar={() => setConfirmando(null)}
        alCerrarFoco={devolverElFoco(`${id}-boton-programas`)}
      />
      <ConfirmarAccion
        abierto={confirmando === 'link'}
        titulo={T.confirmar.linkTitulo(institucion.nombre)}
        detalle={T.confirmar.linkDetalle}
        textoConfirmar={T.confirmar.linkBoton}
        textoCancelar={T.confirmar.cancelar}
        textoOcupado={T.datos.guardando}
        ocupado={ocupado}
        alConfirmar={() => guardarDatos({ preventDefault() {} } as React.FormEvent)}
        alCancelar={() => setConfirmando(null)}
        alCerrarFoco={devolverElFoco(`${id}-boton-datos`)}
      />
    </div>
  )
}
