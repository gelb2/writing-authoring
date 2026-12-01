// Deterministic ZIP (stored entries), no native zip utility or runtime dependency.
import {writeFileSync} from 'node:fs'
const crc32=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
export function writeZip(file,entries){
 const chunks=[],central=[];let offset=0,size=0
 for(const {name,data} of entries){
  if(name.startsWith('/')||name.includes('\\')||name.split('/').includes('..'))throw new Error('Unsafe ZIP entry')
  const n=Buffer.from(name),b=Buffer.from(data),crc=crc32(b),h=Buffer.alloc(30)
  h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(33,12);h.writeUInt32LE(crc,14);h.writeUInt32LE(b.length,18);h.writeUInt32LE(b.length,22);h.writeUInt16LE(n.length,26)
  chunks.push(h,n,b)
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(33,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(b.length,20);c.writeUInt32LE(b.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42)
  central.push(c,n);size+=c.length+n.length;offset+=h.length+n.length+b.length
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16)
 writeFileSync(file,Buffer.concat([...chunks,...central,end]))
}
