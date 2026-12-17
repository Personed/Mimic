import { join } from 'node:path'
import { readFile, readdir } from 'node:fs/promises'

const licenses = ['vue','@lucide/vue','qrcode','dijkstrajs','tweetnacl','ws',
  '@fontsource-variable/space-grotesk', '@fontsource-variable/dm-sans']
let notices = `Ícones de League of Legends · © Riot Games, Inc.
Data Dragon 16.24.1 (pt_BR) · https://developer.riotgames.com/docs/lol#data-dragon
Espólios e loja · recursos do cliente 16.24 via https://raw.communitydragon.org/16.24/plugins/rcp-be-lol-game-data/
Mimic não tem o endosso da Riot Games. A licença MIT do código não abrange os recursos gráficos da Riot.

`
for (const pkg of licenses) {
  const folder = join('node_modules', pkg)
  const license = (await readdir(folder)).find(name => /^license(\..*)?$/i.test(name))
  notices += pkg + '\n' + await readFile(join(folder,license),'utf8') + '\n\n'
}
export { notices }
