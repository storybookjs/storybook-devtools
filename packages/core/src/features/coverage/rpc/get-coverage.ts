import { defineRpcFunction } from 'devframe'
import { collectCoverage } from '../dashboard'
import { getStorybookDevframeContext } from '../../../kernel/context'

// Coverage dashboard — RPC to fetch coverage data
export const getCoverage = defineRpcFunction({
  name: 'get-coverage',
  type: 'query',
  setup: (ctx) => {
    const { state, storyIndexService } = getStorybookDevframeContext(ctx)
    return {
      handler: () =>
        collectCoverage(storyIndexService, state.transformedComponents),
    }
  },
})
