// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { LoQueYaSabes } from './lo-que-ya-sabes'
import { AUTODIDACTA as T } from '@/lib/textos'

afterEach(cleanup)

describe('L18-c · «Lo que ya sabés»', () => {
  it('vacío no se dibuja', () => {
    const { container } = render(<LoQueYaSabes temas={[]} />)
    expect(container.innerHTML).toBe('')
  })
  it('con temas los lista', () => {
    render(<LoQueYaSabes temas={['X', 'Y']} />)
    expect(screen.getByRole('heading', { name: T.loQueSabes })).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['X', 'Y'])
  })
})
