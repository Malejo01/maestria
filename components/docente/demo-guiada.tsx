'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { PlayCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { EVENTO_EJEMPLO, useDemoEnCurso, useMateriaDeEjemplo } from '@/components/docente/materia-de-ejemplo'
import { PASO_CON_TU_MATERIA, RUTA_DE_MATERIAS, ofreceLaDemoEnHoy, pasosDeLaDemo } from '@/lib/demo-pasos'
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
/** El menú no pudo armar la demo: el inicio muestra el aviso (sessionStorage + evento, por si hay que navegar antes). */
export const CLAVE_FALLO_DEMO = 'maestria:demo-fallo'
export const EVENTO_FALLO_DEMO = 'maestria:demo-fallo'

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
  const router = useRouter()
  async function alElegir() {
    if (await arrancar()) return
    // Desde otra pantalla no se vería el error: se lleva al docente al inicio, donde se muestra.
    try {
      window.sessionStorage.setItem(CLAVE_FALLO_DEMO, '1')
    } catch {
      // Sin almacenamiento, el evento alcanza si ya está en el inicio.
    }
    window.dispatchEvent(new Event(EVENTO_FALLO_DEMO))
    router.push('/teacher')
  }
  return (
    <DropdownMenuItem className={className} onSelect={() => void alElegir()} data-menu-demo>
      <PlayCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      <span>
        {T.menu}
        <span className="nota block text-texto-suave">{T.menuDetalle}</span>
      </span>
    </DropdownMenuItem>
  )
}

interface PropsDeDemoGuiada {
  pasosHechos?: number | null
  /** EQB12.1: «Tus primeros pasos» todavía no dijo cuántos hay hechos: la oferta espera (si no, aparece y se va, y el texto grande se queda como LCP). */
  esperandoPasos?: boolean
}

/**
 * En el inicio del docente: la primera vez ofrece la demo (descartable y recordado); cuando la demo ya
 * empezó y el ejemplo sigue ahí, ofrece seguir con la materia propia o borrar los datos de ejemplo.
 */
export function DemoGuiada({ pasosHechos, esperandoPasos = false }: PropsDeDemoGuiada = {}) {
  const estado = useMateriaDeEjemplo()
  const reducido = useReducedMotion()
  const { arrancar, creando, error } = useDemo()
  const [descartada, setDescartada] = useState(true)
  const [falloDelMenu, setFalloDelMenu] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo se lee en el cliente, después de hidratar, y se vuelve a leer cuando cambia el estado de la materia de ejemplo
    setDescartada(leer(CLAVE_OFERTA) === 'no')
  }, [estado])

  useEffect(() => {
    const leerFallo = () => {
      try {
        if (window.sessionStorage.getItem(CLAVE_FALLO_DEMO)) {
          window.sessionStorage.removeItem(CLAVE_FALLO_DEMO)
          setFalloDelMenu(true)
        }
      } catch {
        // Sin almacenamiento no hay aviso diferido.
      }
    }
    leerFallo()
    window.addEventListener(EVENTO_FALLO_DEMO, leerFallo)
    return () => window.removeEventListener(EVENTO_FALLO_DEMO, leerFallo)
  }, [])


  const tieneEjemplo = (estado?.ejemplos.length ?? 0) > 0
  const animacion = {
    initial: reducido ? false : { opacity: 0, y: -4 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reducido ? 0 : 0.18 },
  } as const

  if (falloDelMenu) {
    return (
      <p role="alert" className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-4 text-flojo" data-demo="fallo">
        {T.oferta.noSePudo}
      </p>
    )
  }

  // AU6c: con 3 primeros pasos hechos la oferta ya no hace falta (la demo sigue en el menú).
  if (!esperandoPasos && estado?.disponible && !tieneEjemplo && !descartada && ofreceLaDemoEnHoy(pasosHechos)) {
    return (
      <motion.section {...animacion} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-demo="oferta">
        <h2 className="cuerpo-l text-texto">{T.oferta.titulo}</h2>
        <p className="cuerpo-s max-w-prose text-texto-suave">{T.oferta.detalle}</p>
        <div className="flex flex-wrap gap-2">
          {/* LS103: el texto de «armando» es largo (parte la línea en 390 px) y deshabilitado no baja la opacidad: se lee con el estilo tenue del sistema. */}
          <Boton
            disabled={creando}
            aria-busy={creando}
            onClick={() => void arrancar()}
            className={cn(
              'h-auto min-w-0 max-w-full shrink whitespace-normal text-left',
              creando && 'border border-accion-tenue-borde bg-accion-tenue text-texto hover:bg-accion-tenue disabled:border-accion-tenue-borde disabled:bg-accion-tenue disabled:text-texto',
            )}
          >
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

/**
 * Los botones de la demo dentro del aviso de ejemplo (un solo aviso, con un solo «borrar»): seguir con la
 * materia propia (volver a ver la demo está en el menú de la cuenta). AT4: sólo aparecen al final, cuando la
 * demo llegó a su último paso (o se cerró): con la demo a medias no se ofrece ni seguir ni borrar.
 */
export function AccionesDeLaDemo() {
  const router = useRouter()
  const aMedias = useDemoEnCurso()
  const [iniciada, setIniciada] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo se lee en el cliente, después de hidratar
    setIniciada(leer(CLAVE_DEMO) === 'iniciada')
  }, [])
  if (!iniciada || aMedias) return null
  return (
    <div className="space-y-2" data-demo="acciones">
      <p className="cuerpo-s font-semibold text-texto">{T.fin.titulo}</p>
      <div className="flex flex-wrap gap-2">
        <Boton
          onClick={() => {
            iniciarRecorrido([PASO_CON_TU_MATERIA])
            router.push(RUTA_DE_MATERIAS)
          }}
        >
          {T.fin.conTuMateria}
        </Boton>
      </div>
    </div>
  )
}
