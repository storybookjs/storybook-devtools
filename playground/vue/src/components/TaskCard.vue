<script setup lang="ts">
import Button from './Button.vue'
import Badge from './Badge.vue'

export interface Task {
  id: string
  title: string
  status: 'pending' | 'in-progress' | 'completed'
  metadata: {
    priority: 'high' | 'medium' | 'low'
    dueDate: string
    assignee: {
      name: string
      avatar?: string
    }
  }
}

interface TaskCardProps {
  task: Task
  showAction?: boolean
}

defineProps<TaskCardProps>()

defineEmits<{
  action: []
}>()
</script>

<template>
  <div class="task-card">
    <div class="task-card-header">
      <span class="task-card-title">{{ task.title }}</span>
      <Badge :status="task.status" />
    </div>
    <div class="task-card-meta">
      <span class="task-card-priority">
        <span class="task-card-priority-dot" :class="task.metadata.priority" />
        {{ task.metadata.priority }}
      </span>
      <span class="task-card-due">
        <svg class="task-card-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z" />
        </svg>
        {{ task.metadata.dueDate }}
      </span>
      <span class="task-card-assignee">
        <svg class="task-card-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
        </svg>
        {{ task.metadata.assignee.name }}
      </span>
    </div>
    <div v-if="showAction" class="task-card-actions">
      <Button variant="secondary" size="small" @click="$emit('action')">
        View Details
      </Button>
    </div>
  </div>
</template>
