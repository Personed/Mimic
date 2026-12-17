import { join } from 'node:path'
import { readFile, readdir } from 'node:fs/promises'

const licenses = ['vue','@lucide/vue','qrcode','dijkstrajs','tweetnacl','ws',
  '@fontsource-variable/space-grotesk', '@fontsource-variable/dm-sans']
let notices = ''
for (const pkg of licenses) {
  const folder = join('node_modules', pkg)
  const license = (await readdir(folder)).find(name => /^license(\..*)?$/i.test(name))
  notices += pkg + '\n' + await readFile(join(folder,license),'utf8') + '\n\n'
}
export { notices }
