import { test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { type StepDefinition, parseFeature, binding, matching, useCaseProblems } from 'journey-protocol/testing/gherkin'

type Walk = Generator<void> | AsyncGenerator<void>

class World {
  walk?: Walk

  async end() {
    await this.walk?.return(undefined)
  }
}

const read = (file: string) => readFileSync(join(import.meta.dir, file), 'utf8')

export function checkCoverage() {
  const known = Array.from(read('../docs/use-cases.md').matchAll(/\*\*(UC-[A-Z0-9-]+)\*\*/g), match => match[1]!)
  const features = readdirSync(import.meta.dir).filter(file => file.endsWith('.feature')).map(file => {
    const source = file.replace(/\.feature$/, '')
    if (!read('../test/' + source).includes(`journeys('${file}')`)) throw Error('Missing binding for ' + file)
    return parseFeature(file, read(file))
  })
  const errors = useCaseProblems(features, known, [])
  if (!features.length || errors.length) throw Error(errors.join('\n') || 'No features')
}

// Keep the fixture local to the walk. When runs up to the yield, Then resumes
// with the same page or server and checks its response. A mismatch fails closed.
export function journeys(file: string) {
  const feature = parseFeature(file, read(file))
  const steps: StepDefinition<World>[] = []
  function journey(action: string, outcome: string, start: () => Walk) {
    steps.push({ pattern: action, async run(world) {
      world.walk = start()
      if ((await world.walk.next()).done) throw Error('Missing outcome')
    } }, { pattern: outcome, async run(world) {
      if (!world.walk || !(await world.walk.next()).done) throw Error('Incomplete outcome')
    } })

    // Register in the original describe block so its setup and cleanup still apply.
    for (const scenario of feature.scenarios.filter(s => s.steps[0]?.text === action)) {
      test(scenario.name, async () => {
        const world = new World()
        try {
          if (scenario.steps[1]?.text !== outcome) throw Error('Unexpected outcome')
          for (const line of scenario.steps) {
            const matches = matching(steps, line.text)
            if (matches.length !== 1) throw Error('Unbound or ambiguous: ' + line.text)
            await matches[0]!.definition.run(world, ...matches[0]!.args)
          }
        } finally {
          await world.end()
        }
      })
    }
  }

  function runJourneys() {
    test(file + ' has complete bindings', () => {
      for (const { name, steps: lines } of feature.scenarios) {
        if (lines.length !== 2 || lines[0]?.keyword !== 'When' || lines[1]?.keyword !== 'Then')
          throw Error('Incomplete scenario ' + name)
      }
      const errors = Object.values(binding([feature], steps)).flat()
      if (errors.length) throw Error(errors.join('\n'))
    })
  }
  return { journey, runJourneys }
}
