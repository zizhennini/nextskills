import {starterTypes,targets,command,issues} from './model.js'

// All starter templates emit matching serial data, without touching a board GPIO.
const source={
  idf:['#include <stdio.h>\n#include "freertos/FreeRTOS.h"\n#include "freertos/task.h"', 'void app_main(void) {', 'vTaskDelay(pdMS_TO_TICKS(250));'],
  arduino:['#include <Arduino.h>', 'void setup(){ Serial.begin(115200); }\nvoid loop(){', 'delay(250);'],
  zephyr:['#include <zephyr/kernel.h>\n#include <zephyr/sys/printk.h>', 'int main(void) {', 'k_msleep(250);']
}
export function templates(kind){
  if(!starterTypes.includes(kind))throw Error('未知模板')
  const type=kind==='pio'?'arduino':kind
  const [includes,entry,delay]=source[type]
  const fields='temperature=%d,current=%d\\n'
  const output= type==='arduino'?'Serial.print("temperature="); Serial.print(temp);\n        Serial.print(",current="); Serial.println(current);':
    (type==='zephyr'?'printk':'printf')+'("'+fields+'", temp, current);'
  const code=includes+'\n'+entry+'\n'+
    '    unsigned int tick = 0;\n    while(1) {\n        // Synthetic signals, not sensor measurements.\n'+
    '        int temp = 24 + (tick / 6) % 7;\n        int current = 90 + (tick * 13) % 36;\n        '+output+'\n        tick++;\n        '+delay+'\n    }\n}\n'
  const files={[targets[kind].entry]:code}
  if(kind==='idf'){
    files['CMakeLists.txt']='cmake_minimum_required(VERSION 3.16)\nset(IDF_TARGET esp32s3)\ninclude($ENV{IDF_PATH}/tools/cmake/project.cmake)\nproject(telemetry)\n'
    files['main/CMakeLists.txt']='idf_component_register(SRCS "main.c" INCLUDE_DIRS ".")\n'
  }
  if(kind==='pio') files['platformio.ini']='[env:esp32-s3-devkitc-1]\nplatform = espressif32\nboard = esp32-s3-devkitc-1\nframework = arduino\nmonitor_speed = 115200\n'
  if(kind==='zephyr'){
    files['CMakeLists.txt']='cmake_minimum_required(VERSION 3.20.0)\nfind_package(Zephyr REQUIRED HINTS $ENV{ZEPHYR_BASE})\nproject(telemetry)\ntarget_sources(app PRIVATE src/main.c)\n'
    files['prj.conf']='CONFIG_PRINTK=y\n'
  }
  files['README.md']='# Telemetry · '+targets[kind].label+'\n\nSynthetic telemetry, serial console at 115200 where applicable. No sensor, display or GPIO drivers. Build in the configured SDK shell.\n\n    '+targets[kind].command+'\n'
  return files
}

export function exportFiles(p,ui,generate){
  const mode=p.mode==='starter'
  const folder=mode?'telemetry/':'analysis/'
  const result={}
  if(mode)for(const [name,text] of Object.entries(templates(p.kind)))result[folder+name]=text
  const data={format:'mcu-workbench/1',kind:p.kind,name:p.name,chip:p.chip,pins:p.pins,baud:p.baud,template:mode,ui}
  result['workbench.json']=JSON.stringify(data,null,2)
  result['NOTES.txt']=[p.name,targets[p.kind].label,p.chip,command(p),...issues(p),
    mode?'Standalone telemetry example.':'Analysis only. Original source files are excluded.',
    'The LVGL layout is independent and needs a display driver and a font. Pin assignments are for review only.'].join('\n')
  if(ui)result['display/ui.c']=generate(ui)
  return result
}
