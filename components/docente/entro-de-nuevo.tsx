'use client'

import { useEffect, useState } from 'react'
import { UserRoundCheck } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { NOMBRE_REPETIDO } from '@/lib/textos'

const T = NOMBRE_REPETIDO.docente

interface Duplicado {
  classroomId: number
  grupo: string
  viejo: { memberId: number; nombre: string }
  nuevo: { memberId: number; nombre: string }
}

/**
 * BS0b2 · «{nombre} entró de nuevo: ¿es la misma persona?», en «Hoy» (todos los grupos de la docente) y en la página del grupo
 * (`classroomId`). **Unir** pasa las tareas, los intentos y el progreso de la entrada nueva a la de antes; **Son dos personas**
 * apaga el aviso para ese par. No dibuja nada si no hay pares, si falla la lectura o si falta la migración 075.
 */
export function EntroDeNuevo({ classroomId }: { classroomId?: number }) {
  const [lista, setLista] = useState<Duplicado[]>([])
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vigente = true
    const url = classroomId === undefined ? '/api/teacher/duplicados' : `/api/teacher/duplicados?classroomId=${classroomId}`
    void pedirJson<{ duplicados: Duplicado[] }>(url).then((r) => {
      if (vigente && 'data' in r && Array.isArray(r.data.duplicados)) setLista(r.data.duplicados)
    })
    return () => {
      vigente = false
    }
  }, [classroomId])

  async function resolver(d: Duplicado, accion: 'unir' | 'separar') {
    setOcupado(d.nuevo.memberId)
    setError(null)
    const r = await pedirJson<{ ok: boolean }>('/api/teacher/duplicados', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion, classroomId: d.classroomId, viejoMemberId: d.viejo.memberId, nuevoMemberId: d.nuevo.memberId }),
    })
    setOcupado(null)
    if (!('data' in r)) {
      setError(T.error)
      return
    }
    setLista((actual) => actual.filter((x) => x.nuevo.memberId !== d.nuevo.memberId))
    setAviso(accion === 'unir' ? T.unidos : T.separados)
  }

  if (lista.length === 0 && !aviso) return null
  return (
    <section aria-label={T.region} className="flex flex-col gap-2" data-entro-de-nuevo="">
      <ul role="list" className="flex flex-col gap-2">
        {lista.map((d) => (
          <li key={d.nuevo.memberId} className="flex flex-col gap-2 rounded-md border border-borde bg-superficie-tarjeta p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 gap-2">
              <UserRoundCheck className="mt-0.5 size-4 shrink-0 text-texto-suave" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              <div className="min-w-0">
                <p className="cuerpo-s break-words font-semibold text-texto">{T.titulo(d.nuevo.nombre)}</p>
                <p className="nota break-words text-texto-suave">{T.detalle(d.grupo)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Boton disabled={ocupado !== null} onClick={() => void resolver(d, 'unir')} aria-label={T.unirAria(d.nuevo.nombre)}>
                {T.unir}
              </Boton>
              <Boton variante="secundario" disabled={ocupado !== null} onClick={() => void resolver(d, 'separar')} aria-label={T.dosPersonasAria(d.nuevo.nombre)}>
                {T.dosPersonas}
              </Boton>
            </div>
          </li>
        ))}
      </ul>
      <p role="status" className="nota text-texto-suave">
        {aviso}
      </p>
      {error && (
        <p role="alert" className="nota text-flojo">
          {error}
        </p>
      )}
    </section>
  )
}
