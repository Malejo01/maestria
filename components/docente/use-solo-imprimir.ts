'use client'

import { useEffect, useState } from 'react'
import { useGruposDelCurso } from '@/components/docente/grupo-del-curso'
import { pedirJson } from '@/lib/pedir-json'
import { soloImprimirOExportar, type GrupoParaLaRegla } from '@/lib/solo-imprimir'

const NINGUNA: ReadonlySet<number> = new Set()

/** ux79 · Las materias donde el botón dice «Imprimir o exportar». Mientras se lee, ninguna; si no se pueden leer los grupos, todas las del instituto (nunca un «Mandar» que después rebota). */
export function useMateriasSoloImprimir(activo: boolean): ReadonlySet<number> {
  const materias = useGruposDelCurso(activo)?.materias
  const clave = activo ? (materias?.join(',') ?? '') : ''
  const [leidas, setLeidas] = useState<{ clave: string; solo: ReadonlySet<number> }>()
  useEffect(() => {
    if (!clave) return
    let vigente = true
    void pedirJson<{ classrooms?: GrupoParaLaRegla[] }>('/api/teacher/classrooms').then((res) => {
      const grupos = 'data' in res ? res.data.classrooms : undefined
      if (vigente) setLeidas({ clave, solo: new Set(clave.split(',').map(Number).filter((id) => soloImprimirOExportar(true, grupos ?? [], id))) })
    })
    return () => {
      vigente = false
    }
  }, [clave])
  return clave && leidas?.clave === clave ? leidas.solo : NINGUNA
}
