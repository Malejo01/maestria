'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { idDelError, propsDeError } from '@/lib/campo-con-error'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { AUTODIDACTA as T } from '@/lib/textos'
import { LARGO_MAXIMO_DE_TEMAS_ESCRITOS } from '@/lib/temario-escrito'
import { gruposDelTexto, TOPES_PARA_SUMAR } from '@/lib/temas-de-la-materia'
import type { ProgramUnit } from '@/lib/types'

const NUEVA = '__nueva__'

/**
 * CO1 · «Sumar temas» a una materia ya creada: la alumna escribe los temas que le faltan (la lectura es la de CN1, sin IA y en el
 * navegador) y elige en qué unidad van. Se manda PATCH { agregar: [{ unidad, nombre?, temas }] } con nombres, nunca ids de tema.
 */
export function SumarTemas({
  id,
  unidades,
  alGuardar,
  className = '',
}: {
  id: number
  unidades: ProgramUnit[]
  alGuardar: () => void
  className?: string
}) {
  const reducir = useReducedMotion()
  const idBase = useId()
  const idUnidad = `${idBase}-unidad`
  const idNombre = `${idBase}-nombre`
  const idTexto = `${idBase}-texto`
  const [abierto, setAbierto] = useState(false)
  const [sumando, setSumando] = useState(false)
  const [elegida, setElegida] = useState<string>(unidades[unidades.length - 1]?.id ?? NUEVA)
  const [nombre, setNombre] = useState('')
  const [texto, setTexto] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const boton = useRef<HTMLButtonElement>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const yaAbrio = useRef(false)
  const [pedirFoco, setPedirFoco] = useState(0)

  // Foco: al cerrar vuelve al botón (cuando se vuelve a montar).
  useEffect(() => {
    if (abierto) yaAbrio.current = true
    else if (yaAbrio.current) boton.current?.focus()
  }, [abierto])

  // El foco va al campo cuando ya no está deshabilitado (después de volver el servidor).
  useEffect(() => {
    if (pedirFoco > 0) campo.current?.focus()
  }, [pedirFoco])

  // Si la unidad elegida ya no está (la materia se volvió a leer), se vuelve a la última.
  const vigente = elegida === NUEVA || unidades.some((u) => u.id === elegida) ? elegida : (unidades[unidades.length - 1]?.id ?? NUEVA)
  const esNueva = vigente === NUEVA

  function abrir() {
    setElegida(unidades[unidades.length - 1]?.id ?? NUEVA)
    setNombre('')
    setTexto('')
    setError('')
    setMensaje('')
    setAbierto(true)
  }

  async function sumar(e: React.FormEvent) {
    e.preventDefault()
    if (sumando) return
    const { lectura, grupos } = gruposDelTexto(texto, esNueva ? null : vigente, nombre)
    if (grupos.length === 0) {
      setError(
        lectura.todoEnUnRenglon
          ? T.escribirTemas.todoEnUnRenglon
          : lectura.soloUnidades
            ? T.escribirTemas.sinTemasEnUnidades
            : texto.trim()
              ? T.escribirTemas.sinTemasConLetras
              : T.escribirTemas.sinTemas,
      )
      setPedirFoco((n) => n + 1)
      return
    }
    setError('')
    setSumando(true)
    const res = await pedirJson<{ sumados: number; yaEstaban: number; enOtraUnidad?: { tema: string; unidad: string }[] }>(`/api/autodidacta/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agregar: grupos }),
    })
    setSumando(false)
    if ('error' in res) {
      setError(errorParaMostrar(res) ?? T.sumarTemas.noSePudo)
      setPedirFoco((n) => n + 1)
      return
    }
    const { sumados, yaEstaban, enOtraUnidad = [] } = res.data
    const aviso = enOtraUnidad.length === 1 ? T.sumarTemas.enOtraUnidad(enOtraUnidad[0].tema, enOtraUnidad[0].unidad) : enOtraUnidad.length > 1 ? T.sumarTemas.variasEnOtrasUnidades(enOtraUnidad.length, enOtraUnidad.map((x) => `«${x.tema}» en ${x.unidad}`).join(', ')) : ''
    setMensaje([T.sumarTemas.sumados(sumados), yaEstaban > 0 ? T.sumarTemas.yaEstaban(yaEstaban) : '', aviso].filter(Boolean).join(' '))
    setAbierto(false)
    if (sumados > 0) alGuardar()
  }

  const clase = 'cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-texto'

  return (
    <div className={`space-y-2 ${className}`} data-sumar-temas>
      <button
        ref={boton}
        type="button"
        aria-expanded={abierto}
        aria-controls={abierto ? `${idBase}-form` : undefined}
        className="nota inline-flex min-h-11 min-w-11 items-center justify-center text-accion underline underline-offset-2 hover:text-accion-hover"
        onClick={() => (abierto ? !sumando && setAbierto(false) : abrir())}
      >
        {T.sumarTemas.boton}
      </button>
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.form
            key="form"
            id={`${idBase}-form`}
            onSubmit={sumar}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !e.nativeEvent.isComposing && !sumando) {
                e.stopPropagation()
                setAbierto(false)
              }
            }}
            aria-label={T.sumarTemas.titulo}
            className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4"
            initial={reducir ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducir ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reducir ? 0 : 0.18 }}
          >
            <p className="cuerpo-s text-texto">{T.sumarTemas.aviso}</p>
            <div className="space-y-1">
              <label htmlFor={idUnidad} className="cuerpo-s block font-semibold text-texto">
                {T.sumarTemas.unidadLabel}
              </label>
              <select id={idUnidad} aria-required="true" className={clase} value={vigente} disabled={sumando} onChange={(e) => setElegida(e.target.value)} {...propsDeError(idUnidad, null)}>
                {unidades.map((u, i) => (
                  <option key={u.id} value={u.id}>
                    {`${i + 1}. ${u.name}`}
                  </option>
                ))}
                <option value={NUEVA}>{T.sumarTemas.unidadNueva}</option>
              </select>
            </div>
            {esNueva && (
              <div className="space-y-1">
                <label htmlFor={idNombre} className="cuerpo-s block font-semibold text-texto">
                  {T.sumarTemas.nombreLabel}
                </label>
                <p id={`${idNombre}-ayuda`} className="nota text-texto-suave">
                  {T.sumarTemas.nombreAyuda}
                </p>
                <input
                  id={idNombre}
                  type="text"
                  autoComplete="off"
                  className={clase}
                  value={nombre}
                  maxLength={TOPES_PARA_SUMAR.nombre}
                  disabled={sumando}
                  onChange={(e) => setNombre(e.target.value)}
                  {...propsDeError(idNombre, null, `${idNombre}-ayuda`)}
                />
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor={idTexto} className="cuerpo-s block font-semibold text-texto">
                {T.escribirTemas.etiqueta}
              </label>
              <p id={`${idTexto}-ayuda`} className="nota text-texto-suave">
                {T.escribirTemas.ayuda} {T.sumarTemas.ayudaEncabezados}
              </p>
              <textarea
                ref={campo}
                id={idTexto}
                autoComplete="off"
                rows={6}
                className="cuerpo-s w-full rounded-md border border-borde-control bg-superficie-tarjeta p-3 text-texto"
                value={texto}
                maxLength={LARGO_MAXIMO_DE_TEMAS_ESCRITOS}
                disabled={sumando}
                aria-required="true"
                placeholder={T.escribirTemas.ejemplo}
                onChange={(e) => {
                  setTexto(e.target.value)
                  setError('')
                }}
                {...propsDeError(idTexto, error, `${idTexto}-ayuda`)}
              />
              {error && (
                <p id={idDelError(idTexto)} role="alert" className="nota text-flojo">
                  {error}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Boton type="submit" disabled={sumando}>
                {sumando ? T.sumarTemas.sumando : T.sumarTemas.sumar}
              </Boton>
              <Boton type="button" variante="secundario" disabled={sumando} onClick={() => setAbierto(false)}>
                {T.cancelar}
              </Boton>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
      <motion.p
        key={mensaje ? 'con-mensaje' : 'vacio'}
        role="status"
        aria-live="polite"
        data-resultado-de-sumar
        className={mensaje ? 'cuerpo-s rounded-lg border border-logrado bg-logrado-fondo px-3 py-2 text-texto' : 'cuerpo-s text-texto'}
        initial={reducir || !mensaje ? false : { opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reducir ? 0 : 0.18 }}
      >
        {mensaje}
      </motion.p>
    </div>
  )
}
