import fs from 'node:fs'
import path from 'node:path'

export const FIXTURES_DIR = path.resolve(process.cwd(), 'tests', 'fixtures')

// Minimal valid 1x1 transparent PNG (67 bytes)
const MINIMAL_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
)

function buildPaddedPng(targetBytes: number): Buffer {
  if (targetBytes <= MINIMAL_PNG.length) return MINIMAL_PNG
  const padSize = targetBytes - MINIMAL_PNG.length
  const padding = Buffer.alloc(padSize, 0)
  return Buffer.concat([MINIMAL_PNG, padding])
}

export interface FixturePaths {
  validLogo: string
  oversizedLogo: string
  validReceipt: string
  oversizedReceipt: string
  invalidTxt: string
}

export function ensureFixtures(): FixturePaths {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true })

  const paths: FixturePaths = {
    validLogo: path.join(FIXTURES_DIR, 'valid-logo.png'),
    oversizedLogo: path.join(FIXTURES_DIR, 'oversized-logo.png'),
    validReceipt: path.join(FIXTURES_DIR, 'valid-receipt.png'),
    oversizedReceipt: path.join(FIXTURES_DIR, 'oversized-receipt.png'),
    invalidTxt: path.join(FIXTURES_DIR, 'invalid-file.txt'),
  }

  if (!fs.existsSync(paths.validLogo)) {
    fs.writeFileSync(paths.validLogo, buildPaddedPng(2 * 1024)) // 2 KB
  }
  if (!fs.existsSync(paths.oversizedLogo)) {
    fs.writeFileSync(paths.oversizedLogo, buildPaddedPng(550 * 1024)) // 550 KB (> 500 KB)
  }
  if (!fs.existsSync(paths.validReceipt)) {
    fs.writeFileSync(paths.validReceipt, buildPaddedPng(4 * 1024)) // 4 KB
  }
  if (!fs.existsSync(paths.oversizedReceipt)) {
    fs.writeFileSync(paths.oversizedReceipt, buildPaddedPng(2150 * 1024)) // 2.1 MB (> 2 MB)
  }
  if (!fs.existsSync(paths.invalidTxt)) {
    fs.writeFileSync(paths.invalidTxt, 'This is not an image file.\n')
  }

  return paths
}
