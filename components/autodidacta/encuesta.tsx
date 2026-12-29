'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { TildeElegido } from '@/components/sistema/tilde-elegido'
import { Campo } from '@/components/sistema/campo'
import { pedirJson } from '@/lib/pedir-json'
import { COMENTARIO_MAX, RECOMENDARIA, type Momento, type Recomendaria } from '@/lib/opiniones'
import { ENCUESTA as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/** L41 · Contestadas o cerradas en esta pestaña: el layout no se vuelve a leer al navegar y su lectura queda vieja. */
const resueltas = new Set<string>()
/** Para los tests: cada uno arranca sin ninguna. */
export function olvidarEncuestasResueltas() {
  resueltas.clear()
}

/**
 * BR4 · La encuesta de «Me preparo solo». Una tarjeta que no bloquea nada y se puede cerrar: después de la 2.ª práctica
 * o TP («¿Te sirvió?») y junto a «¿Cómo te fue?» (post examen). Pregunta al servidor si le toca (una sola vez por materia
 * y momento; sin la migración 072, nunca); si la cierran, el servidor lo anota y no vuelve. La región de estado siempre
 * está montada para que el «Gracias» se anuncie.
 */
export function Encuesta({ materiaId, momento, className, inicial }: { materiaId: number; momento: Momento; className?: string; /** CI5 · Si le toca, leído en el servidor: la tarjeta nace dibujada y no empuja lo de abajo. Sin esto, lo pregunta al montar como siempre. */ inicial?: boolean }) {
  const id = useId()
  const clave = `${materiaId}:${momento}`
  const [pendiente, setPendiente] = useState(() => (inicial === true && resueltas.has(clave) ? false : (inicial ?? false)))
  const [estado, setEstado] = useState<'preguntando' | 'enviado' | 'cerrado'>('preguntando')
  const [puntaje, setPuntaje] = useState<number | null>(null)
  const [recomendaria, setRecomendaria] = useState<Recomendaria | null>(null)
  const [comentario, setComentario] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(false)
  const aviso = useRef<HTMLParagraphElement>(null)
  const url = `/api/autodidacta/${materiaId}/opinion`

  const yaSabe = inicial !== undefined
  useEffect(() => {
    if (yaSabe) return
    let vigente = true
    void pedirJson<{ pendiente: boolean }>(`${url}?momento=${momento}`).then((res) => {
      if (vigente && !('error' in res)) setPendiente(res.data.pendiente === true)
    })
    return () => {
      vigente = false
    }
  }, [url, momento, yaSabe])

  async function guardar(cuerpo: Record<string, unknown>) {
    setEnviando(true)
    setError(false)
    const res = await pedirJson<{ ok: boolean }>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ momento, ...cuerpo }) })
    setEnviando(false)
    if ('error' in res) {
      setError(true)
      return false
    }
    resueltas.add(clave)
    return true
  }

  async function enviar() {
    if (puntaje === null) return
    const ok = await guardar({ puntaje, ...(momento === 'segunda_practica' && recomendaria ? { recomendaria } : {}), ...(comentario.trim() ? { comentario: comentario.trim() } : {}) })
    if (ok) setEstado('enviado')
  }

  async function cerrar() {
    const ok = await guardar({ cerrada: true })
    // Si no se pudo anotar el cierre, la tarjeta sigue ahí con el error: no desaparece en silencio.
    if (ok) setEstado('cerrado')
  }

  // Al enviar o cerrar, la tarjeta desaparece: el foco pasa al aviso, que queda en su lugar.
  useEffect(() => {
    if (estado !== 'preguntando') aviso.current?.focus()
  }, [estado])

  const textos = momento === 'segunda_practica' ? T.segundaPractica : T.postExamen

  return (
    <div className={className} data-encuesta={momento}>
      {/* La región viva sigue montada: el aviso se anuncia al aparecer. */}
      <div role="status">
        {pendiente && estado !== 'preguntando' && (
          <p ref={aviso} tabIndex={-1} className="cuerpo-s text-texto">
            {estado === 'enviado' ? T.gracias : T.cerrada}
          </p>
        )}
      </div>
      {pendiente && estado === 'preguntando' && (
        <section aria-labelledby={`${id}-titulo`} className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <h2 id={`${id}-titulo`} className="titulo-m text-texto">
            {textos.titulo}
          </h2>
          {/* BR14 · El grupo se llama con la pregunta y la escala («¿Te sirvieron estas prácticas? 1 = poco · 5 = mucho»); cada botón dice «N de 5». */}
          <fieldset className="space-y-2" aria-labelledby={`${id}-titulo ${id}-escala`}>
            <legend id={`${id}-escala`} className="nota text-texto-suave">
              {T.puntajeAyuda}
            </legend>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <Boton key={n} variante={puntaje === n ? 'principal' : 'secundario'} aria-pressed={puntaje === n} aria-label={T.puntaje(n)} className="relative min-h-11 min-w-11" onClick={() => setPuntaje(n)}>
                  <TildeElegido elegido={puntaje === n} enEsquina />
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
                  <Boton key={r} className="min-h-11" variante={recomendaria === r ? 'principal' : 'secundario'} aria-pressed={recomendaria === r} onClick={() => setRecomendaria(r)}>
                    <TildeElegido elegido={recomendaria === r} />
                    {T.segundaPractica.opciones[r]}
                  </Boton>
                ))}
              </div>
            </fieldset>
          )}
          <Campo autoComplete="off"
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
