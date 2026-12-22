'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'
import { notaEnPantalla } from '@/lib/nota'
import { pedirJson } from '@/lib/pedir-json'
import { avisarQueCambioLoPendiente } from '@/lib/para-corregir'
import { idDelError, propsDeError } from '@/lib/campo-con-error'
import { LARGO_MAXIMO_DEVOLUCION, NIVELES, notaDeLosCriterios, type Correccion, type Nivel } from '@/lib/ensayo'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'
import { CODIGO_SESION_VENCIDA } from '@/lib/sesion-vencida'
import { ENSAYO, SESION_VENCIDA } from '@/lib/textos'

const T = ENSAYO.correcciones
const CAMPO = 'w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 py-2 cuerpo-s text-texto'

/** El borrador en pantalla: un nivel y una devolución por criterio, la nota y la devolución general. */
interface Borrador {
  niveles: (Nivel | '')[]
  devoluciones: string[]
  nota: string
  devolucion: string
}

function borradorDe(ensayo: EnsayoParaCorregir, s: Correccion | null): Borrador {
  return {
    niveles: ensayo.rubrica.map((_, i) => s?.criterios[i]?.nivel ?? ''),
    devoluciones: ensayo.rubrica.map((_, i) => s?.criterios[i]?.devolucion ?? ''),
    nota: s ? String(s.nota) : '',
    devolucion: s?.devolucion ?? '',
  }
}

/** BM2a · Una sugerencia que de verdad trae algo: criterios y nota. Una vacía o incompleta no cuenta como «sugerida». */
function haySugerencia(s: Correccion | null | undefined): s is Correccion {
  return Boolean(s) && Array.isArray(s?.criterios) && (s?.criterios.length ?? 0) > 0 && typeof s?.nota === 'number'
}

function TarjetaDeEnsayo({ ensayo, onConfirmada }: { ensayo: EnsayoParaCorregir; onConfirmada: (nota: number | null) => void }) {
  const [b, setB] = useState<Borrador>(() => borradorDe(ensayo, haySugerencia(ensayo.sugerencia) ? ensayo.sugerencia : null))
  const [sugerida, setSugerida] = useState(haySugerencia(ensayo.sugerencia))
  const [estado, setEstado] = useState<'quieto' | 'sugiriendo' | 'confirmando'>('quieto')
  const [error, setError] = useState<string | null>(null)
  // LS446 · Lo que se tocó (o lo que sugirió la IA) y todavía no se confirmó se pierde al irse: se avisa.
  const [inicial] = useState(() => JSON.stringify(b))
  // Sucio hasta que la confirmación salga bien (entonces la corrección se va de la lista): si falla, sigue el aviso.
  useCambiosSinGuardar(JSON.stringify(b) !== inicial)

  const nivelCompleto = b.niveles.every((n) => n !== '')
  const notaNumero = Number(b.nota.replace(',', '.'))
  const notaValida = b.nota.trim() !== '' && Number.isFinite(notaNumero) && notaNumero >= 0 && notaNumero <= 10
  // LS434 · La nota tiene su propia validación (0 a 10): vacía todavía no es un error, escrita y fuera de rango sí.
  const idNota = useId()
  const errorDeNota = b.nota.trim() !== '' && !notaValida ? T.notaInvalida : null

  const cambiarNivel = (i: number, n: Nivel) =>
    setB((prev) => {
      const niveles = prev.niveles.map((x, j) => (j === i ? n : x))
      // La nota sigue a los niveles mientras el docente no la haya tocado a mano.
      const completos = niveles.every((x) => x !== '')
      return { ...prev, niveles, nota: completos && (prev.nota === '' || sugerida) ? String(notaDeLosCriterios(niveles.map((nivel) => ({ nivel: nivel as Nivel })))) : prev.nota }
    })

  async function sugerir() {
    setEstado('sugiriendo')
    setError(null)
    const r = await pedirJson<{ sugerencia: Correccion }>(`/api/teacher/correcciones/${ensayo.respuestaId}/sugerir`, { method: 'POST' })
    setEstado('quieto')
    if ('error' in r || !haySugerencia(r.data.sugerencia)) return setError(T.noSePudoSugerir)
    setB(borradorDe(ensayo, r.data.sugerencia))
    setSugerida(true)
  }

  async function confirmar() {
    setEstado('confirmando')
    setError(null)
    const r = await pedirJson<{ nota?: number | null }>(`/api/teacher/correcciones/${ensayo.respuestaId}/confirmar`, {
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
    if ('error' in r) return setError(r.codigo === CODIGO_SESION_VENCIDA ? SESION_VENCIDA.sinGuardar : T.noSePudoConfirmar)
    avisarQueCambioLoPendiente()
    onConfirmada(typeof r.data?.nota === 'number' ? r.data.nota : null)
  }

  return (
    <article className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-ensayo={ensayo.respuestaId}>
      <header className="space-y-0.5">
        <h2 className="cuerpo-l text-texto">{ensayo.alumno}</h2>
        <p className="nota text-texto-suave">
          {ensayo.grupo} · {T.tarea(ensayo.tarea)}
        </p>
      </header>

      <section className="space-y-1">
        <h3 className="nota font-semibold text-texto">{T.consigna}</h3>
        <p className="cuerpo-s whitespace-pre-line text-texto">{ensayo.consigna}</p>
      </section>
      {ensayo.guia && (
        <section className="space-y-1">
          <h3 className="nota font-semibold text-texto">{T.guia}</h3>
          <p className="cuerpo-s whitespace-pre-line text-texto-suave">{ensayo.guia}</p>
        </section>
      )}
      <section className="space-y-1">
        <h3 className="nota font-semibold text-texto">{T.respuesta}</h3>
        <p className="cuerpo-s whitespace-pre-line rounded-md border border-borde bg-superficie-suave p-3 text-texto">{ensayo.respuesta}</p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="secundario" onClick={sugerir} disabled={estado !== 'quieto'}>
          <Sparkles className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {estado === 'sugiriendo' ? T.sugiriendo : T.sugerir}
        </Boton>
        {/* BM2a: el aviso sale sólo cuando hay una sugerencia, y no mientras se pide otra. */}
        {sugerida && estado === 'quieto' && <p className="nota text-texto-suave">{T.sugerida}</p>}
      </div>

      <ol role="list" className="space-y-3">
        {ensayo.rubrica.map((c, i) => (
          <li key={i} className="space-y-2 rounded-md border border-borde p-3">
            <fieldset className="space-y-2">
              <legend className="cuerpo-s font-semibold text-texto">{c.criterio}</legend>
              <div className="flex flex-wrap gap-2">
                {NIVELES.map((n) => (
                  <label key={n} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-borde-control px-3 cuerpo-s text-texto has-[:checked]:border-accion has-[:checked]:bg-superficie-suave">
                    <input type="radio" name={`nivel-${ensayo.respuestaId}-${i}`} value={n} checked={b.niveles[i] === n} onChange={() => cambiarNivel(i, n)} />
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
              setB((prev) => ({ ...prev, nota: e.target.value }))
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
      <Boton onClick={confirmar} disabled={estado !== 'quieto' || !nivelCompleto || !notaValida}>
        {estado === 'confirmando' ? T.confirmando : T.confirmar}
      </Boton>
    </article>
  )
}

/** Ronda W · W5 — La cola de ensayos para corregir. */
export function Correcciones({ inicial }: { inicial: EnsayoParaCorregir[] }) {
  const [ensayos, setEnsayos] = useState(inicial)
  const [aviso, setAviso] = useState<string | null>(null)
  const regionDelAviso = useRef<HTMLDivElement>(null)
  // BM2a · Al confirmar, la tarjeta desaparece: la confirmación (región siempre montada, así se anuncia) se lleva a la vista.
  useEffect(() => {
    if (aviso) regionDelAviso.current?.scrollIntoView?.({ block: 'nearest' })
  }, [aviso])
  const estadoDelAviso = (
    <div ref={regionDelAviso} role="status" data-aviso-de-correccion="">
      {aviso && <p className="cuerpo-s text-texto">{aviso}</p>}
    </div>
  )
  if (ensayos.length === 0) {
    return (
      <div className="space-y-2">
        {estadoDelAviso}
        <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      {estadoDelAviso}
      {ensayos.map((e) => (
        <TarjetaDeEnsayo
          key={e.respuestaId}
          ensayo={e}
          onConfirmada={(nota) => {
            setEnsayos((prev) => prev.filter((x) => x.respuestaId !== e.respuestaId))
            // La nota que quedó en el intento, con el mismo formato que las cortas («8,6 sobre 10»); sin ella (respuesta vieja), el aviso de siempre.
            setAviso(nota === null ? T.confirmada : T.confirmadaConNota(e.alumno, notaEnPantalla(nota)))
          }}
        />
      ))}
    </div>
  )
}
