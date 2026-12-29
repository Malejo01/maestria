'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Sparkles } from 'lucide-react'
import { NotacionDeLaMateria } from '@/components/notacion-decimal'
import { Boton } from '@/components/sistema/boton'
import { TextoConFormulas } from '@/components/docente/texto-con-formulas'
import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'
import { useBorradorLocal } from '@/hooks/use-borrador-local'
import { AvisoDeBorrador } from '@/components/sistema/aviso-de-borrador'
import { VolverALaFicha } from '@/components/docente/filtro-de-revision'
import { claveDelPendiente, useContarALaVista, useCuentasDeCorrecciones, useInformarPendientes } from '@/components/docente/pendientes-del-alumno'
import { notaEnPantalla } from '@/lib/nota'
import { pedirJson } from '@/lib/pedir-json'
import { avisarQueCambioLoPendiente } from '@/lib/para-corregir'
import { idDelError, propsDeError } from '@/lib/campo-con-error'
import { LARGO_MAXIMO_DEVOLUCION, NIVELES, notaDeLosCriterios, redondearNota, type Correccion, type Nivel } from '@/lib/ensayo'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'
import { CODIGO_SESION_VENCIDA, errorParaMostrar } from '@/lib/sesion-vencida'
import { puntajeDe } from '@/lib/answer-grading'
import { CUENTA_EN_LA_NOTA as CUENTA, ENSAYO, ETIQUETAS_ACCESIBLES, SESION_VENCIDA } from '@/lib/textos'

const T = ENSAYO.correcciones
const CAMPO = 'w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 py-2 cuerpo-s text-texto'

/** El borrador en pantalla: un nivel y una devolución por criterio, la nota y la devolución general. */
interface Borrador {
  niveles: (Nivel | '')[]
  devoluciones: string[]
  nota: string
  /** C381 · La escribió el docente: los criterios ya no la recalculan. */
  notaAMano: boolean
  devolucion: string
}

function borradorDe(ensayo: EnsayoParaCorregir, s: Correccion | null): Borrador {
  return {
    niveles: ensayo.rubrica.map((_, i) => s?.criterios[i]?.nivel ?? ''),
    devoluciones: ensayo.rubrica.map((_, i) => s?.criterios[i]?.devolucion ?? ''),
    nota: s ? String(s.nota) : '',
    notaAMano: false,
    devolucion: s?.devolucion ?? '',
  }
}

/** EQB7.5 · Un borrador guardado con otra forma (viejo o roto) no se recupera. */
function esBorradorDeCorreccion(v: unknown): boolean {
  const b = v as Partial<Borrador> | null
  return (
    !!b &&
    typeof b === 'object' &&
    Array.isArray(b.niveles) &&
    b.niveles.every((n) => typeof n === 'string') &&
    Array.isArray(b.devoluciones) &&
    b.devoluciones.every((d) => typeof d === 'string') &&
    typeof b.nota === 'string' &&
    typeof b.devolucion === 'string'
  )
}

/** BM2a · Una sugerencia que de verdad trae algo: criterios y nota. Una vacía o incompleta no cuenta como «sugerida». */
function haySugerencia(s: Correccion | null | undefined): s is Correccion {
  return Boolean(s) && Array.isArray(s?.criterios) && (s?.criterios.length ?? 0) > 0 && typeof s?.nota === 'number'
}

/** EQB3.3 · Los ensayos de una misma pregunta (grupo + tarea + consigna) van juntos. */
const claveDeGrupo = (e: EnsayoParaCorregir) => JSON.stringify([e.grupoId, e.tareaId, e.grupo, e.tarea, e.consigna, e.guia, e.rubrica])

function TarjetaDeEnsayo({
  ensayo,
  abierta,
  onAlternar,
  haySiguiente,
  onConfirmada,
  nivelDeConsigna,
}: {
  ensayo: EnsayoParaCorregir
  abierta: boolean
  onAlternar: () => void
  haySiguiente: boolean
  onConfirmada: (nota: number | null) => void
  nivelDeConsigna: NivelDeConsigna
}) {
  const idCuerpo = useId()
  const TituloDeAlumno = `h${nivelDeConsigna + 1}` as 'h3' | 'h4'
  const TituloDeRespuesta = `h${nivelDeConsigna + 2}` as 'h4' | 'h5'
  const [b, setB] = useState<Borrador>(() => borradorDe(ensayo, haySugerencia(ensayo.sugerencia) ? ensayo.sugerencia : null))
  const [sugerida, setSugerida] = useState(haySugerencia(ensayo.sugerencia))
  const [estado, setEstado] = useState<'quieto' | 'sugiriendo' | 'confirmando'>('quieto')
  const [error, setError] = useState<string | null>(null)
  // EQD5.1 · Ya estaba confirmada con otra cosa (otra pestaña, o un primer envío que se perdió y después se cambió).
  const [quedo, setQuedo] = useState<{ correccion: Correccion; nota: number | null } | null>(null)
  const botonSacar = useRef<HTMLButtonElement>(null)
  // «Confirmar» desaparece con el foco adentro: pasa al botón que queda.
  useEffect(() => {
    if (quedo) botonSacar.current?.focus()
  }, [quedo])
  // EQB33.2 · El error de «Sugerir nota» va junto a su botón: el de confirmar queda lejos, fuera de la pantalla.
  const [errorSugerir, setErrorSugerir] = useState<string | null>(null)
  // EQB34.2 · El botón se deshabilita mientras sugiere y el foco del teclado se perdía: se devuelve cuando ya está habilitado.
  const botonSugerir = useRef<HTMLButtonElement>(null)
  const focoTrasSugerir = useRef<'nota' | 'boton' | null>(null)
  // LS446 · Lo que se tocó (o lo que sugirió la IA) y todavía no se confirmó se pierde al irse: se avisa.
  const [inicial] = useState(() => JSON.stringify(b))
  // Sucio hasta que la confirmación salga bien (entonces la corrección se va de la lista): si falla, sigue el aviso.
  useCambiosSinGuardar(JSON.stringify(b) !== inicial)
  // EQB7.5 (LS479) · Lo escrito queda también en el dispositivo, una clave por intento y pregunta (la respuesta del alumno es una sola).
  const borrador = useBorradorLocal<Borrador>(`correccion-${ensayo.respuestaId}`, b, {
    validar: esBorradorDeCorreccion,
    sucio: JSON.stringify(b) !== inicial,
    alRecuperar: (guardado) => {
      // Un borrador de antes no trae la marca: si tiene nota, no se le pisa.
      setB({ ...guardado, notaAMano: guardado.notaAMano ?? guardado.nota !== '' })
      setSugerida(false)
    },
  })

  const nivelCompleto = b.niveles.every((n) => n !== '')
  const notaNumero = Number(b.nota.replace(',', '.'))
  const notaValida = b.nota.trim() !== '' && Number.isFinite(notaNumero) && notaNumero >= 0 && notaNumero <= 10
  // LS434 · La nota tiene su propia validación (0 a 10): vacía todavía no es un error, escrita y fuera de rango sí.
  const idNota = useId()
  // EQC13.1 · Con una nota escrita pero inválida, lo dice su propio error.
  const faltaLaNota = b.nota.trim() === ''
  const motivo = !nivelCompleto ? (faltaLaNota ? T.faltaParaConfirmar.todo : T.faltaParaConfirmar.criterios) : faltaLaNota ? T.faltaParaConfirmar.nota : null
  const errorDeNota = b.nota.trim() !== '' && !notaValida ? T.notaInvalida : null

  // C381 · La nota sigue a los criterios (radios, «Todo logrado» o sobre una sugerencia) mientras no se escriba a mano.
  const cambiarNiveles = (cambiar: (nivel: Nivel | '', i: number) => Nivel | '') =>
    setB((prev) => {
      const niveles = prev.niveles.map(cambiar)
      if (niveles.every((n, i) => n === prev.niveles[i])) return prev
      const calcular = !prev.notaAMano && niveles.every((n) => n !== '')
      return { ...prev, niveles, nota: calcular ? String(notaDeLosCriterios(niveles.map((nivel) => ({ nivel: nivel as Nivel })))) : prev.nota }
    })

  useEffect(() => {
    const destino = focoTrasSugerir.current
    if (estado !== 'quieto' || !destino) return
    focoTrasSugerir.current = null
    const activo = document.activeElement
    // Si mientras tanto se fue a otro control, no se le saca.
    if (activo && activo !== document.body && activo !== botonSugerir.current) return
    if (destino === 'nota') document.getElementById(idNota)?.focus()
    else botonSugerir.current?.focus()
  }, [estado, idNota])

  // C564 · «Confirmar» se deshabilita mientras guarda y el navegador le saca el foco: si falla, vuelve a él.
  const botonConfirmar = useRef<HTMLButtonElement>(null)
  const volverAConfirmar = useRef(false)
  useEffect(() => {
    if (estado !== 'quieto' || !volverAConfirmar.current) return
    volverAConfirmar.current = false
    if (document.activeElement === document.body) botonConfirmar.current?.focus()
  }, [estado])

  async function sugerir(conTeclado: boolean) {
    setEstado('sugiriendo')
    setError(null)
    setErrorSugerir(null)
    const r = await pedirJson<{ sugerencia: Correccion }>(`/api/teacher/correcciones/${ensayo.respuestaId}/sugerir`, { method: 'POST' })
    setEstado('quieto')
    if ('error' in r || !haySugerencia(r.data.sugerencia)) {
      if (conTeclado) focoTrasSugerir.current = 'boton'
      // C567 · Con la sesión vencida ya habla el aviso global.
      return setErrorSugerir('error' in r && errorParaMostrar(r) === null ? null : T.noSePudoSugerir)
    }
    if (conTeclado) focoTrasSugerir.current = 'nota'
    setB(borradorDe(ensayo, r.data.sugerencia))
    setSugerida(true)
  }

  async function confirmar() {
    setEstado('confirmando')
    setError(null)
    setErrorSugerir(null)
    const r = await pedirJson<{ nota?: number | null; yaCorregida?: boolean; correccion?: Correccion }>(`/api/teacher/correcciones/${ensayo.respuestaId}/confirmar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        criterios: b.niveles.map((nivel, i) => ({ nivel, devolucion: b.devoluciones[i] })),
        nota: notaNumero,
        devolucion: b.devolucion,
      }),
    })
    setEstado('quieto')
    // LS479 · Con la sesión vencida la nota y las devoluciones siguen en pantalla (el borrador es estado de esta tarjeta): se dice y no se borra.
    if ('error' in r) {
      volverAConfirmar.current = true
      return setError(r.codigo === CODIGO_SESION_VENCIDA ? SESION_VENCIDA.sinGuardar : T.noSePudoConfirmar)
    }
    const nota = typeof r.data?.nota === 'number' ? r.data.nota : null
    if (r.data?.yaCorregida && r.data.correccion) return setQuedo({ correccion: r.data.correccion, nota })
    terminar(nota)
  }

  function terminar(nota: number | null) {
    borrador.borrar()
    avisarQueCambioLoPendiente()
    onConfirmada(nota)
  }

  return (
    <article className="min-w-0 rounded-lg border border-borde bg-superficie-tarjeta [overflow-wrap:anywhere]" data-ensayo={ensayo.respuestaId}>
      <TituloDeAlumno className="m-0">
        <button
          type="button"
          onClick={onAlternar}
          aria-expanded={abierta}
          aria-controls={idCuerpo}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-4 py-2 text-left"
        >
          <span className="min-w-0 space-y-0.5">
            <span className="cuerpo-l block text-texto [overflow-wrap:anywhere]">{ensayo.alumno}</span>
            {!abierta && <span className="nota line-clamp-1 max-h-[1lh] text-texto-suave [overflow-wrap:anywhere] [&>span]:!inline" title={ensayo.respuesta}><TextoConFormulas texto={ensayo.respuesta} /></span>}
          </span>
          <ChevronDown className={`size-4 shrink-0 ${abierta ? 'rotate-180' : ''}`} aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        </button>
      </TituloDeAlumno>
      {/* Cerrada sigue montada: lo que el docente escribió no se pierde al plegarla. */}
      <div id={idCuerpo} hidden={!abierta} className="space-y-4 px-4 pb-4">
      <AvisoDeBorrador guardadoEl={borrador.borradorEncontrado?.guardadoEl ?? null} onRecuperar={borrador.recuperar} onDescartar={borrador.descartar} />
      <section className="space-y-1">
        <TituloDeRespuesta className="nota font-semibold text-texto">{T.respuesta}</TituloDeRespuesta>
        <p className="cuerpo-s whitespace-pre-line rounded-md border border-borde bg-superficie-suave p-3 text-texto" data-respuesta="">
          <TextoConFormulas texto={ensayo.respuesta} />
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {/* `detail === 0`: el clic vino de Enter o Espacio. */}
        <Boton ref={botonSugerir} variante="secundario" onClick={(e) => sugerir(e.detail === 0)} disabled={estado !== 'quieto'}>
          <Sparkles className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {estado === 'sugiriendo' ? T.sugiriendo : sugerida ? T.sugerirDeNuevo : T.sugerir}
        </Boton>
        {/* BM2a: el aviso sale sólo cuando hay una sugerencia, y no mientras se pide otra. */}
        {sugerida && estado === 'quieto' && <p className="nota text-texto-suave">{T.sugerida}</p>}
        {errorSugerir && (
          <p role="alert" className="nota w-full text-texto">
            {errorSugerir}
          </p>
        )}
      </div>

      {ensayo.rubrica.length > 0 && (
        <Boton
          variante="secundario"
          aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.todoLogrado, ensayo.alumno)}
          onClick={() => cambiarNiveles(() => NIVELES[0])}
        >
          {T.todoLogrado}
        </Boton>
      )}

      <ol role="list" className="space-y-3">
        {ensayo.rubrica.map((c, i) => (
          <li key={i} className="space-y-2 rounded-md border border-borde p-3">
            <fieldset className="min-w-0 space-y-2">
              <legend className="cuerpo-s font-semibold text-texto">{c.criterio}</legend>
              <div className="flex flex-wrap gap-2">
                {NIVELES.map((n) => (
                  <label key={n} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-borde-control px-3 cuerpo-s text-texto has-[:checked]:border-accion has-[:checked]:bg-superficie-suave">
                    <input type="radio" name={`nivel-${ensayo.respuestaId}-${i}`} value={n} checked={b.niveles[i] === n} onChange={() => cambiarNiveles((actual, j) => (j === i ? n : actual))} />
                    {T.niveles[n]}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block space-y-1">
              <span className="nota text-texto-suave">{T.devolucionDelCriterio}</span>
              <textarea autoComplete="off"
                className={CAMPO}
                rows={2}
                maxLength={LARGO_MAXIMO_DEVOLUCION}
                value={b.devoluciones[i]}
                onChange={(e) => setB((prev) => ({ ...prev, devoluciones: prev.devoluciones.map((x, j) => (j === i ? e.target.value : x)) }))}
              />
              <ContadorDeCaracteres largo={b.devoluciones[i].length} max={LARGO_MAXIMO_DEVOLUCION} />
            </label>
          </li>
        ))}
      </ol>

      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className="block space-y-1">
          <span className="nota font-semibold text-texto">{T.nota}</span>
          <input autoComplete="off"
            className={`${CAMPO} h-11`}
            inputMode="decimal"
            id={idNota}
            {...propsDeError(idNota, errorDeNota)}
            value={b.nota}
            onChange={(e) => {
              setSugerida(false)
              setB((prev) => ({ ...prev, nota: e.target.value, notaAMano: e.target.value.trim() !== '' }))
            }}
          />
          {errorDeNota && (
            <span id={idDelError(idNota)} className="nota block text-flojo">
              {errorDeNota}
            </span>
          )}
        </label>
        <label className="block space-y-1">
          <span className="nota font-semibold text-texto">{T.devolucionGeneral}</span>
          <textarea autoComplete="off" className={CAMPO} rows={3} maxLength={LARGO_MAXIMO_DEVOLUCION} value={b.devolucion} onChange={(e) => setB((prev) => ({ ...prev, devolucion: e.target.value }))} />
          <ContadorDeCaracteres largo={b.devolucion.length} max={LARGO_MAXIMO_DEVOLUCION} />
        </label>
      </div>

      {error && (
        <p role="alert" className="nota text-texto">
          {error}
        </p>
      )}
      {/* EQD7.2 · Antes de confirmar: cuánto suma esta respuesta en la nota (su nota sobre 10, como al guardar). */}
      {!quedo && (
        <p role="status" className="cuerpo-s text-texto empty:sr-only" data-cuenta-como>
          {notaValida ? CUENTA.suma(puntajeDe({ puntaje: redondearNota(notaNumero) / 10 })) : null}
        </p>
      )}
      {quedo ? (
        <div className="space-y-3">
          <div role="alert" className="space-y-2 rounded-md border border-borde bg-superficie-suave p-3 cuerpo-s text-texto">
            <p className="font-semibold">{T.yaEstabaCorregida}</p>
            <p>
              {T.nota}: {notaEnPantalla(quedo.correccion.nota)}
            </p>
            <ul role="list" className="space-y-1">
              {quedo.correccion.criterios.map((c, i) => (
                <li key={i} className="break-words">
                  {c.criterio}: {T.niveles[c.nivel]}
                  {c.devolucion && <span className="block whitespace-pre-line">{c.devolucion}</span>}
                </li>
              ))}
            </ul>
            {quedo.correccion.devolucion && <p className="whitespace-pre-line break-words">{quedo.correccion.devolucion}</p>}
          </div>
          <Boton ref={botonSacar} variante="secundario" onClick={() => terminar(quedo.nota)}>
            {T.sacarDeLaLista}
          </Boton>
        </div>
      ) : (
      <Boton ref={botonConfirmar} className="h-auto max-w-full shrink whitespace-normal text-center" onClick={confirmar} disabled={estado !== 'quieto' || !nivelCompleto || !notaValida} aria-describedby={[motivo && `${idNota}-falta`, errorDeNota && idDelError(idNota)].filter(Boolean).join(' ') || undefined}>
        {estado === 'confirmando' ? T.confirmando : haySiguiente ? T.confirmarYSeguir : T.confirmar}
      </Boton>
      )}
      {!quedo && motivo && (
        <p id={`${idNota}-falta`} className="nota text-texto-suave">
          {motivo}
        </p>
      )}
      </div>
    </article>
  )
}

/** EQD5.2 · Pasado este largo, la consigna viene plegada. */
const CONSIGNA_LARGA = 280

function Consigna({ texto, id, nivel = 2 }: { texto: string; id: number; nivel?: NivelDeConsigna }) {
  const larga = texto.length > CONSIGNA_LARGA || texto.split('\n').length > 5
  // L-a11y (A) · El nivel del título lo da quien la muestra.
  const Titulo = `h${nivel}` as 'h2' | 'h3'
  return (
    <>
      <Titulo tabIndex={-1} data-titulo-de-pregunta={id} className="cuerpo-l whitespace-pre-line text-texto outline-none">
        <span className="nota block font-semibold text-texto">{T.consigna}</span>
        {!larga && <TextoConFormulas texto={texto} />}
      </Titulo>
      {larga && (
        <details className="group">
          <summary className="min-h-11 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            {/* El recorte es para mirar: el lector oye el nombre corto y, al abrir, la consigna de abajo. `!inline`: sin eso,
                cada fórmula cuenta como un renglón y no se recorta. */}
            <span aria-hidden="true" className="cuerpo-l line-clamp-3 whitespace-pre-line text-texto group-open:hidden [&>span]:!inline">
              <TextoConFormulas texto={texto} />
            </span>
            <span className="nota block py-2 font-semibold text-accion underline underline-offset-2 group-open:hidden">{T.verConsigna}</span>
            <span className="nota hidden py-2 font-semibold text-accion underline underline-offset-2 group-open:block">{T.plegarConsigna}</span>
          </summary>
          <div className="cuerpo-l whitespace-pre-line text-texto">
            <TextoConFormulas texto={texto} />
          </div>
          {/* EQE3 · Quien la leyó entera la pliega desde acá. El foco vuelve al resumen, que es lo que queda. */}
          <button
            type="button"
            className="nota min-h-11 font-semibold text-accion underline underline-offset-2"
            onClick={(e) => {
              const detalle = e.currentTarget.closest('details')
              if (!detalle) return
              detalle.open = false
              detalle.querySelector('summary')?.focus()
            }}
          >
            {T.plegarConsigna}
          </button>
        </details>
      )}
    </>
  )
}

/** EQD5.2 · Las opciones de un selector, sin repetir y en el orden en que aparecen. */
const opcionesDe = (ensayos: readonly EnsayoParaCorregir[], par: (e: EnsayoParaCorregir) => [string, string]) => [...new Map(ensayos.map(par)).entries()]

function Selector({ rotulo, todos, valor, opciones, alElegir }: { rotulo: string; todos: string; valor: string; opciones: [string, string][]; alElegir: (v: string) => void }) {
  return (
    <label className="block min-w-0 flex-1 space-y-1">
      <span className="nota block font-semibold text-texto">{rotulo}</span>
      <select className={`${CAMPO} h-11`} value={valor} onChange={(e) => alElegir(e.target.value)}>
        <option value="">{todos}</option>
        {opciones.map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
    </label>
  )
}

interface Grupo {
  clave: string
  ensayos: EnsayoParaCorregir[]
  total: number
}

/** L15-c · 3 cuando la página ya pone el h2 «Respuestas largas» (con anclas); los encabezados de adentro bajan con él. */
type NivelDeConsigna = 2 | 3

/** Ronda W · W5 — La cola de ensayos para corregir; EQB3.3 la junta por consigna. */
export function Correcciones({
  inicial,
  nivelDeConsigna = 2,
  ficha,
  tareaInicial = '',
}: {
  inicial: EnsayoParaCorregir[]
  nivelDeConsigna?: NivelDeConsigna
  /** L17-a · Con el filtro por alumno: a dónde volver cuando no queda nada. */
  ficha?: { href: string; nombre: string }
  /** EQD6.1 · La tarea con la que arranca el filtro; si no está en la lista, «Todas». */
  tareaInicial?: string
}) {
  const TituloDeApartado = `h${nivelDeConsigna + 1}` as 'h3' | 'h4'
  const [ensayos, setEnsayos] = useState(inicial)
  const [aviso, setAviso] = useState<string | null>(null)
  // Cuántos había de cada pregunta al abrir la pantalla: «Faltan 3 de 4».
  const [totales] = useState(() => {
    const m = new Map<string, number>()
    for (const e of inicial) m.set(claveDeGrupo(e), (m.get(claveDeGrupo(e)) ?? 0) + 1)
    return m
  })
  // Abierta, la primera sin corregir de cada pregunta.
  const [abiertas, setAbiertas] = useState<Set<number>>(() => {
    const vistas = new Set<string>()
    const a = new Set<number>()
    for (const e of inicial) {
      const c = claveDeGrupo(e)
      if (!vistas.has(c)) {
        vistas.add(c)
        a.add(e.respuestaId)
      }
    }
    return a
  })
  // A dónde va el foco tras confirmar: el primer control de la próxima, el encabezado del grupo siguiente o la región del aviso.
  const aEnfocar = useRef<{ ensayo: number } | { grupo: number } | 'aviso' | null>(null)
  const regionDelAviso = useRef<HTMLDivElement>(null)
  // L17-a · Las ya confirmadas: con dos confirmaciones en vuelo, la lista que ve la segunda todavía trae la primera.
  const confirmadas = useRef(new Set<number>())
  const cuentas = useCuentasDeCorrecciones()
  useInformarPendientes('largas', ensayos.length)
  // BM2a · Al confirmar, la tarjeta desaparece: la confirmación (región siempre montada, así se anuncia) se lleva a la vista.
  useEffect(() => {
    if (aviso) regionDelAviso.current?.scrollIntoView?.({ block: 'nearest' })
  }, [aviso])
  // «Pasar al siguiente»: el foco va al primer control de la que se abrió.
  useEffect(() => {
    const destino = aEnfocar.current
    if (destino === null) return
    aEnfocar.current = null
    if (destino === 'aviso') regionDelAviso.current?.focus()
    else if ('ensayo' in destino) document.querySelector<HTMLElement>(`[data-ensayo="${destino.ensayo}"] input, [data-ensayo="${destino.ensayo}"] textarea`)?.focus()
    else document.querySelector<HTMLElement>(`[data-titulo-de-pregunta="${destino.grupo}"]`)?.focus()
  }, [ensayos])

  // EQD5.2 · Qué se está corrigiendo. Si de lo elegido no queda nada, vuelve a «todos».
  const [elegidoGrupo, setElegidoGrupo] = useState('')
  const [elegidaTarea, setElegidaTarea] = useState(tareaInicial)
  const losGrupos = opcionesDe(ensayos, (e) => [String(e.grupoId), e.grupo])
  const grupoElegido = losGrupos.some(([v]) => v === elegidoGrupo) ? elegidoGrupo : ''
  const delGrupoElegido = ensayos.filter((e) => !grupoElegido || String(e.grupoId) === grupoElegido)
  // La misma tarea en dos grupos: con el grupo al lado, para distinguirlas.
  const porNombre = opcionesDe(delGrupoElegido, (e) => [String(e.tareaId), e.tarea]).map(([, nombre]) => nombre)
  const lasTareas = opcionesDe(delGrupoElegido, (e) => [String(e.tareaId), porNombre.filter((n) => n === e.tarea).length > 1 ? `${e.tarea} · ${e.grupo}` : e.tarea])
  const tareaElegida = lasTareas.some(([v]) => v === elegidaTarea) ? elegidaTarea : ''
  const seVe = (e: EnsayoParaCorregir) => (!grupoElegido || String(e.grupoId) === grupoElegido) && (!tareaElegida || String(e.tareaId) === tareaElegida)
  const afuera = ensayos.filter((e) => !seVe(e)).length
  useContarALaVista('largas', ensayos.length - afuera)
  const anotarLargas = cuentas?.anotarLargas
  useEffect(() => {
    if (!anotarLargas) return
    const porAlumno = new Map<string, number>()
    for (const e of ensayos) porAlumno.set(claveDelPendiente(e.alumnoId, e.tareaId), (porAlumno.get(claveDelPendiente(e.alumnoId, e.tareaId)) ?? 0) + 1)
    anotarLargas(porAlumno)
  }, [anotarLargas, ensayos])
  const hayParaElegirTarea = opcionesDe(ensayos, (e) => [String(e.tareaId), e.tarea]).length > 1

  const grupos: Grupo[] = []
  for (const e of ensayos) {
    const clave = claveDeGrupo(e)
    const g = grupos.find((x) => x.clave === clave)
    if (g) g.ensayos.push(e)
    else grupos.push({ clave, ensayos: [e], total: totales.get(clave) ?? 1 })
  }

  const estadoDelAviso = (
    <div ref={regionDelAviso} role="status" tabIndex={-1} className="outline-none" data-aviso-de-correccion="">
      {aviso && <p className="cuerpo-s text-texto">{aviso}</p>}
    </div>
  )
  if (ensayos.length === 0) {
    return (
      <div className="space-y-2">
        {estadoDelAviso}
        {aviso && ficha && <VolverALaFicha href={ficha.href} alumno={ficha.nombre} />}
        <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
      </div>
    )
  }

  function confirmada(e: EnsayoParaCorregir, nota: number | null) {
    const delGrupo = ensayos.filter((x) => claveDeGrupo(x) === claveDeGrupo(e))
    const pos = delGrupo.findIndex((x) => x.respuestaId === e.respuestaId)
    const siguiente = delGrupo[pos + 1] ?? delGrupo[0]
    const hay = siguiente && siguiente.respuestaId !== e.respuestaId
    setEnsayos((prev) => prev.filter((x) => x.respuestaId !== e.respuestaId))
    setAbiertas((prev) => {
      const n = new Set(prev)
      n.delete(e.respuestaId)
      if (hay) n.add(siguiente.respuestaId)
      return n
    })
    if (hay) aEnfocar.current = { ensayo: siguiente.respuestaId }
    else {
      // Era la última de su pregunta: el foco va al encabezado de la pregunta que sigue, o al aviso si no hay más.
      const claves = [...new Set(ensayos.filter(seVe).map(claveDeGrupo))]
      const proxima = claves[claves.indexOf(claveDeGrupo(e)) + 1]
      const primeroDeLaProxima = proxima === undefined ? undefined : ensayos.find((x) => claveDeGrupo(x) === proxima)
      aEnfocar.current = primeroDeLaProxima ? { grupo: primeroDeLaProxima.respuestaId } : 'aviso'
    }
    // L17-a · Del mismo alumno en la misma tarea quedan más: la nota todavía no es la final.
    confirmadas.current.add(e.respuestaId)
    const largas = ensayos.filter((x) => !confirmadas.current.has(x.respuestaId) && x.tareaId === e.tareaId && x.alumnoId === e.alumnoId).length
    // EQE3 · Las cortas de esta tarea se cuentan al cargar, y se descuentan las que se resolvieron en esta misma pantalla.
    const resueltas = cuentas?.resueltas.current.get(claveDelPendiente(e.alumnoId, e.tareaId)) ?? 0
    const faltan = largas + Math.max(0, e.cortasEnEspera - resueltas)
    if (faltan > 0) return setAviso(T.faltanDelAlumno(faltan, e.alumno))
    // La nota que quedó en el intento, con el mismo formato que las cortas («8,6 sobre 10»); sin ella (respuesta vieja), el aviso de siempre.
    setAviso(nota === null ? T.confirmada : T.confirmadaConNota(e.alumno, notaEnPantalla(nota)))
  }

  return (
    <div className="space-y-6">
      {estadoDelAviso}
      {(losGrupos.length > 1 || hayParaElegirTarea) && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-3 sm:flex-row">
            {losGrupos.length > 1 && <Selector rotulo={T.filtro.grupo} todos={T.filtro.todos} valor={grupoElegido} opciones={losGrupos} alElegir={setElegidoGrupo} />}
            {hayParaElegirTarea && <Selector rotulo={T.filtro.tarea} todos={T.filtro.todas} valor={tareaElegida} opciones={lasTareas} alElegir={setElegidaTarea} />}
          </div>
          <p role="status" className="nota text-texto-suave empty:sr-only">
            {afuera > 0 ? T.filtro.afuera(afuera) : null}
          </p>
        </div>
      )}
      {grupos.map((g) => {
        const primero = g.ensayos[0]
        return (
          // Fuera de lo elegido sigue montada: lo escrito en sus tarjetas no se pierde.
          <NotacionDeLaMateria key={g.clave} materia={primero.materia}>
            <section hidden={!seVe(primero)} className="space-y-3" data-pregunta="">
              <header className="space-y-2 rounded-lg border border-borde bg-superficie-suave p-4 [overflow-wrap:anywhere]">
                <p className="nota text-texto">
                  {primero.grupo} · {T.tarea(primero.tarea)}
                </p>
                <Consigna texto={primero.consigna} id={primero.respuestaId} nivel={nivelDeConsigna} />
                {primero.guia && (
                  <div className="space-y-1">
                    <TituloDeApartado className="nota font-semibold text-texto">{T.guia}</TituloDeApartado>
                    <p className="cuerpo-s whitespace-pre-line text-texto">
                      <TextoConFormulas texto={primero.guia} />
                    </p>
                  </div>
                )}
                {primero.rubrica.length > 0 && (
                  <div className="space-y-1">
                    <TituloDeApartado className="nota font-semibold text-texto">{T.criterios}</TituloDeApartado>
                    <ul className="list-disc space-y-0.5 pl-5 cuerpo-s text-texto">
                      {primero.rubrica.map((c, i) => (
                        <li key={i}>{c.criterio}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="nota font-semibold text-texto" data-faltan="">
                  {T.faltan(g.ensayos.length, g.total)}
                </p>
              </header>
              <div className="space-y-3">
                {g.ensayos.map((e) => (
                  <TarjetaDeEnsayo
                    key={e.respuestaId}
                    ensayo={e}
                    abierta={abiertas.has(e.respuestaId)}
                    onAlternar={() =>
                      setAbiertas((prev) => {
                        const n = new Set(prev)
                        if (n.has(e.respuestaId)) n.delete(e.respuestaId)
                        else n.add(e.respuestaId)
                        return n
                      })
                    }
                    haySiguiente={g.ensayos.length > 1}
                    onConfirmada={(nota) => confirmada(e, nota)}
                    nivelDeConsigna={nivelDeConsigna}
                  />
                ))}
              </div>
            </section>
          </NotacionDeLaMateria>
        )
      })}
    </div>
  )
}
