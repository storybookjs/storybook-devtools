import { expect, fn, userEvent, within, waitFor } from 'storybook/test'
import preview from '../../.storybook/preview'
import TaskCard from './TaskCard.vue'

const meta = preview.meta({
  component: TaskCard,
  args: {
    task: {
      id: '1',
      title: 'Review component highlighter PR',
      status: 'in-progress',
      metadata: {
        priority: 'high',
        dueDate: 'Today',
        assignee: { name: 'Alice' },
      },
    },
    showAction: true,
    onAction: fn(),
  },
})

export const InProgress = meta.story({
  play: async ({ canvas, canvasElement, userEvent, args }) => {
    await expect(canvas.getByText('Today')).toBeVisible()
    await expect(canvas.getByText('Alice')).toBeVisible()
    await expect(canvasElement.querySelectorAll('svg.task-card-icon')).toHaveLength(2)
    const card = canvasElement.querySelector('.task-card')!
    await expect(getComputedStyle(card).borderStyle).toBe('solid')
    await expect(canvas.getByText('in progress')).toHaveStyle({ textTransform: 'uppercase' })
    const button = canvas.getByRole('button', { name: 'View Details' })
    await userEvent.click(button)
    await expect(args.onAction).toHaveBeenCalledOnce()
  },
})

export const Pending = meta.story({
  args: {
    task: {
      id: '2',
      title: 'Write release notes',
      status: 'pending',
      metadata: {
        priority: 'medium',
        dueDate: 'Tomorrow',
        assignee: { name: 'Bob' },
      },
    },
  },
})

export const Completed = meta.story({
  args: {
    task: {
      id: '3',
      title: 'Set up CI pipeline',
      status: 'completed',
      metadata: {
        priority: 'low',
        dueDate: 'Last week',
        assignee: { name: 'Carol' },
      },
    },
  },
})

export const WithoutAction = meta.story({
  args: { showAction: false },
  play: async ({ canvas, args }) => {
    await expect(canvas.queryByRole('button')).toBeNull()
    await expect(args.onAction).not.toHaveBeenCalled()
  },
})

export const Showaction = meta.story({
  args: {
    task: {
      id: "1",
      title: "Review component highlighter PR",
      status: "in-progress",
      metadata: {
        priority: "high",
        dueDate: "Today",
        assignee: {
          name: "Alice",
        },
      },
    },
    showAction: true,
    onAction: fn(),
  },
  play: async ({ canvasElement }) => {
    const body = canvasElement.ownerDocument.body;
    const canvas = within(body);
    await waitFor(() => expect(body.querySelector('.task-card:nth-child(2) > .task-card-actions')).toBeInTheDocument());
    await userEvent.click(body.querySelector('.task-card:nth-child(2) > .task-card-actions'));
    await userEvent.click((await canvas.findAllByRole('button', { name: 'View Details' }))[0]);
  },
});
