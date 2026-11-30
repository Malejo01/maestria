'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { MIS_GRUPOS } from '@/lib/textos'

const T = MIS_GRUPOS.diagnosticoAgosto

/**
 * El acceso al diagnóstico del 10/08, sólo para admin. Esa pantalla lee los
 * intentos de ese día de todos los docentes, así que a cualquier otro no se le
 * muestra (y la página y su API lo rechazan igual). Se pregunta al servidor:
 * la lista de admins es una variable de entorno que el navegador no ve.
 */
export function AccesoAlDiagnosticoDeAgosto() {
  const [admin, setAdmin] = useState(false)

  useEffect(() => {
    let vigente = true
    fetch('/api/teacher/diagnostic-report?acceso=1')
      .then((res) => (res.ok ? res.json() : { admin: false }))
      .then((datos) => vigente && setAdmin(datos?.admin === true))
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [])

  if (!admin) return null
  return (
    <Link
      href="/teacher/diagnostico"
      className="flex items-center justify-between gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 hover:border-borde-fuerte"
    >
      <span className="min-w-0">
        <span className="cuerpo-s block font-bold text-texto">{T.titulo}</span>
        <span className="nota block text-texto-suave">{T.detalle}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden="true" />
    </Link>
  )
}
