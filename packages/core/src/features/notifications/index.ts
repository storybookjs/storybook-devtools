import { defineDevtoolsModule } from '../../kernel/module'
import { notify } from './rpc/notify'
import { DevToolsNotificationService } from './service'

export const notificationsModule = defineDevtoolsModule({
  name: 'notifications',
  rpc: [notify],
  setupHub({ ctx, host }) {
    // Upgrade from console output when the hub provides a Messages API.
    if (ctx.messages) {
      host.state.notifications = new DevToolsNotificationService(ctx.messages)
    }
  },
})
