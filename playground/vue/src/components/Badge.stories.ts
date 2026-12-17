import preview from '../../.storybook/preview';
import Badge from './Badge.vue';

const meta = preview.meta({
  component: Badge,
});

export const Inprogress = meta.story({
  args: {
    status: "in-progress",
  },
});

export const Pending = meta.story({
  args: {
    status: "pending",
  },
});

export const Completed = meta.story({
  args: {
    status: "completed",
  },
});
