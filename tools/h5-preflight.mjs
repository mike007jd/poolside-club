// Generated for games by H5GameModules/tools/sync-preflight.mjs. Edit the shared source.
import { readFileSync, statSync, realpathSync, existsSync, readdirSync, mkdtempSync, renameSync, rmSync, lstatSync } from 'node:fs'
import { resolve, posix, dirname, join, relative, basename, extname } from 'node:path'
import { crc32, inflateRawSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { execFileSync, spawnSync } from 'node:child_process'
import vm from 'node:vm'
const { Script, SourceTextModule } = vm

function expect(ok, message) {
  if (!ok) throw new Error('[h5-preflight] ' + message)
}

const json = path => JSON.parse(readFileSync(path, 'utf8'))
const folder = import.meta.dirname
const configKeys = ['root', 'maxBytes', 'tapdb', 'versionFromPackage', 'readySelector', 'required', 'forbidden']
export function readConfig() {
  const c = json(resolve(folder, 'h5-preflight.json'))
  for (const k of Object.keys(c)) expect(configKeys.includes(k), 'Unknown option: ' + k)
  expect(typeof c.root === 'string' && /^[\w-][\w.-]*$/.test(c.root), 'Invalid root')
  expect(Number.isSafeInteger(c.maxBytes) && c.maxBytes > 0, 'Invalid maxBytes')
  expect(typeof c.tapdb === 'string' && /^(?:off|host-only|[A-Za-z0-9_-]{6,64})$/.test(c.tapdb), 'Set the public TapDB ID, host-only or off')
  expect(c.versionFromPackage === undefined || typeof c.versionFromPackage === 'boolean', 'Invalid versionFromPackage')
  if ('readySelector' in c) expect(typeof c.readySelector === 'string' && c.readySelector.trim(), 'Invalid readySelector')
  for (const k of ['required', 'forbidden']) {
    if (k in c) expect(Array.isArray(c[k]) && c[k].every(v => typeof v === 'string' && v.trim()), 'Invalid ' + k)
  }
  return c
}

// Our packers emit single-volume ZIP32 with stored or deflated entries.
// Check both directories, then inflate in memory. Never extract unverified paths.
export function readZip(path, { root, maxBytes }) {
  expect(typeof root === 'string' && /^[\w-][\w.-]*$/.test(root), 'Invalid archive root')
  const size = statSync(path).size
  expect(size <= maxBytes, 'ZIP ' + size + ' bytes exceeds budget ' + maxBytes)
  const buf = readFileSync(path)
  const u16 = offset => buf.readUInt16LE(offset)
  const u32 = offset => buf.readUInt32LE(offset)
  let end = buf.length - 22
  const floor = Math.max(0, end - 65535)
  while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== buf.length)) end--
  expect(end >= floor, 'Missing ZIP end record')
  const count = u16(end + 10)
  let at = u32(end + 16)
  const central = at
  expect(!u32(end + 4) && count === u16(end + 8) && at + u32(end + 12) === end, 'Invalid ZIP directory or unsupported volume')
  const files = new Map(), seen = new Set(), ranges = []
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let total = 0
  for (let i = 0; i < count; i++) {
    expect(at + 46 <= end && u32(at) === 0x02014b50, 'Corrupt ZIP directory')
    const flags = u16(at + 8), method = u16(at + 10), crc = u32(at + 16)
    const packed = u32(at + 20), raw = u32(at + 24), n = u16(at + 28)
    const local = u32(at + 42), type = u16(at + 40) & 0xf000
    const name = decoder.decode(buf.subarray(at + 46, at + 46 + n))
    at += 46 + n + u16(at + 30) + u16(at + 32)
    const dir = name.endsWith('/')
    const normalized = dir ? name.slice(0, -1) : name
    const parts = normalized.split('/')
    expect(name.startsWith(root + '/') && !/[\\:\p{Cc}]/u.test(name) &&
      parts.every(p => p && !p.startsWith('.') && !/[ .]$/.test(p)), 'Unsafe path or wrong root: ' + name)
    expect(!parts.some(p => /^(?:__MACOSX|node_modules|Thumbs\.db|desktop\.ini)$/i.test(p)) &&
      !/\.(?:map|pem|key|p12|pfx|mobileprovision)$/i.test(name), 'Private or development file: ' + name)
    const id = normalized.normalize('NFC').toLowerCase()
    expect(!seen.has(id), 'Duplicate path: ' + name)
    seen.add(id)
    expect(!type || type === (dir ? 0x4000 : 0x8000), 'Link or special file: ' + name)
    expect(!(flags & 1) && (method === 0 || method === 8), 'Unsupported ZIP entry: ' + name)
    expect(local + 30 <= central && u32(local) === 0x04034b50 && u16(local + 6) === flags &&
      u16(local + 8) === method && u16(local + 26) === n &&
      buf.subarray(local + 30, local + 30 + n).equals(Buffer.from(name)), 'Inconsistent ZIP headers: ' + name)
    if (!(flags & 8)) expect(u32(local + 14) === crc && u32(local + 18) === packed && u32(local + 22) === raw, 'Inconsistent ZIP size/CRC: ' + name)
    const start = local + 30 + n + u16(local + 28)
    expect(start + packed <= central && (dir ? raw === 0 : raw > 0), 'Empty or truncated entry: ' + name)
    ranges.push([local, start + packed])
    total += raw
    expect(total <= 512 * 1024 * 1024, 'ZIP exceeds checker memory limit (512 MiB unpacked)')
    let bytes = buf.subarray(start, start + packed)
    if (method === 8) bytes = inflateRawSync(bytes, { maxOutputLength: raw || 1 })
    expect(bytes.length === raw && crc32(bytes) === crc, 'ZIP CRC/size mismatch: ' + name)
    if (!dir) files.set(name.slice(root.length + 1), bytes)
  }
  expect(at === end, 'Wrong ZIP entry count')
  ranges.sort((a,b) => a[0] - b[0])
  for (let i = 1; i < ranges.length; i++) expect(ranges[i-1][1] <= ranges[i][0], 'Overlapping ZIP entries')
  expect(files.has('index.html'), 'Missing ' + root + '/index.html')
  for (const name of files.keys()) {
    for (let dir = posix.dirname(name); dir !== '.'; dir = posix.dirname(dir))
      expect(!files.has(dir), 'File used as directory: ' + dir)
  }
  return { files, size, total, sha256: createHash('sha256').update(buf).digest('hex') }
}

// A comment must stop at its first terminator, even if the following import is computed.
const trivia = String.raw`(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/|\/\/[^\n\r]*[\n\r])*`
const dynamicImport = new RegExp(String.raw`\bimport${trivia}\(${trivia}(["'\x60])(\.{1,2}\/[^"'\x60$]+)\1${trivia}\)`, 'g')

function checkWeb(files, config) {
  function asset(ref, from) {
    const value = ref.trim()
    if (/^(?:data:|#)/i.test(value)) return
    expect(value && !/^(?:[a-z][\w+.-]*:|[\\/])/i.test(value), 'Non-local asset in ' + from + ': ' + value)
    const file = decodeURIComponent(value.split(/[?#]/)[0])
    const dest = posix.join(posix.dirname(from), file)
    expect(files.has(dest), 'Missing asset in ' + from + ': ' + value)
    return dest
  }
  function css(text, from) {
    const rules = text.replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of rules.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi))
      asset(m[1] ?? m[2] ?? m[3], from)
    for (const m of rules.matchAll(/@import\s*(?:"([^"]*)"|'([^']*)')/gi)) asset(m[1] ?? m[2], from)
  }
  const html = files.get('index.html').toString()
  const attr = (tag, name) => {
    const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'))
    return m && (m[1] ?? m[2] ?? m[3])
  }
  const sources = [], classic = new Set()
  let scriptCount = 0
  for (const m of html.matchAll(/<!--[\s\S]*?-->|(<script\b[^>]*>)([\s\S]*?)<\/script\s*>|<style\b[^>]*>([\s\S]*?)<\/style\s*>|<(?:base|link|img|audio|video|source)\b[^>]*>/gi)) {
    const tag = m[1] || m[0]
    if (tag.startsWith('<!--')) continue
    if (m[3] !== undefined) { css(m[3], 'index.html'); continue }
    if (m[1]) {
      const type = attr(tag, 'type') || ''
      if (type && !/^(?:module|(?:text|application)\/(?:java|ecma)script)$/i.test(type)) continue
      if (attr(tag, 'id') === 'vite-legacy-entry') {
        const legacy = attr(tag, 'data-src')
        expect(legacy, 'Missing Vite legacy data-src')
        classic.add(asset(legacy, 'index.html'))
      }
      const src = attr(tag, 'src')
      const module = type.toLowerCase() === 'module'
      if (src !== null) {
        const path = asset(src, 'index.html')
        expect(path, 'External script must be packaged: ' + src.slice(0, 80))
        if (!module) classic.add(path)
      } else {
        if (!m[2].trim()) continue
        sources.push(['index.html', m[2], module])
      }
      scriptCount++
      continue
    }
    if (/^<base\b/i.test(tag)) {
      expect(['.', './', null].includes(attr(tag,'href')), 'Entry must resolve from its own directory')
      continue
    }
    const link = /^<link\b/i.test(tag)
    if (link && !/\b(?:modulepreload|preload|icon|stylesheet)\b/i.test(attr(tag,'rel') || '')) continue
    const url = attr(tag, link ? 'href' : 'src')
    if (url !== null) asset(url, 'index.html')
  }
  expect(scriptCount, 'No executable script in index.html')
  for (const [path, bytes] of files) {
    if (/\.css$/i.test(path)) css(bytes.toString(), path)
    if (/\.(?:m?js|cjs)$/i.test(path)) sources.push([path, bytes.toString(), !classic.has(path) && !path.endsWith('.cjs')])
  }
  for (const [name, source, module] of sources) {
    try {
      if (module) {
        const parsed = new SourceTextModule(source, { identifier: name })
        for (const spec of parsed.dependencySpecifiers) {
          expect(spec.startsWith('.'), 'Unresolved module import ' + spec)
          asset(spec, name)
        }
      } else new Script(source, { filename: name })
    } catch (e) { throw new Error('[h5-preflight] ' + name + ': ' + e.message) }
    // Vite emits backtick imports and SystemJS arrays for legacy builds.
    // Annotations around the argument (including @vite-ignore) are trivia.
    for (const m of source.matchAll(dynamicImport)) asset(m[2], name)
    for (const group of source.matchAll(/\bSystem\.register\(\s*\[([^\]]*)\]/g))
      for (const item of group[1].matchAll(/(["'\x60])(\.{1,2}\/[^"'\x60\s$]+)\1/g)) asset(item[2], name)
  }
  const code = [html, ...sources.map(s => s[1])].join('\n')
  for (const key of config.required || []) expect(code.includes(key), 'Missing release marker: ' + key)
  for (const key of ['/@vite/client', '/@react-refresh', 'sourceMappingURL=data:', ...(config.forbidden || [])])
    expect(!code.includes(key), 'Development or forbidden marker: ' + key)
  if (config.versionFromPackage) {
    const { version } = json(resolve(folder, '../package.json'))
    expect(typeof version === 'string' && version && code.split(version).some((s,i,a) => i && !/\d$/.test(a[i-1]) && !/^\d/.test(s)), 'Missing package version: ' + version)
  }
  if (config.tapdb === 'host-only') expect(code.includes('getTapDBDataAnalysisManager'), 'Missing TapDB bridge')
  else if (config.tapdb !== 'off') {
    expect(code.includes('https://e.tapdb.net/v2/event'), 'Missing TapDB reporting endpoint')
    expect(['"', "'", '\x60'].some(q => code.includes(q + config.tapdb + q)), 'Missing or wrong project TapDB ID')
  }
}

// Use a fresh browser profile and serve bytes directly from the checked archive.
// No request may reach a production server, including telemetry or ad providers.
async function smoke(files, config) {
  const mode = process.env.H5_PREFLIGHT_BROWSER || 'auto'
  expect(['auto','off','required'].includes(mode), 'H5_PREFLIGHT_BROWSER must be auto, off or required')
  if (mode === 'off') return 'browser disabled'
  const require = createRequire(import.meta.url)
  let playwright
  try { playwright = require.resolve('playwright') } catch {
    expect(mode !== 'required', 'Install Playwright for the browser check')
    return 'browser skipped (Playwright missing)'
  }
  const { chromium } = require(playwright)
  const channel = process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'darwin' ? 'chrome' : undefined)
  const executablePath = process.env.CHROME
  let browser
  try {
    browser = await chromium.launch({ channel, executablePath, timeout: 20000 })
  } catch (e) {
    if (mode === 'auto' && /doesn't exist|not found at|not installed/i.test(e.message)) return 'browser skipped (Chromium missing)'
    throw e
  }
  try {
    const origin = 'https://h5.invalid'
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 844, height: 390 },
      isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36' })
    const failures = new Set(), requests = new Set()
    const mime = { '.html':'text/html', '.mjs':'text/javascript', '.js':'text/javascript',
      '.css':'text/css', '.json':'application/json', '.wasm':'application/wasm', '.woff2':'font/woff2',
      '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.mp3':'audio/mpeg' }
    await context.routeWebSocket('**/*', ws => ws.close())
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url())
      if (url.origin !== origin) {
        if (url.origin === 'https://e.tapdb.net' && url.pathname === '/v2/event' && req.method() === 'POST') {
          try {
            const body = JSON.parse(decodeURIComponent(req.postData() || ''))
            if (body.index !== config.tapdb) failures.add('Wrong TapDB project at startup')
          } catch { failures.add('Malformed TapDB event at startup') }
          return route.fulfill({ body: '1', headers: { 'access-control-allow-origin': '*' } })
        }
        return route.abort()
      }
      const key = decodeURIComponent(url.pathname.slice(1))
      if (!files.has(key)) {
        if (key !== 'favicon.ico') failures.add('Missing runtime asset: ' + key)
        return route.fulfill({ status: 404 })
      }
      requests.add(key)
      return route.fulfill({ body: files.get(key), contentType: mime[extname(key)] || 'application/octet-stream' })
    })
    const page = await context.newPage()
    page.on('pageerror', err => failures.add('Uncaught: ' + err.message.slice(0, 240)))
    page.on('crash', () => failures.add('Renderer crash'))
    await page.goto(origin + '/index.html', { waitUntil: 'load', timeout: 30000 })
    if (config.readySelector) {
      await page.locator(config.readySelector).first().waitFor({ state: 'visible', timeout: 15000 }).catch(e => {
        throw new Error('Startup element missing: ' + config.readySelector + ' / ' + ([...failures][0] || e.message.slice(0, 140)))
      })
    }
    await page.waitForTimeout(1200)
    const visible = await page.evaluate(() => !!(document.body?.innerText.trim() ||
      [...document.querySelectorAll('canvas,img,svg,video,button')].some(el => el.clientWidth && el.clientHeight)))
    expect(!failures.size, [...failures].slice(0, 6).join(' / '))
    expect(visible, 'Empty document on startup')
    return 'Chromium ' + (config.readySelector ? 'entry visible' : 'document loaded') + ' (' + requests.size + ' assets)'
  } finally { await browser.close() }
}

// Callers publish the candidate only after this synchronous child has completed.
export function checkZip(path, { root, tests = [] } = {}) {
  if (tests.length) {
    console.log('[h5-preflight] Platform tests: ' + tests.join(', '))
    execFileSync(process.execPath, ['--test', '--test-concurrency=2', '--test-reporter=dot', ...tests],
      { cwd: resolve(folder, '..'), stdio: 'inherit' })
  }
  const args = ['--experimental-vm-modules', '--no-warnings', import.meta.filename, path]
  if (root !== undefined) args.push('--root', root)
  const child = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 90000 })
  if (child.error) throw child.error
  if (child.status !== 0) throw new Error(child.stderr.trim() || '[h5-preflight] checker failed')
  process.stdout.write(child.stdout)
}

async function inspect(path, root) {
  const config = readConfig()
  if (root !== undefined) config.root = root
  const { files, size, sha256 } = readZip(path, config)
  checkWeb(files, config)
  const status = await smoke(files, config)
  console.log('[h5-preflight] OK ' + config.root + ' | ' + files.size + ' files | ' + size + ' bytes | ' + status + ' | SHA-256 ' + sha256)
}

// Minimal new-game packer. Existing games can keep their own compression and checks.
function pack(dir) {
  const { root } = readConfig()
  const src = resolve(dir), parent = dirname(src)
  expect(basename(src) === root && lstatSync(src).isDirectory(), 'Pack a build directory named ' + root)
  const list = []
  for (const entry of readdirSync(src, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue
    const key = relative(parent, join(entry.parentPath, entry.name))
    expect(entry.isFile() && !/[\r\n]/.test(key), 'Invalid source file: ' + key)
    list.push(key)
  }
  expect(list.includes(root + '/index.html'), 'Missing build entry')
  const tmp = mkdtempSync(join(parent, '.preflight-'))
  const zip = join(tmp, root + '.zip')
  try {
    execFileSync('zip', ['-Xq9y', zip, '-@'], { cwd: parent, input: list.sort().join('\n') + '\n' })
    checkZip(zip)
    renameSync(zip, src + '.zip')
    console.log('Packaged ' + src + '.zip')
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === import.meta.filename) {
  try {
    const [path, flag, root, ...extra] = process.argv.slice(2)
    if (path === '--pack') {
      expect(flag && !root && !extra.length, 'Usage: --pack <directory>')
      pack(flag)
    } else {
      expect(path && (flag === undefined || (flag === '--root' && root)) && !extra.length, 'Usage: node tools/h5-preflight.mjs <zip> [--root <name>]')
      if (SourceTextModule) await inspect(path, root)
      else checkZip(path, { root })
    }
  } catch (e) { console.error(e.message); process.exitCode = 1 }
}
