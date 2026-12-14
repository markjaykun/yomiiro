// Experimental single-suite envelope. The ceiling is a lab budget only.
export const limit = 8 * 1024 * 1024
const magic = new Uint8Array([89, 77, 82, 1, 1])
const iterations = 600_000
const headerSize = 41
const tagSize = 16

async function key(password: string, header: Uint8Array<ArrayBuffer>) {
  if (!password.length) throw Error('Password required')
  const raw = new TextEncoder().encode(password)
  try {
    const material = await crypto.subtle.importKey(
      'raw',
      raw,
      'PBKDF2',
      false,
      ['deriveKey'],
    )
    return await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        iterations,
        salt: header.subarray(9, 25),
      },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    )
  } finally {
    raw.fill(0)
  }
}

function params(header: Uint8Array<ArrayBuffer>) {
  return {
    name: 'AES-GCM',
    iv: header.subarray(25, 37),
    additionalData: header,
    tagLength: 128,
  }
}

export async function seal(data: Uint8Array<ArrayBuffer>, password: string) {
  if (data.length > limit) throw Error('Over lab budget')
  const header = crypto.getRandomValues(new Uint8Array(headerSize))
  header.set(magic)
  const view = new DataView(header.buffer)
  view.setUint32(5, iterations)
  view.setUint32(37, data.length)
  const ciphertext = await crypto.subtle.encrypt(
    params(header),
    await key(password, header),
    data,
  )
  const out = new Uint8Array(headerSize + ciphertext.byteLength)
  out.set(header)
  out.set(new Uint8Array(ciphertext), headerSize)
  return out
}

export async function unseal(bytes: Uint8Array<ArrayBuffer>, password: string) {
  const size = bytes.length - headerSize - tagSize
  if (size < 0 || size > limit) throw Error('Invalid size')
  const header = bytes.slice(0, headerSize)
  const view = new DataView(header.buffer)
  if (
    magic.some((v, i) => header[i] !== v) ||
    view.getUint32(5) !== iterations ||
    view.getUint32(37) !== size
  )
    throw Error('Invalid header')
  const plain = await crypto.subtle.decrypt(
    params(header),
    await key(password, header),
    bytes.subarray(headerSize),
  )
  return new Uint8Array(plain)
}
