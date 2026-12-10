// Reproducible, unbundled desktop build for Linux.
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const target = path.join(root, 'work', 'app')
const assets = path.join(target, 'assets')
const modules = path.join(root, 'node_modules')
const pkg = require('../package.json')
function run (script, args, cwd = root) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' }
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error('Build step failed: ' + script)
}
fs.mkdirSync(assets, { recursive: true })
run(path.join(modules, 'vite/bin/vite.js'), ['build', '--config', './conf.js'], path.join(root, 'src/build/vite'))
run(path.join(root, 'src/build/bin/copy.js'), [])
run(path.join(root, 'src/build/bin/pug.js'), [])
fs.cpSync(path.join(root, 'src/app'), target, { recursive: true })
const manifest = { ...pkg, name: 'electerm-workbench', productName: 'RiftTerm', main: 'workbench-entry.js' }
delete manifest.scripts
delete manifest.devDependencies
fs.writeFileSync(path.join(target, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
const link = path.join(target, 'node_modules')
try {
  if (fs.realpathSync(link) !== fs.realpathSync(modules)) throw new Error('Existing runtime dependency folder differs from project node_modules')
} catch (error) {
  if (error.code !== 'ENOENT') throw error
  fs.symlinkSync(modules, link, 'dir')
}
const images = path.join(assets, 'images')
fs.mkdirSync(images, { recursive: true })
fs.cpSync(path.join(modules, '@electerm/electerm-resource/res/imgs'), images, { recursive: true })
fs.copyFileSync(path.join(root, 'src/brand/riftterm.png'), path.join(images, 'riftterm.png'))
const tray = path.join(images, 'electerm-tray.png')
if (!fs.existsSync(tray)) fs.copyFileSync(path.join(images, 'electerm-round-128x128.png'), tray)
for (const name of ['index.html', 'js/electerm-' + pkg.version + '.js', 'css/style-' + pkg.version + '.css']) {
  if (!fs.statSync(path.join(assets, name)).size) throw new Error('Empty asset: ' + name)
}
console.log('WORKBENCH_BUILD_OK', target)
