import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// The local copy answers queries a little later when many test files run at once, so wait up to 3 s, not 1 s.
configure({ asyncUtilTimeout: 3000 })

afterEach(() => cleanup())
