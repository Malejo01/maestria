'use client'

import { useEffect, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'
import { CURSO_DEL_INSTITUTO } from '@/lib/textos'

/** L59 (K9) · Lo de la docente que es de un curso del instituto (GET /api/teacher/grupos-del-curso). */
export interface GruposDelCurso {
  codigos: string[]
  grupos: number[]
  materias: number[]
}

const NINGUNO: GruposDelCurso = { codigos: [], grupos: [], materias: [] }

/** undefined: todavía se está preguntando. Sin preguntar, o si falla, ninguno. */
export function useGruposDelCurso(preguntar: boolean): GruposDelCurso | undefined {
  const [leido, setLeido] = useState<GruposDelCurso>()
  useEffect(() => {
    if (!preguntar) return
    let vigente = true
    void pedirJson<Partial<GruposDelCurso>>('/api/teacher/grupos-del-curso').then((res) => {
      if (!vigente) return
      const d = 'data' in res ? res.data : undefined
      setLeido({ codigos: d?.codigos ?? [], grupos: d?.grupos ?? [], materias: d?.materias ?? [] })
    })
    return () => {
      vigente = false
    }
  }, [preguntar])
  return preguntar ? leido : NINGUNO
}

/** ¿Este código es de un grupo de un curso del instituto? undefined: todavía no se sabe, y no hay que mostrar nada para copiar. */
export function useEsGrupoDelCurso(codigo: string | null | undefined): boolean | undefined {
  const delCurso = useGruposDelCurso(Boolean(codigo))
  if (!codigo) return false
  return delCurso?.codigos.includes(codigo)
}

/** Va donde estaba el link `/aula/<código>`: el link del curso no se puede volver a leer (queda hasheado). */
export function MandarElLinkDelCurso() {
  return (
    <p className="cuerpo-s relative z-10 w-full max-w-prose text-texto" data-link-del-curso="">
      {CURSO_DEL_INSTITUTO.mandarElLinkDelCurso}
    </p>
  )
}
