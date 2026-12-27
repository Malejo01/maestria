// L21-d (C416) · La suite con el reloj adelantado, aparte de la de siempre:
//   RELOJ_DE_PRUEBA=2027-01-02 npx vitest run --config vitest.reloj.config.ts --maxWorkers=2
import { defineConfig, mergeConfig } from 'vitest/config'
import base from './vitest.config'

export default mergeConfig(base, defineConfig({ test: { setupFiles: ['./tests/reloj-adelantado.ts'] } }))
