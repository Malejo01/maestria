'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { demoEnCurso } from '@/lib/demo-pasos'
import { pedirJson } from '@/lib/pedir-json'
import { almacenDeSesion, EVENTO_RECORRIDO, leerRecorrido } from '@/lib/recorrido'
import { AREAS_DE_EJEMPLO, type AreaDeEjemplo } from '@/lib/materias-de-ejemplo'
import { MATERIA_DE_EJEMPLO as T } from '@/lib/textos'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

interface EstadoDelEjemplo {
  disponible: boolean
  ejemplos: { materiaId: number; materia: string; grupoId: number | null }[]
}

/** Avisa al resto del panel que el ejemplo cambió (para volver a leerlo). */
export const EVENTO_EJEMPLO = 'maestria:ejemplo'

/** V2 · Si la materia de ejemplo está disponible (la 045) y si el docente ya tiene una. */
export function useMateriaDeEjemplo() {
  const [estado, setEstado] = useState<EstadoDelEjemplo | null>(null)
  const leer = useCallback(async (v?: Vigencia) => {
    const res = await pedirJson<EstadoDelEjemplo>('/api/teacher/ejemplo')
    if (!sigueVigente(v)) return
    setEstado('error' in res ? { disponible: false, ejemplos: [] } : res.data)
  }, [])
  useCargaInicial(leer)
  useEffect(() => {
    const alCambiar = () => void leer()
    window.addEventListener(EVENTO_EJEMPLO, alCambiar)
    return () => window.removeEventListener(EVENTO_EJEMPLO, alCambiar)
  }, [leer])
  return estado
}

/** AT4 · ¿La demo guiada está a medias? Mientras sí, el aviso del ejemplo no ofrece seguir con lo propio ni borrar: eso va al final. */
export function useDemoEnCurso(): boolean {
  const [enCurso, setEnCurso] = useState(false)
  useEffect(() => {
    const leer = () => setEnCurso(demoEnCurso(leerRecorrido(almacenDeSesion())))
    leer()
    window.addEventListener(EVENTO_RECORRIDO, leer)
    return () => window.removeEventListener(EVENTO_RECORRIDO, leer)
  }, [])
  return enCurso
}

/**
 * V2 · "Probar con una materia de ejemplo" y el diálogo con las seis áreas.
 * Al elegir, se arma el ejemplo y se abre el grupo.
 */
export function ProbarConEjemplo() {
  const estado = useMateriaDeEjemplo()
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [creando, setCreando] = useState<AreaDeEjemplo | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!estado?.disponible || estado.ejemplos.length > 0) return null

  async function crear(area: AreaDeEjemplo) {
    setCreando(area)
    setError(null)
    const res = await pedirJson<{ materiaId: number; grupoId: number | null }>('/api/teacher/ejemplo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ area }),
    })
    setCreando(null)
    if ('error' in res) {
      setError(T.noSePudo)
      return
    }
    setAbierto(false)
    window.dispatchEvent(new Event(EVENTO_EJEMPLO))
    router.push(res.data.grupoId ? `/teacher/grupos/${res.data.grupoId}` : '/teacher?seccion=materias')
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
      >
        {T.probar}
      </button>
      <Dialog open={abierto} onOpenChange={(v) => !creando && setAbierto(v)}>
        <DialogContent className="max-w-lg">
          <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.detalle}</DialogDescription>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label={T.titulo}>
            {AREAS_DE_EJEMPLO.map((area) => (
              <Boton key={area} variante="secundario" disabled={creando !== null} onClick={() => crear(area)}>
                {creando === area ? T.creando : T.areas[area]}
              </Boton>
            ))}
          </div>
          {error && (
            <p className="cuerpo-s text-flojo" role="alert">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** V2 · Si el docente tiene un ejemplo: qué es, el link al grupo y "Borrar el ejemplo". */
export function AvisoDeEjemplo({ acciones }: { /** AN2: los botones de la demo, dentro de este mismo aviso. */ acciones?: ReactNode } = {}) {
  const estado = useMateriaDeEjemplo()
  const reducir = useReducedMotion()
  const demoAMedias = useDemoEnCurso()
  const [confirmando, setConfirmando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [falloAlBorrar, setFalloAlBorrar] = useState(false)
  const ejemplo = estado?.ejemplos[0]

  async function borrar() {
    setBorrando(true)
    setFalloAlBorrar(false)
    const res = await pedirJson('/api/teacher/ejemplo', { method: 'DELETE' })
    setBorrando(false)
    // LS336: si el servidor falló, la confirmación sigue abierta con el aviso (no se cierra como si se hubiera borrado).
    if ('error' in res) return setFalloAlBorrar(true)
    setConfirmando(false)
    window.dispatchEvent(new Event(EVENTO_EJEMPLO))
  }

  return (
    <AnimatePresence initial={false}>
      {ejemplo && (
        <motion.section
          key="ejemplo"
          data-materia-de-ejemplo={ejemplo.materiaId}
          className="space-y-3 rounded-lg border border-borde bg-superficie-suave p-4"
          initial={reducir ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducir ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: reducir ? 0 : 0.18 }}
        >
          <p className="cuerpo-s text-texto">{T.activo(ejemplo.materia)}</p>
          {!confirmando && !demoAMedias && acciones}
          {confirmando ? (
            <div className="space-y-2">
              <p className="cuerpo-s text-texto">{T.confirmar}</p>
              {falloAlBorrar && (
                <p className="cuerpo-s text-flojo" role="alert">
                  {T.noSeBorro}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Boton onClick={borrar} disabled={borrando}>
                  {borrando ? T.borrando : T.borrar}
                </Boton>
                <Boton variante="secundario" onClick={() => setConfirmando(false)} disabled={borrando}>
                  {T.cancelar}
                </Boton>
              </div>
            </div>
          ) : demoAMedias ? null : (
            <div className="flex flex-wrap gap-2">
              <Boton variante="secundario" onClick={() => setConfirmando(true)}>
                {T.borrar}
              </Boton>
            </div>
          )}
        </motion.section>
      )}
    </AnimatePresence>
  )
}
