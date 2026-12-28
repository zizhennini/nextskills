#include "lvgl.h"
#include "ui.h"
#include <stdio.h>
static unsigned rows;
static unsigned char pixels[UI_WIDTH * 2 * 8] __attribute__((aligned(4)));
static void flush(lv_display_t *d,const lv_area_t *a,uint8_t *buf) {
    rows += lv_area_get_height(a);
    lv_display_flush_ready(d);
}
void app_main(void) {
    lv_init();
    lv_display_t *d=lv_display_create(UI_WIDTH,UI_HEIGHT);
    lv_display_set_buffers(d,pixels,NULL,sizeof pixels,LV_DISPLAY_RENDER_MODE_PARTIAL);
    lv_display_set_flush_cb(d,flush);
    ui_build(lv_screen_active());
    lv_refr_now(d);
    printf("LVGL virtual display: %dx%d, flushed %u rows\n",UI_WIDTH,UI_HEIGHT,rows);
}
