import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { InformeDelPiloto } from './informe-del-piloto'
import type { InformeDelInstituto, MateriaDelInforme } from '@/lib/informe-del-instituto-server'

const materia = (o: Partial<MateriaDelInforme> = {}): MateriaDelInforme => ({
  programaId: 3, nombre: 'Álgebra I', entraron: 20, practicaron: 12, dosOMas: '<5', practicasPorAlumno: 3.5,
  temasFlojos: [{ tema: 'Límites', aciertos: 20, respuestas: 10 }],
  opinion: { segundaPractica: { respuestas: 6, promedio: 4.25 }, postExamen: { respuestas: '<5', promedio: null } },
  tp: 'sin dato (falta la 078)', aprobados: { aprobe: '<5', noAprobe: '<5', noRendi: 0 }, ...o,
})
const informe = (programas: MateriaDelInforme[]): InformeDelInstituto => ({ institucionId: 7, ventana: { desde: '2026-10-01', hasta: '2026-12-22', turno: null, indice: null, origen: 'piloto' }, hay082: true, programas })
const dibujar = (programas: MateriaDelInforme[], turnos: { nombre: string; href: string; activo: boolean }[] = []) =>
  renderToStaticMarkup(<InformeDelPiloto instituto="Instituto Demo" periodo="Todo el piloto" generado="22 de diciembre de 2026" turnos={turnos} hrefTodo="/x" hrefVolver="/v" turnoElegido={false} informe={informe(programas)} />)

describe('COM7 · InformeDelPiloto', () => {
  const html = dibujar([materia()])
  it('arriba lleva la nota fija de datos agregados', () => {
    expect(html).toContain('Datos agregados, sin nombres. Un número de 1 a 4 se muestra como &lt;5.')
  })
  it('muestra los números, los temas flojos, la opinión y los aprobados con su supresión', () => {
    expect(html).toContain('Álgebra I')
    expect(html).toContain('&lt;5')
    expect(html).toContain('3,5')
    expect(html).toContain('Límites: 20 % de aciertos en 10 respuestas')
    expect(html).toContain('6 respuestas, promedio 4,25')
    expect(html).toContain('sin dato (falta la 078)')
    expect(html).not.toMatch(/>1<|>2<|>3<|>4<\//)
  })
  it('sin la 082 los aprobados dicen «sin dato (falta la 082)»', () => {
    expect(dibujar([materia({ aprobados: 'sin dato (falta la 082)' })])).toContain('sin dato (falta la 082)')
  })
  it('sin temas flojos, lo dice; sin prácticas, lo dice', () => {
    const h = dibujar([materia({ temasFlojos: [], practicasPorAlumno: null })])
    expect(h).toContain('Ningún tema llegó todavía a 5 personas.')
    expect(h).toContain('Nadie practicó todavía')
  })
  it('E13 · dice «por estudiante», no «por alumno»', () => {
    expect(html).toContain('Prácticas por estudiante')
    expect(html).not.toContain('por alumno')
  })
  it('sin materias, el aviso de vacío', () => {
    expect(dibujar([])).toContain('data-informe-vacio')
  })
  it('lo que es de pantalla no sale en el papel y cada materia no se parte', () => {
    expect(html).toContain('print:hidden')
    expect(html).toContain('print:break-inside-avoid')
  })
  it('los turnos son enlaces y el activo se marca', () => {
    const h = dibujar([materia()], [{ nombre: 'Mesa de febrero', href: '/x?turno=0', activo: true }])
    expect(h).toContain('href="/x?turno=0"')
    expect(h).toContain('aria-current="page"')
  })
  it('no trae nombres de personas, mails ni ids de usuario', () => {
    for (const prohibido of ['@', 'user_id', 'stg-']) expect(html).not.toContain(prohibido)
  })
})
