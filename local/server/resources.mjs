import { getAsset, isSea } from 'node:sea'
import { readFile } from 'node:fs/promises'

// A packaged host uses only the resources in its executable. Never look for
// replacement scripts, certificates or assets next to a downloaded .exe.
export async function resource(name) {
  if (isSea()) return Buffer.from(getAsset(name))
  return readFile(new URL(name, import.meta.url))
}
