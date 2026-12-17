import preview from '../../.storybook/preview';
import TaskList from './TaskList.vue';
import Button from './Button.vue';
import TaskCard from './TaskCard.vue';

const meta = preview.meta({
  component: TaskList,
});

export const Default = meta.story({
  render: (args) => ({
    components: { TaskList, Button, TaskCard },
    setup() {
      const componentArgs = Object.fromEntries(
        Object.entries(args).filter(([key]) => !key.startsWith('slot:')),
      );
      return { componentArgs };
    },
    template: `<TaskList v-bind="componentArgs"><TaskCard :task='{"id":"1","title":"Review component highlighter PR","status":"in-progress","metadata":{"priority":"high","dueDate":"Today","assignee":{"name":"Alice"}}}' show-action="" @action="() => {}" /><TaskCard :task='{"id":"2","title":"Write documentation for new features","status":"pending","metadata":{"priority":"medium","dueDate":"Tomorrow","assignee":{"name":"Bob"}}}' show-action="" @action="() => {}" /><TaskCard :task='{"id":"3","title":"Update dependencies to latest versions","status":"completed","metadata":{"priority":"low","dueDate":"Yesterday","assignee":{"name":"Charlie"}}}' show-action="" @action="() => {}" /><Button variant="secondary" @click="() => {}">Load more</Button></TaskList>`,
  }),
  args: {
    title: "All Tasks",
    count: 3,
  },
});
