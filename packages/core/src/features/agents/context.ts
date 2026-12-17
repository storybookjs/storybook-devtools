import type { DevframeNodeContext } from 'devframe'
import type { AgentRegistry } from './registry'
import type { AgentService } from './service'

const services = new WeakMap<DevframeNodeContext, AgentService>()
const registries = new WeakMap<DevframeNodeContext, AgentRegistry>()

export function setAgentService(ctx: DevframeNodeContext, service: AgentService): void {
  services.set(ctx, service)
}

export function getAgentService(ctx: DevframeNodeContext): AgentService {
  const service = services.get(ctx)
  if (!service) throw new Error('Agents are not enabled. Set the `agents` option.')
  return service
}

export function setAgentRegistry(ctx: DevframeNodeContext, registry: AgentRegistry): void {
  registries.set(ctx, registry)
}

export function getAgentRegistry(ctx: DevframeNodeContext): AgentRegistry {
  const registry = registries.get(ctx)
  if (!registry) throw new Error('Agent settings are not enabled. Set the `agentSettings` option.')
  return registry
}
