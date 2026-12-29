'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { huboTraspasoReal, moverBorradoresDelInvitado } from '@/lib/traspaso-invitado'
import { PreguntaDelTraspaso, marcaVale } from '@/components/alumno/pregunta-del-traspaso'
import { EVENTO_RECUPERADO, MARCA_DE_RECUPERADO, valorDeLaMarca } from '@/components/portal/recuperado-del-portal'

/** Un traspaso colgado no puede quedar para siempre: a los 20 s se corta (como en «Mis aulas»). */
const TOPE_DEL_TRASPASO_MS = 20_000

/**
 * CX1 · La portada de un instituto, vista por una cuenta que todavía trae la cookie de un invitado: lo que practicó como invitada
 * pasa a su cuenta al montar (un solo `POST /api/student/guest/claim`, que es quien escribe: la portada, en el servidor, solo lee).
 * Con un reclamo hecho se vuelve a leer la página (para que «Seguí con…» y «Tenés N para repasar» salgan). La línea «Progreso recuperado»
 * no vive acá (al refrescar este componente se desmonta): se deja una marca en `sessionStorage` y `RecuperadoDelPortal` la muestra (CX6).
 * Si falla o no había nada, no muestra nada: lo practicado queda en el invitado y la próxima visita lo vuelve a intentar.
 */
export function TraspasoDelPortal({ slug }: { slug: string }) {
  const router = useRouter()
  const yaIntento = useRef(false)
  // CZ1 (C203): la cookie es de otra persona (el nombre no coincide con el de la cuenta): se pregunta antes de mover nada.
  const [pregunta, setPregunta] = useState<{ nombre: string | null; par: string | null } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const reclamar = useCallback(
    (confirmado: boolean) => {
      const corte = new AbortController()
      const temporizador = window.setTimeout(() => corte.abort(), TOPE_DEL_TRASPASO_MS)
      const init: RequestInit = confirmado
        ? { method: 'POST', signal: corte.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmado: true }) }
        : { method: 'POST', signal: corte.signal }
      return fetch('/api/student/guest/claim', init)
        .then(async (res) => {
          if (res.status === 409) {
            const cuerpo = (await res.json().catch(() => null)) as { reason?: unknown; nombre?: unknown; par?: unknown } | null
            if (cuerpo?.reason === 'preguntar') {
              const par = typeof cuerpo.par === 'string' ? cuerpo.par : null
              // «No soy …» ya dicho en esta sesión PARA ESTE PAR (la misma invitada y la misma cuenta): no se vuelve a preguntar. Otra cuenta, sí.
              if (!marcaVale(par)) setPregunta({ nombre: typeof cuerpo.nombre === 'string' ? cuerpo.nombre : null, par })
              return
            }
          }
          if (!res.ok) throw new Error(`claim ${res.status}`)
          const data = await res.json()
          // CX (integración): un invitado con materia pero sin intentos (solo el diagnóstico, por ejemplo) igual se reclamó: su materia ya
          // es de la cuenta, así que la portada se vuelve a leer para que «Seguí con…» salga. La línea solo cuenta un traspaso con intentos o grupos.
          if ((data as { claimed?: unknown } | null)?.claimed !== true) return
          moverBorradoresDelInvitado(data)
          setPregunta(null)
          if (huboTraspasoReal(data)) marcarRecuperado(slug)
          router.refresh()
        })
        .catch(() => undefined) // nada que recuperar es lo normal; nunca se molesta a la alumna
        .finally(() => {
          window.clearTimeout(temporizador)
          setOcupado(false)
        })
    },
    [router, slug],
  )

  useEffect(() => {
    if (yaIntento.current) return
    yaIntento.current = true
    void reclamar(false)
    // Sin limpieza: en StrictMode el efecto corre dos veces y el ref evita el segundo POST; cancelar el primero lo dejaría sin respuesta.
  }, [reclamar])

  if (!pregunta) return null
  return (
    <PreguntaDelTraspaso
      nombre={pregunta.nombre}
      par={pregunta.par}
      ocupado={ocupado}
      className="mx-0"
      alConfirmar={() => {
        setOcupado(true)
        void reclamar(true)
      }}
      alNegar={() => setPregunta(null)}
    />
  )
}

/** Antes del `refresh`: sin esto la línea se perdería con el desmontaje. */
function marcarRecuperado(slug: string) {
  try {
    window.sessionStorage.setItem(MARCA_DE_RECUPERADO, valorDeLaMarca(slug))
    window.dispatchEvent(new Event(EVENTO_RECUPERADO))
  } catch {
    // sin sessionStorage: el traspaso igual se hizo, solo falta la línea
  }
}
