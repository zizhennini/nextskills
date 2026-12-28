import {sample,generate,size,validate} from '../../core.js'
import {readFileSync,writeFileSync} from 'node:fs'
const project=process.argv[2]?validate(JSON.parse(readFileSync(process.argv[2],'utf8'))):sample()
const [w,h]=size(project)
const out=new URL('../native/generated/',import.meta.url)
writeFileSync(new URL('ui.c',out),generate(project))
writeFileSync(new URL('ui.h',out),'#pragma once\n#include "lvgl.h"\n#define UI_WIDTH '+w+'\n#define UI_HEIGHT '+h+'\nvoid ui_build(lv_obj_t *root);\n')
if(!process.argv[2])writeFileSync(new URL('../examples/light.json',import.meta.url),JSON.stringify(project,null,2))
