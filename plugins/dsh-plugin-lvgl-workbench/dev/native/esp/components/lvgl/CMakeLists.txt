include("${CMAKE_CURRENT_LIST_DIR}/../../../lvgl.cmake")
idf_component_register(SRCS ${LV_SRC} INCLUDE_DIRS "${LVROOT}" "../../..")
target_compile_definitions(${COMPONENT_LIB} PUBLIC LV_CONF_INCLUDE_SIMPLE LV_KCONFIG_IGNORE)
