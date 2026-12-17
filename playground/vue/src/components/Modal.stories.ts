import preview from '../../.storybook/preview';
import { fn } from 'storybook/test';
import Modal from './Modal.vue';

const meta = preview.meta({
  component: Modal,
});

export const Default = meta.story({
  render: (args) => ({
    components: { Modal, TaskForm },
    setup() {
      const componentArgs = Object.fromEntries(
        Object.entries(args).filter(([key]) => !key.startsWith('slot:')),
      );
      return { componentArgs };
    },
    template: `<Modal v-bind="componentArgs"><TaskForm show-cancel="" @submit="() => {}" @cancel="() => {}" /></Modal>`,
  }),
  args: {
    title: "Create New Task",
    isOpen: false,
    onClose: fn(),
  },
});
