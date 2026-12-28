// LVGL 9 | 240x320 | ST7789 | CST328
// Register display/input first. Enable widgets and provide a font containing all glyphs.
#include "lvgl.h"

static void update_percent(lv_event_t *e) {
    lv_label_set_text_fmt(lv_event_get_user_data(e), "%d%%", (int)lv_slider_get_value(lv_event_get_target(e)));
}

static void toggle_switch(lv_event_t *e) {
    lv_obj_t *sw = lv_event_get_user_data(e);
    lv_obj_set_state(sw, LV_STATE_CHECKED, !lv_obj_has_state(sw, LV_STATE_CHECKED));
    lv_obj_send_event(sw, LV_EVENT_VALUE_CHANGED, NULL);
}

void ui_build(lv_obj_t *root) {
    lv_obj_set_style_bg_color(root, lv_color_hex(0x102335), 0);
    lv_obj_set_style_pad_all(root, 0, 0);
    lv_obj_t *obj0 = lv_label_create(root);
    lv_obj_set_size(obj0, 180, 24);
    lv_obj_set_pos(obj0, 20, 24);
    lv_label_set_text(obj0, "工作室  /  01");
    lv_obj_set_style_text_color(obj0, lv_color_white(), 0);
    lv_obj_t *obj1 = lv_label_create(root);
    lv_obj_set_size(obj1, 180, 24);
    lv_obj_set_pos(obj1, 20, 75);
    lv_label_set_text(obj1, "65%");
    lv_obj_set_style_text_color(obj1, lv_color_white(), 0);
    lv_obj_t *obj2 = lv_slider_create(root);
    lv_obj_set_size(obj2, 192, 12);
    lv_obj_set_pos(obj2, 22, 112);
    lv_obj_set_style_bg_color(obj2, lv_color_hex(0x44d9b8), LV_PART_INDICATOR);
    lv_obj_set_style_bg_color(obj2, lv_color_white(), LV_PART_KNOB);
    lv_slider_set_value(obj2, 65, LV_ANIM_OFF);
    lv_obj_t *obj3 = lv_label_create(root);
    lv_obj_set_size(obj3, 100, 24);
    lv_obj_set_pos(obj3, 20, 163);
    lv_label_set_text(obj3, "电源");
    lv_obj_set_style_text_color(obj3, lv_color_white(), 0);
    lv_obj_t *obj4 = lv_switch_create(root);
    lv_obj_set_size(obj4, 52, 28);
    lv_obj_set_pos(obj4, 164, 158);
    lv_obj_set_style_bg_color(obj4, lv_color_hex(0x44d9b8), LV_PART_INDICATOR | LV_STATE_CHECKED);
    lv_obj_add_state(obj4, LV_STATE_CHECKED);
    lv_obj_t *obj5 = lv_button_create(root);
    lv_obj_set_size(obj5, 200, 48);
    lv_obj_set_pos(obj5, 20, 242);
    lv_obj_set_style_bg_color(obj5, lv_color_hex(0x167969), 0);
    lv_obj_t *caption5 = lv_label_create(obj5);
    lv_label_set_text(caption5, "电源控制");
    lv_obj_set_style_text_color(caption5, lv_color_white(), 0);
    lv_obj_center(caption5);
    lv_obj_add_event_cb(obj2, update_percent, LV_EVENT_VALUE_CHANGED, obj1);
    lv_obj_send_event(obj2, LV_EVENT_VALUE_CHANGED, NULL);
    lv_obj_add_event_cb(obj5, toggle_switch, LV_EVENT_CLICKED, obj4);
}
