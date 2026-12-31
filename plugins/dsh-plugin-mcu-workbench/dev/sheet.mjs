import {createRequire} from 'node:module';const sharp=createRequire(new URL('../../../lvgl-workbench/.local/tools/package.json',import.meta.url))('sharp')
import {readFileSync} from 'node:fs'
const data=readFileSync('.local/reports/pages.raw')
const w=424,h=156,out=Buffer.alloc(w*h*3)
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const a=x%140-8,b=y%76-8,i=Math.floor(x/140)+3*Math.floor(y/76)
 const on=a>=0&&a<128&&b>=0&&b<64&&(data[i*1024+(b>>3)*128+a]&(1<<(b%8)))
 const pix=on?[162,242,255]:[7,17,25]
 out.set(pix,(y*w+x)*3)
}
await sharp(out,{raw:{width:w,height:h,channels:3}}).resize(w*2,h*2,{kernel:'nearest'}).png().toFile('../boards/NexLink-OLED.png')

