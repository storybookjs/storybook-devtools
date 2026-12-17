import { getHostClientContext } from '../../../client/host-context'
import { chosenAgents } from '../view/choices'

/** Whether there are agents to chat with. */
export async function hasAgents(): Promise<boolean> {
  try {
    const config = await getHostClientContext()?.rpc?.call('component-highlighter:get-config')
    return !!config && chosenAgents(config).length > 0
  } catch {
    return false
  }
}
