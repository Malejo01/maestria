'use client'

import { useEffect, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'
import { CURSO_DEL_INSTITUTO } from '@/lib/textos'

/** L59 (K9) · ¿Este código es de un grupo de un curso del instituto? Hasta saberlo (o si falla), no. */
export function useEsGrupoDelCurso(codigo: string | null | undefined): boolean {
  const [codigos, setCodigos] = useState<string[]>([])
  // Sin código todavía no se pregunta nada.
  const hayCodigo = Boolean(codigo)
  useEffect(() => {
    if (!hayCodigo) return
    let vigente = true
    void pedirJson<{ codigos?: string[] }>('/api/teacher/grupos-del-curso').then((res) => {
      if (vigente && 'data' in res && Array.isArray(res.data?.codigos)) setCodigos(res.data.codigos)
    })
    return () => {
      vigente = false
    }
  }, [hayCodigo])
  return Boolean(codigo) && codigos.includes(codigo as string)
}

/** Va donde estaba el link `/aula/<código>`: el link del curso no se puede volver a leer (queda hasheado). */
export function MandarElLinkDelCurso() {
  return (
    <p className="cuerpo-s relative z-10 w-full max-w-prose text-texto" data-link-del-curso="">
      {CURSO_DEL_INSTITUTO.mandarElLinkDelCurso}
    </p>
  )
}
