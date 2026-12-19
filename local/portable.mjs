// Build a Node single executable. Cross builds use the official Windows
// runtime of exactly the same version as the compiler, without V8 snapshots.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { build } from 'esbuild'
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit'
import sharp from 'sharp'
import { notices } from './notices.mjs'
import pkg from '../package.json' with { type:'json' }

const { version } = pkg
const native = process.argv.includes('--native') && process.platform !== 'win32'
const runtime = process.env.MIMIC_NODE_DIR || dirname(process.execPath)
const output = resolve('portable', native ? 'mimic-test' : 'Mimic.exe')
const work = await mkdtemp(join(tmpdir(), 'mimic-build-'))

async function windowsRuntime() {
  const data = await readFile(join(runtime, 'node.exe'))
  if (process.version !== 'v26.15.1' || createHash('sha256').update(data).digest('hex') !==
      'b1ace379282a421fdd144e7b4b6870bec23daba268f8919e3405b307d7c5500e') {
    throw Error('Use Node.js 26.15.1 e a distribuição oficial win-x64 correspondente.')
  }
  // The upstream signature covers Node.js only. Generate an unsigned Mimic
  // with its own product identity, icon, and application version.
  const exe = NtExecutable.from(data, { ignoreCert:true })
  const resources = NtExecutableResource.from(exe)
  const [info] = Resource.VersionInfo.fromEntries(resources.entries)
  info.setFileVersion(version)
  info.setProductVersion(version)
  for (const lang of info.getAllLanguagesForStringValues()) {
    info.setStringValues(lang, {
      ProductName:'Mimic', CompanyName:'Personed', FileDescription:'Mimic · League no celular',
      OriginalFilename:'Mimic.exe', InternalName:'Mimic', FileVersion:version, ProductVersion:version,
      LegalCopyright:'Mimic contributors · Node.js contributors · MIT'
    })
  }
  info.outputToResourceEntries(resources.entries)
  const icons = []
  for (const size of [16, 24, 32, 48, 64, 128, 256]) {
    const png = await sharp('local/ui/mark.svg', { density:512 })
      .resize(size, size, { fit:'contain', background:'#00000000' }).png().toBuffer()
    icons.push(Data.RawIconItem.from(png, size, size, 32))
  }
  const [group] = Resource.IconGroupEntry.fromEntries(resources.entries)
  Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group.id, group.lang, icons)
  resources.outputResource(exe)
  const path = join(work, 'runtime.exe')
  await writeFile(path, Buffer.from(exe.generate()))
  return path
}

try {
  await mkdir(dirname(output), { recursive:true })
  const main = join(work, 'main.mjs')
  await build({
    entryPoints:['local/server/main.mjs'], outfile:main, bundle:true,
    platform:'node', target:'node26', format:'esm', minifySyntax:true,
    // ws ships optional native accelerators. The built-in implementations
    // work without a node_modules directory on the player's machine.
    define:{ 'process.env.WS_NO_BUFFER_UTIL':'"1"', 'process.env.WS_NO_UTF_8_VALIDATE':'"1"' },
    banner:{ js:"import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }
  })
  const license = join(work, 'licenses.txt')
  const nodeLicense = native ? resolve(dirname(process.execPath), '../LICENSE') : join(runtime, 'LICENSE')
  await writeFile(license, [await readFile('LICENSE','utf8'), notices, 'Node.js ' + process.version,
    await readFile(nodeLicense,'utf8')].join('\n\n'))
  const assets = { './riotgames.pem':'local/server/riotgames.pem', '../../LICENSE':license }
  for (const file of (await readdir('local/dist', { recursive:true, withFileTypes:true }))) {
    if (!file.isFile()) continue
    const path = join(file.parentPath, file.name).replaceAll('\\','/')
    assets[path.replace(/^local\//, '../')] = path
  }
  if (!assets['../dist/index.html']) throw Error('Compile a interface com npm run build.')
  const config = join(work, 'sea.json')
  await writeFile(config, JSON.stringify({
    main, mainFormat:'module', executable:native ? process.execPath : await windowsRuntime(),
    output, assets, disableExperimentalSEAWarning:true, execArgvExtension:'none',
    useCodeCache:false, useSnapshot:false
  }))
  execFileSync(process.execPath, ['--build-sea', config], { stdio:'inherit' })
  console.log('Mimic ' + version, output)
} finally {
  await rm(work, { recursive:true, force:true })
}
