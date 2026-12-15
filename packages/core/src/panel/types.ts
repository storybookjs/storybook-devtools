export interface RegistryInstance {
  id: string
  meta: {
    componentName: string
    filePath: string
    relativeFilePath?: string
    sourceId: string
    isDefaultExport?: boolean
  }
  serializedProps?: Record<string, unknown>
  isConnected: boolean
  /** Top-level prop keys the user has live-edited (differ from original). */
  editedProps?: string[]
}

// ─── Types ──────────────────────────────────────────────────────────

export interface CoverageEntry {
  componentName: string
  filePath: string
  relativeFilePath: string
  hasStory: boolean
  storyPath: string | null
}

export interface CoverageData {
  entries: CoverageEntry[]
  totalComponents: number
  coveredComponents: number
  coveragePercent: number
}
