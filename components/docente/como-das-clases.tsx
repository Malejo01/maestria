'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { type Modalidad } from '@/lib/modalidad'
import { guardarPerfil, leerPerfilGuardado, perfilPorDefecto } from '@/lib/perfil-de-inicio'
import { pedirJson } from '@/lib/pedir-json'
import { MODALIDAD as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/** La ruta que abre el diálogo: la usan el menú de la cuenta y la ayuda de «Crear grupo». */
export { RUTA_COMO_DAS_CLASES } from '@/lib/navegacion'

/**
 * Las tarjetas de «¿Cómo das clases?»: en la bienvenida y en el diálogo.
 * BJ1: la tercera, «Las dos», se guarda como modalidad `curso` (la regla B1 ya es 2 particulares + 1 curso)
 * y además el perfil de inicio `ambos` (lib/perfil-de-inicio.ts), que sólo cambia qué se ve.
 */
export function TarjetasDeModalidad({
  elegida,
  lasDos = false,
  onElegir,
}: {
  elegida: Modalidad | null
  /** Con `elegida === 'curso'`: marca «Las dos» en lugar de «En un curso». */
  lasDos?: boolean
  onElegir: (modalidad: Modalidad, lasDos: boolean) => void
}) {
  const tarjetas: { clave: string; modalidad: Modalidad; lasDos: boolean; texto: { titulo: string; detalle: string }; marcada: boolean }[] = [
    { clave: 'particular', modalidad: 'particular', lasDos: false, texto: T.opciones.particular, marcada: elegida === 'particular' },
    { clave: 'curso', modalidad: 'curso', lasDos: false, texto: T.opciones.curso, marcada: elegida === 'curso' && !lasDos },
    { clave: 'las-dos', modalidad: 'curso', lasDos: true, texto: T.lasDos, marcada: elegida === 'curso' && lasDos },
  ]
  return (
    <div
      className="grid gap-3"
      role="radiogroup"
      aria-label={T.pregunta}
      // Flechas como en cualquier grupo de radios: mueven la marca y el foco (un solo tab stop).
      onKeyDown={(e) => {
        const adelante = e.key === 'ArrowDown' || e.key === 'ArrowRight'
        const atras = e.key === 'ArrowUp' || e.key === 'ArrowLeft'
        if (!adelante && !atras && e.key !== 'Home' && e.key !== 'End') return
        e.preventDefault()
        const actual = tarjetas.findIndex((t) => t.marcada)
        // Home/End van a los extremos; sin ninguna elegida, adelante va a la primera y atrás a la última.
        const indice =
          e.key === 'Home' ? 0
          : e.key === 'End' ? tarjetas.length - 1
          : actual < 0 ? (adelante ? 0 : tarjetas.length - 1)
          : (actual + (adelante ? 1 : -1) + tarjetas.length) % tarjetas.length
        const siguiente = tarjetas[indice]
        onElegir(siguiente.modalidad, siguiente.lasDos)
        e.currentTarget.querySelector<HTMLElement>(`[data-modalidad="${siguiente.clave}"]`)?.focus()
      }}
    >
      {tarjetas.map(({ clave, modalidad, lasDos: dos, texto, marcada }) => (
        <button
          key={clave}
          type="button"
          role="radio"
          aria-checked={marcada}
          // Con una marcada, sólo ella entra al Tab; sin ninguna, la primera.
          tabIndex={marcada || (!elegida && clave === 'particular') ? 0 : -1}
          onClick={() => onElegir(modalidad, dos)}
          data-modalidad={clave}
          className={cn(
            'flex min-h-20 w-full flex-col justify-center rounded-lg border-2 p-4 text-left [@media(hover:hover)]:hover:border-accion',
            marcada ? 'border-accion bg-accion-tenue' : 'border-borde bg-superficie-tarjeta',
          )}
        >
          <span className="cuerpo font-bold text-texto">{texto.titulo}</span>
          <span className="cuerpo-s mt-1 text-texto-suave">{texto.detalle}</span>
        </button>
      ))}
    </div>
  )
}

/**
 * AC1 · «Cómo das clases», con confirmación y el texto de qué cambia en el
 * plan. Se abre con `?comoDasClases=1` (desde el menú de la cuenta o desde la
 * ayuda de «Crear grupo»). Al guardar, `alGuardar` relee el plan.
 */
export function ComoDasClases({ actual, alGuardar }: { actual: Modalidad | null; alGuardar: () => void }) {
  const router = useRouter()
  const params = useSearchParams()
  const abierto = params?.get('comoDasClases') === '1'
  const [elegida, setElegida] = useState<Modalidad | null>(actual)
  const [lasDos, setLasDos] = useState(() => actual === 'curso' && abierto && leerPerfilGuardado() === 'ambos')
  /** Lo vigente: `curso` con el perfil `ambos` es «Las dos». Se lee al abrir, no al renderizar en el servidor. */
  const [lasDosActual, setLasDosActual] = useState(lasDos)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Al abrir (o si cambia el plan estando abierto) se parte de lo vigente: se compara en render, sin efecto.
  const [visto, setVisto] = useState({ abierto, actual })
  if (visto.abierto !== abierto || visto.actual !== actual) {
    setVisto({ abierto, actual })
    if (abierto) {
      const vigente = actual === 'curso' && leerPerfilGuardado() === 'ambos'
      setElegida(actual)
      setLasDos(vigente)
      setLasDosActual(vigente)
      setError(null)
    }
  }

  const cerrar = () => router.replace('/teacher')

  async function guardar() {
    if (!elegida) return
    setGuardando(true)
    setError(null)
    const res = await pedirJson<{ modalidad: Modalidad | null }>('/api/user/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modalidad: elegida }),
    })
    setGuardando(false)
    if ('error' in res || !res.data.modalidad) {
      setError(T.dialogo.noSeGuardo)
      return
    }
    // Perfil de inicio (sólo vista): «Las dos» → ambos; si venía en «ambos» y ya no lo es, vuelve al de la modalidad.
    if (elegida === 'curso' && lasDos) guardarPerfil('ambos')
    else if (leerPerfilGuardado() === 'ambos') guardarPerfil(perfilPorDefecto(elegida))
    alGuardar()
    cerrar()
  }

  return (
    <Dialog open={abierto} onOpenChange={(a) => !a && cerrar()}>
      <DialogContent className="rounded-lg border-borde sm:max-w-[480px]" data-como-das-clases>
        <DialogTitle className="titulo-m text-texto">{T.dialogo.titulo}</DialogTitle>
        <DialogDescription className="cuerpo-s text-texto-suave">{T.dialogo.detalle}</DialogDescription>
        <TarjetasDeModalidad
          elegida={elegida}
          lasDos={lasDos}
          onElegir={(m, dos) => {
            setElegida(m)
            setLasDos(dos)
          }}
        />
        {elegida && (
          <p className="cuerpo-s rounded-md bg-superficie-suave p-3 text-texto" data-que-cambia>
            {elegida === 'curso' && lasDos ? T.dialogo.queCambia.lasDos : T.dialogo.queCambia[elegida]}
          </p>
        )}
        {elegida === 'curso' && lasDos && (
          <p className="nota text-texto-suave" data-solo-en-este-dispositivo>
            {T.dialogo.seGuardaEnEsteDispositivo}
          </p>
        )}
        {error && (
          <p className="nota text-flojo" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="secundario" onClick={cerrar}>
            {T.dialogo.cancelar}
          </Boton>
          <Boton disabled={!elegida || (elegida === actual && lasDos === lasDosActual) || guardando} onClick={() => void guardar()}>
            {guardando && <Cargando />}
            {T.dialogo.confirmar}
          </Boton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
