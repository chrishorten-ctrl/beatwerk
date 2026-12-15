// Kopiert die Web-App nach ./web, schreibt manifest.json (Version + Prüfsummen für Auto-Updates)
// und baut die Windows-Version.  node build.js [sync|win|linux]
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = path.join(__dirname, '..', 'beatwerk'), WEB = path.join(__dirname, 'web');
function walk(d, base = d, out = []) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p, base, out) : out.push(path.relative(base, p).split(path.sep).join('/')); } return out; }
function manifest(dir) {
  const files = {}; for (const rel of walk(dir).filter(r => r !== 'manifest.json').sort()) files[rel] = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, rel))).digest('hex');
  const m = { version: Math.floor(Date.now() / 1000), built: new Date().toISOString(), files };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 1)); return m;
}
function sync() {
  fs.rmSync(WEB, { recursive: true, force: true });
  fs.cpSync(SRC, WEB, { recursive: true, filter: s => !/README\.md$/.test(s) });
  const m = manifest(WEB); console.log('Web-App kopiert, Version', m.version, '–', Object.keys(m.files).length, 'Dateien');
}
async function pack(platform) {
  sync();
  const { packager } = require('@electron/packager');
  const out = await packager({
    dir: __dirname, name: 'Beatwerk', platform, arch: 'x64', out: path.join(__dirname, 'dist'), overwrite: true, asar: true,
    ignore: [/^\/dist($|\/)/, /^\/build\.js$/, /^\/node_modules($|\/)/, /^\/\.gitignore$/, /^\/README\.md$/],
    appCopyright: 'Beatwerk'
  });
  console.log('Gebaut:', out);
}
// Öffentliches Update-Repo befüllen: node build.js repo <pfad-zum-beatwerk-repo>
// (vorher "node build.js sync" für eine neue Version)
function repo(dst) {
  if (!dst || !fs.existsSync(path.join(dst, '.git'))) throw new Error('Pfad zum beatwerk-Repo angeben');
  if (!fs.existsSync(path.join(WEB, 'manifest.json'))) sync();
  fs.rmSync(path.join(dst, 'web'), { recursive: true, force: true }); fs.cpSync(WEB, path.join(dst, 'web'), { recursive: true });
  const D = path.join(dst, 'desktop'); fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D);
  for (const f of ['main.js', 'preload.js', 'lock.html', 'build.js', 'package.json', 'icon.png', 'LIESMICH.txt', '.gitignore']) fs.copyFileSync(path.join(__dirname, f), path.join(D, f));
  console.log('Repo aktualisiert:', dst, 'Version', JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.json'))).version);
}
const cmd = process.argv[2];
if (require.main === module) (cmd === 'repo' ? Promise.resolve().then(() => repo(process.argv[3])) : cmd === 'win' ? pack('win32') : cmd === 'linux' ? pack('linux') : Promise.resolve(sync())).catch(e => { console.error(e); process.exit(1); });
module.exports = { manifest };
