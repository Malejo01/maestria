'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { hrefDeArmarConTemas } from '@/lib/armar-desde-el-curso'
import { pedirJson } from '@/lib/pedir-json'
import { BANCO_EN_ARMAR, SEGUIMIENTO_CURSO } from '@/lib/textos'

const T = SEGUIMIENTO_CURSO.armar

/**
 * L13.2 (C344) · «Armar una tarea con estos temas»: prepara la materia de la docente con el programa del curso (el puente de L11-3)
 * y abre Armar con los temas tildados. No lee ni manda nada de las alumnas. Desde la sugerencia (`sugeridos`) lleva otro texto: en
 * la misma pantalla puede estar el de «Temas para reforzar», con otros temas.
 */
export function ArmarConTemas({ cursoId, curso, temas, idNota, sugeridos = false }: { cursoId: number; curso: string; temas: readonly string[]; idNota?: string; sugeridos?: boolean }) {
  const router = useRouter()
  const idNoLlega = useId()
  const preparando = useRef(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(false)
  // Si el botón se desmonta mientras prepara (Cambiar, Quitar, o se va la sección), la respuesta ya no navega.
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  async function armar() {
    if (preparando.current) return
    preparando.current = true
    setOcupado(true)
    setError(false)
    const res = await pedirJson<{ materiaId: number }>(`/api/teacher/institucion/cursos/${cursoId}/materia`, { method: 'POST' })
    if (!montado.current) return
    if ('error' in res) {
      preparando.current = false
      setOcupado(false)
      return setError(true)
    }
    // Queda ocupado hasta que cambia la pantalla: un segundo clic no vuelve a pedir.
    router.push(hrefDeArmarConTemas(res.data.materiaId, temas))
  }

  return (
    <div className="space-y-1" data-armar-con-temas>
      {/* `aria-disabled` y no `disabled`: el foco se queda en el botón mientras prepara y si falla. */}
      <Boton variante="secundario" aria-label={sugeridos ? T.botonSugeridosDe(curso) : T.botonDe(curso)} aria-describedby={idNota ? `${idNota} ${idNoLlega}` : idNoLlega} aria-disabled={ocupado} className="aria-disabled:cursor-default aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave aria-disabled:hover:border-borde aria-disabled:hover:bg-superficie-base aria-disabled:hover:text-texto-suave dark:aria-disabled:bg-superficie-base dark:aria-disabled:hover:bg-superficie-base" onClick={() => void armar()}>
        {sugeridos ? T.botonSugeridos : T.boton}
      </Boton>
      {/* C447: la tarea que se arma desde acá no llega al curso del instituto. */}
      <p id={idNoLlega} className="nota text-texto-suave">{T.notaNoLlega}</p>
      <p role="status" className="sr-only">{ocupado ? BANCO_EN_ARMAR.curso.preparando : ''}</p>
      {error && <p role="alert" className="cuerpo-s text-flojo">{BANCO_EN_ARMAR.curso.error}</p>}
    </div>
  )
}
