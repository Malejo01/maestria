'use client'

import { useId, useMemo, useState, type ReactNode } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Opcion } from '@/components/sistema/opcion'
import { EsperaDePreguntas } from '@/components/autodidacta/espera-de-preguntas'
import { ErrorDeGeneracion } from '@/components/autodidacta/error-de-generacion'
import { CANTIDADES_DE_PRACTICA, rotuloDeUnidad, temasParaPracticar, type EstadoDelTema } from '@/lib/autodidacta'
import { AUTODIDACTA, TRABAJO_PRACTICO } from '@/lib/textos'
import { TIPOS_DE_TRABAJO, TIPO_DE_TRABAJO_POR_DEFECTO, type TipoDeTrabajo } from '@/lib/trabajo-practico'

const T = AUTODIDACTA.practicar

type Tema = { id: string; name: string }
type Tipo = 'cuestionario' | 'trabajo_practico'

/**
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
  idEstado,
  esperando = false,
  error = null,
  conTema = false,
}: {
  unidades: readonly { id: string; name: string; topics: readonly Tema[] }[]
  estados: readonly { tema: string; estado: EstadoDelTema }[]
  /** Pide un cuestionario de práctica. */
  onEmpezar: (temas: Tema[], cantidad: number) => void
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
  /** BV5b: el alcance a la vista «Todo el programa» · «Una unidad» · «Un tema» (el modo portal); sin esto, las casillas de siempre. */
  conTema?: boolean
}) {
  const base = useId()
  const [todo, setTodo] = useState(false)
  const [elegidas, setElegidas] = useState<ReadonlySet<string>>(new Set())
  const [cantidad, setCantidad] = useState<number>(conTema ? 5 : 10)
  const [tipo, setTipo] = useState<Tipo>('cuestionario')
  const [alcance, setAlcance] = useState<'todo' | 'unidad' | 'tema'>('todo')
  const [temaId, setTemaId] = useState('')
  const [tipoDeTrabajo, setTipoDeTrabajo] = useState<TipoDeTrabajo>(tipoSugerido)

  const aElegir = useMemo(() => {
    if (!conTema) return todo ? unidades : unidades.filter((u) => elegidas.has(u.id))
    if (alcance === 'todo') return unidades
    if (alcance === 'unidad') return unidades.filter((u) => elegidas.has(u.id))
    const tema = unidades.flatMap((u) => u.topics).find((t) => t.id === temaId)
    return tema ? [{ topics: [tema] }] : []
  }, [conTema, alcance, temaId, todo, elegidas, unidades])
  const idAviso = `${base}-aviso`
  const esTP = tipo === 'trabajo_practico' && Boolean(alTrabajoPractico)
  const hayAlgo = aElegir.length > 0
  const idTema = `${base}-tema`

  function alternar(id: string) {
    // Con «Todo el programa» activo se parte de todas las unidades menos la tocada.
    const nuevo = new Set(todo ? unidades.map((u) => u.id) : elegidas)
    if (nuevo.has(id)) nuevo.delete(id)
    else nuevo.add(id)
    setElegidas(nuevo)
    setTodo(unidades.length > 0 && unidades.every((u) => nuevo.has(u.id)))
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
    onEmpezar(temasParaPracticar({ unidades: aElegir, estados, cantidad }), cantidad)
  }

  return (
    <section className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4" aria-labelledby={`${base}-t`} data-practicar-a-medida>
      <div className="space-y-1">
        <h2 id={`${base}-t`} className="titulo-m text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </div>

      {conTema ? (
        <fieldset className="space-y-2">
          <legend className="etiqueta mb-1 text-texto-suave">{T.queLegend}</legend>
          <div className="flex flex-wrap gap-2">
            <Opcion activa={alcance === 'todo'} onClick={() => setAlcance('todo')}>
              {T.todoElPrograma}
            </Opcion>
            <Opcion activa={alcance === 'unidad'} onClick={() => setAlcance('unidad')}>
              {T.unaUnidad}
            </Opcion>
            <Opcion activa={alcance === 'tema'} onClick={() => setAlcance('tema')}>
              {T.unTema}
            </Opcion>
          </div>
          {alcance === 'unidad' &&
            unidades.map((u, i) => (
              <label key={u.id} className="cuerpo-s flex min-h-11 items-center gap-3 text-texto">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-[var(--accion)]"
                  checked={elegidas.has(u.id)}
                  onChange={() => {
                    const nuevo = new Set(elegidas)
                    if (nuevo.has(u.id)) nuevo.delete(u.id)
                    else nuevo.add(u.id)
                    setElegidas(nuevo)
                  }}
                />
                <span className="min-w-0">
                  {rotuloDeUnidad(i + 1, u.name)} <span className="nota text-texto-suave">({T.temasDeLaUnidad(u.topics.length)})</span>
                </span>
              </label>
            ))}
          {alcance === 'tema' && (
            <div className="space-y-1">
              <label htmlFor={idTema} className="etiqueta text-texto-suave">
                {T.temaLabel}
              </label>
              <select
                id={idTema}
                value={temaId}
                aria-invalid={temaId === ""}
                aria-required="true"
                aria-describedby={temaId === '' ? `${base}-pista-tema` : undefined}
                onChange={(e) => setTemaId(e.target.value)}
                className="h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto"
              >
                <option value="">{T.temaSinElegir}</option>
                {unidades.map((u, i) => (
                  <optgroup key={u.id} label={rotuloDeUnidad(i + 1, u.name)}>
                    {u.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {temaId === '' && (
                <p id={`${base}-pista-tema`} className="nota text-texto-suave">
                  {T.elegiUnTema}
                </p>
              )}
            </div>
          )}
        </fieldset>
      ) : (
        <fieldset className="space-y-1">
          <legend className="etiqueta mb-1 text-texto-suave">{T.queLegend}</legend>
          <label className="cuerpo-s flex min-h-11 items-center gap-3 text-texto">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-[var(--accion)]"
              checked={todo}
              onChange={(e) => {
                setTodo(e.target.checked)
                if (e.target.checked) setElegidas(new Set())
              }}
            />
            <span className="font-semibold">{T.todoElPrograma}</span>
          </label>
          {unidades.map((u, i) => (
            <label key={u.id} className="cuerpo-s flex min-h-11 items-center gap-3 text-texto">
              <input type="checkbox" className="size-5 shrink-0 accent-[var(--accion)]" checked={todo || elegidas.has(u.id)} onChange={() => alternar(u.id)} />
              <span className="min-w-0">
                {rotuloDeUnidad(i + 1, u.name)} <span className="nota text-texto-suave">({T.temasDeLaUnidad(u.topics.length)})</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {alTrabajoPractico && (
        <fieldset className="space-y-2">
          <legend className="etiqueta mb-1 text-texto-suave">{T.tipoLegend}</legend>
          <div className="flex flex-wrap gap-2">
            <Opcion activa={tipo === 'cuestionario'} onClick={() => setTipo('cuestionario')}>
              {T.cuestionario}
            </Opcion>
            <Opcion activa={tipo === 'trabajo_practico'} onClick={() => setTipo('trabajo_practico')}>
              {T.trabajoPractico}
            </Opcion>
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
          <div className="flex flex-wrap gap-2">
            {CANTIDADES_DE_PRACTICA.map((n) => (
              <Opcion key={n} activa={cantidad === n} onClick={() => setCantidad(n)}>
                {T.cuantas(n)}
              </Opcion>
            ))}
          </div>
        </fieldset>
      )}

      {deshabilitado && aviso && (
        <div id={idAviso} className="cuerpo-s text-texto">
          {aviso}
        </div>
      )}
      {!hayAlgo && !(conTema && alcance === 'tema') && (
        <p id={`${base}-pista`} className="nota text-texto-suave">
          {T.elegiAlgo}
        </p>
      )}
      <Boton
        disabled={deshabilitado || !hayAlgo}
        aria-describedby={[deshabilitado && aviso ? idAviso : null, esperando && !aviso ? idEstado : null, !hayAlgo ? (conTema && alcance === 'tema' ? `${base}-pista-tema` : `${base}-pista`) : null].filter(Boolean).join(' ') || undefined}
        onClick={empezar}
      >
        {esTP ? T.empezarTP : T.empezar}
      </Boton>
      {esperando && <EsperaDePreguntas id={idEstado} />}
      {error && !esperando && <ErrorDeGeneracion texto={error} />}
    </section>
  )
}
