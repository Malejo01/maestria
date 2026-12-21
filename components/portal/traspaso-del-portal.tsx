'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { huboTraspasoReal } from '@/lib/traspaso-invitado'
import { TRASPASO_DE_INVITADO as T } from '@/lib/textos'

/** Un traspaso colgado no puede quedar para siempre: a los 20 s se corta (como en «Mis aulas»). */
const TOPE_DEL_TRASPASO_MS = 20_000

/**
 * CX1 · La portada de un instituto, vista por una cuenta que todavía trae la cookie de un invitado: lo que practicó como invitada
 * pasa a su cuenta al montar (un solo `POST /api/student/guest/claim`, que es quien escribe: la portada, en el servidor, solo lee).
 * Con un reclamo hecho se vuelve a leer la página (para que «Seguí con…» y «Tenés N para repasar» salgan) y una línea lo cuenta.
 * Si falla o no había nada, no muestra nada: lo practicado queda en el invitado y la próxima visita lo vuelve a intentar.
 */
export function TraspasoDelPortal() {
  const router = useRouter()
  const yaIntento = useRef(false)
  const [recuperado, setRecuperado] = useState(false)

  useEffect(() => {
    if (yaIntento.current) return
    yaIntento.current = true
    const corte = new AbortController()
    const temporizador = window.setTimeout(() => corte.abort(), TOPE_DEL_TRASPASO_MS)
    fetch('/api/student/guest/claim', { method: 'POST', signal: corte.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`claim ${res.status}`)
        return res.json()
      })
      .then((data) => {
        // CX (integración): un invitado con materia pero sin intentos (solo el diagnóstico, por ejemplo) igual se reclamó: su materia ya
        // es de la cuenta, así que la portada se vuelve a leer para que «Seguí con…» salga. La línea solo cuenta un traspaso con intentos o grupos.
        if ((data as { claimed?: unknown } | null)?.claimed !== true) return
        if (huboTraspasoReal(data)) setRecuperado(true)
        router.refresh()
      })
      .catch(() => setRecuperado(false)) // nada que recuperar es lo normal; nunca se molesta a la alumna
      .finally(() => window.clearTimeout(temporizador))
    // Sin limpieza: en StrictMode el efecto corre dos veces y el ref evita el segundo POST; cancelar el primero lo dejaría sin respuesta.
  }, [router])

  return (
    <div role="status" className="empty:sr-only">
      {recuperado && <p className="cuerpo-s text-texto">{T.detalle}</p>}
    </div>
  )
}
