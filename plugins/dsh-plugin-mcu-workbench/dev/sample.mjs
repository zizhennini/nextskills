import {templates} from '../src/templates.js'
import {writeFileSync,mkdirSync} from 'node:fs'

for(const [name,content] of Object.entries(templates('idf'))){
  const file=new URL('../.local/telemetry/'+name,import.meta.url)
  mkdirSync(new URL('.',file),{recursive:true})
  writeFileSync(file,content)
}

