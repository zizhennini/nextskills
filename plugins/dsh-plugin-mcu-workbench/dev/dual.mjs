import {spawn} from 'node:child_process'
const run=args=>new Promise(resolve=>spawn(process.execPath,args,{stdio:'inherit'}).on('exit',resolve))
const results=await Promise.all([run(['dev/cw32-uart.mjs','--echo']),run(['dev/cw32-swd.mjs','--wired','--stress'])])
if(results.some(n=>n!==0))process.exit(1)
