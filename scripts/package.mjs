import { crc32 } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { inspect, sha256 } from './inspect.mjs'

// Small, flat ZIP32 with stored entries. Only reviewed ASCII names from
// inspect() are accepted. No compression variability, path or host metadata.
const entries = inspect('build/safety')
const records = [], directory = []
let offset = 0
for (const [name,data] of entries) {
  const path = Buffer.from(name)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50)
  local.writeUInt16LE(20,4)
  local.writeUInt16LE(33,12) // 1980-01-01, midnight
  local.writeUInt32LE(crc32(data),14)
  local.writeUInt32LE(data.length,18)
  local.writeUInt32LE(data.length,22)
  local.writeUInt16LE(path.length,26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50)
  central.writeUInt16LE(20,4)
  local.copy(central,6,4)
  central.writeUInt32LE(offset,42)
  records.push(local,path,data)
  directory.push(central,path)
  offset += local.length + path.length + data.length
}
const index = Buffer.concat(directory)
const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50)
end.writeUInt16LE(entries.size,8)
end.writeUInt16LE(entries.size,10)
end.writeUInt32LE(index.length,12)
end.writeUInt32LE(offset,16)
const archive = Buffer.concat([...records,index,end])
const name = 'yomiiro-private.zip'
const checksum = sha256(archive)
writeFileSync('build/'+name,archive)
writeFileSync('build/'+name+'.sha256',checksum+'  '+name+'\n')
console.log('Private ZIP SHA-256',checksum)
