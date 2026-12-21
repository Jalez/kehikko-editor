import { test } from 'bun:test'
import { checkCoverage } from '../behaviour/steps.ts'

test('every documented use case has an executable scenario', checkCoverage)
