/**
 * AG8 · La pantalla del alumno (aulas) cumple lo que el encargo pide del
 * invitado. Análisis estático: la página es un componente cliente grande y su
 * render completo depende de media app; lo que importa acá son tres guardas.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const fuente = readFileSync(join(__dirname, '..', 'components/alumno/mis-aulas.tsx'), 'utf8')

describe('AG8 · aulas para el invitado', () => {
  it('lee cuántas le quedan de /api/student/guest/practica', () => {
    expect(fuente).toContain("'/api/student/guest/practica'")
  })

  it('muestra el tope sólo al invitado, con textoDeTope(quedan)', () => {
    // AK2: el tope va una vez, arriba de la sección «Practicar sin nota».
    expect(fuente).toMatch(/esInvitado && practicaInvitado && practicaInvitado\.quedan < PRACTICAS_POR_DIA_DEL_INVITADO && classrooms\.some\(puedePracticar\)[\s\S]{0,300}textoDeTope\(practicaInvitado\.quedan\)/)
  })

  it('con 0 prácticas no monta el generador de preguntas', () => {
    // AK2: sin cupo no se monta ni «Practicar [tema]» ni el generador de varios temas.
    expect(fuente).toMatch(/sinCupo = esInvitado && practicaInvitado\?\.quedan === 0/)
    expect(fuente).toMatch(/abierto && !sinCupo && \([\s\S]{0,400}<VariosTemas/)
    expect(fuente).toMatch(/!sinCupo && \([\s\S]{0,600}<TemasPorUnidad/)
  })

  it('en un grupo con la práctica apagada dice por qué (texto de textos.ts)', () => {
    expect(fuente).toMatch(/practicaInvitado\?\.apagados\.includes\(classroom\.id\)[\s\S]{0,200}PRACTICA_SIN_CUENTA\.invitado\.apagada/)
  })

  it('AK2 · las anclas de la pantalla existen: #join-code y el destino del botón del vacío', () => {
    expect(fuente).toContain('id="join-code"')
    const destinos = [...fuente.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1])
    expect(destinos).toContain('join-code')
    for (const id of destinos) expect(fuente).toMatch(new RegExp(`id=\"${id}\"`))
    expect(fuente).not.toContain("getElementById('mis-grupos')")
  })

  it('AK2 · sin cupo el invitado no ve «Practicar los mismos temas»; el vacío no abre «Elegir varios temas»; la sección no se dibuja con todos los grupos cerrados', () => {
    expect(fuente).toMatch(/sin_intentos[\s\S]{0,120}!\(esInvitado && practicaInvitado\?\.quedan === 0\)[\s\S]{0,120}<PracticaExtra/)
    expect(fuente).toMatch(/classrooms\.some\(\(c\) => c\.status !== 'closed'\)/)
    expect(fuente).not.toMatch(/setActiveId\(grupoParaPracticar\.id\)/)
  })
})
