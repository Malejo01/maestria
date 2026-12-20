'use client'

import { useEffect, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { pedirJson } from '@/lib/pedir-json'
import { CURSOS_INSTITUTO } from '@/lib/textos'

const T = CURSOS_INSTITUTO.consentimiento

/**
 * BZ2 · La casilla del CURSO, en la materia que está en un curso del instituto: el consentimiento hacia la docente del curso, con un
 * texto que la nombra y dice EXACTAMENTE lo que ella ve. Arranca SIN marcar (sumarse no comparte nada). Debajo, «Dejar de compartir» y
 * «Salir del curso» (suelta la materia; sus resultados siguen siendo suyos). Fuera de un curso, o con los cursos apagados, no dibuja nada.
 *
 * No es la casilla de BR3 (`CompartirConProfe`, hacia el admin): esa no se muestra en una materia de un curso.
 */
export function CompartirConElDocente({ materiaId }: { materiaId: number }) {
  const url = `/api/autodidacta/${materiaId}/curso`
  const [curso, setCurso] = useState<{ nombre: string; docente: string; compartir: boolean; activo: boolean } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [confirmandoSalida, setConfirmandoSalida] = useState(false)
  const avisoRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    let vigente = true
    void pedirJson<{ curso: { nombre: string; docente: string; activo?: boolean } | null; compartir?: boolean }>(url).then((res) => {
      if (vigente && !('error' in res) && res.data.curso) setCurso({ ...res.data.curso, activo: res.data.curso.activo !== false, compartir: res.data.compartir === true })
    })
    return () => {
      vigente = false
    }
  }, [url])

  async function cambiar(compartir: boolean) {
    if (!curso || guardando || curso.compartir === compartir) return
    setGuardando(true)
    setError(false)
    setAviso(null)
    const res = await pedirJson<{ compartir: boolean }>(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ compartir }) })
    setGuardando(false)
    if ('error' in res) return setError(true)
    setCurso({ ...curso, compartir: res.data.compartir })
    setAviso(res.data.compartir ? T.avisoSi : T.avisoNo)
    avisoRef.current?.focus()
  }

  async function salir() {
    setGuardando(true)
    setError(false)
    const res = await pedirJson<{ ok: true }>(url, { method: 'DELETE' })
    setGuardando(false)
    setConfirmandoSalida(false)
    if ('error' in res) return setError(true)
    setCurso(null)
    setAviso(T.avisoSalio)
  }

  return (
    <div data-compartir-con-el-docente>
      {curso && (
        <section aria-labelledby={`curso-${materiaId}`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <h2 id={`curso-${materiaId}`} className="titulo-m text-texto">{T.titulo(curso.nombre)}</h2>
          {curso.activo ? (
            <>
              <p id={`curso-${materiaId}-texto`} className="cuerpo-s text-texto">{T.texto(curso.docente, curso.nombre)}</p>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-[var(--accion)]"
                  checked={curso.compartir}
                  disabled={guardando}
                  aria-describedby={`curso-${materiaId}-texto`}
                  onChange={(e) => void cambiar(e.target.checked)}
                />
                <span className="cuerpo-s font-semibold text-texto">{T.casilla}</span>
              </label>
              <p className="nota text-texto-suave">{curso.compartir ? T.estaCompartiendo : T.noEstaCompartiendo}</p>
            </>
          ) : (
            <p className="cuerpo-s text-texto">{T.sinDocente}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {curso.activo && curso.compartir && (
              <Boton variante="secundario" disabled={guardando} onClick={() => void cambiar(false)}>
                {T.dejar}
              </Boton>
            )}
            <Boton variante="secundario" disabled={guardando} onClick={() => setConfirmandoSalida(true)}>
              {T.salir}
            </Boton>
          </div>
          {error && (
            <p role="alert" className="cuerpo-s text-flojo">
              {T.error}
            </p>
          )}
        </section>
      )}
      <p ref={avisoRef} tabIndex={-1} role="status" className="nota text-texto-suave empty:sr-only">
        {guardando ? T.guardando : aviso}
      </p>
      <ConfirmarAccion
        abierto={confirmandoSalida}
        titulo={T.salirTitulo(curso?.nombre ?? '')}
        detalle={T.salirDetalle}
        textoConfirmar={T.salirConfirmar}
        textoCancelar={T.cancelar}
        ocupado={guardando}
        alConfirmar={() => void salir()}
        alCancelar={() => setConfirmandoSalida(false)}
      />
    </div>
  )
}
