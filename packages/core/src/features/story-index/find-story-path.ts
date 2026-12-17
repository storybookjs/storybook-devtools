import * as path from 'pathe'
import { findStoryCandidates } from '../../shared/story-matching'
import type { StoryIndexService } from './service'

/** Absolute path of the component's story file, or `null` without one. */
export async function findStoryPath(
  storyIndexService: StoryIndexService,
  componentPath: string,
): Promise<string | null> {
  const { entries } = await storyIndexService.getIndex()
  const relativeFilePath = path.relative(storyIndexService.cwd, componentPath)
  const importPath = findStoryCandidates(entries, relativeFilePath)[0]?.importPath
  return importPath ? path.resolve(storyIndexService.cwd, importPath) : null
}
