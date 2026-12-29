'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Campo, CLASES_DE_CAMPO, Etiqueta } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useAvisoTemporal } from '@/hooks/use-aviso-temporal'
import {
  calendarioValido,
  fechaDeCalendarioValida,
  NOMBRE_MAXIMO_DEL_TURNO,
  NOMBRE_MINIMO_DEL_TURNO,
  TOPE_DE_TURNOS,
  type MotivoDeCalendarioInvalido,
  type TipoDeTurno,
  type TurnoDelCalendario,
} from '@/lib/instituciones-calendario'
import { ADMIN_INSTITUCIONES as T } from '@/lib/textos'
import { pedirAlAdmin } from './pedido'
import { useDevolverElFoco } from './use-devolver-el-foco'

const C = T.calendario

interface Fila {
  /** Clave estable de la fila en pantalla (no se guarda). */
  clave: number
  tipo: TipoDeTurno
  nombre: string
  desde: string
  hasta: string
}

interface ErroresDeFila {
  nombre?: string
  desde?: string
  hasta?: string
  fila?: string
}

/** Qué mensaje va en qué campo de una fila, según el motivo que dio `calendarioValido` (o la ruta). */
function erroresDeLaFila(motivo: MotivoDeCalendarioInvalido, fila: Fila): ErroresDeFila {
  const mensaje = C.errores[motivo]
  if (motivo === 'nombre') return { nombre: mensaje }
  if (motivo === 'orden') return { hasta: mensaje }
  if (motivo === 'fecha') {
    return {
      ...(fechaDeCalendarioValida(fila.desde) ? {} : { desde: mensaje }),
      ...(fechaDeCalendarioValida(fila.hasta) ? {} : { hasta: mensaje }),
    }
  }
  return { fila: mensaje }
}

/** Todos los errores de un turno a la vez (el servidor corta en el primero; acá se ven juntos). Vacío si el turno está bien. */
function erroresJuntosDe(fila: Fila): ErroresDeFila {
  const nombre = fila.nombre.trim().replace(/\s+/g, ' ')
  const desdeBien = fechaDeCalendarioValida(fila.desde)
  const hastaBien = fechaDeCalendarioValida(fila.hasta)
  return {
    ...(nombre.length < NOMBRE_MINIMO_DEL_TURNO || nombre.length > NOMBRE_MAXIMO_DEL_TURNO ? { nombre: C.errores.nombre } : {}),
    ...(desdeBien ? {} : { desde: C.errores.fecha }),
    ...(hastaBien ? {} : { hasta: C.errores.fecha }),
    ...(desdeBien && hastaBien && fila.desde > fila.hasta ? { hasta: C.errores.orden } : {}),
  }
}

/**
 * COM4b · El calendario de un instituto en `/admin/instituciones/[id]`: la lista de turnos (mesas y cuatrimestres) con agregar,
 * editar, quitar y «Guardar». Guarda con `PATCH { calendario }`. Sin la 081 (`conCalendario` false) solo avisa que falta correrla.
 * Sin movimiento propio: no hay animaciones que atender para `useReducedMotion`.
 */
export function CalendarioDelInstituto({ institucionId, calendario, conCalendario }: { institucionId: number; calendario: readonly TurnoDelCalendario[]; conCalendario: boolean }) {
  const router = useRouter()
  const id = useId()
  const apagarAviso = useAvisoTemporal(2500)
  const [siguienteClave, setSiguienteClave] = useState(calendario.length)
  const [filas, setFilas] = useState<Fila[]>(() => calendario.map((t, i) => ({ clave: i, ...t })))
  const [errores, setErrores] = useState<Record<number, ErroresDeFila>>({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const volverA = useDevolverElFoco(ocupado)
  const botonAgregar = useRef<HTMLButtonElement>(null)
  const enfocarAgregar = useRef(false)

  // Tras quitar un turno el foco pasa a «Agregar», ya habilitado si estábamos en el tope.
  useEffect(() => {
    if (!enfocarAgregar.current) return
    enfocarAgregar.current = false
    botonAgregar.current?.focus()
  }, [filas])

  if (!conCalendario) {
    return (
      <section aria-labelledby={`${id}-titulo`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-titulo`} className="titulo-m text-texto">
          {C.titulo}
        </h2>
        <p className="cuerpo-s text-flojo">{C.faltaMigracion}</p>
      </section>
    )
  }

  function cambiar(clave: number, cambio: Partial<Omit<Fila, 'clave'>>) {
    setFilas((actuales) => actuales.map((f) => (f.clave === clave ? { ...f, ...cambio } : f)))
    setErrores((e) => {
      if (!e[clave]) return e
      const { [clave]: _quitada, ...resto } = e
      return resto
    })
  }

  /** Al quitar un turno, la fila (y su botón) desaparece: el foco pasa a «Agregar» para no perderse. */
  function quitar(clave: number) {
    setFilas((actuales) => actuales.filter((x) => x.clave !== clave))
    setErrores((e) => {
      const { [clave]: _quitada, ...resto } = e
      return resto
    })
    enfocarAgregar.current = true
  }

  function agregar() {
    if (filas.length >= TOPE_DE_TURNOS) return
    setFilas([...filas, { clave: siguienteClave, tipo: 'mesa', nombre: '', desde: '', hasta: '' }])
    setSiguienteClave(siguienteClave + 1)
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setErrorGeneral('')
    setErrores({})
    const enviado = filas.map(({ tipo, nombre, desde, hasta }) => ({ tipo, nombre, desde, hasta }))
    const juntos: Record<number, ErroresDeFila> = {}
    for (const f of filas) {
      const e = erroresJuntosDe(f)
      if (Object.keys(e).length > 0) juntos[f.clave] = e
    }
    if (Object.keys(juntos).length > 0) {
      setErrores(juntos)
      return
    }
    const valido = calendarioValido(enviado)
    if (!valido.ok) {
      const fila = valido.indice === undefined ? undefined : filas[valido.indice]
      if (fila) setErrores({ [fila.clave]: erroresDeLaFila(valido.motivo, fila) })
      else setErrorGeneral(C.errores[valido.motivo])
      return
    }
    volverA(`${id}-boton-guardar`)
    setOcupado(true)
    const r = await pedirAlAdmin(`/api/admin/instituciones/portal/${institucionId}`, 'PATCH', { calendario: enviado }, T.errores.noSePudoGuardar)
    setOcupado(false)
    if (!r.ok) {
      const fila = r.indice === undefined ? undefined : filas[r.indice]
      if (fila && r.motivo && r.motivo in C.errores) setErrores({ [fila.clave]: erroresDeLaFila(r.motivo as MotivoDeCalendarioInvalido, fila) })
      else setErrorGeneral(r.error ?? T.errores.noSePudoGuardar)
      return
    }
    setAviso(C.guardado)
    apagarAviso(() => setAviso(''))
    router.refresh()
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-calendario-del-instituto>
      <h2 id={`${id}-titulo`} className="titulo-m text-texto">
        {C.titulo}
      </h2>
      <p className="cuerpo-s text-texto-suave">{C.detalle}</p>
      <form onSubmit={guardar} className="space-y-4" noValidate>
        {filas.length === 0 ? (
          <p className="cuerpo-s font-semibold text-texto" data-calendario-vacio>
            {C.vacio}
          </p>
        ) : (
          <ol role="list" className="space-y-4">
            {filas.map((f, i) => {
              const idFila = `${id}-${f.clave}`
              const err = errores[f.clave] ?? {}
              return (
                <li key={f.clave} className="space-y-3 rounded-md border border-borde p-3" data-turno={f.clave}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="cuerpo-s font-semibold text-texto">{C.turno(i + 1)}</p>
                    <Boton type="button" variante="icono" aria-label={C.quitar(f.nombre.trim() || C.sinNombre)} onClick={() => quitar(f.clave)}>
                      <X aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Etiqueta htmlFor={`${idFila}-tipo`}>{C.tipo}</Etiqueta>
                    <select id={`${idFila}-tipo`} required aria-invalid={err.fila ? true : undefined} aria-describedby={err.fila ? `${idFila}-fila-error` : undefined} className={CLASES_DE_CAMPO} value={f.tipo} onChange={(e) => cambiar(f.clave, { tipo: e.target.value as TipoDeTurno })}>
                      <option value="mesa">{C.tipos.mesa}</option>
                      <option value="cuatrimestre">{C.tipos.cuatrimestre}</option>
                    </select>
                  </div>
                  <Campo id={`${idFila}-nombre`} required etiqueta={C.nombre} ayuda={C.nombreAyuda} value={f.nombre} maxLength={NOMBRE_MAXIMO_DEL_TURNO} autoComplete="off" error={err.nombre} onChange={(e) => cambiar(f.clave, { nombre: e.target.value })} />
                  <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
                    <Campo id={`${idFila}-desde`} required type="date" className="min-w-0" etiqueta={C.desde} value={f.desde} autoComplete="off" error={err.desde} aria-invalid={err.desde || err.fila ? true : undefined} aria-describedby={err.fila ? `${idFila}-fila-error` : undefined} onChange={(e) => cambiar(f.clave, { desde: e.target.value.trim() })} />
                    <Campo id={`${idFila}-hasta`} required type="date" className="min-w-0" etiqueta={C.hasta} ayuda={C.fechaAyuda} value={f.hasta} autoComplete="off" error={err.hasta} aria-invalid={err.hasta || err.fila ? true : undefined} aria-describedby={err.fila ? `${idFila}-fila-error` : undefined} onChange={(e) => cambiar(f.clave, { hasta: e.target.value.trim() })} />
                  </div>
                  {err.fila && (
                    <p id={`${idFila}-fila-error`} role="alert" className="cuerpo-s text-flojo">
                      {err.fila}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Boton ref={botonAgregar} type="button" variante="secundario" disabled={filas.length >= TOPE_DE_TURNOS} onClick={agregar}>
            {C.agregar}
          </Boton>
          {filas.length >= TOPE_DE_TURNOS && <span className="nota text-texto-suave">{C.tope(TOPE_DE_TURNOS)}</span>}
        </div>
        <Boton id={`${id}-boton-guardar`} type="submit" disabled={ocupado}>
          {ocupado ? C.guardando : C.guardar}
        </Boton>
      </form>
      <div role="status" aria-live="polite" className="nota text-texto-suave">
        {aviso}
      </div>
      {errorGeneral && (
        <p role="alert" className="cuerpo-s text-flojo">
          {errorGeneral}
        </p>
      )}
    </section>
  )
}
