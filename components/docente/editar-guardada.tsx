'use client'

import { useId, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { AvisoDeClave } from '@/components/docente/aviso-de-clave'
import { pedirJson } from '@/lib/pedir-json'
import type { CambiosDeLaGuardada } from '@/lib/banco-guardadas'
import { BANCO_GUARDADAS as T } from '@/lib/textos'
import { errorParaMostrar } from '@/lib/sesion-vencida'

const CAMPO = 'min-h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 py-2 cuerpo-s text-texto'

/** Lo que el formulario sabe cambiar de cada tipo; el servidor vuelve a validar todo. */
export function cambiosDelFormulario(
  tipo: string,
  f: { enunciado: string; explicacion: string; opciones: string[]; unica: number; varias: number[]; verdadero: boolean; numero: string; aceptadas: string },
): CambiosDeLaGuardada {
  const base: CambiosDeLaGuardada = { enunciado: f.enunciado, explicacion: f.explicacion }
  if (tipo === 'multiple_choice' || tipo === 'missing_word') return { ...base, opciones: f.opciones, correcta: f.unica }
  if (tipo === 'multiple_response') return { ...base, opciones: f.opciones, correcta: f.varias }
  if (tipo === 'true_false') return { ...base, correcta: f.verdadero }
  if (tipo === 'numeric') return { ...base, correcta: numeroDelCampo(f.numero) ?? Number.NaN }
  if (tipo === 'short_answer') return { ...base, correcta: f.aceptadas.split('\n').map((x) => x.trim()).filter(Boolean) }
  return base
}

type CamposDelFormulario = Parameters<typeof cambiosDelFormulario>[1]

/**
 * CN4 · La pregunta que arma el formulario ahora: la original con lo editado encima.
 * Sirve para avisar en vivo (avisosDeClave); no es lo que se guarda.
 */
export function preguntaDelFormulario(tipo: string, original: Record<string, unknown>, f: CamposDelFormulario): Record<string, unknown> {
  const c = cambiosDelFormulario(tipo, f)
  const r: Record<string, unknown> = { ...original, question: c.enunciado, explanation: c.explicacion }
  if (c.opciones !== undefined) r.options = c.opciones
  if (c.correcta !== undefined) {
    if (tipo === 'multiple_response') r.correctAnswers = c.correcta
    else if (tipo === 'short_answer') r.acceptedAnswers = c.correcta
    else r.correctAnswer = c.correcta
  }
  return r
}

/** El número escrito en el campo, o null si está vacío o no es un número. */
export function numeroDelCampo(texto: string): number | null {
  if (texto.trim() === '') return null
  const n = Number(texto.trim().replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Deja sólo lo que cambió respecto de la pregunta original (así editar el enunciado no toca la respuesta ni la fracción). */
export function soloLoQueCambio(cambios: CambiosDeLaGuardada, original: Record<string, unknown>): CambiosDeLaGuardada {
  const antes: Record<keyof CambiosDeLaGuardada, unknown> = {
    enunciado: original.question,
    explicacion: original.explanation ?? '',
    opciones: original.options,
    correcta: original.correctAnswers ?? original.acceptedAnswers ?? original.correctAnswer,
  }
  const r: Record<string, unknown> = {}
  for (const k of Object.keys(cambios) as (keyof CambiosDeLaGuardada)[]) {
    if (!igual(cambios[k], antes[k])) r[k] = cambios[k]
  }
  return r as CambiosDeLaGuardada
}

/**
 * AP3 · Editar una pregunta guardada en el banco. Cambia sólo la copia del
 * banco: las tareas que ya usaron la pregunta no se tocan (se dice en el diálogo).
 */
export function EditarGuardada({
  id,
  pregunta,
  onCerrar,
  onGuardada,
}: {
  id: number
  pregunta: Record<string, unknown>
  onCerrar: () => void
  onGuardada: () => void
}) {
  const tipo = String(pregunta.type)
  const [enunciado, setEnunciado] = useState(String(pregunta.question ?? ''))
  const [explicacion, setExplicacion] = useState(String(pregunta.explanation ?? ''))
  const [opciones, setOpciones] = useState<string[]>(Array.isArray(pregunta.options) ? pregunta.options.map(String) : [])
  const [unica, setUnica] = useState(Number(pregunta.correctAnswer) || 0)
  const [varias, setVarias] = useState<number[]>(Array.isArray(pregunta.correctAnswers) ? (pregunta.correctAnswers as number[]) : [])
  const [verdadero, setVerdadero] = useState(pregunta.correctAnswer === true)
  const [numero, setNumero] = useState(String(pregunta.correctAnswer ?? '').replace('.', ','))
  const [aceptadas, setAceptadas] = useState(Array.isArray(pregunta.acceptedAnswers) ? pregunta.acceptedAnswers.map(String).join('\n') : '')
  const grupo = useId()
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const conOpciones = tipo === 'multiple_choice' || tipo === 'missing_word' || tipo === 'multiple_response'
  const soloTexto = !conOpciones && !['true_false', 'numeric', 'short_answer'].includes(tipo)

  const numeroMalo = tipo === 'numeric' && numeroDelCampo(numero) === null

  async function guardar() {
    if (numeroMalo) return
    const cambios = soloLoQueCambio(cambiosDelFormulario(tipo, { enunciado, explicacion, opciones, unica, varias, verdadero, numero, aceptadas }), pregunta)
    if (Object.keys(cambios).length === 0) {
      onCerrar()
      return
    }
    setGuardando(true)
    setError(null)
    const r = await pedirJson(`/api/teacher/banco/guardadas/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cambios),
    })
    setGuardando(false)
    if ('error' in r) {
      setError(errorParaMostrar(r, T.noSePudoEditar))
      return
    }
    onGuardada()
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <DialogTitle className="text-texto">{T.editarTitulo}</DialogTitle>
        <DialogDescription className="text-texto-suave">{T.editarAviso}</DialogDescription>

        <AvisoDeClave pregunta={preguntaDelFormulario(tipo, pregunta, { enunciado, explicacion, opciones, unica, varias, verdadero, numero, aceptadas })} numero={1} />

        <label className="block space-y-1">
          <span className="nota font-semibold text-texto">{T.enunciado}</span>
          <textarea autoComplete="off" className={CAMPO} rows={3} maxLength={2000} value={enunciado} onChange={(e) => setEnunciado(e.target.value)} />
        </label>

        {conOpciones && (
          <fieldset className="space-y-2">
            <legend className="nota mb-1 font-semibold text-texto">{tipo === 'multiple_response' ? T.opcionesVarias : T.opcionesUna}</legend>
            {opciones.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                {tipo === 'multiple_response' ? (
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-[var(--accion)]"
                    aria-label={T.sonCorrectas(i + 1)}
                    checked={varias.includes(i)}
                    onChange={(e) => setVarias(e.target.checked ? [...varias, i] : varias.filter((x) => x !== i))}
                  />
                ) : (
                  <input type="radio" name={`${grupo}-correcta`} className="size-5 shrink-0 accent-[var(--accion)]" aria-label={T.esLaCorrecta(i + 1)} checked={unica === i} onChange={() => setUnica(i)} />
                )}
                <input autoComplete="off" className={CAMPO} aria-label={T.opcion(i + 1)} maxLength={500} value={o} onChange={(e) => setOpciones(opciones.map((x, j) => (j === i ? e.target.value : x)))} />
              </div>
            ))}
          </fieldset>
        )}

        {tipo === 'true_false' && (
          <fieldset className="cuerpo-s flex gap-4 text-texto">
            <legend className="nota mb-1 font-semibold">{T.respuestaCorrecta}</legend>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name={`${grupo}-vf`} className="size-5 accent-[var(--accion)]" checked={verdadero} onChange={() => setVerdadero(true)} />
              {T.verdadero}
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name={`${grupo}-vf`} className="size-5 accent-[var(--accion)]" checked={!verdadero} onChange={() => setVerdadero(false)} />
              {T.falso}
            </label>
          </fieldset>
        )}

        {tipo === 'numeric' && (
          <label className="block space-y-1">
            <span className="nota font-semibold text-texto">{T.respuestaCorrecta}</span>
            <input autoComplete="off" className={CAMPO} inputMode="decimal" maxLength={30} aria-required="true" aria-invalid={numeroMalo} value={numero} onChange={(e) => setNumero(e.target.value)} />
            {numeroMalo && (
              <span className="nota text-flojo" role="alert">
                {T.numeroInvalido}
              </span>
            )}
          </label>
        )}

        {tipo === 'short_answer' && (
          <label className="block space-y-1">
            <span className="nota font-semibold text-texto">{T.respuestasAceptadas}</span>
            <textarea autoComplete="off" className={CAMPO} rows={3} maxLength={2000} value={aceptadas} onChange={(e) => setAceptadas(e.target.value)} />
          </label>
        )}

        {soloTexto && <p className="nota text-texto-suave">{T.soloTexto}</p>}

        <label className="block space-y-1">
          <span className="nota font-semibold text-texto">{T.explicacion}</span>
          <textarea autoComplete="off" className={CAMPO} rows={2} maxLength={2000} value={explicacion} onChange={(e) => setExplicacion(e.target.value)} />
        </label>

        <p className="nota text-flojo" role="alert" hidden={!error}>
          {error}
        </p>
        <div className="flex flex-wrap gap-2">
          <Boton disabled={guardando || numeroMalo} onClick={() => void guardar()}>
            {guardando ? T.guardando : T.guardar2}
          </Boton>
          <Boton variante="secundario" onClick={onCerrar}>
            {T.cancelar}
          </Boton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
