#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 4G-Car 设置页、各类弹窗与遗留 drawable 统一为深色科技风。"""
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else "."
KT = "app/src/main/java/com/fourgcar/app/RelaySettingsActivity.kt"  # patch() 会自动拼上 ROOT


def write(rel_path, content):
    path = os.path.join(ROOT, rel_path)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)


def replace_all(rel_path, pairs, min_hits=1):
    path = os.path.join(ROOT, rel_path)
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()
    total = 0
    for old, new in pairs:
        hits = text.count(old)
        if hits < 1:
            raise SystemExit(f"replace failed in {rel_path}: no occurrence for {old!r}")
        total += hits
        text = text.replace(old, new)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    return total


def patch(rel_path, old, new, count=1):
    path = os.path.join(ROOT, rel_path)
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()
    actual = text.count(old)
    if actual != count:
        raise SystemExit(f"patch failed in {rel_path}: expected {count} occurrence(s), found {actual} for: {old[:80]!r}")
    text = text.replace(old, new)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


# ---------- 1. 设置页背景 ----------
write("app/src/main/res/drawable/bg_settings_screen.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <gradient
        android:angle="270"
        android:centerColor="#0C1F31"
        android:centerY="0.42"
        android:endColor="#070F1A"
        android:startColor="#08121E" />
</shape>
''')

# ---------- 2. 弹窗与旧控件 drawable ----------
write("app/src/main/res/drawable/dialog_button_primary.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <gradient
        android:angle="0"
        android:endColor="#0B5E77"
        android:startColor="#22A7C9" />
    <corners android:radius="16dp" />
    <stroke
        android:width="1dp"
        android:color="#8067E8FF" />
</shape>
''')

write("app/src/main/res/drawable/dialog_button_secondary.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#16324A" />
    <corners android:radius="16dp" />
    <stroke
        android:width="1dp"
        android:color="#6633D6F2" />
</shape>
''')

write("app/src/main/res/drawable/dialog_card_background.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <gradient
        android:angle="315"
        android:endColor="#CC0B1E2F"
        android:startColor="#D9142C42" />
    <corners android:radius="24dp" />
    <stroke
        android:width="1dp"
        android:color="#4D3E7C99" />
</shape>
''')

write("app/src/main/res/drawable/dialog_input_background.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#9908141F" />
    <corners android:radius="16dp" />
    <stroke
        android:width="1dp"
        android:color="#4D33D6F2" />
    <padding
        android:left="12dp"
        android:top="10dp"
        android:right="12dp"
        android:bottom="10dp" />
</shape>
''')

write("app/src/main/res/drawable/dialog_input_underline.xml", '''<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">

    <item
        android:bottom="1dp"
        android:left="-2dp"
        android:right="-2dp"
        android:top="-2dp">
        <shape android:shape="rectangle">
            <solid android:color="@android:color/transparent" />
            <stroke
                android:width="1dp"
                android:color="#6633D6F2" />
        </shape>
    </item>

</layer-list>
''')

write("app/src/main/res/drawable/bg_feature_tile_active.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="@color/control_fill_active" />
    <corners android:radius="24dp" />
    <stroke
        android:width="1.5dp"
        android:color="#8067E8FF" />
</shape>
''')

write("app/src/main/res/drawable/bg_feature_tile_disabled.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="@color/control_fill_disabled" />
    <corners android:radius="24dp" />
    <stroke
        android:width="1dp"
        android:color="#333E7C99" />
</shape>
''')

write("app/src/main/res/drawable/bg_remote_canvas.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <gradient
        android:angle="0"
        android:centerColor="#0C1F31"
        android:endColor="#0A1A2A"
        android:startColor="#102A3E" />
    <corners android:radius="28dp" />
    <stroke
        android:width="1dp"
        android:color="@color/control_outline" />
</shape>
''')

write("app/src/main/res/drawable/hero_panel_background.xml", '''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <corners android:radius="28dp" />
    <gradient
        android:angle="0"
        android:centerColor="#0C1F31"
        android:endColor="#0A1A2A"
        android:startColor="#102A3E" />
    <stroke
        android:width="1dp"
        android:color="@color/panel_stroke" />
</shape>
''')

# ---------- 3. 设置页布局 ----------
SETTINGS = "app/src/main/res/layout/activity_relay_settings.xml"
patch(
    SETTINGS,
    '''    android:background="#F6FBFC"
    android:orientation="vertical">''',
    '''    android:background="@drawable/bg_settings_screen"
    android:orientation="vertical">''',
)
patch(
    SETTINGS,
    '''        android:background="#F6FBFC"
        android:paddingStart="8dp"''',
    '''        android:background="#08121E"
        android:paddingStart="8dp"''',
)
patch(SETTINGS, 'app:titleTextColor="#35555E"', 'app:titleTextColor="#F2F8FF"')
replace_all(SETTINGS, [
    ("#35555E", "#9CC2D6"),
    ("#0F172A", "#F2F8FF"),
    ("#94A3B8", "#6F93A8"),
    ("#78AFB8", "#9CC2D6"),
    ("#2563EB", "#33D6F2"),
    ("#B91C1C", "#FF6B6B"),
])

# ---------- 4. 弹窗与列表项布局 ----------
replace_all("app/src/main/res/layout/dialog_device_list.xml", [
    ("#0F172A", "#F2F8FF"),
    ("#64748B", "#9CC2D6"),
    ("#E2E8F0", "#334B6B80"),
])
replace_all("app/src/main/res/layout/dialog_login_account.xml", [
    ("#0F172A", "#F2F8FF"),
    ("#94A3B8", "#6F93A8"),
])
replace_all("app/src/main/res/layout/item_dialog_option.xml", [
    ("#0F172A", "#F2F8FF"),
])
replace_all("app/src/main/res/layout/item_relay_action_row.xml", [
    ("#35555E", "#9CC2D6"),
    ("#0F172A", "#F2F8FF"),
    ("#94A3B8", "#6F93A8"),
    ("#B91C1C", "#FF6B6B"),
])

# ---------- 5. 主题：强制深色配色（含 AlertDialog） ----------
THEMES_XML = '''<resources xmlns:tools="http://schemas.android.com/tools">
  <style name="Base.AppTheme" parent="Theme.Material3.DayNight.NoActionBar">
    <item name="android:windowBackground">@color/screen_surface</item>
    <item name="android:statusBarColor">@color/screen_surface</item>
    <item name="android:navigationBarColor">@color/log_panel_surface</item>
    <item name="android:windowLightStatusBar">false</item>
    <item name="android:windowLightNavigationBar">false</item>
    <item name="android:colorBackground">@color/screen_surface</item>
    <item name="colorBackground">@color/screen_surface</item>
    <item name="colorOnBackground">@color/screen_on_surface</item>
    <item name="colorPrimary">@color/miuix_accent</item>
    <item name="colorOnPrimary">#06222E</item>
    <item name="colorPrimaryContainer">@color/control_fill_active</item>
    <item name="colorOnPrimaryContainer">@color/control_text_primary</item>
    <item name="colorSecondary">@color/miuix_accent</item>
    <item name="colorOnSecondary">#06222E</item>
    <item name="colorSecondaryContainer">@color/control_fill_active</item>
    <item name="colorOnSecondaryContainer">@color/control_text_primary</item>
    <item name="colorSurface">@color/panel_surface</item>
    <item name="colorOnSurface">@color/screen_on_surface</item>
    <item name="colorSurfaceVariant">@color/control_fill</item>
    <item name="colorOnSurfaceVariant">@color/miuix_text_secondary</item>
    <item name="colorSurfaceContainerLow">@color/panel_surface</item>
    <item name="colorSurfaceContainer">@color/panel_surface</item>
    <item name="colorSurfaceContainerHigh">@color/panel_surface</item>
    <item name="colorSurfaceContainerHighest">@color/panel_surface</item>
    <item name="colorOutline">@color/control_outline</item>
    <item name="colorOutlineVariant">@color/control_outline</item>
    <item name="colorControlNormal">@color/miuix_text_secondary</item>
    <item name="colorControlActivated">@color/miuix_accent</item>
    <item name="colorError">#FF6B6B</item>
    <item name="android:textColorPrimary">@color/screen_on_surface</item>
    <item name="android:textColorSecondary">@color/miuix_text_secondary</item>
    <item name="android:textColorHint">#6F93A8</item>
    <item name="alertDialogTheme">@style/RelayDarkDialog</item>
    <item name="materialAlertDialogTheme">@style/RelayDarkDialog</item>
  </style>

  <style name="RelayDarkDialog" parent="ThemeOverlay.Material3.MaterialAlertDialog">
    <item name="colorSurface">@color/panel_surface</item>
    <item name="colorSurfaceContainer">@color/panel_surface</item>
    <item name="colorSurfaceContainerHigh">@color/panel_surface</item>
    <item name="colorSurfaceContainerHighest">@color/panel_surface</item>
    <item name="colorOnSurface">@color/screen_on_surface</item>
    <item name="colorOnSurfaceVariant">@color/miuix_text_secondary</item>
    <item name="colorPrimary">@color/miuix_accent</item>
    <item name="colorOnPrimary">#06222E</item>
    <item name="colorControlNormal">@color/miuix_text_secondary</item>
    <item name="colorControlActivated">@color/miuix_accent</item>
    <item name="android:textColorPrimary">@color/screen_on_surface</item>
    <item name="android:textColorSecondary">@color/miuix_text_secondary</item>
    <item name="colorBackgroundFloating">@color/panel_surface</item>
  </style>

  <style name="AppTheme" parent="Base.AppTheme" />

  <style name="ThemeOverlay.RelayDemo.Toolbar" parent="ThemeOverlay.AppCompat.Light">
    <item name="colorControlNormal">@color/screen_on_surface</item>
    <item name="android:textColorPrimary">@color/screen_on_surface</item>
  </style>

  <style name="ThemeOverlay.RelayDemo.ToolbarPopup" parent="ThemeOverlay.AppCompat.Light">
    <item name="android:colorBackground">#0F2435</item>
    <item name="android:windowBackground">@drawable/bg_toolbar_menu_popup</item>
    <item name="android:textColorPrimary">@color/screen_on_surface</item>
    <item name="android:textColorSecondary">@color/control_text_primary</item>
    <item name="colorControlNormal">@color/screen_on_surface</item>
    <item name="actionOverflowMenuStyle">@style/Widget.RelayDemo.OverflowMenu</item>
    <item name="android:dropDownListViewStyle">@style/Widget.RelayDemo.DropDownListView</item>
  </style>

  <style name="Widget.RelayDemo.OverflowMenu" parent="Widget.AppCompat.PopupMenu.Overflow">
    <item name="android:popupBackground">@drawable/bg_toolbar_menu_popup</item>
  </style>

  <style name="Widget.RelayDemo.DropDownListView" parent="Widget.AppCompat.ListView.DropDown">
    <item name="android:listSelector">@drawable/bg_toolbar_menu_item_selector</item>
    <item name="android:divider">@android:color/transparent</item>
    <item name="android:dividerHeight">0dp</item>
  </style>
</resources>
'''
write("app/src/main/res/values/themes.xml", THEMES_XML)
write("app/src/main/res/values-night/themes.xml", THEMES_XML)

# ---------- 6. RelaySettingsActivity：状态栏与通道命名弹窗输入框配色 ----------
patch(
    KT,
    "        setContentView(R.layout.activity_relay_settings)\n",
    '''        setContentView(R.layout.activity_relay_settings)

        window.statusBarColor = 0xFF08121E.toInt()
        window.navigationBarColor = 0xFF070F1A.toInt()
        androidx.core.view.WindowCompat.getInsetsController(window, window.decorView)?.let { controller ->
            controller.isAppearanceLightStatusBars = false
            controller.isAppearanceLightNavigationBars = false
        }
''',
)
patch(
    KT,
    "            input.setTextColor(0xFF0F172A.toInt())",
    "            input.setTextColor(0xFFF2F8FF.toInt())",
)

print("dark-all patch applied OK")