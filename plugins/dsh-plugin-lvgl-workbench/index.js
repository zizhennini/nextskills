import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {dirname} from 'node:path'

export const name = 'lvgl-workbench'
export const inject = ['skills']
const path = fileURLToPath(new URL('./skills/lvgl-workbench/SKILL.md', import.meta.url))
export function apply(ctx) {
  if(ctx.inject)ctx.inject(["webServer","tools"],connect)
  ctx.skills.registerProvider(() => ({
    name,
    async list() {
      return [{name, provider:name, source:'custom', rank:600, path, locator:path,
        description:'设计 LVGL 9 界面，检查屏幕与触摸配置，将工作台导出的 C 接入固件。',
        resourceBase:{kind:'directory',path:dirname(path)},
        invocation:{modelInvocable:true,userInvocable:true}}]
    },
    async get(candidate, options = {}) {
      if (candidate.name !== name) return
      const {rank,locator,...summary} = candidate
      const raw = await readFile(path,{encoding:'utf8',signal:options.signal})
      return {...summary,content:raw.replace(/^---[\s\S]*?\r?\n---\r?\n/,'')}
    }
  }))
}
import {bridge} from './bridge.js'
function connect(ctx){
  const api=bridge()
  ctx.effect(()=>ctx.webServer.register({kind:'exact',path:'/lvgl-workbench/sync',handler:api.handler}),'LVGL session sync')
  for(const tool of api.tools)ctx.tools.register(tool)
}
