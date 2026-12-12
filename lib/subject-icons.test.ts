import { describe, expect, it } from 'vitest'
import { SUBJECT_ICON_COMPONENTS } from './subject-icons'
import { SUBJECT_ICON_OPTIONS } from './subject-appearance'

describe('subject-icons', () => {
  it('hay un componente por cada nombre que se puede elegir (y ninguno de más)', () => {
    expect(Object.keys(SUBJECT_ICON_COMPONENTS).sort()).toEqual([...SUBJECT_ICON_OPTIONS].sort())
    for (const nombre of SUBJECT_ICON_OPTIONS) expect(SUBJECT_ICON_COMPONENTS[nombre]).toBeTruthy()
  })
})
