'use client'

import { useId, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { Anuncio } from '@/components/sistema/anuncio'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { etiquetaDeMateria, materiaDePrograma } from '@/lib/etiqueta-materia'
import { LARGO_MAXIMO_NOMBRE_DE_GRUPO } from '@/lib/classrooms'
import { pedirJson } from '@/lib/pedir-json'
import { CREAR_GRUPO as T, MIS_MATERIAS, PANEL_DOCENTE, vocabularioDe } from '@/lib/textos'
import type { Modalidad } from '@/lib/modalidad'
import type { TeacherProgram } from '@/lib/types'
import { cn } from '@/lib/utils'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { idDelError, propsDeError } from '@/lib/campo-con-error'

/** A dónde va el docente después de crear un grupo: a su página, con el link listo. */
export const rutaDelGrupoNuevo = (id: number) => `/teacher/grupos/${id}?nuevo=1`

/** EQB27.2 · El pedido de `?crear=grupo` ya se atendió: si queda en la URL, «+ Curso» no vuelve a abrir y «atrás» reabre. */
function quitarPedidoDeLaUrl() {
  const url = new URL(window.location.href)
  if (url.searchParams.get('crear') !== 'grupo') return
  url.searchParams.delete('crear')
  url.searchParams.delete('materia')
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
}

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
  materiasLeidas = true,
  materiasConError = false,
  onReintentarMaterias,
  materiaPedida = null,
}: {
  materias: TeacherProgram[]
  /** EQB30.2 · Hasta que se lean, una lista vacía no quiere decir «sin materias». */
  materiasLeidas?: boolean
  /** EQB30.2b · La lectura falló: tampoco quiere decir «sin materias». */
  materiasConError?: boolean
  onReintentarMaterias?: () => void
  modalidad?: Modalidad | null
  /** AG2 · Viene de «+ Grupo» de la barra: abre el diálogo, al montar o con la pantalla ya abierta (EQB27.2). */
  abrirAlMontar?: boolean
  /** EQB31.2 · `&materia=` de la URL (el muro del 3.er alumno): viene elegida si existe. */
  materiaPedida?: number | null
}) {
  const router = useRouter()
  const idNombre = useId()
  const [abierto, setAbierto] = useState(abrirAlMontar)
  // L48-6 (J3): a la materia de un curso del instituto no se le suman grupos.
  const propias = materias.filter((m) => !m.delInstituto)
  const [materiaId, setMateriaId] = useState<number | null>(propias.length === 1 ? propias[0].id : null)
  const [nombre, setNombre] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // LS412 · A qué campo corresponde el error de validación (el del servidor no es de un campo).
  const [campoConError, setCampoConError] = useState<'materia' | 'nombre' | null>(null)
  const [pedidoVisto, setPedidoVisto] = useState(abrirAlMontar)
  if (pedidoVisto !== abrirAlMontar) {
    setPedidoVisto(abrirAlMontar)
    if (abrirAlMontar) {
      setError(null)
      setCampoConError(null)
      setAbierto(true)
      if (materiaPedida !== null) setMateriaId(null)
    }
  }
  const listaDeMaterias = useRef<HTMLDivElement>(null)
  const campoNombre = useRef<HTMLInputElement>(null)
  const idMateriaError = `${idNombre}-materia-error`
  // La tocada; si no, la que pide la URL; si no, la única. Aunque la lista haya llegado después de abrir la pantalla.
  const pedida = propias.find((m) => m.id === materiaPedida)?.id
  const elegida = materiaId ?? pedida ?? (propias.length === 1 ? propias[0].id : null)
  const todas = propias.map(materiaDePrograma)
  // EQB27.2 · Quien eligió «curso» lee «curso», no «grupo».
  const v = vocabularioDe(modalidad)
  // EQB30.2 · Sin materia no hay nada que completar: queda el camino para crearla.
  const fallaronLasMaterias = materiasConError && materias.length === 0
  const sinMaterias = materiasLeidas && !materiasConError && materias.length === 0

  function cerrar() {
    setAbierto(false)
    quitarPedidoDeLaUrl()
  }

  async function crear() {
    // LS359: el botón se apaga con `creando`, pero Enter en el nombre llega acá igual.
    if (creando) return
    if (!elegida) {
      setCampoConError('materia')
      setError(v(T.faltaMateria))
      listaDeMaterias.current?.querySelector('button')?.focus()
      return
    }
    if (!nombre.trim()) {
      setCampoConError('nombre')
      setError(v(T.faltaNombre))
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
      setError(errorParaMostrar(respuesta, v(T.fallo)))
      return
    }
    // Antes de navegar: después pisaría la ruta nueva.
    quitarPedidoDeLaUrl()
    router.push(rutaDelGrupoNuevo(Number(respuesta.data.classroom.id)))
    // LS377 · Al volver atrás esta pantalla puede salir tal como quedó: sin el diálogo abierto, el nombre cargado ni el «creando» puesto.
    setAbierto(false)
    setNombre('')
    setCreando(false)
  }

  // AC1 + EQB23.1: el docente particular no abre cursos, y no se le habla de ellos.
  if (modalidad === 'particular') return null
  // L48-6: con todas las materias del instituto no hay a cuál sumarle un grupo.
  if (materias.length > 0 && propias.length === 0) return null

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
        {v(T.boton)}
      </Boton>

      <Dialog open={abierto} onOpenChange={(abrir) => (abrir ? setAbierto(true) : cerrar())}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[480px]">
          <DialogTitle className="text-texto">{v(T.titulo)}</DialogTitle>
          {/* EQB30.2b · Siempre montada: el girador es decorativo y la espera se dice acá. */}
          <Anuncio texto={!materiasLeidas && materias.length === 0 && PANEL_DOCENTE.cargando.materias} />
          {sinMaterias ? (
            <>
              <DialogDescription className="text-texto">{v(T.sinMaterias)}</DialogDescription>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Boton variante="secundario" onClick={cerrar}>
                  {T.cancelar}
                </Boton>
                <Boton asChild>
                  <Link href="/teacher?seccion=materias&crear=materia&despues=curso" onClick={cerrar}>
                    {T.crearMateria}
                  </Link>
                </Boton>
              </div>
            </>
          ) : fallaronLasMaterias ? (
            <>
              <DialogDescription className="text-texto-suave">{v(T.detalle)}</DialogDescription>
              <div role="alert">
                <CargaFallida compacta que={MIS_MATERIAS.queCargamos} onReintentar={() => onReintentarMaterias?.()} />
              </div>
              <div className="flex justify-end">
                <Boton variante="secundario" onClick={cerrar}>
                  {T.cancelar}
                </Boton>
              </div>
            </>
          ) : (
            <>
              <DialogDescription className="text-texto-suave">{v(T.detalle)}</DialogDescription>

              <fieldset className="flex flex-col gap-2" aria-describedby={campoConError === 'materia' ? idMateriaError : undefined}>
                <legend className="nota mb-2 font-semibold text-texto-suave">{T.materia}</legend>
                {materias.length === 0 ? (
                  <Cargando />
                ) : (
                  <div ref={listaDeMaterias} className="flex flex-wrap gap-2">
                    {propias.map((m) => (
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
                  {v(T.nombre)}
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
                <Boton variante="secundario" onClick={cerrar}>
                  {T.cancelar}
                </Boton>
                <Boton disabled={creando || materias.length === 0} onClick={() => void crear()}>
                  {creando ? <Cargando /> : null}
                  {v(T.crear)}
                </Boton>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
