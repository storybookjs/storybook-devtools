import preview from '../../.storybook/preview';
import Header from './Header.vue';

const meta = preview.meta({
  component: Header,
});

export const Default = meta.story({
  args: {
    title: "TaskFlow Vue",
    userName: "John Doe",
  },
});
