'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { PlayCircle } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { EVENTO_EJEMPLO, useMateriaDeEjemplo } from '@/components/docente/materia-de-ejemplo'
import { PASO_CON_TU_MATERIA, RUTA_DE_MATERIAS, pasosDeLaDemo } from '@/lib/demo-pasos'
import { pedirJson } from '@/lib/pedir-json'
import { iniciarRecorrido } from '@/lib/recorrido'
import { DEMO as T } from '@/lib/textos'

/**
 * AN2 · La demo guiada. Se apoya en la materia de ejemplo de AG9 (lib/materia-de-ejemplo-server.ts):
 * materia, grupo con alumnos ficticios, una tarea y un diagnóstico con sus respuestas. Todo está
 * marcado `ejemplo`, así que no cuenta para el cupo ni para el embudo, no manda mails (los alumnos
 * ficticios no tienen email) y se borra con un clic. No llama a la IA.
 */

export const CLAVE_OFERTA = 'maestria:demo-oferta'
export const CLAVE_DEMO = 'maestria:demo'

function leer(clave: string): string | null {
  try {
    return window.localStorage.getItem(clave)
  } catch {
    return null
  }
}
function guardar(clave: string, valor: string) {
  try {
    window.localStorage.setItem(clave, valor)
  } catch {
    // Sin almacenamiento, la oferta vuelve a aparecer: no pasa nada grave.
  }
}

/** Crea el ejemplo si no está, arranca el recorrido y lleva a su primer paso. */
export function useDemo() {
  const router = useRouter()
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const arrancar = useCallback(async (): Promise<boolean> => {
    setCreando(true)
    setError(null)
    try {
      const estado = await pedirJson<{ disponible: boolean; ejemplos: { grupoId: number | null }[] }>('/api/teacher/ejemplo')
      if ('error' in estado || !estado.data.disponible) throw new Error('no disponible')
      let grupoId = estado.data.ejemplos[0]?.grupoId ?? null
      if (estado.data.ejemplos.length === 0) {
        const creado = await pedirJson<{ grupoId: number | null }>('/api/teacher/ejemplo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ area: 'matematica' }),
        })
        if ('error' in creado) throw new Error('no se creó')
        grupoId = creado.data.grupoId
      }
      guardar(CLAVE_DEMO, 'iniciada')
      window.dispatchEvent(new Event(EVENTO_EJEMPLO))
      const pasos = pasosDeLaDemo(grupoId)
      iniciarRecorrido(pasos)
      router.push(pasos[0].ruta)
      return true
    } catch {
      setError(T.oferta.noSePudo)
      return false
    } finally {
      setCreando(false)
    }
  }, [router])

  return { arrancar, creando, error }
}

/** El ítem «Ver la demo» del menú de la cuenta (sólo docentes). */
export function ItemVerLaDemo({ className }: { className?: string }) {
  const { arrancar } = useDemo()
  return (
    <DropdownMenuItem className={className} onSelect={() => void arrancar()} data-menu-demo>
      <PlayCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      <span>
        {T.menu}
        <span className="nota block text-texto-suave">{T.menuDetalle}</span>
      </span>
    </DropdownMenuItem>
  )
}

/**
 * En el inicio del docente: la primera vez ofrece la demo (descartable y recordado); cuando la demo ya
 * empezó y el ejemplo sigue ahí, ofrece seguir con la materia propia o borrar los datos de ejemplo.
 */
export function DemoGuiada() {
  const estado = useMateriaDeEjemplo()
  const router = useRouter()
  const reducido = useReducedMotion()
  const { arrancar, creando, error } = useDemo()
  const [descartada, setDescartada] = useState(true)
  const [iniciada, setIniciada] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [falloBorrar, setFalloBorrar] = useState(false)

  useEffect(() => {
    setDescartada(leer(CLAVE_OFERTA) === 'no')
    setIniciada(leer(CLAVE_DEMO) === 'iniciada')
  }, [estado])

  if (!estado?.disponible) return null
  const tieneEjemplo = estado.ejemplos.length > 0

  async function borrar() {
    setBorrando(true)
    setFalloBorrar(false)
    const res = await pedirJson('/api/teacher/ejemplo', { method: 'DELETE' })
    setBorrando(false)
    if ('error' in res) return setFalloBorrar(true)
    guardar(CLAVE_OFERTA, 'no')
    window.dispatchEvent(new Event(EVENTO_EJEMPLO))
  }

  function conTuMateria() {
    iniciarRecorrido([PASO_CON_TU_MATERIA])
    router.push(RUTA_DE_MATERIAS)
  }

  const animacion = {
    initial: reducido ? false : { opacity: 0, y: -4 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reducido ? 0 : 0.18 },
  } as const

  if (tieneEjemplo && iniciada) {
    return (
      <motion.section {...animacion} className="space-y-3 rounded-lg border border-borde bg-superficie-suave p-4" data-demo="fin">
        <h2 className="titulo-s text-texto">{T.fin.titulo}</h2>
        <p className="cuerpo-s text-texto-suave">{T.fin.detalle}</p>
        <div className="flex flex-wrap gap-2">
          <Boton onClick={conTuMateria}>{T.fin.conTuMateria}</Boton>
          <Boton variante="secundario" disabled={creando || borrando} onClick={() => void arrancar()}>
            {T.fin.verDeNuevo}
          </Boton>
          <Boton variante="secundario" disabled={borrando} onClick={() => void borrar()}>
            {borrando ? T.fin.borrando : T.fin.borrar}
          </Boton>
        </div>
        {(falloBorrar || error) && (
          <p className="nota text-flojo" role="alert">
            {falloBorrar ? T.fin.noSePudoBorrar : error}
          </p>
        )}
      </motion.section>
    )
  }

  if (!tieneEjemplo && !descartada) {
    return (
      <motion.section {...animacion} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-demo="oferta">
        <h2 className="titulo-s text-texto">{T.oferta.titulo}</h2>
        <p className="cuerpo-s max-w-prose text-texto-suave">{T.oferta.detalle}</p>
        <div className="flex flex-wrap gap-2">
          <Boton disabled={creando} onClick={() => void arrancar()}>
            {creando ? <Cargando /> : null}
            {creando ? T.oferta.armando : T.oferta.ver}
          </Boton>
          <Boton
            variante="secundario"
            disabled={creando}
            onClick={() => {
              guardar(CLAVE_OFERTA, 'no')
              setDescartada(true)
            }}
          >
            {T.oferta.ahoraNo}
          </Boton>
        </div>
        {error && (
          <p className="nota text-flojo" role="alert">
            {error}
          </p>
        )}
      </motion.section>
    )
  }
  return null
}
