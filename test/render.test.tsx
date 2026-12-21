import { journeys } from '../behaviour/steps.ts'
import { afterEach, describe, expect, test } from 'bun:test'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Passage } from 'kehikot-module-protocol'
import { waitForWrites } from 'kehikot-module-protocol/testing'

import { Screen, type Host } from '../src/app.tsx'
import type { CodeEditorProps } from '../src/view/code-editor.tsx'
import type { Api, Opened, SaveAnswer } from '../src/wire/api.ts'

const { journey, runJourneys } = journeys('render.test.tsx.feature')

afterEach(() => {
  cleanup()
  try {
    sessionStorage.clear()
    localStorage.clear()
  } catch {
    /* none */
  }
})

const passage = (path: string): Passage => ({ path, page: null, from: null, to: null, quoted: '', section: null })

function host(over: Partial<Host> = {}): Host {
  return {
    where: 'hosted',
    project: 'Thesis',
    projectPath: '/work/thesis',
    projectId: null,
    passage: passage('/work/thesis/a.ts'),
    header: () => {},
    ...over,
  }
}

/** CodeMirror does not lay out without a layout engine; a textarea stands in, with the same props. */
function Plain({ tab, text, generation, readOnly, onChange, onSave }: CodeEditorProps) {
  return (
    <textarea
      key={`${tab}:${generation}`}
      aria-label="code"
      defaultValue={text}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 's' && event.metaKey) {
          event.preventDefault()
          onSave()
        }
      }}
    />
  )
}

function fakeApi(files: Record<string, Partial<Opened>>, onSave: (path: string, text: string, base: string) => SaveAnswer = () => ({ kind: 'saved', version: 'v2', unchanged: false })) {
  const saves: { path: string; text: string; base: string }[] = []
  /* As the stream does: once as it opens, then at each change the test sends. */
  const streams: { path: string; onChange: () => void }[] = []
  const stamps = { count: 0, version: null as string | null }
  const api: Api = {
    changes(_projectPath, path, onChange) {
      const one = { path, onChange }
      streams.push(one)
      onChange()
      return () => void streams.splice(streams.indexOf(one), 1)
    },
    async open(_projectPath, path) {
      const file = files[path]
      if (!file) return { ok: false, kind: 'refused', status: 404, error: 'That file is not somewhere this app can look.', body: null }
      return {
        ok: true,
        status: 200,
        body: { root: '/work/thesis', path, relative: path.replace('/work/thesis/', ''), text: '', version: 'v1', eol: '\n', language: null, readOnly: null, hidden: false, ...file },
      }
    },
    async stamp() {
      stamps.count += 1
      return stamps.version === null ? null : { version: stamps.version }
    },
    async save(_projectPath, path, text, base) {
      saves.push({ path, text, base })
      return onSave(path, text, base)
    },
    async editing() {},
  }
  return { api, saves, streams, stamps }
}

describe('the editor page', () => {
  journey('I point at a file on the canvas', 'the editor opens a clean copy', async function* () {
    const { api } = fakeApi({ '/work/thesis/a.ts': { text: 'const a = 1\n' } })
    render(<Screen host={host()} api={api} Code={Plain} />)
    yield
    await waitFor(() => expect(screen.getByTestId('name').textContent).toBe('a.ts'))
    expect((screen.getByLabelText('code') as HTMLTextAreaElement).value).toBe('const a = 1\n')
    expect(screen.queryByTestId('unsaved')).toBeNull()
    expect((screen.getByTestId('save') as HTMLButtonElement).disabled).toBe(true)
  })

  journey('I edit a file', 'Save becomes available', async function* () {
    const { api, saves } = fakeApi({ '/work/thesis/a.ts': { text: 'one\n', version: 'v1' } })
    render(<Screen host={host()} api={api} Code={Plain} />)
    yield
    await waitFor(() => screen.getByLabelText('code'))
    fireEvent.change(screen.getByLabelText('code'), { target: { value: 'two\n' } })
    expect(screen.getByTestId('unsaved')).toBeDefined()
    expect((screen.getByTestId('save') as HTMLButtonElement).disabled).toBe(false)
    fireEvent.keyDown(screen.getByLabelText('code'), { key: 's', metaKey: true })
    await waitFor(() => expect(saves).toEqual([{ path: '/work/thesis/a.ts', text: 'two\n', base: 'v1' }]))
    await waitFor(() => expect(screen.queryByTestId('unsaved')).toBeNull())
    expect(screen.getByTestId('said').textContent).toBe('Saved.')
  })

  journey('a save fails', 'my edit remains with the failure message', async function* () {
    const { api } = fakeApi({ '/work/thesis/a.ts': { text: 'one\n' } }, () => ({
      kind: 'conflict',
      version: 'v9',
      text: 'theirs\n',
      said: 'The file changed on disk since you started editing it, so nothing was saved.',
    }))
    render(<Screen host={host()} api={api} Code={Plain} />)
    yield
    await waitFor(() => screen.getByLabelText('code'))
    fireEvent.change(screen.getByLabelText('code'), { target: { value: 'mine\n' } })
    fireEvent.click(screen.getByTestId('save'))
    await waitFor(() => expect(screen.getByTestId('changed').textContent).toContain('changed on disk'))
    expect(screen.getByTestId('unsaved')).toBeDefined()
    fireEvent.click(screen.getByTestId('compare'))
    await waitFor(() => expect(screen.getByTestId('comparison').textContent).toContain('theirs'))
    expect(screen.getByTestId('comparison').textContent).toContain('mine')
    expect(screen.getByTestId('reload')).toBeDefined()
  })

  test('a host that draws the footer is told the file and whether it is saved; the page draws no bar of its own', async () => {
    const footers: { id: string; text?: string; level?: string }[][] = []
    const { api } = fakeApi({ '/work/thesis/a.ts': { text: 'one\n', language: 'TypeScript' } })
    render(<Screen host={host({ drawsFooter: true, footer: (items) => void footers.push(items as never) })} api={api} Code={Plain} />)
    await waitFor(() => expect(footers.at(-1)?.find((i) => i.id === 'file')?.text).toBe('a.ts'))
    expect(footers.at(-1)?.find((i) => i.id === 'status')).toMatchObject({ text: 'Saved' })
    expect(footers.at(-1)?.find((i) => i.id === 'language')).toMatchObject({ text: 'TypeScript' })
    expect(screen.queryByTestId('name')).toBeNull()
    fireEvent.change(screen.getByLabelText('code'), { target: { value: 'two\n' } })
    await waitFor(() => expect(footers.at(-1)?.find((i) => i.id === 'status')).toMatchObject({ text: 'Unsaved', level: 'warn' }))
  })

  test('a host that does not draw the footer is sent none, and the page keeps its bar', async () => {
    const footers: unknown[] = []
    const { api } = fakeApi({ '/work/thesis/a.ts': { text: 'one\n' } })
    render(<Screen host={host({ drawsFooter: false, footer: (items) => void footers.push(items) })} api={api} Code={Plain} />)
    await waitFor(() => expect(screen.getByTestId('name').textContent).toBe('a.ts'))
    expect(footers).toHaveLength(0)
  })

  journey('I open a read-only file', 'the editor identifies its owner', async function* () {
    const owned = 'This is Paper’s LaTeX source. Paper edits it through its proposals.'
    const { api } = fakeApi({ '/work/thesis/.kehikot/paper/t/main.tex': { text: 'x', readOnly: owned } })
    render(<Screen host={host({ passage: passage('/work/thesis/.kehikot/paper/t/main.tex') })} api={api} Code={Plain} />)
    yield
    await waitFor(() => expect(screen.getByTestId('why-read-only').textContent).toBe(owned))
    expect(screen.getByTestId('read-only')).toBeDefined()
    expect(screen.queryByTestId('save')).toBeNull()
    expect((screen.getByLabelText('code') as HTMLTextAreaElement).readOnly).toBe(true)
  })

  test('with unsaved changes, a new passage opens beside it and never takes the edit away', async () => {
    const { api } = fakeApi({ '/work/thesis/a.ts': { text: 'one\n' }, '/work/thesis/b.ts': { text: 'bee\n' } })
    const { rerender } = render(<Screen host={host()} api={api} Code={Plain} />)
    await waitFor(() => screen.getByLabelText('code'))
    fireEvent.change(screen.getByLabelText('code'), { target: { value: 'edited\n' } })
    rerender(<Screen host={host({ passage: passage('/work/thesis/b.ts') })} api={api} Code={Plain} />)
    await waitFor(() => expect(screen.getByTestId('name').textContent).toBe('b.ts'))
    expect(screen.getAllByTestId('tab').map((tab) => tab.textContent)).toEqual(['a.ts', 'b.ts'])
    fireEvent.click(screen.getAllByTestId('tab')[0]!)
    await waitFor(() => expect((screen.getByLabelText('code') as HTMLTextAreaElement).value).toBe('edited\n'))
  })

  journey('I restore an unsaved file', 'the project draft returns', async function* () {
    const files = { '/work/thesis/a.ts': { text: 'one\n', version: 'v1' } }
    const first = fakeApi(files)
    render(<Screen host={host({ projectId: 'thesis-0a1b2c' })} api={first.api} Code={Plain} />)
    yield
    await waitFor(() => screen.getByLabelText('code'))
    fireEvent.change(screen.getByLabelText('code'), { target: { value: 'draft\n' } })
    await act(() => new Promise((done) => setTimeout(done, 300)))
    cleanup()
    /* The project was renamed: a new path, the same id. */
    const moved = { '/work/renamed/a.ts': { text: 'one\n', version: 'v1', relative: 'a.ts' } }
    const second = fakeApi(moved)
    render(<Screen host={host({ projectId: 'thesis-0a1b2c', projectPath: '/work/renamed', passage: passage('/work/renamed/a.ts') })} api={second.api} Code={Plain} />)
    await waitFor(() => expect((screen.getByLabelText('code') as HTMLTextAreaElement).value).toBe('draft\n'))
    expect(screen.getByTestId('unsaved')).toBeDefined()
    expect(screen.getByTestId('said').textContent).toContain('unsaved changes are back')
  })

  test('the header it declares has Save, Reload, Revert, Wrap, Search and the pickers, and none for agents', async () => {
    const declared: { id: string; agents: boolean }[][] = []
    const { api } = fakeApi({ '/work/thesis/a.ts': { text: 'one\n' } })
    render(<Screen host={host({ header: (items) => void declared.push(items as { id: string; agents: boolean }[]) })} api={api} Code={Plain} />)
    await waitFor(() => expect(declared.at(-1)?.map((item) => item.id)).toEqual(['save', 'reload', 'revert', 'wrap', 'search', 'palette.show', 'quickOpen.file', 'workspace.goToSymbol', 'keybindings.open', 'keybindings.openJson', 'recent']))
    expect(declared.at(-1)?.every((item) => !item.agents)).toBe(true)
  })

  journey('I reopen with Wrap lines enabled', 'the saved preference applies', async function* () {
    let kept: unknown = { wrap: true, other: 'x' }
    const wrote: [unknown, number | undefined][] = []
    const declared: { id: string; checked?: boolean }[][] = []
    const press = { current: (_press: { item: string; value?: unknown }): unknown => undefined }
    const { api } = fakeApi({ '/work/thesis/a.ts': { text: 'one\n' } })
    const keeping = {
      read: (() => ({ kept })) as NonNullable<Host['read']>,
      remember: ((next: unknown, after?: number) => {
        kept = next
        wrote.push([next, after])
      }) as NonNullable<Host['remember']>,
    }
    const draw = () => (
      <Screen
        host={host({ kept, ...keeping, header: (items) => void declared.push(items as { id: string; checked?: boolean }[]) })}
        api={api}
        Code={Plain}
        press={press as never}
      />
    )
    const view = render(draw())
    yield
    await waitFor(() => expect(declared.at(-1)?.find((item) => item.id === 'wrap')?.checked).toBe(true))
    /* The page also keeps its own tabs, once the file has opened (when, is not this test's business):
     * let that write happen first, so what the press wrote is the only thing left to look at. */
    await waitForWrites(wrote, ([next]) => Boolean((next as { tabs?: unknown }).tabs), { clear: true })
    act(() => void press.current({ item: 'wrap', value: false }))
    expect(wrote).toEqual([[{ wrap: false, other: 'x', tabs: expect.anything() }, 300]])
    view.rerender(draw())
    await waitFor(() => expect(declared.at(-1)?.find((item) => item.id === 'wrap')?.checked).toBe(false))
  })

  test('without a kept value lines do not wrap, and a press still turns it on', async () => {
    const declared: { id: string; checked?: boolean }[][] = []
    const press = { current: (_press: { item: string; value?: unknown }): unknown => undefined }
    const { api } = fakeApi({ '/work/thesis/a.ts': { text: 'one\n' } })
    render(<Screen host={host({ header: (items) => void declared.push(items as { id: string; checked?: boolean }[]) })} api={api} Code={Plain} press={press as never} />)
    await waitFor(() => expect(declared.at(-1)?.find((item) => item.id === 'wrap')?.checked).toBe(false))
    act(() => void press.current({ item: 'wrap', value: true }))
    await waitFor(() => expect(declared.at(-1)?.find((item) => item.id === 'wrap')?.checked).toBe(true))
  })

  test('each not-ready state is the shared cover', () => {
    const none = { projectPath: null, project: null, passage: null }
    for (const [where, state] of [['listening', 'waiting'], ['unhosted', 'unhosted'], ['hosted', 'no-project']] as const) {
      const { container } = render(<Screen host={host({ ...none, where })} api={fakeApi({}).api} Code={Plain} />)
      expect(container.querySelector('[data-cover]')?.getAttribute('data-cover')).toBe(state)
      cleanup()
    }
  })
})

describe('the open file is told when it changed on disk, never asked on a clock', () => {
  test('one stamp as the stream opens, no interval, and another only when the server says so', async () => {
    const realInterval = globalThis.setInterval
    let intervals = 0
    globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => (intervals++, realInterval(...args))) as typeof setInterval
    try {
      const fake = fakeApi({ '/work/thesis/a.ts': { text: 'const a = 1\n' } })
      let opens = 0
      const open = fake.api.open
      fake.api.open = (...args) => (opens++, open(...args))
      render(<Screen host={host()} api={fake.api} Code={Plain} />)
      await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))))
      /* Counted before `waitFor`, which keeps an interval of its own. */
      expect(intervals).toBe(0)
      await waitFor(() => expect(screen.getByTestId('name').textContent).toBe('a.ts'))
      expect(fake.streams.map((one) => one.path)).toEqual(['/work/thesis/a.ts'])
      expect(fake.stamps.count).toBe(1)
      expect(opens).toBe(1)

      /* A while later, with no news, nothing more was asked. */
      await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 300))))
      expect(fake.stamps.count).toBe(1)

      /* Another program wrote the file: the server says so, the page asks the stamp, sees a new version and reloads. */
      fake.stamps.version = 'v9'
      await act(async () => fake.streams.forEach((one) => one.onChange()))
      expect(fake.stamps.count).toBe(2)
      await waitFor(() => expect(opens).toBe(2))
      cleanup()
      expect(fake.streams).toHaveLength(0)
    } finally {
      globalThis.setInterval = realInterval
    }
  })
})

runJourneys()
