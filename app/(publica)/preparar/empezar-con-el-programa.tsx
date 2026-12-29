'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { fechaDeExamenValida, limitesDeLaFechaDeExamen } from '@/lib/autodidacta'
import { almacenLocal, almacenSesion, recordarCodigo } from '@/lib/codigo-del-link'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { PREPARAR } from '@/lib/textos'
import { pedirDiagnosticoAlAbrir } from '@/lib/abrir-diagnostico'
import { cn } from '@/lib/utils'

const T = PREPARAR.programa
/** «Hoy» no cambia mientras se mira la pantalla: no hay nada a qué suscribirse. */
const sinSuscripcion = () => () => {}
const CAMPO = 'h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto'

/** El código del link se recuerda en el navegador: el pase de la materia lo lee de ahí (BI4). Sin código no hace nada. */
function useRecordarElCodigo(codigo: string | null) {
  useEffect(() => {
    if (codigo) recordarCodigo(almacenSesion(), almacenLocal(), codigo)
  }, [codigo])
}

/** Quien ya tiene la materia de este programa y vuelve a abrir el link con un código: se recuerda el código y va a su materia. */
export function IrALaMateria({ destino, codigo }: { destino: string; codigo: string | null }) {
  const router = useRouter()
  useRecordarElCodigo(codigo)
  useEffect(() => {
    router.replace(destino)
  }, [router, destino])
  return (
    <p role="status" className="cuerpo-s flex items-center justify-center gap-2 text-texto-suave">
      <Cargando /> {T.empezando}
    </p>
  )
}

/**
 * BR2 · Quien entró con su cuenta: «¿Cuándo rendís?» (una fecha o «Todavía no sé»), la casilla de compartir con el profe (BR3,
 * NUNCA marcada de antemano) y el botón que arma su materia y lo lleva al diagnóstico. Sin nota y sin subir nada.
 */
export function EmpezarConElPrograma({ slug, codigo }: { slug: string; codigo: string | null }) {
  const router = useRouter()
  const idFecha = useId()
  const idCompartir = useId()
  const idAyuda = useId()
  const idDetalle = useId()
  const campoFecha = useRef<HTMLInputElement>(null)
  const [fecha, setFecha] = useState('')
  const [noSe, setNoSe] = useState(false)
  const [compartir, setCompartir] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  // LS270b: el error de la fecha va junto al campo (con foco); los demás, en la región de abajo.
  const [errorDeFecha, setErrorDeFecha] = useState('')
  // LS333b: el foco al campo de fecha va después de que React lo vuelve a habilitar.
  // Con requestAnimationFrame podía llegar antes del render (campo todavía deshabilitado) y perderse.
  const [enfocarFecha, setEnfocarFecha] = useState(0)
  // BX4: los límites dependen de «hoy»: se calculan en el navegador, después de hidratar. Con `new Date()` en el primer dibujo,
  // el servidor y el cliente pueden no coincidir (cambio de día, reloj) y React avisa de un error de hidratación.
  const limitesTexto = useSyncExternalStore(
    sinSuscripcion,
    () => {
      const l = limitesDeLaFechaDeExamen()
      return `${l.min}|${l.max}`
    },
    () => null,
  )
  const limites = limitesTexto ? { min: limitesTexto.split('|')[0], max: limitesTexto.split('|')[1] } : null
  const idErrorFecha = `${idFecha}-error`
  useRecordarElCodigo(codigo)
  useEffect(() => {
    if (enfocarFecha > 0 && !enviando) campoFecha.current?.focus()
  }, [enfocarFecha, enviando])

  async function empezar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    if (!noSe && !fecha) {
      setError(T.elegiUna)
      campoFecha.current?.focus()
      return
    }
    // La misma regla que el servidor: una fecha escrita a mano fuera del rango no viaja.
    if (!noSe && !fechaDeExamenValida(fecha, new Date())) {
      setErrorDeFecha(T.fechaInvalida)
      campoFecha.current?.focus()
      return
    }
    setEnviando(true)
    setError('')
    setErrorDeFecha('')
    const r = await pedirJson<{ id: number }>('/api/autodidacta/programa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ programa: slug, fechaExamen: noSe ? null : fecha, compartir }),
    })
    if ('error' in r) {
      setEnviando(false)
      if (r.error === T.fechaInvalida) {
        setErrorDeFecha(T.fechaInvalida)
        // El campo estaba deshabilitado mientras se enviaba: el foco va cuando ya se pueda (efecto de abajo).
        setEnfocarFecha((n) => n + 1)
        return
      }
      setError(errorParaMostrar(r, T.noSePudo) ?? '')
      return
    }
    // LS377 · `replace`: con «atrás» no se vuelve al formulario que ya creó la materia (otra más).
    pedirDiagnosticoAlAbrir(r.data.id)
    router.replace(`/autodidacta/${r.data.id}`)
  }

  return (
    <form onSubmit={empezar} className="space-y-5" noValidate data-empezar-con-el-programa>
      <fieldset className="space-y-2">
        <legend className="titulo-m text-texto">{T.cuando.titulo}</legend>
        <label htmlFor={idFecha} className="nota block font-semibold text-texto">
          {T.cuando.fecha}
        </label>
        <input
          ref={campoFecha}
          id={idFecha}
          type="date"
          min={limites?.min}
          max={limites?.max}
          value={fecha}
          disabled={enviando}
          onChange={(e) => {
            setFecha(e.target.value)
            setNoSe(false)
            setError('')
            setErrorDeFecha('')
          }}
          aria-invalid={errorDeFecha ? true : undefined}
          aria-describedby={errorDeFecha ? idErrorFecha : undefined}
          className={CAMPO}
        />
        {/* Como los errores de campo de LS154: aparece con el foco ya puesto en el campo, que lo lee por aria-describedby. */}
        {errorDeFecha && (
          <p id={idErrorFecha} role="alert" className="nota text-flojo">
            {errorDeFecha}
          </p>
        )}
        <button
          type="button"
          aria-pressed={noSe}
          disabled={enviando}
          onClick={() => {
            setNoSe((v) => !v)
            setFecha('')
            setError('')
            setErrorDeFecha('')
          }}
          className={cn(
            'cuerpo-s inline-flex min-h-11 w-full items-center justify-center rounded-md border px-3 font-semibold text-texto',
            noSe ? 'border-accion bg-superficie-suave' : 'border-borde-control bg-superficie-tarjeta',
          )}
        >
          {T.cuando.noSe}
        </button>
      </fieldset>

      <div className="flex items-start gap-3">
        <input
          id={idCompartir}
          type="checkbox"
          checked={compartir}
          disabled={enviando}
          onChange={(e) => setCompartir(e.target.checked)}
          aria-describedby={`${idDetalle} ${idAyuda}`}
          className="mt-3 size-5 shrink-0 accent-[var(--accion)]"
        />
        <div className="space-y-1">
          <label htmlFor={idCompartir} className="cuerpo-s flex min-h-11 cursor-pointer items-center text-texto">
            {T.compartir}
          </label>
          <p id={idDetalle} className="nota text-texto-suave">
            {T.compartirDetalle}
          </p>
          <p id={idAyuda} className="nota text-texto-suave">
            {T.compartirAyuda}
          </p>
        </div>
      </div>

      {/* Siempre montada: una región que nace con su texto no se anuncia. */}
      <p role="alert" className="cuerpo-s font-semibold text-texto empty:sr-only">
        {error}
      </p>
      <Boton type="submit" className="w-full" disabled={enviando}>
        {enviando && <Cargando />}
        {enviando ? T.empezando : T.empezar}
      </Boton>
    </form>
  )
}
