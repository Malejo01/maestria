'use client'

import { useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { pedirJson } from '@/lib/pedir-json'
import type { CambiosDeLaGuardada } from '@/lib/banco-guardadas'
import { BANCO_GUARDADAS as T } from '@/lib/textos'

const CAMPO = 'min-h-11 w-full rounded-md border border-borde-fuerte bg-superficie-tarjeta px-3 py-2 cuerpo-s text-texto'

/** Lo que el formulario sabe cambiar de cada tipo; el servidor vuelve a validar todo. */
export function cambiosDelFormulario(
  tipo: string,
  f: { enunciado: string; explicacion: string; opciones: string[]; unica: number; varias: number[]; verdadero: boolean; numero: string; aceptadas: string },
): CambiosDeLaGuardada {
  const base: CambiosDeLaGuardada = { enunciado: f.enunciado, explicacion: f.explicacion }
  if (tipo === 'multiple_choice' || tipo === 'missing_word') return { ...base, opciones: f.opciones, correcta: f.unica }
  if (tipo === 'multiple_response') return { ...base, opciones: f.opciones, correcta: f.varias }
  if (tipo === 'true_false') return { ...base, correcta: f.verdadero }
  if (tipo === 'numeric') return { ...base, correcta: Number(f.numero.trim().replace(',', '.')) }
  if (tipo === 'short_answer') return { ...base, correcta: f.aceptadas.split('\n').map((x) => x.trim()).filter(Boolean) }
  return base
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
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const conOpciones = tipo === 'multiple_choice' || tipo === 'missing_word' || tipo === 'multiple_response'
  const soloTexto = !conOpciones && !['true_false', 'numeric', 'short_answer'].includes(tipo)

  async function guardar() {
    setGuardando(true)
    setError(null)
    const r = await pedirJson(`/api/teacher/banco/guardadas/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cambiosDelFormulario(tipo, { enunciado, explicacion, opciones, unica, varias, verdadero, numero, aceptadas })),
    })
    setGuardando(false)
    if ('error' in r) {
      setError(r.error || T.noSePudoEditar)
      return
    }
    onGuardada()
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <DialogTitle className="titulo-m text-texto">{T.editarTitulo}</DialogTitle>
        <DialogDescription className="cuerpo-s text-texto-suave">{T.editarAviso}</DialogDescription>

        <label className="block space-y-1">
          <span className="nota font-semibold text-texto">{T.enunciado}</span>
          <textarea className={CAMPO} rows={3} maxLength={2000} value={enunciado} onChange={(e) => setEnunciado(e.target.value)} />
        </label>

        {conOpciones && (
          <fieldset className="space-y-2">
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
                  <input type="radio" name="correcta" className="size-5 shrink-0 accent-[var(--accion)]" aria-label={T.esLaCorrecta(i + 1)} checked={unica === i} onChange={() => setUnica(i)} />
                )}
                <input className={CAMPO} aria-label={T.opcion(i + 1)} maxLength={500} value={o} onChange={(e) => setOpciones(opciones.map((x, j) => (j === i ? e.target.value : x)))} />
              </div>
            ))}
          </fieldset>
        )}

        {tipo === 'true_false' && (
          <fieldset className="cuerpo-s flex gap-4 text-texto">
            <legend className="nota mb-1 font-semibold">{T.respuestaCorrecta}</legend>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="vf" className="size-5 accent-[var(--accion)]" checked={verdadero} onChange={() => setVerdadero(true)} />
              {T.verdadero}
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="vf" className="size-5 accent-[var(--accion)]" checked={!verdadero} onChange={() => setVerdadero(false)} />
              {T.falso}
            </label>
          </fieldset>
        )}

        {tipo === 'numeric' && (
          <label className="block space-y-1">
            <span className="nota font-semibold text-texto">{T.respuestaCorrecta}</span>
            <input className={CAMPO} inputMode="decimal" value={numero} onChange={(e) => setNumero(e.target.value)} />
          </label>
        )}

        {tipo === 'short_answer' && (
          <label className="block space-y-1">
            <span className="nota font-semibold text-texto">{T.respuestasAceptadas}</span>
            <textarea className={CAMPO} rows={3} value={aceptadas} onChange={(e) => setAceptadas(e.target.value)} />
          </label>
        )}

        {soloTexto && <p className="nota text-texto-suave">{T.soloTexto}</p>}

        <label className="block space-y-1">
          <span className="nota font-semibold text-texto">{T.explicacion}</span>
          <textarea className={CAMPO} rows={2} maxLength={2000} value={explicacion} onChange={(e) => setExplicacion(e.target.value)} />
        </label>

        <p className="nota text-flojo" role="alert" hidden={!error}>
          {error}
        </p>
        <div className="flex flex-wrap gap-2">
          <Boton disabled={guardando} onClick={() => void guardar()}>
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
