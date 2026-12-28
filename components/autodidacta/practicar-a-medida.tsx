'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Opcion } from '@/components/sistema/opcion'
import { QuestionTypeSelector } from '@/components/question-type-selector'
import { EsperaDePreguntas } from '@/components/autodidacta/espera-de-preguntas'
import { ErrorDeGeneracion } from '@/components/autodidacta/error-de-generacion'
import { CANTIDADES_DE_PRACTICA, cantidadEscrita, rotuloDeUnidad, temasParaPracticar, tiposPorDefectoDeLaMateria, numericaDisponible, type EstadoDelTema } from '@/lib/autodidacta'
import { AUTODIDACTA, TRABAJO_PRACTICO } from '@/lib/textos'
import type { QuestionType } from '@/lib/types'
import { TIPOS_DE_TRABAJO, TIPO_DE_TRABAJO_POR_DEFECTO, type TipoDeTrabajo } from '@/lib/trabajo-practico'
import { cn } from '@/lib/utils'
import { MARGEN_LATERAL_EN_CELULAR } from '@/lib/reserva-del-reporte'

const T = AUTODIDACTA.practicar

/** Casilla de 20 px con el estado intermedio (algunos temas de la unidad). */
function Casilla({ checked, indeterminate = false, onChange, children }: { checked: boolean; indeterminate?: boolean; onChange: () => void; children: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  return (
    <label className="cuerpo-s flex min-h-11 items-center gap-3 text-texto">
      <input ref={ref} type="checkbox" className="size-5 shrink-0 accent-[var(--accion)]" checked={checked} onChange={onChange} />
      {children}
    </label>
  )
}

/**
 * COM9c · Para revisar con Mauro: en el portal (piloto gratis) la respuesta corta, que corrige la IA, arranca destildada.
 * Fuera del portal no cambia nada. Si fuera lo único que había, se deja.
 */
function tiposPorDefectoEnElPortal(tipos: QuestionType[], portal: boolean): QuestionType[] {
  if (!portal) return tipos
  const sinCorta = tipos.filter((t) => t !== 'short_answer')
  return sinCorta.length > 0 ? sinCorta : tipos
}

type Tema = { id: string; name: string }
type Tipo = 'cuestionario' | 'trabajo_practico'

/**
 * BW2: las unidades con sus temas tildables, la cantidad (atajos o escrita, de 1 a 30) y los tipos de
 * pregunta (el `QuestionTypeSelector` de Practicar). `conTema` solo cambia la cantidad inicial y
 * que arranque todo tildado.
 *
 * Ronda BI · BI1 — El bloque «Practicar»: una unidad, varias o todo el programa;
 * 5, 10 o 20 preguntas; cuestionario o (si la pantalla lo ofrece) trabajo
 * práctico. Los temas salen de `temasParaPracticar`, con los flojos primero.
 */
export function PracticarAMedida({
  unidades,
  estados,
  onEmpezar,
  alTrabajoPractico,
  tipoSugerido = TIPO_DE_TRABAJO_POR_DEFECTO,
  deshabilitado = false,
  aviso,
  idDelMotivo,
  idEstado,
  esperando = false,
  error = null,
  conTema = false,
  todoTildado = false,
  secundario = false,
  area = null,
  conDatos = true,
  tituloOculto = false,
  enPlegado = false,
}: {
  unidades: readonly { id: string; name: string; topics: readonly Tema[]; caracter?: unknown; caracterManual?: unknown }[]
  estados: readonly { tema: string; estado: EstadoDelTema }[]
  /** Pide un cuestionario de práctica. */
  onEmpezar: (temas: Tema[], cantidad: number, tipos: QuestionType[]) => void
  /** BI3: si no viene, la opción «Trabajo práctico» no se muestra. */
  alTrabajoPractico?: (temas: Tema[], tipoDeTrabajo: TipoDeTrabajo) => void
  /** BK2: el tipo de trabajo que se sugiere según el área de la materia (por defecto, variado). */
  tipoSugerido?: TipoDeTrabajo
  /** Sin práctica gratis o generando. */
  deshabilitado?: boolean
  /** Id del texto con `role="status"` de la página mientras genera (el botón lo referencia). */
  idEstado?: string
  /** BI7d: este bloque pidió las preguntas; la espera sale debajo del botón. */
  esperando?: boolean
  /** LS22: la generación que pidió este bloque falló; el aviso sale debajo del botón. */
  error?: string | null
  /** Lo que se dice cuando está deshabilitado (el mismo texto del pase). */
  aviso?: ReactNode
  /** L23-b (C428): deshabilitado y el motivo ya está a la vista en la página: su id, para referenciarlo sin repetirlo. */
  idDelMotivo?: string
  /** BV5b: el alcance a la vista «Todo el programa» · «Una unidad» · «Un tema» (el modo portal); sin esto, las casillas de siempre. */
  conTema?: boolean
  /** L20-a (C408) · «Todo el programa» viene elegido, sin cambiar la cantidad ni los tipos de `conTema`. */
  todoTildado?: boolean
  /** L21-a (C413) · La pantalla ya tiene el primario de la acción del día: «Generar» va secundario. */
  secundario?: boolean
  /** BW2: el área de la materia (`lib/areas.ts`): su mezcla decide los tipos que vienen tildados. */
  area?: string | null
  /** P3-16 · Hay resultados: el texto de ayuda puede decir «empezamos por lo que más te cuesta». Sin resultados no lo promete. */
  conDatos?: boolean
  /** C460 · El plegado que lo contiene ya dice el título en su h2: acá no se repite (el formulario queda nombrado con `aria-label`). */
  tituloOculto?: boolean
  /** C476 · Dentro de un plegado, que ya es la caja: el formulario va sin borde ni relleno propios. */
  enPlegado?: boolean
}) {
  const base = useId()
  const todosLosIds = useMemo(() => unidades.flatMap((u) => u.topics.map((t) => t.id)), [unidades])
  // P3-16 (C298) · «Todo el programa» es un estado propio: en el portal arranca tildado y, mientras lo está, las unidades y los
  // temas se ven destildados (los cubre «Todo»). Tocar una unidad o un tema lo destilda y deja solo eso; en la cuenta también arranca tildado (L20-a, C408).
  const [todo, setTodo] = useState<boolean>(conTema || todoTildado)
  // Los temas tildados a mano (vacío mientras «Todo» está tildado).
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(() => new Set())
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set())
  const [cantidadTexto, setCantidadTexto] = useState<string>(String(conTema ? 5 : 10))
  const [tipos, setTipos] = useState<QuestionType[]>(() => tiposPorDefectoEnElPortal(tiposPorDefectoDeLaMateria(area), conTema))
  const [tipo, setTipo] = useState<Tipo>('cuestionario')
  const [tipoDeTrabajo, setTipoDeTrabajo] = useState<TipoDeTrabajo>(tipoSugerido)
  // C484 · El pedido salió del botón de arriba: la espera, el error y el aviso van junto a él.
  const [desdeArriba, setDesdeArriba] = useState(false)

  const cantidad = cantidadEscrita(cantidadTexto)
  // Lo que se pide: con «Todo» tildado, todos los temas (igual que antes del cambio); si no, lo tildado a mano.
  const aElegir = useMemo(
    () => unidades.map((u) => ({ ...u, topics: u.topics.filter((t) => todo || elegidos.has(t.id)) })).filter((u) => u.topics.length > 0),
    [unidades, elegidos, todo],
  )
  const idAviso = `${base}-aviso`
  const esTP = tipo === 'trabajo_practico' && Boolean(alTrabajoPractico)
  const hayAlgo = aElegir.length > 0
  const cantidadMala = !esTP && cantidad === null
  // BW2: la numérica solo si alguna unidad con temas elegidos es cuantitativa (el criterio del servidor).
  const conNumerica = numericaDisponible(area, aElegir)
  const tiposAlPedir = useMemo(() => tipos.filter((t) => conNumerica || t !== 'numeric'), [tipos, conNumerica])
  const sinTipos = !esTP && tiposAlPedir.length === 0
  const cuantosTemas = aElegir.reduce((n, u) => n + u.topics.length, 0)

  function alternarTodo() {
    setTodo(!todo)
    setElegidos(new Set())
  }
  function poner(ids: readonly string[], tildar: boolean) {
    // Con «Todo» tildado, lo que se toca es lo único que queda elegido.
    const nuevo = new Set(todo ? [] : elegidos)
    for (const id of ids) {
      if (tildar) nuevo.add(id)
      else nuevo.delete(id)
    }
    setTodo(false)
    setElegidos(nuevo)
  }
  function alternarAbierta(id: string) {
    const nuevo = new Set(abiertas)
    if (nuevo.has(id)) nuevo.delete(id)
    else nuevo.add(id)
    setAbiertas(nuevo)
  }

  // C484 · El primer día en el portal, empezar está a un toque: el principal sube y «Generar» le deja el lugar.
  // C490 · También con «Trabajo práctico»: si se fuera al cambiar de tipo, el formulario saltaría.
  const hayBotonArriba = conTema && !conDatos && !secundario
  const salioDeArriba = hayBotonArriba && desdeArriba
  const noSePuede = deshabilitado || !hayAlgo || sinTipos || cantidadMala
  const descritoPor = (conEspera: boolean) =>
    [deshabilitado && aviso ? idAviso : null, deshabilitado && !aviso ? idDelMotivo : null, conEspera && esperando && !aviso ? idEstado : null, !hayAlgo ? `${base}-pista` : null, sinTipos ? `${base}-pista-tipos` : null, cantidadMala ? `${base}-pista-cantidad` : null].filter(Boolean).join(' ') || undefined
  const elAviso = deshabilitado && aviso && (
    <div id={idAviso} className="cuerpo-s text-texto">
      {aviso}
    </div>
  )
  const loQuePaso = (
    <>
      {esperando && <EsperaDePreguntas id={idEstado} />}
      {error && !esperando && <ErrorDeGeneracion texto={error} />}
    </>
  )

  function elegirTipo(nuevo: Tipo) {
    // C490 · Con otro tipo, lo que se pidió antes desde arriba ya no le corresponde a ese botón.
    if (nuevo !== tipo) setDesdeArriba(false)
    setTipo(nuevo)
  }

  function empezar() {
    if (!hayAlgo) return
    if (esTP) {
      // Un trabajo práctico toma todos los temas de lo elegido, con los flojos primero.
      const todosLosTemas = aElegir.reduce((n, u) => n + u.topics.length, 0)
      const unicos = temasParaPracticar({ unidades: aElegir, estados, cantidad: todosLosTemas })
      alTrabajoPractico?.(unicos.filter((t, i) => unicos.findIndex((x) => x.id === t.id) === i), tipoDeTrabajo)
      return
    }
    if (cantidad === null || tiposAlPedir.length === 0) return
    onEmpezar(temasParaPracticar({ unidades: aElegir, estados, cantidad }), cantidad, tiposAlPedir)
  }

  return (
    <form
      className={cn('scroll-mt-24 space-y-4', !enPlegado && 'rounded-lg border border-borde bg-superficie-tarjeta p-4')}
      aria-labelledby={tituloOculto ? undefined : `${base}-t`}
      aria-label={tituloOculto ? T.titulo : undefined}
      data-practicar-a-medida
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setDesdeArriba(false)
        if (!deshabilitado) empezar()
      }}
    >
      <div className="space-y-1">
        {!tituloOculto && (
          <h2 id={`${base}-t`} className="titulo-m text-texto">
            {T.titulo}
          </h2>
        )}
        <p className="cuerpo-s text-texto-suave">{conDatos ? (todo ? T.detallePortal : T.detalle) : todo ? T.detalleSinDatosPortal : T.detalleSinDatos}</p>
      </div>

      {hayBotonArriba && (
        <div className="space-y-2" data-empezar-ya="">
          <Boton
            disabled={noSePuede}
            aria-describedby={descritoPor(salioDeArriba)}
            onClick={() => {
              setDesdeArriba(true)
              empezar()
            }}
          >
            {esTP ? T.empezarTP : T.empezarYa(cantidad ?? 5)}
          </Boton>
          {salioDeArriba && elAviso}
          {salioDeArriba && loQuePaso}
        </div>
      )}

      <fieldset className="space-y-1">
        <legend className="etiqueta mb-1 text-texto-suave">{T.queLegend}</legend>
        <Casilla checked={todo} indeterminate={!todo && elegidos.size > 0 && elegidos.size < todosLosIds.length} onChange={alternarTodo}>
          <span className="font-semibold">{T.todoElPrograma}</span>
        </Casilla>
        {unidades.map((u, i) => {
          const ids = u.topics.map((t) => t.id)
          const cuantos = ids.filter((id) => elegidos.has(id)).length
          const completa = ids.length > 0 && cuantos === ids.length
          const abierta = abiertas.has(u.id)
          return (
            <div key={u.id} className="space-y-1" data-unidad={u.id}>
              <Casilla checked={completa} indeterminate={cuantos > 0 && !completa} onChange={() => poner(ids, !completa)}>
                <span id={`${base}-u-${u.id}`} className="min-w-0">
                  {rotuloDeUnidad(i + 1, u.name)} <span className="nota text-texto-suave">({T.temasDeLaUnidad(u.topics.length)})</span>
                </span>
              </Casilla>
              {u.topics.length > 0 && (
                <div className="pl-8">
                  <button
                    type="button"
                    className="nota inline-flex min-h-11 items-center gap-1 text-texto-suave underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
                    aria-expanded={abierta}
                    aria-controls={`${base}-temas-${u.id}`}
                    aria-describedby={`${base}-u-${u.id}`}
                    onClick={() => alternarAbierta(u.id)}
                  >
                    {abierta ? T.ocultarLosTemas : T.verLosTemas(u.topics.length)}
                  </button>
                  {abierta && (
                    <div id={`${base}-temas-${u.id}`} className="space-y-0.5">
                      {u.topics.map((t) => (
                        <Casilla key={t.id} checked={elegidos.has(t.id)} onChange={() => poner([t.id], !elegidos.has(t.id))}>
                          <span className="min-w-0">{t.name}</span>
                        </Casilla>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </fieldset>

      {alTrabajoPractico && (
        <fieldset className="space-y-2">
          <legend className="etiqueta mb-1 text-texto-suave">{T.tipoLegend}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Opcion activa={tipo === 'cuestionario'} aria-describedby={`${base}-d-cuestionario`} onClick={() => elegirTipo('cuestionario')}>
                {T.cuestionario}
              </Opcion>
              <p id={`${base}-d-cuestionario`} className={cn('nota text-texto-suave', MARGEN_LATERAL_EN_CELULAR)}>
                {T.cuestionarioDetalle}
              </p>
            </div>
            <div className="space-y-1">
              <Opcion activa={tipo === 'trabajo_practico'} aria-describedby={`${base}-d-trabajo`} onClick={() => elegirTipo('trabajo_practico')}>
                {T.trabajoPractico}
              </Opcion>
              <p id={`${base}-d-trabajo`} className={cn('nota text-texto-suave', MARGEN_LATERAL_EN_CELULAR)}>
                {T.trabajoPracticoDetalle}
              </p>
            </div>
          </div>
        </fieldset>
      )}

      {esTP && (
        <fieldset className="space-y-2">
          <legend className="etiqueta mb-1 text-texto-suave">{T.tipoDeTrabajoLegend}</legend>
          <div className="flex flex-wrap gap-2">
            {TIPOS_DE_TRABAJO.map((t) => (
              <Opcion key={t} activa={tipoDeTrabajo === t} onClick={() => setTipoDeTrabajo(t)}>
                {TRABAJO_PRACTICO.tipos[t].nombre}
                {t === tipoSugerido && t !== TIPO_DE_TRABAJO_POR_DEFECTO ? ` · ${T.sugerido}` : ''}
              </Opcion>
            ))}
          </div>
          <p className="nota text-texto-suave">{TRABAJO_PRACTICO.tipos[tipoDeTrabajo].detalle}</p>
        </fieldset>
      )}

      {!esTP && (
        <fieldset className="space-y-2">
          <legend className="etiqueta mb-1 text-texto-suave">{T.cuantasLegend}</legend>
          <div className="flex flex-wrap items-center gap-2">
            {CANTIDADES_DE_PRACTICA.map((n) => (
              <Opcion key={n} activa={cantidad === n} onClick={() => setCantidadTexto(String(n))}>
                {T.cuantas(n)}
              </Opcion>
            ))}
          </div>
          <div className="space-y-1">
            <label htmlFor={`${base}-cantidad`} className="etiqueta text-texto-suave">
              {T.cantidadCampo} <span className="font-normal">({T.cantidadAyuda})</span>
            </label>
            <input
              id={`${base}-cantidad`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={cantidadTexto}
              aria-invalid={cantidadMala}
              aria-required="true"
              aria-describedby={cantidadMala ? `${base}-pista-cantidad` : undefined}
              onChange={(e) => setCantidadTexto(e.target.value)}
              className="h-11 w-28 rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto"
            />
            {cantidadMala && (
              <p id={`${base}-pista-cantidad`} className="nota text-texto-suave">
                {T.cantidadFuera}
              </p>
            )}
          </div>
        </fieldset>
      )}

      {!esTP && (
        <fieldset className="space-y-2">
          <legend className="etiqueta mb-1 text-texto-suave">{T.tiposLegend}</legend>
          <p className="nota text-texto-suave">{T.tiposAyuda}</p>
          <QuestionTypeSelector variante="alumno" permiteVacio ocultos={conNumerica ? [] : ['numeric']} value={tiposAlPedir} onChange={setTipos} />
          {sinTipos && (
            <p id={`${base}-pista-tipos`} className="nota text-texto-suave">
              {T.sinTipos}
            </p>
          )}
        </fieldset>
      )}

      {!salioDeArriba && elAviso}
      {/* P3-16: la región viva está siempre montada (una región que aparece recién con el texto no siempre se anuncia).
          Sin nada elegido anuncia qué falta, y el botón la referencia. */}
      <p id={`${base}-pista`} className="nota text-texto-suave" aria-live="polite" data-temas-elegidos="">
        {hayAlgo ? T.temasElegidos(cuantosTemas) : T.elegiAlgo}
      </p>
      {/* C491 · Con «Trabajo práctico» y el botón de arriba, abajo no va otro con el mismo nombre. */}
      {!(esTP && hayBotonArriba) && (
        <Boton
          variante={secundario || hayBotonArriba ? 'secundario' : 'principal'}
          disabled={noSePuede}
          aria-describedby={descritoPor(!salioDeArriba)}
          type="submit"
        >
          {esTP ? T.empezarTP : cantidad !== null ? T.generarN(cantidad) : T.generar}
        </Boton>
      )}
      {!salioDeArriba && loQuePaso}
    </form>
  )
}
