/**
 * Écriture ZIP minimale (méthode "stored", sans compression) pour exporter
 * un bundle de déploiement sans dépendance ni backend.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[index] = value >>> 0
  }
  return table
})()

export function crc32(bytes) {
  let value = 0xffffffff
  for (const byte of bytes) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8)
  return (value ^ 0xffffffff) >>> 0
}

function encode(value) {
  return value instanceof Uint8Array ? value : new TextEncoder().encode(String(value))
}

const ZIP_WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i

function assertZipComponent(part, original) {
  if (part === '' || part === '.' || part === '..') {
    throw new Error(`nom d'entrée ZIP non confiné: ${original}`)
  }
  if (/[<>:"|?*\u0000-\u001f\u007f]/.test(part)) {
    throw new Error(`caractère interdit dans l'entrée ZIP: ${original}`)
  }
  if (/[. ]$/.test(part) || /^[. ]+$/.test(part)) {
    throw new Error(`composant Windows invalide dans l'entrée ZIP: ${original}`)
  }
  if (ZIP_WINDOWS_RESERVED.test(part)) {
    throw new Error(`nom réservé Windows refusé dans l'entrée ZIP: ${original}`)
  }
}

function safeName(value) {
  const name = String(value).replace(/\\/g, '/')
  if (name === '' || name.startsWith('/') || /^[A-Za-z]:/.test(name)) {
    throw new Error(`nom d'entrée ZIP invalide: ${value}`)
  }
  const parts = name.split('/')
  for (const part of parts) assertZipComponent(part, value)
  return parts.join('/')
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear())
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((Math.floor(date.getSeconds() / 2) & 0x1f) << 0)
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f)
  return { dosTime, dosDate }
}

function u16(value) {
  const buffer = new Uint8Array(2)
  new DataView(buffer.buffer).setUint16(0, value, true)
  return buffer
}

function u32(value) {
  const buffer = new Uint8Array(4)
  new DataView(buffer.buffer).setUint32(0, value >>> 0, true)
  return buffer
}

function concat(parts) {
  const length = parts.reduce((total, part) => total + part.length, 0)
  const result = new Uint8Array(length)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

/**
 * @param {{name: string, data: string|Uint8Array}[]} entries
 * @param {{now?: Date}} [options]
 * @returns {Uint8Array}
 */
export function createZip(entries, { now = new Date() } = {}) {
  const { dosTime, dosDate } = dosDateTime(now)
  const locals = []
  const centrals = []
  let offset = 0

  for (const entry of entries) {
    const name = encode(safeName(entry.name))
    const data = encode(entry.data)
    const crc = crc32(data)

    const local = concat([
      u32(0x04034b50),
      u16(20),
      u16(0x0800),
      u16(0),
      u16(dosTime),
      u16(dosDate),
      u32(crc),
      u32(data.length),
      u32(data.length),
      u16(name.length),
      u16(0),
      name,
      data,
    ])
    locals.push(local)

    const central = concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0x0800),
      u16(0),
      u16(dosTime),
      u16(dosDate),
      u32(crc),
      u32(data.length),
      u32(data.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      name,
    ])
    centrals.push(central)
    offset += local.length
  }

  const centralDirectory = concat(centrals)
  const end = concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(centralDirectory.length),
    u32(offset),
    u16(0),
  ])

  return concat([...locals, centralDirectory, end])
}
