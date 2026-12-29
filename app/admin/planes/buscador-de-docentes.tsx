'use client'

import { useState, type ReactNode } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { PLANES_ADMIN as T } from '@/lib/textos'

const ID = 'buscar-docente'
/** Sin acentos ni mayúsculas. */
const plano = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * C532 · El buscador de /admin/planes. Filtra en el navegador: el nombre o el mail no van a la URL ni a los logs.
 * Las filas que no coinciden se ocultan sin desmontarse, para no perder un formulario a medio llenar.
 */
export function BuscadorDeDocentes({ filas }: { filas: { id: string; buscable: string; contenido: ReactNode }[] }) {
  const [q, setQ] = useState('')
  const buscado = plano(q.trim())
  const coincide = (buscable: string) => !buscado || plano(buscable).includes(buscado)
  const ninguno = !filas.some((f) => coincide(f.buscable))

  return (
    <>
      <div role="search">
        <Campo id={ID} etiqueta={T.buscar} type="search" value={q} autoComplete="off" enterKeyHint="search" onChange={(e) => setQ(e.target.value)} />
      </div>
      <div role="status" aria-live="polite" className="empty:sr-only">
        {ninguno && <p className="cuerpo-s text-texto-suave">{T.sinResultados(q.trim())}</p>}
      </div>
      {ninguno && (
        <Boton
          variante="terciario"
          onClick={() => {
            setQ('')
            document.getElementById(ID)?.focus()
          }}
        >
          {T.verTodos}
        </Boton>
      )}
      <ul role="list" className="space-y-3">
        {filas.map((f) => (
          <li key={f.id} hidden={!coincide(f.buscable)} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
            {f.contenido}
          </li>
        ))}
      </ul>
    </>
  )
}
