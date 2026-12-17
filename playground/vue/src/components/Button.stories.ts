import preview from '../../.storybook/preview';
import { fn } from 'storybook/test';
import Button from './Button.vue';

const meta = preview.meta({
  component: Button,
});

export const Secondary = meta.story({
  render: (args) => ({
    components: { Button },
    setup() {
      const componentArgs = Object.fromEntries(
        Object.entries(args).filter(([key]) => !key.startsWith('slot:')),
      );
      return { componentArgs };
    },
    template: `<Button v-bind="componentArgs">Filter</Button>`,
  }),
  args: {
    variant: "secondary",
    size: "default",
    onClick: fn(),
  },
});

export const Primary = meta.story({
  render: (args) => ({
    components: { Button },
    setup() {
      const componentArgs = Object.fromEntries(
        Object.entries(args).filter(([key]) => !key.startsWith('slot:')),
      );
      return { componentArgs };
    },
    template: `<Button v-bind="componentArgs">+ New Task</Button>`,
  }),
  args: {
    variant: "primary",
    size: "default",
    onClick: fn(),
  },
});

export const Secondary2 = meta.story({
  render: (args) => ({
    components: { Button },
    setup() {
      const componentArgs = Object.fromEntries(
        Object.entries(args).filter(([key]) => !key.startsWith('slot:')),
      );
      return { componentArgs };
    },
    template: `<Button v-bind="componentArgs"> View Details </Button>`,
  }),
  args: {
    variant: "secondary",
    size: "small",
    onClick: fn(),
  },
});
