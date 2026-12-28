'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { SelectorDeArchivo } from '@/components/sistema/selector-de-archivo'
import { pedirJson } from '@/lib/pedir-json'
import { opcionesDeMaterias } from '@/lib/etiqueta-materia'
import { ACCEPT_DEL_EXAMEN, borradorDe, preguntaDeBorrador, problemaDelArchivo, type Borrador, type Candidata, type ResultadoDeAceptar, type Salteada } from '@/lib/extraer-preguntas'
import { EXAMEN_VIEJO as T } from '@/lib/textos'
import { errorParaMostrar } from '@/lib/sesion-vencida'

const CAMPO = 'min-h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 py-2 cuerpo-s text-texto'
const LETRAS = 'ABCDEFGHIJ'

interface Item {
  candidata: Candidata
  borrador: Borrador
  incluir: boolean
}

/** BB1 · Subir el examen, revisar y editar lo que se extrajo, y mandar lo aceptado al banco. */
export function TraerDeExamenViejo() {
  const [materias, setMaterias] = useState<{ id: number; nombre: string }[]>([])
  const [materiaId, setMateriaId] = useState('')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [fase, setFase] = useState<'inicio' | 'leyendo' | 'revisar' | 'guardando' | 'listo'>('inicio')
  const [items, setItems] = useState<Item[]>([])
  const [salteadas, setSalteadas] = useState<Salteada[]>([])
  const [temas, setTemas] = useState<string[]>([])
  const [resultados, setResultados] = useState<ResultadoDeAceptar[]>([])
  const [error, setError] = useState<string | null>(null)
  // LS434 · Tras un «Guardar» que se frenó por un campo mal, ese campo se marca (el aviso de arriba dice cuál pregunta).
  const [marcar, setMarcar] = useState(false)
  const [falloMaterias, setFalloMaterias] = useState(false)

  useEffect(() => {
    void pedirJson<{ programs: { id: number; subjectName?: string; subject_name?: string; nivel?: string | null; grado?: string | null }[] }>('/api/teacher/programs').then((res) => {
      // LS336: si la lista no cargó se avisa (antes el selector quedaba vacío sin decir nada).
      if ('error' in res) return setFalloMaterias(true)
      const lista = opcionesDeMaterias(res.data.programs ?? [])
      setMaterias(lista)
      if (lista.length === 1) setMateriaId(String(lista[0].id))
    })
  }, [])

  // L27 · Mientras lee, el botón se apaga y el foco cae a `body`: si la lectura falla, vuelve (solo si se activó con teclado).
  const botonLeer = useRef<HTMLButtonElement>(null)
  const focoTrasLeer = useRef(false)
  useEffect(() => {
    if (fase !== 'inicio' || !focoTrasLeer.current) return
    focoTrasLeer.current = false
    const activo = document.activeElement
    // Si en el medio se fue a otro control, no se le saca el foco.
    if (activo && activo !== document.body && activo !== botonLeer.current) return
    botonLeer.current?.focus()
  }, [fase])

  const problema = problemaDelArchivo(archivo)

  async function leer(conTeclado: boolean) {
    if (!archivo || problema) return setError(T.errores.archivo)
    if (!materiaId) return setError(T.errores.materia)
    setError(null)
    setFase('leyendo')
    const form = new FormData()
    form.set('archivo', archivo)
    form.set('materiaId', materiaId)
    const res = await pedirJson<{ candidatas: Candidata[]; salteadas: Salteada[]; temas: string[] }>('/api/teacher/banco/examen-viejo/leer', { method: 'POST', body: form })
    if ('error' in res) {
      if (conTeclado) focoTrasLeer.current = true
      setError(errorParaMostrar(res))
      setFase('inicio')
      return
    }
    setTemas(res.data.temas)
    setSalteadas(res.data.salteadas)
    setItems(res.data.candidatas.map((c) => ({ candidata: c, borrador: borradorDe(c), incluir: true })))
    setFase('revisar')
  }

  const cambiar = (i: number, cambios: Partial<Borrador>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, borrador: { ...x.borrador, ...cambios } } : x)))

  async function guardar() {
    const elegidas = items.filter((x) => x.incluir)
    const preguntas: Record<string, unknown>[] = []
    setMarcar(false)
    for (const x of elegidas) {
      if (x.borrador.tipo === 'short_answer' && !x.borrador.respuesta.trim()) return (setMarcar(true), setError(`${T.pregunta(x.candidata.numero)}: ${T.respuestaVacia}`))
      const p = preguntaDeBorrador(x.borrador, x.candidata.pregunta)
      if (!p) return (setMarcar(true), setError(`${T.pregunta(x.candidata.numero)}: ${T.numeroInvalido}`))
      preguntas.push(p)
    }
    setError(null)
    setFase('guardando')
    const res = await pedirJson<{ resultados: ResultadoDeAceptar[] }>('/api/teacher/banco/examen-viejo/aceptar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ materiaId: Number(materiaId), preguntas }),
    })
    if ('error' in res) {
      setError(errorParaMostrar(res))
      setFase('revisar')
      return
    }
    setResultados(res.data.resultados)
    setFase('listo')
  }

  // LS124b: la región viva es UNA, está siempre montada (la envuelve cada pantalla) y el texto entra en ella.
  const anuncio = fase === 'listo' ? T.resultado.titulo : fase === 'leyendo' ? T.leyendo : fase === 'revisar' ? (items.length === 0 ? T.ninguna : T.resumen(items.length, salteadas.length)) : fase === 'guardando' ? T.guardando : ''
  const vivo = (
    <p className="sr-only" aria-live="polite" data-anuncio-del-examen="">
      {anuncio}
    </p>
  )
  const conVivo = (pantalla: ReactNode) => (
    <>
      {vivo}
      {pantalla}
    </>
  )

  if (fase === 'listo') {
    const guardadas = resultados.filter((r) => r.estado === 'guardada')
    const nuevas = guardadas.filter((r) => r.estado === 'guardada' && !r.yaEstaba).length
    const yaEstaban = guardadas.length - nuevas
    const mal = guardadas.filter((r) => r.estado === 'guardada' && r.verificacion === 'mal').length
    const sin = guardadas.filter((r) => r.estado === 'guardada' && r.verificacion === 'sin_verificar').length
    const invalidas = resultados.filter((r) => r.estado === 'invalida').length
    const tope = resultados.some((r) => r.estado === 'tope')
    return conVivo(
      <div className="space-y-3" data-listo>
        <h2 className="cuerpo font-bold text-texto">{T.resultado.titulo}</h2>
        <ul role="list" className="cuerpo-s space-y-1 text-texto">
          <li>{T.resultado.guardadas(nuevas)}</li>
          {yaEstaban > 0 && <li>{T.resultado.yaEstaban(yaEstaban)}</li>}
          {mal > 0 && <li data-para-revisar>{T.resultado.paraRevisar(mal)}</li>}
          {sin > 0 && <li>{T.resultado.sinVerificar(sin)}</li>}
          {invalidas > 0 && <li>{T.resultado.invalidas(invalidas)}</li>}
          {tope && <li>{T.resultado.tope}</li>}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Boton asChild>
            <Link href="/teacher/banco">{T.resultado.verBanco}</Link>
          </Boton>
          <Boton variante="secundario" onClick={() => { setFase('inicio'); setItems([]); setArchivo(null) }}>
            {T.resultado.otro}
          </Boton>
        </div>
      </div>
    )
  }

  if (fase === 'revisar' || fase === 'guardando') {
    const incluidas = items.filter((x) => x.incluir).length
    return conVivo(
      <div className="space-y-4" data-revision>
        <p className="cuerpo text-texto">
          {items.length === 0 ? T.ninguna : T.resumen(items.length, salteadas.length)}
        </p>
        {items.map((x, i) => (
          <Tarjeta key={x.candidata.numero} item={x} temas={temas} marcar={marcar} onCambiar={(c) => cambiar(i, c)} onIncluir={(v) => setItems((xs) => xs.map((y, j) => (j === i ? { ...y, incluir: v } : y)))} />
        ))}
        {salteadas.length > 0 && (
          <section className="space-y-2">
            <h2 className="cuerpo-s font-bold text-texto">{T.noSePuede}</h2>
            <ul role="list" className="space-y-1 rounded-md border border-borde p-3">
              {salteadas.map((s) => (
                <li key={s.numero} className="cuerpo-s text-texto-suave" data-salteada>
                  <span className="font-semibold text-texto">{T.pregunta(s.numero)}:</span> {s.motivo}
                </li>
              ))}
            </ul>
          </section>
        )}
        {items.length > 0 && (
          <Boton disabled={incluidas === 0 || fase === 'guardando'} onClick={() => void guardar()}>
            {fase === 'guardando' ? T.guardando : T.aceptar(incluidas)}
          </Boton>
        )}
        {error && (
          <p className="cuerpo-s text-flojo" role="alert">
            {error}
          </p>
        )}
      </div>
    )
  }

  return conVivo(
    <div className="space-y-4">
      {falloMaterias && (
        <p className="cuerpo-s text-flojo" role="alert">
          {T.noCargoMaterias}
        </p>
      )}
      {materias.length === 0 && !falloMaterias && <p className="cuerpo-s text-texto-suave">{T.sinMaterias}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="cuerpo-s font-semibold text-texto">{T.materia}</span>
          <select className={CAMPO} value={materiaId} onChange={(e) => setMateriaId(e.target.value)}>
            <option value="">{T.elegirMateria}</option>
            {materias.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </label>
        <SelectorDeArchivo
          id="examen-viejo-archivo"
          etiqueta={T.archivo}
          accept={ACCEPT_DEL_EXAMEN}
          archivo={archivo}
          error={problema ? T.errores[problema] : null}
          onElegir={(f) => {
            setError(null)
            setArchivo(f)
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Boton ref={botonLeer} disabled={fase === 'leyendo' || !archivo || !!problema || !materiaId} aria-describedby={!materiaId ? 'examen-viejo-falta-materia' : undefined} onClick={(e) => void leer(e.detail === 0)}>
          {fase === 'leyendo' ? T.leyendo : T.leer}
        </Boton>
        {!materiaId && (
          <p id="examen-viejo-falta-materia" className="nota text-texto-suave">
            {T.elegirLaMateria}
          </p>
        )}
      </div>
      {error && (
        <p className="cuerpo-s text-flojo" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function Tarjeta({ item, temas, marcar, onCambiar, onIncluir }: { item: Item; temas: string[]; marcar: boolean; onCambiar: (c: Partial<Borrador>) => void; onIncluir: (v: boolean) => void }) {
  const { borrador: b, candidata: c } = item
  const n = c.numero
  const opciones = b.opciones.split('\n').filter((o) => o.trim())
  return (
    <fieldset className="space-y-3 rounded-md border border-borde p-3" data-candidata={n}>
      <legend className="cuerpo-s px-1 font-bold text-texto">
        {T.pregunta(n)} · {T.tipos[b.tipo]}
      </legend>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" className="size-5 accent-[var(--accion)]" checked={item.incluir} onChange={(e) => onIncluir(e.target.checked)} />
        <span className="cuerpo-s text-texto">{T.incluir}</span>
      </label>
      {c.revisar.length > 0 && (
        <ul role="list" className="space-y-1" data-avisos>
          {c.revisar.map((r) => (
            <li key={r} className="nota font-semibold text-texto">
              {T.revisar[r]}
            </li>
          ))}
        </ul>
      )}
      <label className="block space-y-1">
        <span className="nota text-texto-suave">{T.campos.enunciado}</span>
        <textarea autoComplete="off" className={CAMPO} rows={3} value={b.enunciado} onChange={(e) => onCambiar({ enunciado: e.target.value })} />
      </label>
      {b.tipo === 'multiple_choice' && (
        <>
          <label className="block space-y-1">
            <span className="nota text-texto-suave">{T.campos.opciones}</span>
            <textarea autoComplete="off" className={CAMPO} rows={4} value={b.opciones} onChange={(e) => onCambiar({ opciones: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="nota text-texto-suave">{T.campos.correcta}</span>
            <select className={CAMPO} value={b.correcta} onChange={(e) => onCambiar({ correcta: Number(e.target.value) })}>
              {opciones.map((o, i) => (
                <option key={`${i}-${o}`} value={i}>
                  {LETRAS[i] ?? i + 1}) {o}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {b.tipo === 'true_false' && (
        <label className="block space-y-1">
          <span className="nota text-texto-suave">{T.campos.verdadero}</span>
          <select className={CAMPO} value={b.verdadero ? 'si' : 'no'} onChange={(e) => onCambiar({ verdadero: e.target.value === 'si' })}>
            <option value="si">{T.campos.verdaderoSi}</option>
            <option value="no">{T.campos.verdaderoNo}</option>
          </select>
        </label>
      )}
      {b.tipo === 'numeric' && (
        <label className="block space-y-1">
          <span className="nota text-texto-suave">{T.campos.numero}</span>
          <input autoComplete="off" className={CAMPO} inputMode="decimal" aria-required={item.incluir} aria-invalid={marcar && item.incluir && preguntaDeBorrador(b, c.pregunta) === null} value={b.numero} onChange={(e) => onCambiar({ numero: e.target.value })} />
        </label>
      )}
      {b.tipo === 'short_answer' && (
        <label className="block space-y-1">
          <span className="nota text-texto-suave">{T.campos.respuesta}</span>
          <textarea autoComplete="off" className={CAMPO} rows={2} aria-required={item.incluir} aria-invalid={marcar && item.incluir && !b.respuesta.trim()} value={b.respuesta} onChange={(e) => onCambiar({ respuesta: e.target.value })} />
        </label>
      )}
      <label className="block space-y-1">
        <span className="nota text-texto-suave">{T.campos.explicacion}</span>
        <textarea autoComplete="off" className={CAMPO} rows={2} value={b.explicacion} onChange={(e) => onCambiar({ explicacion: e.target.value })} />
      </label>
      <label className="block space-y-1">
        <span className="nota text-texto-suave">{T.campos.tema}</span>
        <select className={CAMPO} value={b.tema} onChange={(e) => onCambiar({ tema: e.target.value })}>
          <option value="">{T.campos.sinTema}</option>
          {temas.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  )
}
