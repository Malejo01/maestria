'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { hrefDeArmarConTemas } from '@/lib/armar-desde-el-curso'
import { pedirJson } from '@/lib/pedir-json'
import { BANCO_EN_ARMAR, SEGUIMIENTO_CURSO } from '@/lib/textos'

const T = SEGUIMIENTO_CURSO.armar

/**
 * L13.2 (C344) · «Armar una tarea con estos temas»: prepara la materia de la docente con el programa del curso (el puente de L11-3)
 * y abre Armar con los temas tildados. No lee ni manda nada de las alumnas.
 */
export function ArmarConTemas({ cursoId, curso, temas, idNota }: { cursoId: number; curso: string; temas: readonly string[]; idNota?: string }) {
  const router = useRouter()
  const preparando = useRef(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(false)

  async function armar() {
    if (preparando.current) return
    preparando.current = true
    setOcupado(true)
    setError(false)
    const res = await pedirJson<{ materiaId: number }>(`/api/teacher/institucion/cursos/${cursoId}/materia`, { method: 'POST' })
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
      <Boton variante="secundario" aria-label={ocupado ? BANCO_EN_ARMAR.curso.preparando : T.botonDe(curso)} aria-describedby={idNota} aria-disabled={ocupado} className="aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave" onClick={() => void armar()}>
        {ocupado ? BANCO_EN_ARMAR.curso.preparando : T.boton}
      </Boton>
      <p role="status" className="sr-only">{ocupado ? BANCO_EN_ARMAR.curso.preparando : ''}</p>
      {error && <p role="alert" className="cuerpo-s text-flojo">{BANCO_EN_ARMAR.curso.error}</p>}
    </div>
  )
}
