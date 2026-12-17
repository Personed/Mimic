// Maintenance only. The mobile client never contacts the CDN.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import resources from './collection.json' with { type:'json' }

const root = 'https://raw.communitydragon.org/16.24/plugins/rcp-be-lol-game-data/global/default/'
const cache = process.env.MIMIC_COLLECTION_CACHE
const size = 160, columns = 5, tiles = []
for (const [id, path] of Object.entries(resources)) {
  let bytes
  if (cache) bytes = await readFile(join(cache, id))
  else {
    const response = await fetch(root + path, { redirect:'error', signal:AbortSignal.timeout(30000) })
    if (!response.ok) throw Error('Missing art for ' + id)
    bytes = Buffer.from(await response.arrayBuffer())
  }
  const input = await sharp(bytes).resize(size, size, { fit:'contain', background:'#00000000' }).png().toBuffer()
  tiles.push({ input, left:tiles.length % columns * size, top:Math.floor(tiles.length / columns) * size })
}
const create = { width:columns * size, height:Math.ceil(tiles.length / columns) * size, channels:4, background:'#00000000' }
const atlas = await sharp({create}).composite(tiles).webp({ quality:86, smartSubsample:true }).toBuffer()
await writeFile(new URL('./collection.webp', import.meta.url), atlas)
