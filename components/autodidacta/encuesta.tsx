'use client'

import { useEffect, useId, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { pedirJson } from '@/lib/pedir-json'
import { COMENTARIO_MAX, RECOMENDARIA, type Momento, type Recomendaria } from '@/lib/opiniones'
import { ENCUESTA as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * BR4 · La encuesta de «Me preparo solo». Una tarjeta que no bloquea nada y se puede cerrar: después de la 2.ª práctica
 * o TP («¿Te sirvió?») y junto a «¿Cómo te fue?» (post examen). Pregunta al servidor si le toca (una sola vez por materia
 * y momento; sin la migración 072, nunca); si la cierran, el servidor lo anota y no vuelve. La región de estado siempre
 * está montada para que el «Gracias» se anuncie.
 */
export function Encuesta({ materiaId, momento, className }: { materiaId: number; momento: Momento; className?: string }) {
  const id = useId()
  const [pendiente, setPendiente] = useState(false)
  const [estado, setEstado] = useState<'preguntando' | 'enviado' | 'cerrado'>('preguntando')
  const [puntaje, setPuntaje] = useState<number | null>(null)
  const [recomendaria, setRecomendaria] = useState<Recomendaria | null>(null)
  const [comentario, setComentario] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(false)
  const url = `/api/autodidacta/${materiaId}/opinion`

  useEffect(() => {
    let vigente = true
    void pedirJson<{ pendiente: boolean }>(`${url}?momento=${momento}`).then((res) => {
      if (vigente && !('error' in res)) setPendiente(res.data.pendiente === true)
    })
    return () => {
      vigente = false
    }
  }, [url, momento])

  async function guardar(cuerpo: Record<string, unknown>) {
    setEnviando(true)
    setError(false)
    const res = await pedirJson<{ ok: boolean }>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ momento, ...cuerpo }) })
    setEnviando(false)
    if ('error' in res) {
      setError(true)
      return false
    }
    return true
  }

  async function enviar() {
    if (puntaje === null) return
    const ok = await guardar({ puntaje, ...(momento === 'segunda_practica' && recomendaria ? { recomendaria } : {}), ...(comentario.trim() ? { comentario: comentario.trim() } : {}) })
    if (ok) setEstado('enviado')
  }

  async function cerrar() {
    // Se cierra enseguida: si el aviso de cierre no llega, a lo sumo vuelve a aparecer otro día.
    setEstado('cerrado')
    await guardar({ cerrada: true })
  }

  const textos = momento === 'segunda_practica' ? T.segundaPractica : T.postExamen

  return (
    <div role="status" className={className} data-encuesta={momento}>
      {pendiente && estado === 'enviado' && <p className="cuerpo-s text-texto">{T.gracias}</p>}
      {pendiente && estado === 'preguntando' && (
        <section aria-labelledby={`${id}-titulo`} className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <h2 id={`${id}-titulo`} className="titulo-m text-texto">
            {textos.titulo}
          </h2>
          <fieldset className="space-y-2">
            <legend className="nota text-texto-suave">{T.puntajeAyuda}</legend>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <Boton key={n} variante={puntaje === n ? 'principal' : 'secundario'} aria-pressed={puntaje === n} aria-label={T.puntaje(n)} className="min-w-11" onClick={() => setPuntaje(n)}>
                  {n}
                </Boton>
              ))}
            </div>
          </fieldset>
          {momento === 'segunda_practica' && (
            <fieldset className="space-y-2">
              <legend className="cuerpo-s font-semibold text-texto">{T.segundaPractica.recomendarias}</legend>
              <div className="flex flex-wrap gap-2">
                {RECOMENDARIA.map((r) => (
                  <Boton key={r} variante={recomendaria === r ? 'principal' : 'secundario'} aria-pressed={recomendaria === r} onClick={() => setRecomendaria(r)}>
                    {T.segundaPractica.opciones[r]}
                  </Boton>
                ))}
              </div>
            </fieldset>
          )}
          <Campo
            id={`${id}-comentario`}
            multilinea
            rows={3}
            maxLength={COMENTARIO_MAX}
            etiqueta={momento === 'segunda_practica' ? T.segundaPractica.cambiarias : T.comentarioEtiqueta}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
          />
          <div className={cn('flex flex-wrap gap-2')}>
            <Boton disabled={puntaje === null || enviando} onClick={() => void enviar()}>
              {enviando ? T.enviando : T.enviar}
            </Boton>
            <Boton variante="secundario" disabled={enviando} onClick={() => void cerrar()}>
              {T.cerrar}
            </Boton>
          </div>
          {error && (
            <p role="alert" className="cuerpo-s text-flojo">
              {T.noSePudo}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
