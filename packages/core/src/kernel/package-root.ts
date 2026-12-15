import * as fs from 'fs'
import * as path from 'pathe'
import { fileURLToPath } from 'url'

/** Nearest directory at or above `fileUrl` that holds a `package.json`. */
export function findPackageRoot(fileUrl: string): string {
  let dir = path.dirname(fileURLToPath(fileUrl))
  while (!fs.existsSync(path.join(dir, 'package.json'))) {
    const parent = path.dirname(dir)
    if (parent === dir) {
      throw new Error(`[storybook-devtools] no package.json above ${fileUrl}`)
    }
    dir = parent
  }
  return dir
}
