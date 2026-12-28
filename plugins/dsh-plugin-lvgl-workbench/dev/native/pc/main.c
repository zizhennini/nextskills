#include "ui.h"
#include <stdio.h>
#include <string.h>
#include <windows.h>
static uint16_t frame[UI_WIDTH*UI_HEIGHT];
static unsigned rows;
static void capture(lv_display_t *d,const lv_area_t *a,uint8_t *px) {
    rows+=lv_area_get_height(a);
    lv_display_flush_ready(d);
}
int main(int argc,char **argv){
    lv_init();
    if(argc==2 && (!strcmp(argv[1],"--test") || !strcmp(argv[1],"--test-light"))){
        lv_display_t *d=lv_display_create(UI_WIDTH,UI_HEIGHT);
        lv_display_set_buffers(d,frame,NULL,sizeof frame,LV_DISPLAY_RENDER_MODE_FULL);
        lv_display_set_flush_cb(d,capture);
        ui_build(lv_screen_active());
        for(int i=0;i<15;i++){ lv_timer_handler(); Sleep(16); }
        lv_refr_now(d);
        unsigned changes=0;
        for(unsigned i=1;i<UI_WIDTH*UI_HEIGHT;i++) changes+=frame[i]!=frame[0];
        printf("LVGL %d.%d.%d: %dx%d, %u rows, %u non-background pixels\n",LVGL_VERSION_MAJOR,LVGL_VERSION_MINOR,LVGL_VERSION_PATCH,UI_WIDTH,UI_HEIGHT,rows,changes);
        FILE *f=fopen("frame.rgb565","wb");
        if(!f)return 2;
        fwrite(frame,sizeof frame,1,f);
        fclose(f);
        if(!strcmp(argv[1],"--test-light")){
            lv_obj_t *root=lv_screen_active();
            lv_obj_t *slider=lv_obj_get_child(root,2);
            lv_obj_t *label=lv_obj_get_child(root,1);
            if(!slider || !label || !lv_obj_check_type(slider,&lv_slider_class) ||
               !lv_obj_check_type(label,&lv_label_class))return 4;
            if(strcmp(lv_label_get_text(label),"65%"))return 5;
            lv_slider_set_value(slider,77,LV_ANIM_OFF);
            lv_obj_send_event(slider,LV_EVENT_VALUE_CHANGED,NULL);
            if(strcmp(lv_label_get_text(label),"77%"))return 6;
            puts("Slider binding 65% -> 77% OK");
            lv_obj_t *sw=lv_obj_get_child(root,4);
            lv_obj_t *button=lv_obj_get_child(root,5);
            if(!sw || !button || !lv_obj_has_state(sw,LV_STATE_CHECKED))return 9;
            lv_obj_send_event(button,LV_EVENT_CLICKED,NULL);
            if(lv_obj_has_state(sw,LV_STATE_CHECKED))return 10;
            puts("Button -> switch OFF OK");
        }
        return rows>=UI_HEIGHT && changes?0:1;
    }
    lv_display_t *d=lv_windows_create_display(L"LVGL Workbench",UI_WIDTH,UI_HEIGHT,100,false,true);
    if(!d)return 3;
    lv_lock();
    if(!lv_windows_acquire_pointer_indev(d)){lv_unlock();return 3;}
    ui_build(lv_screen_active());
    lv_unlock();
    const bool smoke=argc==2 && !strcmp(argv[1],"--window-test");
    for(unsigned i=0;;i++){
        lv_timer_handler();
        if(smoke && i==80){
            HWND hwnd=lv_windows_get_display_window_handle(d);
            if(!IsWindow(hwnd))return 7;
            puts("Windows LVGL display + pointer ready");
            PostMessageW(hwnd,WM_CLOSE,0,0);
        }
        if(smoke && i>300)return 8;
        Sleep(5);
    }
    return 0;
}
