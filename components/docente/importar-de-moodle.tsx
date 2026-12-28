'use client'

import { CODIGO_TOPE, TOPES_DOCENTE, recortarTitulo } from '@/lib/topes-docente'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { SelectorDeArchivo } from '@/components/sistema/selector-de-archivo'
import { pedirJson } from '@/lib/pedir-json'
import { opcionesDeMaterias } from '@/lib/etiqueta-materia'
import { fechaCortaAR } from '@/lib/fecha-ar'
import { importarDeMoodle, type ResultadoDeImportar } from '@/lib/importar-moodle'
import { CATEGORIA_POR_DEFECTO } from '@/lib/importar-moodle-constantes'
import { MAXIMO_POR_PEDIDO, paraElBanco, type ItemDeVistaPrevia, type PreguntaParaElBanco } from '@/lib/importar-al-banco'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import { IMPORTAR_MOODLE as T } from '@/lib/textos'

const CAMPO = 'h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto'
const MAXIMO_BYTES = 5 * 1024 * 1024

/** El servidor manda su mensaje (de textos.ts) cuando falta la materia, es ajena o el banco no está; ante otra cosa, el genérico. */
const mensajeDelBanco = (error: string): string => ([T.banco.noDisponible, T.banco.sinMateria, T.banco.materiaAjena] as string[]).includes(error) ? error : T.banco.noSePudo

function pedirAlBanco(items: PreguntaParaElBanco[], confirmar: boolean, materiaId: string) {
  return pedirJson<{ items: ItemDeVistaPrevia[]; guardadas: number; tope?: boolean }>('/api/teacher/banco/importar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preguntas: items.slice(0, MAXIMO_POR_PEDIDO), materiaId: materiaId ? Number(materiaId) : null, confirmar }),
  })
}

/**
 * Ronda W · W3 — Importar desde Moodle: el archivo se lee en el navegador
 * (lib/importar-moodle.ts), se muestra qué entra y qué no (y por qué), y se
 * guarda como un cuestionario nuevo de la materia (que queda en el banco, W1).
 */
export function ImportarDeMoodle() {
  const [materias, setMaterias] = useState<{ id: number; nombre: string }[]>([])
  const [materiaId, setMateriaId] = useState('')
  const [resultado, setResultado] = useState<ResultadoDeImportar | null>(null)
  const [archivoElegido, setArchivoElegido] = useState<File | null>(null)
  const [errorDelArchivo, setErrorDelArchivo] = useState<string | null>(null)
  // L17-d · `null`: la docente no lo tocó, y el nombre por defecto sigue a la materia elegida.
  const [tituloEscrito, setTituloEscrito] = useState<string | null>(null)
  const [fechaDeLectura, setFechaDeLectura] = useState('')
  const [estado, setEstado] = useState<'nada' | 'leyendo' | 'guardando' | 'listo'>('nada')
  const [error, setError] = useState<string | null>(null)
  const [falloMaterias, setFalloMaterias] = useState(false)
  // EQD7.2 · Sin ninguna materia no hay dónde importar: se dice y se lleva a crearla.
  const [sinMaterias, setSinMaterias] = useState(false)
  const [tareaCreada, setTareaCreada] = useState<number | null>(null)
  // BB2: directo al banco (si la 061 está) o como cuestionario nuevo, como siempre.
  const [bancoDisponible, setBancoDisponible] = useState(false)
  const [destino, setDestino] = useState<'banco' | 'cuestionario'>('cuestionario')
  const [paraBanco, setParaBanco] = useState<PreguntaParaElBanco[]>([])
  const [vistaBanco, setVistaBanco] = useState<ItemDeVistaPrevia[] | null>(null)
  const [guardadoEnBanco, setGuardadoEnBanco] = useState<{ guardadas: number; yaEstaban: number; tope: boolean } | null>(null)

  useEffect(() => {
    void pedirJson<{ programs: { id: number; subjectName?: string; subject_name?: string; nivel?: string | null; grado?: string | null }[] }>('/api/teacher/programs').then((res) => {
      // LS336: si la lista no cargó se avisa (antes el selector quedaba vacío sin decir nada).
      if ('error' in res) return setFalloMaterias(true)
      const lista = opcionesDeMaterias(res.data.programs ?? [])
      setMaterias(lista)
      setSinMaterias(lista.length === 0)
      if (lista.length === 1) setMateriaId(String(lista[0].id))
    })
  }, [])

  useEffect(() => {
    void pedirJson<{ disponible?: boolean }>('/api/teacher/banco/guardadas').then((res) => {
      if ('error' in res || !res.data.disponible) return
      setBancoDisponible(true)
      setDestino('banco')
    })
  }, [])

  // La vista previa del banco (qué es nueva, repetida o inválida) se vuelve a pedir si cambia el destino o el archivo.
  useEffect(() => {
    if (destino !== 'banco' || paraBanco.length === 0) return
    let vigente = true
    void pedirAlBanco(paraBanco, false, '').then((res) => {
      if (!vigente) return
      if ('error' in res) setError(mensajeDelBanco(res.error))
      else setVistaBanco(res.data.items)
    })
    return () => {
      vigente = false
    }
  }, [destino, paraBanco])

  const materia = materias.find((m) => String(m.id) === materiaId)
  const porDefecto = recortarTitulo(T.tituloPorDefecto(materia?.nombre ?? null, fechaDeLectura))
  const titulo = tituloEscrito ?? porDefecto

  async function guardarEnBanco() {
    setEstado('guardando')
    setError(null)
    const res = await pedirAlBanco(paraBanco, true, materiaId)
    if ('error' in res) {
      setError(mensajeDelBanco(res.error))
      setEstado('nada')
      return
    }
    setGuardadoEnBanco({ guardadas: res.data.guardadas, yaEstaban: res.data.items.filter((i) => i.estado === 'repetida').length, tope: Boolean(res.data.tope) })
    setEstado('listo')
  }

  async function leer(archivo: File | undefined) {
    if (!archivo) {
      setArchivoElegido(null)
      return
    }
    setError(null)
    if (archivo.size > MAXIMO_BYTES) {
      setArchivoElegido(null)
      setErrorDelArchivo(T.archivoGrande)
      return
    }
    setErrorDelArchivo(null)
    setArchivoElegido(archivo)
    setEstado('leyendo')
    const r = importarDeMoodle(await archivo.text())
    setResultado(r)
    setVistaBanco(null)
    setParaBanco(paraElBanco(r, ETIQUETA_DE_TIPO))
    setTituloEscrito(null)
    setFechaDeLectura(fechaCortaAR(new Date()))
    setEstado('nada')
  }

  async function guardar() {
    if (!resultado || !materiaId) return
    // LS273b: una tarea lleva hasta TOPES_DOCENTE.preguntas; se avisa antes de mandar.
    if (resultado.preguntas.length > TOPES_DOCENTE.preguntas) {
      setError(T.demasiadas(resultado.preguntas.length, TOPES_DOCENTE.preguntas))
      return
    }
    setEstado('guardando')
    setError(null)
    const tema = resultado.categoria ?? CATEGORIA_POR_DEFECTO
    const res = await pedirJson<{ quiz?: { id?: number } }>('/api/teacher/quizzes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        teacherProgramId: Number(materiaId),
        title: titulo.trim() || porDefecto,
        subjectName: materia?.nombre ?? '',
        mode: 'practico',
        status: 'saved',
        selectedTopics: [{ id: 'importada', name: tema }],
        questionCount: resultado.preguntas.length,
        questions: resultado.preguntas,
      }),
    })
    if ('error' in res) {
      // Un tope del servidor trae su texto (se puede corregir); lo demás, el genérico.
      setError(res.codigo === CODIGO_TOPE ? res.error : T.noSePudo)
      setEstado('nada')
      return
    }
    setTareaCreada(Number(res.data.quiz?.id) || null)
    setEstado('listo')
  }

  // LS118b · La región viva (`role="status"`) está siempre montada y el texto entra adentro: una región que nace ya con el
  // texto no se anuncia. Vacía no ocupa lugar. El formulario se oculta mientras está el resultado, como antes.
  const region = (
    <div role="status" className="empty:sr-only">
      {estado === 'listo' && guardadoEnBanco && (
          <div className="space-y-3" data-importado-banco>
            <p className="cuerpo text-texto">{T.banco.listo(guardadoEnBanco.guardadas, guardadoEnBanco.yaEstaban)}</p>
            {guardadoEnBanco.tope && <p className="cuerpo-s text-texto-suave">{T.banco.tope}</p>}
            {/* EQD7.2 (revisión) · Desde el banco se marcan las preguntas y se arma la tarea que se manda. */}
            <p className="cuerpo-s text-texto-suave">{T.banco.comoMandarlas}</p>
            <Boton asChild>
              <Link href="/teacher/banco">{T.banco.armar}</Link>
            </Boton>
          </div>
      )}
      {estado === 'listo' && !guardadoEnBanco && (
          <div className="space-y-3" data-importado>
            <p className="cuerpo text-texto">{T.listo}</p>
            <div className="flex flex-wrap gap-2">
              {tareaCreada !== null && (
                <Boton asChild>
                  <Link href={`/teacher?seccion=tareas&mandar=${tareaCreada}`}>{T.mandarLaTarea}</Link>
                </Boton>
              )}
              <Boton asChild variante={tareaCreada !== null ? 'secundario' : 'principal'}>
                <Link href="/teacher?seccion=tareas">{T.verTareas}</Link>
              </Boton>
              <Boton asChild variante="secundario">
                <Link href="/teacher/banco">{T.verBanco}</Link>
              </Boton>
            </div>
          </div>
      )}
    </div>
  )

  return (
    <>
      {region}
      {sinMaterias && estado !== 'listo' && (
        <div className="space-y-2 rounded-md border border-accion-tenue-borde bg-accion-tenue p-4" data-sin-materias>
          <p className="cuerpo-s text-texto">{T.sinMaterias}</p>
          <Boton asChild>
            <Link href="/teacher?seccion=materias&crear=materia&despues=importar">{T.crearMateria}</Link>
          </Boton>
        </div>
      )}
      {estado !== 'listo' && !sinMaterias && (
    <div className="flex flex-col gap-5">
      {falloMaterias && (
        <p className="cuerpo-s text-flojo" role="alert">
          {T.noCargoMaterias}
        </p>
      )}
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
          id="importar-archivo"
          etiqueta={T.archivo}
          accept=".gift,.txt,.xml,text/plain,text/xml,application/xml"
          archivo={archivoElegido}
          error={errorDelArchivo}
          onElegir={(f) => void leer(f ?? undefined)}
        />
      </div>

      {bancoDisponible ? (
        <fieldset className="space-y-2">
          <legend className="cuerpo-s font-semibold text-texto">{T.destino.titulo}</legend>
          {(['banco', 'cuestionario'] as const).map((d) => (
            <label key={d} className="flex min-h-11 items-start gap-2">
              <input type="radio" name="destino" className="mt-1" checked={destino === d} onChange={() => setDestino(d)} />
              <span>
                <span className="cuerpo-s block font-semibold text-texto">{T.destino[d]}</span>
                <span className="nota block text-texto-suave">{d === 'banco' ? T.destino.bancoDetalle : T.destino.cuestionarioDetalle}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}

      <div role="status" className="empty:sr-only">
        {estado === 'leyendo' && <p className="cuerpo-s text-texto-suave">{T.leyendo}</p>}
      </div>

      {resultado && (
        <div className="space-y-4" data-vista-previa>
          <p className="cuerpo text-texto" role="status">
            {T.resumen(resultado.preguntas.length, resultado.salteadas.length, T.formato[resultado.formato])}
          </p>
          {resultado.preguntas.length > 0 && (
            <section className="space-y-2">
              <h2 className="cuerpo-s font-bold text-texto">{T.seImportan}</h2>
              <ol role="list" className="max-h-[50vh] space-y-1 overflow-y-auto rounded-md border border-borde p-3">
                {resultado.preguntas.map((p) => (
                  <li key={p.id} className="cuerpo-s text-texto" data-importable>
                    <span className="nota mr-2 rounded-sm border border-borde px-1.5 py-0.5 text-texto-suave">{ETIQUETA_DE_TIPO[p.type] ?? p.type}</span>
                    {p.question || ('text' in p ? String(p.text) : '')}
                  </li>
                ))}
              </ol>
            </section>
          )}
          {resultado.salteadas.length > 0 && (
            <section className="space-y-2">
              <h2 className="cuerpo-s font-bold text-texto">{T.noSeImportan}</h2>
              <ul role="list" className="space-y-1 rounded-md border border-borde p-3">
                {resultado.salteadas.map((s, i) => (
                  <li key={`${s.donde}-${i}`} className="cuerpo-s text-texto-suave" data-salteada>
                    <span className="font-semibold text-texto">{T.lugar(s.numero, s.donde, s.tipo)}:</span> {s.motivo}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {destino === 'banco' && bancoDisponible && resultado.preguntas.length > 0 && <VistaDelBanco items={vistaBanco} total={paraBanco.length} />}
          {resultado.preguntas.length === 0 ? (
            <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
          ) : destino === 'banco' && bancoDisponible ? (
            <div className="flex flex-wrap items-center gap-3">
              <Boton
                disabled={!materiaId || !vistaBanco || vistaBanco.every((i) => i.estado !== 'nueva') || estado === 'guardando'}
                aria-describedby={!materiaId ? 'importar-falta-materia' : undefined}
                onClick={() => void guardarEnBanco()}
              >
                {estado === 'guardando' ? T.guardando : T.banco.guardar(vistaBanco?.filter((i) => i.estado === 'nueva').length ?? 0)}
              </Boton>
              {!materiaId && (
                <p id="importar-falta-materia" className="nota text-texto-suave">
                  {T.banco.elegirLaMateria}
                </p>
              )}
            </div>
          ) : (
            // LS452 · Un formulario: Enter en el título guarda, igual que el botón.
            <form
              className="space-y-3"
              onSubmit={(evento) => {
                evento.preventDefault()
                if (!materiaId || estado === 'guardando') return
                void guardar()
              }}
            >
              <label className="block space-y-1">
                <span className="cuerpo-s font-semibold text-texto">{T.tituloDelCuestionario}</span>
                <input autoComplete="off" className={CAMPO} value={titulo} maxLength={120} onChange={(e) => setTituloEscrito(e.target.value)} />
              </label>
              <Boton type="submit" disabled={!materiaId || estado === 'guardando'}>
                {estado === 'guardando' ? T.guardando : T.guardar(resultado.preguntas.length)}
              </Boton>
            </form>
          )}
        </div>
      )}
      {error && (
        <p className="cuerpo-s text-flojo" role="alert">
          {error}
        </p>
      )}
    </div>
      )}
    </>
  )
}

/** BB2 · Lo que pasaría en el banco, pregunta por pregunta: las repetidas y las que no se pueden guardar, con su motivo. */
function VistaDelBanco({ items, total }: { items: ItemDeVistaPrevia[] | null; total: number }) {
  const cuenta = (e: ItemDeVistaPrevia['estado']) => (items ?? []).filter((i) => i.estado === e)
  const repetidas = cuenta('repetida')
  const invalidas = cuenta('invalida')
  return (
    <div className="space-y-3" data-vista-banco>
      {/* LS124c · «Revisando…» y el resumen son el mismo <p role="status">: el resumen entra en el nodo que ya estaba y se anuncia. */}
      <p className={items ? 'cuerpo text-texto' : 'cuerpo-s text-texto-suave'} role="status">
        {items ? T.banco.resumen(cuenta('nueva').length, repetidas.length, invalidas.length) : T.banco.revisando}
      </p>
      {items && cuenta('nueva').length === 0 && <p className="cuerpo-s text-texto-suave">{T.banco.nadaNuevo}</p>}
      {items && total > MAXIMO_POR_PEDIDO && <p className="cuerpo-s text-texto-suave">{T.banco.muchas(MAXIMO_POR_PEDIDO)}</p>}
      {[
        { titulo: T.banco.repetidas, lista: repetidas, marca: 'data-repetida' },
        { titulo: T.banco.invalidas, lista: invalidas, marca: 'data-invalida' },
      ]
        .filter((g) => g.lista.length > 0)
        .map((g) => (
          <section key={g.marca} className="space-y-2">
            <h2 className="cuerpo-s font-bold text-texto">{g.titulo}</h2>
            <ul role="list" className="space-y-1 rounded-md border border-borde p-3">
              {g.lista.map((i) => (
                <li key={i.numero} className="cuerpo-s text-texto-suave" {...{ [g.marca]: '' }}>
                  <span className="font-semibold text-texto">{T.lugar(i.numero, i.nombre, i.tipo)}:</span> {i.motivo}
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  )
}
