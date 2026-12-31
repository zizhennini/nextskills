import {readFileSync as read,writeFileSync as write} from 'node:fs'
const dir='.local/nex/main/display/'
const file=n=>read(dir+n,'utf8')
const ui=file('dash_ui.c')
const oled=file('oled_ssd1306.c')
const section=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)))
const c=`#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <stdbool.h>
#include <assert.h>
#include "font8x16.h"
#include "cjk_font.h"
${file('oled_ssd1306.h').split('\n').filter(l=>l.startsWith('#define OLED_')).join('\n')}
static uint8_t s_fb[OLED_FB_BYTES];
${section(oled,'void oled_clear','uint32_t oled_frame_count')}
#include "dash_view.h"
#define portENTER_CRITICAL(lock)
#define portEXIT_CRITICAL(lock)
#define kick()
${section(ui,'static char s_rx[','static portMUX_TYPE s_rx_mux')}
${section(ui,'static void rx_newline','/* ===')}
int main(void){
 dash_push_rx((const uint8_t*)"first\\r\\nsecond\\n",14);
 assert(s_rx_used==2&&!strcmp(s_rx[0],"first")&&!strcmp(s_rx[1],"second"));
 dash_push_rx((const uint8_t*)"third",5);
 assert(!strcmp(s_rx[0],"third"));
 dash_clear_rx();s_rx_hex=true;
 const uint8_t bytes[]={0,13,10,255,1,2};
 dash_push_rx(bytes,sizeof(bytes));
 assert(!strcmp(s_rx[0],"00 0D 0A FF 01")&&!strcmp(s_rx[1],"02"));
 dash_frame_t v={.network="STA",.rssi=-61,.has_rssi=true,.ip="192.168.100.245",
 .usb="TTL",.next_usb="OFF",.swclk=13,.swdio=14,.nrst=12,.idcode=0x12345678,
 .idcode_ok=true,.frequency=1000,.duty=50};
 FILE *f=fopen(".local/reports/pages.raw","wb");
 assert(f);
 for(int i=0;i<SCR_COUNT;i++){
  v.page=i;
  oled_clear();dash_view_draw(&v);uint8_t ref[1024];memcpy(ref,s_fb,1024);
  oled_fill(true);dash_view_draw(&v);assert(!memcmp(ref,s_fb,1024));
  fwrite(ref,1,1024,f);
 }
 fclose(f);
 v.network="AP";v.has_rssi=false;v.usb="OFF";v.next_usb="DAP";
 v.idcode_ok=false;v.frequency=40000000;v.duty=100;v.running=true;
 v.lines=2;v.hex=true;strcpy(v.rx[0],"0123456789ABCDEF");strcpy(v.rx[1],"00 0D 0A FF 01");
 f=fopen(".local/reports/edge.raw","wb");assert(f);
 for(int i=0;i<SCR_COUNT;i++){
   v.page=i;
   oled_clear();dash_view_draw(&v);uint8_t ref[1024];memcpy(ref,s_fb,1024);
   oled_fill(true);dash_view_draw(&v);assert(!memcmp(ref,s_fb,1024));
   fwrite(ref,1,1024,f);
 }
 fclose(f);return 0;
}`
write('.local/esp_err.h','typedef int esp_err_t;')
write('.local/render.c',c)


