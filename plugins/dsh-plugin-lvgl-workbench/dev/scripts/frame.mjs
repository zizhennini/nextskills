import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const sharp=createRequire(new URL('../.local/tools/package.json',import.meta.url))('sharp')
const pixels=readFileSync('.local/pc/frame.rgb565')
const [width,height]=[...readFileSync('native/generated/ui.h','utf8').matchAll(/UI_(?:WIDTH|HEIGHT) (\d+)/g)].map(m=>Number(m[1]))
if(width*height*2!==pixels.length)throw Error('Frame size mismatch')
const rgb=Buffer.alloc(width*height*3)
for(let i=0;i<width*height;i++){
  const p=pixels.readUInt16LE(i*2)
  rgb[i*3]=(p>>11)*255/31
  rgb[i*3+1]=((p>>5)&63)*255/63
  rgb[i*3+2]=(p&31)*255/31
}
await sharp(rgb,{raw:{width,height,channels:3}}).png().toFile('native-frame.png')
