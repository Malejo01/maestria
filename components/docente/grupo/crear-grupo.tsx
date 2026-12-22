'use client'

import { useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { etiquetaDeMateria, materiaDePrograma } from '@/lib/etiqueta-materia'
import { LARGO_MAXIMO_NOMBRE_DE_GRUPO } from '@/lib/classrooms'
import { pedirJson } from '@/lib/pedir-json'
import { CREAR_GRUPO as T, MODALIDAD } from '@/lib/textos'
import Link from 'next/link'
import { RUTA_COMO_DAS_CLASES } from '@/components/docente/como-das-clases'
import type { Modalidad } from '@/lib/modalidad'
import type { TeacherProgram } from '@/lib/types'
import { cn } from '@/lib/utils'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { idDelError, propsDeError } from '@/lib/campo-con-error'

/** A dónde va el docente después de crear un grupo: a su página, con el link listo. */
export const rutaDelGrupoNuevo = (id: number) => `/teacher/grupos/${id}?nuevo=1`

/**
 * M3: "+ Crear grupo", arriba de *Mis grupos*. Antes "Crear aula" estaba
 * escondido en *Seguimiento detallado y gestión → Ver* y el 21/11 Mauro no lo
 * encontró. El mismo formulario de siempre (materia + nombre); al crear, lleva
 * a la página del grupo nuevo.
 */
export function CrearGrupo({
  materias,
  modalidad = null,
  abrirAlMontar = false,
}: {
  materias: TeacherProgram[]
  modalidad?: Modalidad | null
  /** AG2 · Viene de «+ Grupo» de la barra: el diálogo ya está abierto. */
  abrirAlMontar?: boolean
}) {
  const router = useRouter()
  const idNombre = useId()
  const [abierto, setAbierto] = useState(abrirAlMontar)
  const [materiaId, setMateriaId] = useState<number | null>(materias.length === 1 ? materias[0].id : null)
  const [nombre, setNombre] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // LS412 · A qué campo corresponde el error de validación (el del servidor no es de un campo).
  const [campoConError, setCampoConError] = useState<'materia' | 'nombre' | null>(null)
  const listaDeMaterias = useRef<HTMLDivElement>(null)
  const campoNombre = useRef<HTMLInputElement>(null)
  const idMateriaError = `${idNombre}-materia-error`
  // Con una sola materia viene elegida, aunque la lista haya llegado después de abrir la pantalla.
  const elegida = materiaId ?? (materias.length === 1 ? materias[0].id : null)
  const todas = materias.map(materiaDePrograma)

  async function crear() {
    // LS359: el botón se apaga con `creando`, pero Enter en el nombre llega acá igual.
    if (creando) return
    if (!elegida) {
      setCampoConError('materia')
      setError(T.faltaMateria)
      listaDeMaterias.current?.querySelector('button')?.focus()
      return
    }
    if (!nombre.trim()) {
      setCampoConError('nombre')
      setError(T.faltaNombre)
      campoNombre.current?.focus()
      return
    }
    setCreando(true)
    setError(null)
    setCampoConError(null)
    const respuesta = await pedirJson<{ classroom: { id: number } }>('/api/teacher/classrooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teacherProgramId: elegida, name: nombre.trim() }),
    })
    if ('error' in respuesta) {
      setCreando(false)
      setError(errorParaMostrar(respuesta, T.fallo))
      return
    }
    router.push(rutaDelGrupoNuevo(Number(respuesta.data.classroom.id)))
    // LS377 · Al volver atrás esta pantalla puede salir tal como quedó: sin el diálogo abierto, el nombre cargado ni el «creando» puesto.
    setAbierto(false)
    setNombre('')
    setCreando(false)
  }

  // AC1: el docente particular no abre cursos. Se ve sólo la nota que lo explica, sin un botón que no se puede usar.
  if (modalidad === 'particular') {
    return (
      <div className="flex max-w-sm flex-col items-start gap-2" data-crear-grupo-deshabilitado>
        <p id={`${idNombre}-ayuda`} className="nota text-left text-texto-suave">
          {MODALIDAD.crearCursoDeshabilitado}{' '}
          <Link href={RUTA_COMO_DAS_CLASES} className="font-semibold text-accion underline-offset-4 hover:underline">
            {MODALIDAD.enlaceComoDasClases}
          </Link>
          .
        </p>
      </div>
    )
  }

  return (
    <>
      <Boton
        data-recorrido="crear-grupo"
        onClick={() => {
          setError(null)
          setAbierto(true)
        }}
      >
        <Plus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {T.boton}
      </Boton>

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[480px]">
          <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.detalle}</DialogDescription>

          <fieldset className="flex flex-col gap-2" aria-describedby={campoConError === 'materia' ? idMateriaError : undefined}>
            <legend className="nota mb-2 font-semibold text-texto-suave">{T.materia}</legend>
            {materias.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{T.sinMaterias}</p>
            ) : (
              <div ref={listaDeMaterias} className="flex flex-wrap gap-2">
                {materias.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={elegida === m.id}
                    onClick={() => {
                      setMateriaId(m.id)
                      if (campoConError === 'materia') {
                        setCampoConError(null)
                        setError(null)
                      }
                    }}
                    className={cn(
                      'cuerpo-s min-h-11 rounded-md border px-3 text-left',
                      elegida === m.id
                        ? 'border-accion bg-accion text-texto-sobre-accion'
                        : 'border-borde-control bg-superficie-tarjeta text-texto hover:border-accion',
                    )}
                  >
                    {etiquetaDeMateria(materiaDePrograma(m), todas)}
                  </button>
                ))}
              </div>
            )}
          </fieldset>

          <div className="flex flex-col gap-2">
            <label htmlFor={idNombre} className="nota font-semibold text-texto-suave">
              {T.nombre}
            </label>
            <input autoComplete="off"
              ref={campoNombre}
              id={idNombre}
              enterKeyHint="go"
              value={nombre}
              maxLength={LARGO_MAXIMO_NOMBRE_DE_GRUPO}
              aria-required="true"
              {...propsDeError(idNombre, campoConError === 'nombre' ? error : null)}
              onChange={(evento) => {
                setNombre(evento.target.value)
                if (campoConError === 'nombre') {
                  setCampoConError(null)
                  setError(null)
                }
              }}
              onKeyDown={(evento) => {
                if (evento.key === 'Enter' && !evento.nativeEvent.isComposing) void crear()
              }}
              placeholder={T.ejemplo}
              className="h-12 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] text-texto placeholder:text-texto-suave"
            />
            <ContadorDeCaracteres largo={nombre.length} max={LARGO_MAXIMO_NOMBRE_DE_GRUPO} />
          </div>

          {error && (
            <p
              id={campoConError === 'materia' ? idMateriaError : campoConError === 'nombre' ? idDelError(idNombre) : undefined}
              className="nota text-flojo"
              role="alert"
            >
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" onClick={() => setAbierto(false)}>
              {T.cancelar}
            </Boton>
            <Boton disabled={creando || materias.length === 0} onClick={() => void crear()}>
              {creando ? <Cargando /> : null}
              {T.crear}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
