'use client'

import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import { useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { LARGO_NOTA, esperaRevision, valoracionInicial, type Valoracion } from '@/lib/cortas-revisadas'
import type { CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import { pedirJson } from '@/lib/pedir-json'
import { CORTAS_REVISADAS as T } from '@/lib/textos'

const CAMPO = 'w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 py-2 cuerpo-s text-texto'
const OPCIONES: Valoracion[] = ['bien', 'parcial', 'mal']

/** «7,5 sobre 10»: la nota que quedó en el intento, con coma. */
const notaEnPantalla = (n: number) => `${String(n).replace('.', ',')} sobre 10`

/**
 * Lo que dijo la IA, y solo eso: el veredicto sale de lo que la IA dejó guardado (`ia`), nunca de la nota de hoy, que puede
 * ser la que puso la docente. Sin ese dato (respuestas de antes de BO3) no se le atribuye ningún veredicto.
 */
function QueDijoLaIa({ corta }: { corta: CortaParaRevisar }) {
  const { ia } = corta
  if (ia) {
    return (
      <div className="flex flex-col gap-1">
        <p className="cuerpo-s font-semibold text-texto">{ia.isCorrect ? T.iaDijo.bien : T.iaDijo.mal}</p>
        <p className="cuerpo-s whitespace-pre-line text-texto-suave">{ia.feedback ?? T.sinMotivo}</p>
      </div>
    )
  }
  // Sin corrección guardada: la IA no llegó a corregirla (sin calificar) o es de antes de que se guardara.
  return <p className="cuerpo-s text-texto">{corta.estado === 'sin-calificar' ? T.sinCorreccionDeLaIa : T.sinDatoDeLaIa}</p>
}

function TarjetaDeCorta({ corta, alGuardar }: { corta: CortaParaRevisar; alGuardar: (c: CortaParaRevisar, v: Valoracion, nota: string | null) => void }) {
  const [valoracion, setValoracion] = useState<Valoracion | null>(() => valoracionInicial(corta))
  const [nota, setNota] = useState(corta.marca?.nota ?? '')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const opciones = useRef<HTMLFieldSetElement>(null)

  /** El «Listo: …» era de la valoración anterior: al cambiarla o editar la nota, deja de valer. */
  const cambiarValoracion = (v: Valoracion) => {
    setValoracion(v)
    setMensaje('')
  }

  async function guardar() {
    if (!valoracion) {
      setError(T.elegiUna)
      // El error habla de las opciones: el foco va a ellas.
      opciones.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus()
      return
    }
    setGuardando(true)
    setError('')
    setMensaje('')
    const r = await pedirJson<{ nota: number }>('/api/teacher/correcciones/cortas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ respuestaId: corta.respuestaId, valoracion, nota }),
    })
    setGuardando(false)
    if ('error' in r) return setError(T.noSePudo)
    alGuardar(corta, valoracion, nota.trim() || null)
    setMensaje(T.guardada(corta.alumno, notaEnPantalla(r.data.nota)))
  }

  const revisada = corta.marca ? T.yaRevisada(T.valoraciones[corta.marca.valoracion]) : null
  const nombreDelGrupo = `corta-${corta.respuestaId}`

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-corta={corta.respuestaId} data-estado={corta.estado}>
      <header className="flex flex-col gap-0.5">
        <h3 className="titulo-s text-texto">{corta.alumno}</h3>
        <p className="nota text-texto-suave">
          {corta.grupo} · {T.tarea(corta.tarea)}
        </p>
        {revisada && <p className="nota font-semibold text-texto">{revisada}</p>}
      </header>

      <section className="flex flex-col gap-1">
        <h4 className="nota font-semibold text-texto">{T.consigna}</h4>
        <p className="cuerpo-s whitespace-pre-line text-texto">{corta.consigna}</p>
      </section>
      <section className="flex flex-col gap-1">
        <h4 className="nota font-semibold text-texto">{T.respuestaDelAlumno}</h4>
        <p className="cuerpo-s whitespace-pre-line rounded-md border border-borde bg-superficie-suave p-3 text-texto">{corta.respuesta || '—'}</p>
      </section>
      {corta.aceptadas.length > 0 && (
        <section className="flex flex-col gap-1">
          <h4 className="nota font-semibold text-texto">{T.aceptadas}</h4>
          <p className="cuerpo-s text-texto-suave">{corta.aceptadas.join(' · ')}</p>
        </section>
      )}
      <section className="flex flex-col gap-1">
        <h4 className="nota font-semibold text-texto">{T.laIa}</h4>
        <QueDijoLaIa corta={corta} />
      </section>

      <fieldset ref={opciones} className="flex flex-col gap-2">
        <legend className="nota font-semibold text-texto">{T.tuCorreccion}</legend>
        <div className="flex flex-wrap gap-2">
          {OPCIONES.map((v) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-borde-control px-3 cuerpo-s text-texto has-[:checked]:border-accion has-[:checked]:bg-superficie-suave">
              <input type="radio" name={nombreDelGrupo} value={v} checked={valoracion === v} onChange={() => cambiarValoracion(v)} />
              {T.valoraciones[v]}
            </label>
          ))}
        </div>
        <p className="nota text-texto-suave">{T.parcialAclara}</p>
      </fieldset>

      <label className="flex flex-col gap-1">
        <span className="nota font-semibold text-texto">{T.nota}</span>
        <textarea autoComplete="off" className={CAMPO} rows={2} maxLength={LARGO_NOTA} value={nota} onChange={(e) => {
          setNota(e.target.value)
          setMensaje('')
        }} aria-describedby={`${nombreDelGrupo}-ayuda`} />
        <ContadorDeCaracteres largo={nota.length} max={LARGO_NOTA} />
        <span id={`${nombreDelGrupo}-ayuda`} className="nota text-texto-suave">
          {T.notaAyuda}
        </span>
      </label>

      <div>
        <Boton onClick={guardar} disabled={guardando}>
          {guardando ? T.guardando : T.guardar}
        </Boton>
      </div>
      {/* Siempre montadas: una región que nace con su texto no se anuncia. Vacías no ocupan lugar (`empty:sr-only`). */}
      <p role="alert" className="nota text-texto empty:sr-only">
        {error}
      </p>
      <p role="status" className="cuerpo-s font-semibold text-texto empty:sr-only" data-aviso-de-revision="">
        {mensaje}
      </p>
    </article>
  )
}

/** BO3 · «Respuestas cortas para revisar»: la corrección de la IA con su motivo, y Bien / Mal / Parcial para cambiarla. */
export function CortasParaRevisar({ inicial, disponible = true }: { inicial: CortaParaRevisar[]; disponible?: boolean }) {
  const [cortas, setCortas] = useState(inicial)
  const esperan = cortas.filter(esperaRevision).length

  const alGuardar = (corta: CortaParaRevisar, valoracion: Valoracion, nota: string | null) =>
    setCortas((prev) =>
      prev.map((c) =>
        c.respuestaId === corta.respuestaId
          ? { ...c, estado: 'revisada' as const, correcta: valoracion !== 'mal', marca: { valoracion, nota, el: new Date().toISOString() } }
          : c,
      ),
    )

  return (
    <section id="cortas" aria-labelledby="cortas-titulo" className="flex scroll-mt-20 flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 id="cortas-titulo" className="titulo-l text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        {disponible && esperan > 0 && <p className="nota font-semibold text-texto">{T.cuenta(esperan)}</p>}
      </header>
      {!disponible ? (
        <p className="cuerpo-s text-texto-suave">{T.noDisponible}</p>
      ) : cortas.length === 0 ? (
        <EstadoVacio titulo={T.vacio.titulo} detalle={T.vacio.detalle} nivel="h3" />
      ) : (
        cortas.map((c) => <TarjetaDeCorta key={c.respuestaId} corta={c} alGuardar={alGuardar} />)
      )}
    </section>
  )
}
