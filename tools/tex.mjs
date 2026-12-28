#!/usr/bin/env node
// Self-contained ASTC (KTX2) + half-size WebP fallback texture pipeline for poolside-club.
//
// Usage:
//   node tools/tex.mjs [tools/tex.json] [--only a,b] [--force] [--fast]
//   node tools/tex.mjs check [tools/tex.json]
//
// Preserves poolside-club invariants:
//   - Linear UNORM ASTC in KTX2 (defaults.srgb = false), upright (flipY = false)
//   - Single-channel ("r") / two-channel ("rg") zero unused channels in KTX2 with -cw weighting;
//     "r" WebP fallbacks stay neutral grayscale for YUV efficiency
//   - Foliage (premultiply: true): premultiplied RGB before mip chain in KTX2; straight alpha in WebP
//   - Cutouts (straight: true): RGB under alpha=0 preserved in resize/mips and via cwebp -exact
//   - Writes tools/tex-report.json (16-char SHA-256 checked by check.cjs) and tools/tex-report.md
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus, homedir, tmpdir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'
import { deflateRawSync } from 'node:zlib'

const execFileAsync = promisify(execFile)
const require = createRequire(import.meta.url)
const { readKtx2 } = require('../src/ktx2.js')

const TOOL = 'poolside-tex-1'
const DEFAULT_BLOCKS = [12, 10, 8, 6, 5, 4]
const FLOORS = {
  color: { ssim: 0.96, worst: 0.93, chroma: 0.955 },
  sky: { ssim: 0.985, worst: 0.955, chroma: 0.965 },
  data: { ssim: 0.98, worst: 0.96 },
  light: { ssim: 0.99, worst: 0.972, chroma: 0.985 },
}
const WEBP_QS = [55, 60, 65, 68, 70, 72, 74, 76, 78]
// VK_FORMAT_ASTC_<n>x<n>_UNORM_BLOCK; SRGB is +1.
const VK_UNORM = { 4: 157, 5: 161, 6: 165, 8: 171, 10: 179, 12: 183 }

const args = process.argv.slice(2)
const flag = (k) => args.includes(k)
const opt = (k) => {
  const i = args.indexOf(k)
  return i >= 0 ? args[i + 1] : undefined
}
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--only'))
const checkOnly = positional[0] === 'check'
const configPath = resolve((checkOnly ? positional[1] : positional[0]) ?? 'tools/tex.json')
const only = opt('--only')?.split(',').map((s) => s.trim()).filter(Boolean)
const preset = flag('--fast') ? '-medium' : '-thorough'

const sha16 = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16)
const shaFull = (b) => createHash('sha256').update(b).digest('hex')
const mod4 = (v) => Math.max(4, Math.round(v / 4) * 4)

async function run(cmd, argv, input) {
  const opts = { maxBuffer: 1 << 30, encoding: 'buffer' }
  if (input !== undefined) {
    // Use spawn-like input via promisified execFile? execFile does not accept input option directly in Node.
    const { spawn } = await import('node:child_process')
    return new Promise((res, rej) => {
      const p = spawn(cmd, argv, { stdio: ['pipe', 'pipe', 'pipe'] })
      const out = [], err = []
      p.stdout.on('data', (c) => out.push(c))
      p.stderr.on('data', (c) => err.push(c))
      p.on('error', rej)
      p.on('close', (code) => {
        if (code !== 0) rej(Error(`${cmd} exited ${code}: ${Buffer.concat(err).toString()}`))
        else res(Buffer.concat(out))
      })
      p.stdin.end(input)
    })
  }
  const { stdout } = await execFileAsync(cmd, argv, opts)
  return stdout
}

async function findAstcenc() {
  const cands = [process.env.ASTCENC, 'astcenc', join(homedir(), '.local/bin/astcenc'), '/opt/homebrew/bin/astcenc']
  for (const c of cands) {
    if (!c) continue
    try {
      const v = (await run(c, ['-version'])).toString()
      const m = v.match(/astcenc v(\d+\.\d+\.\d+)/)
      if (m) return { bin: c, version: m[1] }
    } catch {}
  }
  throw Error('astcenc not found: install to ~/.local/bin/astcenc or set ASTCENC')
}

function expandBraces(pattern) {
  const m = pattern.match(/\{([^{}]+)\}/)
  if (!m) return [pattern]
  const pre = pattern.slice(0, m.index), post = pattern.slice(m.index + m[0].length)
  return m[1].split(',').flatMap((part) => expandBraces(pre + part + post))
}

function expandAssets(config) {
  const list = []
  for (const a of config.assets) {
    for (const src of expandBraces(a.src)) {
      const name = a.name ?? basename(src, extname(src))
      list.push({ ...a, src, name })
    }
  }
  return list
}

function put(file, data) {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = file + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp'
  writeFileSync(tmp, data)
  renameSync(tmp, file)
}

// --- Image helpers -------------------------------------------------------------------
async function imgInfo(file) {
  const [w, h, opaque] = (await run('magick', [file + '[0]', '-format', '%w %h %[opaque]', 'info:'])).toString().trim().split(' ')
  return { w: +w, h: +h, opaque: opaque === 'True' }
}
async function readRgba(file) {
  const { w, h } = await imgInfo(file)
  const data = await run('magick', [file + '[0]', '-depth', '8', 'RGBA:-'])
  if (data.length !== w * h * 4) throw Error('raw RGBA size mismatch for ' + file)
  return { w, h, data }
}
async function writePngFromRgba(buf, w, h, dst, hasAlpha) {
  await run('magick', [
    '-size', `${w}x${h}`, '-depth', '8', 'RGBA:-',
    ...(hasAlpha ? [] : ['-alpha', 'off']),
    '-strip', '-define', 'png:exclude-chunks=date,time,gAMA,cHRM,sRGB,iCCP',
    (hasAlpha ? 'PNG32:' : 'PNG24:') + dst,
  ], buf)
}

// Resize preserving RGB under transparent texels when straight=true, or premultiplying
// before Lanczos when premultiply=true.
async function prepareImage(src, dst, w, h, { alpha, straight, premultiply, filter = 'Lanczos', prefilter }) {
  const { w: sw, h: sh } = await imgInfo(src)
  const needsResize = sw !== w || sh !== h
  if (straight && alpha) {
    // Resize RGB (with alpha off) and A separately so dilated RGB under alpha=0 never darkens!
    const tmpRgb = dst + '.rgb.png', tmpA = dst + '.a.png'
    const rgbArgs = [src + '[0]', '-auto-orient', '-strip', '-alpha', 'off']
    if (needsResize) rgbArgs.push('-filter', filter, '-resize', `${w}x${h}!`)
    if (prefilter) rgbArgs.push('-virtual-pixel', 'edge', '-channel', 'RGB', '-blur', `0x${prefilter}`, '+channel')
    rgbArgs.push('-depth', '8', 'PNG24:' + tmpRgb)
    await run('magick', rgbArgs)
    const aArgs = [src + '[0]', '-auto-orient', '-strip', '-alpha', 'extract']
    if (needsResize) aArgs.push('-filter', filter, '-resize', `${w}x${h}!`)
    aArgs.push('-depth', '8', 'PNG8:' + tmpA)
    await run('magick', aArgs)
    await run('magick', [
      tmpRgb, tmpA, '-compose', 'CopyOpacity', '-composite',
      '-depth', '8', '-strip', '-define', 'png:exclude-chunks=date,time,gAMA,cHRM,sRGB,iCCP',
      'PNG32:' + dst,
    ])
    rmSync(tmpRgb, { force: true })
    rmSync(tmpA, { force: true })
    return
  }
  if (premultiply && alpha) {
    // Premultiply RGB by A BEFORE resizing so transparent background color never bleeds into leaves.
    const raw = await readRgba(src)
    const pm = Buffer.allocUnsafe(raw.data.length)
    for (let i = 0; i < raw.data.length; i += 4) {
      const a = raw.data[i + 3]
      pm[i] = Math.round((raw.data[i] * a) / 255)
      pm[i + 1] = Math.round((raw.data[i + 1] * a) / 255)
      pm[i + 2] = Math.round((raw.data[i + 2] * a) / 255)
      pm[i + 3] = a
    }
    const pmSrc = dst + '.pm.png'
    await writePngFromRgba(pm, raw.w, raw.h, pmSrc, true)
    const argv = [pmSrc, '-strip']
    if (needsResize) argv.push('-channel', 'RGBA', '-filter', filter, '-resize', `${w}x${h}!`, '+channel')
    argv.push('-depth', '8', '-define', 'png:exclude-chunks=date,time,gAMA,cHRM,sRGB,iCCP', 'PNG32:' + dst)
    await run('magick', argv)
    rmSync(pmSrc, { force: true })
    return
  }
  const argv = [src + '[0]', '-auto-orient', '-strip']
  if (!alpha) argv.push('-alpha', 'off')
  if (needsResize) argv.push('-filter', filter, '-resize', `${w}x${h}!`)
  if (prefilter) argv.push('-virtual-pixel', 'edge', '-channel', 'RGB', '-blur', `0x${prefilter}`, '+channel')
  argv.push('-depth', '8', '-define', 'png:exclude-chunks=date,time,gAMA,cHRM,sRGB,iCCP', (alpha ? 'PNG32:' : 'PNG24:') + dst)
  await run('magick', argv)
}

async function maskChannels(png, channels, mode) {
  // mode='ktx': zero unused channels (r -> G=B=0; rg -> B=0).
  // mode='webp': for r -> grayscale (R,R,R) for efficient YUV; for rg -> B=0.
  if (channels !== 'r' && channels !== 'rg') return
  const img = await readRgba(png)
  const out = Buffer.allocUnsafe(img.data.length)
  for (let i = 0; i < img.data.length; i += 4) {
    const r = img.data[i], g = img.data[i + 1]
    if (channels === 'r') {
      if (mode === 'webp') { out[i] = r; out[i + 1] = r; out[i + 2] = r; out[i + 3] = 255 }
      else { out[i] = r; out[i + 1] = 0; out[i + 2] = 0; out[i + 3] = 255 }
    } else {
      out[i] = r; out[i + 1] = g; out[i + 2] = 0; out[i + 3] = 255
    }
  }
  await writePngFromRgba(out, img.w, img.h, png, false)
}

// --- Metrics (SSIM / worst 64x64 tile / chroma / PSNR) -------------------------------
function ssimPlane(a, b, w, h, T = 64) {
  const W = w + 1
  const n = W * (h + 1)
  const sa = new Float64Array(n), sb = new Float64Array(n), saa = new Float64Array(n), sbb = new Float64Array(n), sab = new Float64Array(n)
  for (let y = 0; y < h; y++) {
    let ra = 0, rb = 0, raa = 0, rbb = 0, rab = 0
    for (let x = 0; x < w; x++) {
      const i = y * w + x, va = a[i], vb = b[i]
      ra += va; rb += vb; raa += va * va; rbb += vb * vb; rab += va * vb
      const o = (y + 1) * W + x + 1, u = y * W + x + 1
      sa[o] = sa[u] + ra; sb[o] = sb[u] + rb; saa[o] = saa[u] + raa; sbb[o] = sbb[u] + rbb; sab[o] = sab[u] + rab
    }
  }
  const win = Math.max(1, Math.min(8, w, h))
  const step = Math.max(1, win >> 1)
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2
  const box = (t, x0, y0) => t[(y0 + win) * W + x0 + win] - t[y0 * W + x0 + win] - t[(y0 + win) * W + x0] + t[y0 * W + x0]
  const tw = Math.ceil(w / T), th = Math.ceil(h / T)
  const tileSum = new Float64Array(tw * th), tileN = new Float64Array(tw * th)
  let sum = 0, count = 0
  const N = win * win
  for (let y = 0; y + win <= h; y += step) {
    for (let x = 0; x + win <= w; x += step) {
      const ma = box(sa, x, y) / N, mb = box(sb, x, y) / N
      const va = Math.max(0, box(saa, x, y) / N - ma * ma), vb = Math.max(0, box(sbb, x, y) / N - mb * mb)
      const cov = box(sab, x, y) / N - ma * mb
      const s = ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2))
      sum += s; count++
      const t = Math.floor((y + win / 2) / T) * tw + Math.floor((x + win / 2) / T)
      tileSum[t] += s; tileN[t]++
    }
  }
  let worst = 1
  for (let t = 0; t < tileSum.length; t++) if (tileN[t]) worst = Math.min(worst, tileSum[t] / tileN[t])
  return { ssim: count ? sum / count : 1, worst }
}

function measureMetrics(ref, test, kind, channels, alpha) {
  const { w, h, data: A } = ref, { data: B } = test
  if (w !== test.w || h !== test.h) throw Error(`metric size mismatch ${w}x${h} vs ${test.w}x${test.h}`)
  const n = w * h
  const chanPlane = (buf, c) => {
    const p = new Float32Array(n)
    for (let i = 0; i < n; i++) p[i] = buf[i * 4 + c]
    return p
  }
  const activeCs = channels === 'r' ? [0] : channels === 'rg' ? [0, 1] : alpha ? [0, 1, 2, 3] : [0, 1, 2]
  let mse = 0
  for (let i = 0; i < n; i++) for (const c of activeCs) { const d = A[i * 4 + c] - B[i * 4 + c]; mse += d * d }
  mse /= n * activeCs.length
  const psnr = mse > 0 ? 10 * Math.log10((255 * 255) / mse) : 99

  if (channels === 'r' || channels === 'rg' || kind === 'data') {
    const res = activeCs.map((c) => ssimPlane(chanPlane(A, c), chanPlane(B, c), w, h))
    return {
      ssim: Math.min(...res.map((r) => r.ssim)),
      worst: Math.min(...res.map((r) => r.worst)),
      chroma: 1,
      chromaWorst: 1,
      psnr,
    }
  }
  const ycbcr = (buf) => {
    const Y = new Float32Array(n), Cb = new Float32Array(n), Cr = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const r = buf[i * 4], g = buf[i * 4 + 1], b = buf[i * 4 + 2]
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
      Y[i] = y; Cb[i] = (b - y) * 0.5389 + 128; Cr[i] = (r - y) * 0.635 + 128
    }
    return { Y, Cb, Cr }
  }
  const pa = ycbcr(A), pb = ycbcr(B)
  const y = ssimPlane(pa.Y, pb.Y, w, h)
  const cb = ssimPlane(pa.Cb, pb.Cb, w, h)
  const cr = ssimPlane(pa.Cr, pb.Cr, w, h)
  let ssim = y.ssim, worst = y.worst
  if (alpha) {
    const am = ssimPlane(chanPlane(A, 3), chanPlane(B, 3), w, h)
    ssim = Math.min(ssim, am.ssim)
    worst = Math.min(worst, am.worst)
  }
  return {
    ssim,
    worst,
    chroma: Math.min(cb.ssim, cr.ssim),
    chromaWorst: Math.min(cb.worst, cr.worst),
    psnr,
  }
}

const passes = (m, f) => m.ssim >= f.ssim && m.worst >= f.worst && (f.chroma === undefined || m.chroma >= f.chroma)

// --- ASTC / KTX2 container -----------------------------------------------------------
function readAstc(file, block, w, h) {
  const b = readFileSync(file)
  if (b.readUInt32LE(0) !== 0x5ca1ab13) throw Error('bad .astc magic: ' + file)
  const u24 = (o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)
  if (b[4] !== block || b[5] !== block || b[6] !== 1 || u24(7) !== w || u24(10) !== h || u24(13) !== 1)
    throw Error('unexpected .astc header: ' + file)
  const payload = b.subarray(16)
  if (payload.length !== 16 * Math.ceil(w / block) * Math.ceil(h / block)) throw Error('.astc payload size: ' + file)
  return payload
}
function writeAstc(file, block, w, h, payload) {
  const head = Buffer.alloc(16)
  head.writeUInt32LE(0x5ca1ab13, 0)
  head[4] = block; head[5] = block; head[6] = 1
  head.writeUIntLE(w, 7, 3); head.writeUIntLE(h, 10, 3); head.writeUIntLE(1, 13, 3)
  writeFileSync(file, Buffer.concat([head, payload]))
}
function buildKtx2(levels, w, h, block, srgb, premultiplied) {
  const n = levels.length
  const dfdOffset = 80 + 24 * n
  const dfd = Buffer.alloc(44)
  dfd.writeUInt32LE(44, 0)
  dfd.writeUInt32LE(0, 4)
  dfd.writeUInt16LE(2, 8)
  dfd.writeUInt16LE(40, 10)
  dfd[12] = 162 // KHR_DF_MODEL_ASTC
  dfd[13] = 1 // BT709
  dfd[14] = srgb ? 2 : 1
  dfd[15] = premultiplied ? 1 : 0
  dfd[16] = block - 1; dfd[17] = block - 1; dfd[18] = 0; dfd[19] = 0
  dfd[20] = 16
  dfd.writeUInt16LE(0, 28); dfd[30] = 127; dfd[31] = 0
  dfd.writeUInt32LE(0, 32); dfd.writeUInt32LE(0, 36); dfd.writeUInt32LE(0xffffffff, 40)
  let at = dfdOffset + dfd.length
  const offsets = new Array(n)
  for (let i = n - 1; i >= 0; i--) {
    at = Math.ceil(at / 16) * 16
    offsets[i] = at
    at += levels[i].length
  }
  const out = Buffer.alloc(at)
  Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]).copy(out, 0)
  out.writeUInt32LE(VK_UNORM[block] + (srgb ? 1 : 0), 12)
  out.writeUInt32LE(1, 16)
  out.writeUInt32LE(w, 20)
  out.writeUInt32LE(h, 24)
  out.writeUInt32LE(0, 28)
  out.writeUInt32LE(0, 32)
  out.writeUInt32LE(1, 36)
  out.writeUInt32LE(n, 40)
  out.writeUInt32LE(0, 44)
  out.writeUInt32LE(dfdOffset, 48)
  out.writeUInt32LE(dfd.length, 52)
  for (let i = 0; i < n; i++) {
    const e = 80 + 24 * i
    out.writeUInt32LE(offsets[i], e)
    out.writeUInt32LE(levels[i].length, e + 8)
    out.writeUInt32LE(levels[i].length, e + 16)
    levels[i].copy(out, offsets[i])
  }
  dfd.copy(out, dfdOffset)
  return out
}
function verifyKtx2(buf, expect) {
  const k = readKtx2(new Uint8Array(buf))
  if (k.width !== expect.w || k.height !== expect.h || k.block !== `${expect.block}x${expect.block}` || k.srgb !== expect.srgb || k.mipmaps.length !== expect.levels) {
    throw Error(`readKtx2 mismatch: got ${k.width}x${k.height} ${k.block} srgb=${k.srgb} lv=${k.mipmaps.length}`)
  }
  return k
}

// --- Encode one asset ----------------------------------------------------------------
async function encodeOne(a, config, rootDir, outDir, cacheRoot, astc, prevReport) {
  const srcAbs = resolve(rootDir, a.src)
  const srcBytes = readFileSync(srcAbs)
  const srcSha = sha16(srcBytes)
  const si = await imgInfo(srcAbs)
  const srgb = a.srgb ?? config.defaults?.srgb ?? false
  const mips = a.mips ?? true
  const channels = a.channels ?? null
  const premultiply = !!a.premultiply
  const straight = !!a.straight
  const prefilter = a.prefilter ?? null
  const alpha = !channels && !si.opaque

  let w, h, why
  if (Array.isArray(a.size)) {
    w = mod4(Math.min(si.w, a.size[0]))
    h = mod4(Math.min(si.h, a.size[1]))
    why = 'size set in config'
  } else {
    const cap = a.size ?? Math.max(si.w, si.h)
    const scale = Math.min(1, cap / Math.max(si.w, si.h))
    w = mod4(si.w * scale)
    h = mod4(si.h * scale)
    why = 'size set in config'
  }
  const fw = mod4(w / 2), fh = mod4(h / 2)
  const candidates = a.block
    ? [+String(a.block).split('x')[0]]
    : (a.blocks ? a.blocks.map((s) => +String(s).split('x')[0]) : DEFAULT_BLOCKS)
  const fbMaxQ = a.fbMaxQ ?? config.defaults?.fbMaxQ ?? 78
  const fbMinQ = a.fbMinQ ?? config.defaults?.fbMinQ ?? 55
  const fbQ = a.fbQ ?? null
  const fbAlphaQ = a.fbAlphaQ ?? (premultiply ? 85 : 90)

  const settingsSig = shaFull(JSON.stringify([
    TOOL, astc.version, preset, srcSha, a.kind, srgb, mips, channels, premultiply, straight, prefilter,
    w, h, fw, fh, candidates, fbMaxQ, fbMinQ, fbQ, fbAlphaQ, FLOORS[a.kind],
  ]))
  const outK = join(outDir, a.name + '.ktx2')
  const outW = join(outDir, a.name + '.webp')

  if (!flag('--force') && prevReport && prevReport.cacheKey === settingsSig && existsSync(outK) && existsSync(outW)) {
    const kSha = sha16(readFileSync(outK)), wSha = sha16(readFileSync(outW))
    if (prevReport.outputs[0]?.sha === kSha && prevReport.outputs[1]?.sha === wSha) {
      return { entry: prevReport, cached: true }
    }
  }

  const work = join(cacheRoot, a.name)
  rmSync(work, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })

  // 1) Prepare KTX2 base (premultiplied if foliage, RGB-dilated if straight, channel-masked if r/rg)
  const ktxBase = join(work, 'ktx_base.png')
  await prepareImage(srcAbs, ktxBase, w, h, { alpha, straight, premultiply, prefilter })
  await maskChannels(ktxBase, channels, 'ktx')

  // Generate mip chain from ktxBase
  const levelCount = mips ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1
  const levelPngs = [{ f: ktxBase, w, h }]
  for (let i = 1; i < levelCount; i++) {
    const lw = Math.max(1, w >> i), lh = Math.max(1, h >> i)
    const lf = join(work, `l${i}.png`)
    if (straight && alpha) {
      await prepareImage(ktxBase, lf, lw, lh, { alpha: true, straight: true, premultiply: false, filter: 'Box' })
    } else {
      const argv = [ktxBase, '-strip']
      if (!alpha) argv.push('-alpha', 'off')
      argv.push('-channel', alpha ? 'RGBA' : 'RGB', '-filter', 'Box', '-resize', `${lw}x${lh}!`, '+channel')
      argv.push('-depth', '8', '-define', 'png:exclude-chunks=date,time,gAMA,cHRM,sRGB,iCCP', (alpha ? 'PNG32:' : 'PNG24:') + lf)
      await run('magick', argv)
    }
    await maskChannels(lf, channels, 'ktx')
    levelPngs.push({ f: lf, w: lw, h: lh })
  }

  const mode = srgb ? 's' : 'l'
  const cwArgs = channels === 'r' ? ['-cw', '1', '0', '0', '0'] : channels === 'rg' ? ['-cw', '1', '1', '0', '0'] : []
  const encAstc = (png, out, b) => run(astc.bin, [`-c${mode}`, png, out, `${b}x${b}`, preset, ...cwArgs, '-silent'])
  const decAstc = (inp, png) => run(astc.bin, [`-d${mode}`, inp, png, '-silent'])

  // Block search on level 0 (compare against ktxBase; if prefiltered, also check ok against ktxBase)
  const ref = await readRgba(ktxBase)
  const floor = FLOORS[a.kind]
  let chosen = null
  for (const b of candidates) {
    const f = join(work, `l0-${b}.astc`), d = join(work, `l0-${b}.dec.png`)
    await encAstc(ktxBase, f, b)
    await decAstc(f, d)
    const m = measureMetrics(ref, await readRgba(d), a.kind, channels, alpha)
    const ok = passes(m, floor)
    if (ok || a.block || b === candidates[candidates.length - 1]) {
      chosen = { block: b, m, ok }
      break
    }
  }
  const B = chosen.block
  const payloads = []
  for (let i = 0; i < levelCount; i++) {
    const l = levelPngs[i]
    const f = join(work, i === 0 ? `l0-${B}.astc` : `l${i}-${B}.astc`)
    if (i > 0) await encAstc(l.f, f, B)
    payloads.push(readAstc(f, B, l.w, l.h))
  }
  const kbuf = buildKtx2(payloads, w, h, B, srgb, premultiply)
  const k = verifyKtx2(kbuf, { w, h, block: B, srgb, levels: levelCount })
  // Round-trip check level 0
  const rt = join(work, 'rt.astc'), rtd = join(work, 'rt.png')
  writeAstc(rt, B, w, h, Buffer.from(k.mipmaps[0].data))
  await decAstc(rt, rtd)
  if (!(await readRgba(rtd)).data.equals((await readRgba(join(work, `l0-${B}.dec.png`))).data)) {
    throw Error(a.name + ': KTX2 level 0 round-trip mismatch')
  }
  put(outK, kbuf)

  // 2) Prepare WebP half-size fallback (STRAIGHT alpha even for premultiply foliage!)
  const fbSrc = join(work, 'fb_src.png')
  await prepareImage(srcAbs, fbSrc, fw, fh, {
    alpha,
    straight: straight || premultiply, // preserve clean straight alpha for WebGL premultiplyAlpha=true
    premultiply: false,
    prefilter: prefilter ? prefilter * 0.5 : null,
  })
  await maskChannels(fbSrc, channels, 'webp')
  const fref = await readRgba(fbSrc)
  const fbTmp = join(work, 'fb.webp'), fbDec = join(work, 'fb.dec.png')

  const tryWebp = async (q) => {
    const argv = ['-q', String(q), '-sharp_yuv', '-m', '6', '-mt', '-quiet', '-metadata', 'none']
    if (alpha) argv.push('-alpha_q', String(fbAlphaQ))
    if (straight) argv.push('-exact')
    argv.push(fbSrc, '-o', fbTmp)
    await run('cwebp', argv)
    await run('dwebp', ['-quiet', '-pam', fbTmp, '-o', fbDec])
    const dec = await readRgba(fbDec)
    return { q, m: measureMetrics(fref, dec, a.kind, channels, alpha), bytes: readFileSync(fbTmp) }
  }

  let fbPick = null
  if (fbQ !== null) {
    fbPick = await tryWebp(fbQ)
  } else {
    const fbFloor = {
      ssim: floor.ssim - 0.01,
      worst: floor.worst - 0.02,
      chroma: floor.chroma !== undefined ? floor.chroma - 0.015 : undefined,
    }
    const qs = WEBP_QS.filter((q) => q >= fbMinQ && q <= fbMaxQ)
    if (!qs.includes(fbMaxQ)) qs.push(fbMaxQ)
    for (const q of qs) {
      const r = await tryWebp(q)
      fbPick = r
      if (passes(r.m, fbFloor)) break
    }
  }
  put(outW, fbPick.bytes)

  const kGpu = payloads.reduce((s, p) => s + p.length, 0)
  const wGpu = fw * fh * 4 * (mips ? 4 / 3 : 1)
  const kZip = deflateRawSync(kbuf, { level: 9 }).length
  const wZip = fbPick.bytes.length // WebP is stored uncompressed in zip (-n .webp)

  rmSync(work, { recursive: true, force: true })

  const entry = {
    name: a.name,
    src: a.src,
    kind: a.kind,
    gpu: 'astc',
    srcW: si.w,
    srcH: si.h,
    size: { long: Math.max(w, h), why },
    albedo: null,
    cacheKey: settingsSig,
    outputs: [
      {
        file: a.name + '.ktx2',
        params: `astc ${B}x${B}${mips ? '' : ', no mips'}`,
        m: chosen.m,
        ok: chosen.ok,
        ...(chosen.ok ? {} : { warn: a.block ? `forced ${B}x${B}` : `below floor at ${B}x${B}` }),
        w,
        h,
        gpu: kGpu,
        role: 'main',
        pkg: kZip,
        sha: sha16(kbuf),
      },
      {
        file: a.name + '.webp',
        params: `webp q${fbPick.q} (half size)`,
        m: fbPick.m,
        ok: true,
        w: fw,
        h: fh,
        gpu: wGpu,
        role: 'fallback',
        pkg: wZip,
        sha: sha16(fbPick.bytes),
      },
    ],
    srcSha,
    first: true,
    before: null,
  }
  return { entry, cached: false }
}

function renderMarkdown(config, textures, totals) {
  const MB = (n) => (n / 1048576).toFixed(2)
  const KB = (n) => Math.round(n / 1024) + ' KB'
  const lines = [
    `# Texture report: ${config.name}`,
    '',
    `${textures.length} textures. Package sizes are zip (deflate -9 for KTX2, stored for WebP) estimates; GPU is level 0 plus mips, main file only.`,
    '',
    `- Package, all these textures: ${MB(totals.pkgAfter)} MB after (fallback files ${MB(totals.fbPkg)} MB of that)`,
    `- First package: ${MB(totals.pkgFirst)} MB (budget ${config.budget.packageMB} MB)`,
    `- GPU memory if all are resident: ${MB(totals.gpuAfter)} MB after (budget ${config.budget.gpuMB} MB)`,
  ]
  for (const o of totals.over) lines.push(`- **Over budget:** ${o}`)
  lines.push(
    '',
    '| texture | kind | source | shipped | why this size | format | ssim / worst tile / colour | pkg before | pkg after | GPU MB before | GPU MB after |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
  )
  for (const t of textures) {
    const main = t.outputs[0], fb = t.outputs[1]
    const warn = main.warn ? ` ⚠ ${main.warn}` : ''
    lines.push(
      `| ${t.name} | ${t.kind} | ${t.srcW}x${t.srcH} | ${main.w}x${main.h} | ${t.size.why} | ${main.params} + ${fb.params} | ${main.m.ssim.toFixed(3)} / ${main.m.worst.toFixed(3)} / ${(main.m.chroma ?? 1).toFixed(3)}${warn} |  | ${KB(main.pkg + fb.pkg)} |  | ${MB(main.gpu)} |`,
    )
  }
  return lines.join('\n') + '\n'
}

// --- Main ----------------------------------------------------------------------------
async function main() {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const configDir = dirname(configPath)
  const rootDir = resolve(configDir, config.root ?? '..')
  const outDir = resolve(rootDir, config.out ?? 'assets/astc')
  const reportBase = resolve(configDir, config.report ?? 'tex-report')
  const reportJsonPath = reportBase + '.json'
  const reportMdPath = reportBase + '.md'

  let cacheRoot = resolve(configDir, config.cache ?? '../out/tex-cache')
  try {
    // Only write under out/ if out/ exists and is accessible (worktrees may not have out/ symlink).
    const outParent = resolve(rootDir, 'out')
    if (cacheRoot.startsWith(outParent) && !existsSync(outParent)) {
      cacheRoot = join(tmpdir(), 'poolside-tex-cache')
    }
    mkdirSync(cacheRoot, { recursive: true })
  } catch {
    cacheRoot = join(tmpdir(), 'poolside-tex-cache')
    mkdirSync(cacheRoot, { recursive: true })
  }

  const assets = expandAssets(config)

  if (checkOnly) {
    const rep = JSON.parse(readFileSync(reportJsonPath, 'utf8'))
    for (const t of rep.textures) {
      if (sha16(readFileSync(resolve(rootDir, t.src))) !== t.srcSha) throw Error(t.name + ': master SHA mismatch')
      for (const o of t.outputs) {
        const p = join(outDir, o.file)
        if (sha16(readFileSync(p)) !== o.sha) throw Error(o.file + ': output SHA mismatch')
        if (o.file.endsWith('.ktx2')) readKtx2(new Uint8Array(readFileSync(p)))
      }
    }
    console.log(`check: ${rep.textures.length} textures OK`)
    return
  }

  const astc = await findAstcenc()
  const prevByName = new Map()
  if (existsSync(reportJsonPath)) {
    for (const t of JSON.parse(readFileSync(reportJsonPath, 'utf8')).textures ?? []) prevByName.set(t.name, t)
  }

  const results = new Array(assets.length)
  const concurrency = Math.max(1, Math.min(6, cpus().length))
  let nextIdx = 0

  async function worker() {
    while (true) {
      const i = nextIdx++
      if (i >= assets.length) return
      const a = assets[i]
      if (only && !only.includes(a.name)) {
        const prev = prevByName.get(a.name)
        if (!prev) throw Error('missing previous report entry for ' + a.name)
        results[i] = prev
        continue
      }
      const t0 = performance.now()
      const { entry, cached } = await encodeOne(a, config, rootDir, outDir, cacheRoot, astc, prevByName.get(a.name))
      results[i] = entry
      const m = entry.outputs[0], f = entry.outputs[1]
      console.log(
        `${a.name.padEnd(15)} ${`${m.w}x${m.h}`.padEnd(10)} ${m.params.padEnd(19)} ` +
        `ktx=${String(Math.round(m.pkg / 1024)).padStart(3)}K fb=${String(Math.round(f.pkg / 1024)).padStart(2)}K (${f.params.replace(' (half size)', '')}) ` +
        `ssim=${m.m.ssim.toFixed(3)}/${m.m.worst.toFixed(3)}` +
        (cached ? ' [cached]' : ` [${((performance.now() - t0) / 1000).toFixed(1)}s]`),
      )
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker))

  let pkgAfter = 0, fbPkg = 0, gpuAfter = 0
  for (const t of results) {
    pkgAfter += t.outputs[0].pkg + t.outputs[1].pkg
    fbPkg += t.outputs[1].pkg
    gpuAfter += t.outputs[0].gpu
  }
  const over = []
  if (pkgAfter > config.budget.packageMB * 1048576) {
    over.push(`first-package textures ${(pkgAfter / 1048576).toFixed(2)} MB > budget ${config.budget.packageMB} MB`)
  }
  if (gpuAfter > config.budget.gpuMB * 1048576) {
    over.push(`GPU memory ${(gpuAfter / 1048576).toFixed(2)} MB > budget ${config.budget.gpuMB} MB`)
  }
  const totals = { pkgBefore: 0, pkgAfter, pkgFirst: pkgAfter, fbPkg, gpuBefore: 0, gpuAfter, over }

  put(reportJsonPath, JSON.stringify({ totals, textures: results, errors: [] }, null, 1) + '\n')
  put(reportMdPath, renderMarkdown(config, results, totals))
  console.log(`\nTotal 3D textures: ${(pkgAfter / 1048576).toFixed(2)} MB (KTX2 ${((pkgAfter - fbPkg) / 1048576).toFixed(2)} MB + fallback ${(fbPkg / 1048576).toFixed(2)} MB) | GPU ${(gpuAfter / 1048576).toFixed(2)} MB`)
  if (over.length) console.log('OVER BUDGET:', over.join('; '))
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
