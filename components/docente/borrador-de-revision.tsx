'use client'

import { createContext, useContext, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { SessionContext } from 'next-auth/react'
import { AvisoDeBorrador } from '@/components/sistema/aviso-de-borrador'
import { Boton } from '@/components/sistema/boton'
import { useBorradorLocal } from '@/hooks/use-borrador-local'
import { aplicarCambios, cambiosDe, sonCambios, type CambioDePregunta } from '@/lib/borrador-de-revision'
import { BORRADOR_DE_REVISION as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

export interface ControlDelBorrador {
  /** Lo guardado ya está en el servidor: no queda copia en el equipo (salvo lo que todavía no se decidió). */
  limpiar: () => void
  /** «Salir sin guardar»: se borra y no se vuelve a escribir. */
  descartar: () => void
}

interface Props {
  clave: string
  guardadas: Question[]
  preguntas: Question[]
  alAplicar: (preguntas: Question[]) => void
  ref?: Ref<ControlDelBorrador>
}

/**
 * EQD5.1 · El borrador local de «Revisá y aprobá»: si vence la sesión a mitad de una edición, lo escrito se ofrece al
 * volver. Es de quien lo escribió y se va al guardar, al descartar y al cerrar sesión (hooks/use-borrador-local.ts).
 * Sin sesión no hay dueño y no se monta (por eso es un componente aparte: `useSession` exige el proveedor).
 */
export function BorradorDeRevision(props: Props) {
  const sesion = useContext(SessionContext ?? SIN_SESION)
  return sesion?.data?.user?.id ? <ConSesion {...props} /> : null
}

const SIN_SESION = createContext<undefined>(undefined)

function ConSesion({ clave, guardadas, preguntas, alAplicar, ref }: Props) {
  // Lo que no se aplicó porque la pregunta cambió: sigue en el borrador hasta que ella decida.
  const [chocan, setChocan] = useState<CambioDePregunta[]>([])
  const cambios = cambiosDe(guardadas, preguntas)
  const porGuardar = [...cambios, ...chocan.filter((c) => !cambios.some((x) => x.pregunta.id === c.pregunta.id))]
  const borrador = useBorradorLocal<CambioDePregunta[]>(clave, porGuardar, {
    sucio: porGuardar.length > 0,
    validar: sonCambios,
    alRecuperar: (guardado) => {
      const r = aplicarCambios(guardado, preguntas)
      alAplicar(r.preguntas)
      setChocan(r.chocan)
    },
  })
  const { limpiar } = borrador
  // Deshizo lo que había escrito (o se guardó): la copia se va. Antes de haber escrito algo no, para no borrar la que se ofrece.
  const hubo = useRef(false)
  const cuantos = porGuardar.length
  useEffect(() => {
    if (cuantos > 0) hubo.current = true
    else if (hubo.current) limpiar()
  }, [cuantos, limpiar])
  useImperativeHandle(ref, () => ({ limpiar: () => (chocan.length === 0 ? limpiar() : undefined), descartar: borrador.borrar }), [chocan.length, limpiar, borrador.borrar])

  const sacar = (cambio: CambioDePregunta) => setChocan((antes) => antes.filter((c) => c !== cambio))
  return (
    <>
      <AvisoDeBorrador guardadoEl={borrador.borradorEncontrado?.guardadoEl ?? null} onRecuperar={borrador.recuperar} onDescartar={borrador.descartar} />
      {chocan.length > 0 && (
        <ul role="list" aria-label={T.titulo} className="space-y-3">
          {chocan.map((cambio) => {
            const sigue = preguntas.some((q) => q.id === cambio.pregunta.id)
            return (
              <li key={cambio.pregunta.id} className="space-y-2 rounded-md border border-flojo bg-flojo-fondo p-3">
                <p className="cuerpo-s font-semibold text-texto">{sigue ? T.cambio : T.yaNoEsta}</p>
                <p className="nota whitespace-pre-line break-words text-texto">{cambio.pregunta.question}</p>
                <div className="flex flex-wrap gap-2">
                  {sigue && (
                    <Boton
                      variante="secundario"
                      onClick={() => {
                        alAplicar(preguntas.map((q) => (q.id === cambio.pregunta.id ? cambio.pregunta : q)))
                        sacar(cambio)
                      }}
                    >
                      {T.usarLoMio}
                    </Boton>
                  )}
                  <Boton variante="secundario" onClick={() => sacar(cambio)}>
                    {sigue ? T.dejarLaDeAhora : T.descartar}
                  </Boton>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
