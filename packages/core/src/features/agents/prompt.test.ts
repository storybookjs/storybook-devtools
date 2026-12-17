import { expect, it } from 'vitest'
import { buildImages, buildPrompt } from './prompt'

it('sends only the message without a component', () => {
  expect(buildPrompt('Hello', null)).toMatchInlineSnapshot(`
    [
      {
        "text": "Hello",
        "type": "text",
      },
    ]
  `)
})

it('describes and links the selected component', () => {
  expect(buildPrompt('Make it pink', {
    name: 'Button',
    filePath: '/app/src/My Button.tsx',
    storyPath: '/app/src/Button.stories.tsx',
    props: { label: 'Save' },
  })).toMatchInlineSnapshot(`
    [
      {
        "text": "Make it pink",
        "type": "text",
      },
      {
        "text": "Context: the component selected in the running app.
    - Name: Button
    - Source: /app/src/My Button.tsx
    - Stories: /app/src/Button.stories.tsx
    - Current props: {"label":"Save"}",
        "type": "text",
      },
      {
        "name": "My Button.tsx",
        "type": "resource_link",
        "uri": "file:///app/src/My%20Button.tsx",
      },
      {
        "name": "Button.stories.tsx",
        "type": "resource_link",
        "uri": "file:///app/src/Button.stories.tsx",
      },
    ]
  `)
})

it('names the live instance', () => {
  expect(buildPrompt('Look', {
    id: 'abc:1', name: 'Button', filePath: '/app/Button.tsx', storyPath: null, props: undefined,
  }).slice(1, 2)).toMatchInlineSnapshot(`
    [
      {
        "text": "Context: the component selected in the running app.
    - Name: Button
    - Instance ID: abc:1
    - Source: /app/Button.tsx
    - Stories: none yet",
        "type": "text",
      },
    ]
  `)
})

it('bounds large props', () => {
  const [, context] = buildPrompt('Hi', {
    name: 'Table', filePath: '/app/Table.tsx', storyPath: null, props: { rows: 'x'.repeat(10_000) },
  })
  expect(context?.type === 'text' && context.text.length).toBeLessThan(4_300)
})

it.each([
  {
    name: 'a page and a close-up',
    screenshots: [
      { view: 'page', mimeType: 'image/png', data: 'AAAA' },
      { view: 'component', mimeType: 'image/png', data: 'BBBB' },
    ],
    hasComponent: true,
    expected: ['Screenshot: the visible page, with the selected component outlined.', 'AAAA', 'Screenshot: close-up of the selected component.', 'BBBB'],
  },
  {
    name: 'a page without a component',
    screenshots: [{ view: 'page', mimeType: 'image/png', data: 'AAAA' }],
    hasComponent: false,
    expected: ['Screenshot: the visible page.', 'AAAA'],
  },
] as const)('captions $name', ({ screenshots, hasComponent, expected }) => {
  expect(buildImages(screenshots, hasComponent).map(block =>
    block.type === 'text' ? block.text : block.type === 'image' && block.data)).toEqual(expected)
})
