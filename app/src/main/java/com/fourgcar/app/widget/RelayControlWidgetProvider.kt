package com.fourgcar.app.widget

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import com.fourgcar.app.R

class RelayControlWidgetProvider : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (Intent.ACTION_MY_PACKAGE_REPLACED == intent.action) {
            updateAllWidgets(context, RelayWidgetStateStore.load(context))
        }
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        val snapshot = RelayWidgetStateStore.load(context)
        for (appWidgetId in appWidgetIds) {
            appWidgetManager.updateAppWidget(
                appWidgetId,
                buildRemoteViews(context, appWidgetId, snapshot)
            )
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        appWidgetManager.updateAppWidget(
            appWidgetId,
            buildRemoteViews(context, appWidgetId, RelayWidgetStateStore.load(context))
        )
    }

    companion object {
        private const val COLOR_ONLINE = "#12B76A"
        private const val COLOR_OFFLINE = "#9AA3AD"

        @JvmStatic
        fun updateAllWidgets(context: Context, snapshot: RelayWidgetSnapshot) {
            RelayWidgetStateStore.save(context, snapshot)
            val appWidgetManager = AppWidgetManager.getInstance(context) ?: return
            val provider = ComponentName(context, RelayControlWidgetProvider::class.java)
            val ids = appWidgetManager.getAppWidgetIds(provider)
            if (ids == null || ids.isEmpty()) {
                return
            }
            for (appWidgetId in ids) {
                appWidgetManager.updateAppWidget(
                    appWidgetId,
                    buildRemoteViews(context, appWidgetId, snapshot)
                )
            }
        }

        @JvmStatic
        fun updateMessage(context: Context, message: String) {
            val current = RelayWidgetStateStore.load(context)
            updateAllWidgets(context, current.copy(message = message))
        }

        @JvmStatic
        fun updateAllWidgets(context: Context, statusText: String) {
            updateMessage(context, statusText)
        }

        private fun buildRemoteViews(
            context: Context,
            appWidgetId: Int,
            snapshot: RelayWidgetSnapshot
        ): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_relay_control)
            views.setTextViewText(R.id.widgetDeviceName, snapshot.deviceName)

            val online = snapshot.online
            views.setTextViewText(
                R.id.widgetOnlineText,
                when (online) {
                    true -> "● 在线"
                    false -> "● 离线"
                    else -> "● 未连接"
                }
            )
            views.setTextColor(
                R.id.widgetOnlineText,
                android.graphics.Color.parseColor(if (online == true) COLOR_ONLINE else COLOR_OFFLINE)
            )

            views.setTextViewText(
                R.id.widgetLockStatus,
                when (snapshot.locked) {
                    true -> "已上锁"
                    false -> "已解锁"
                    else -> "锁状态未知"
                }
            )
            views.setTextViewText(R.id.widgetVoltageText, "电压 " + snapshot.voltage)

            if (snapshot.message.isBlank()) {
                views.setViewVisibility(R.id.widgetStatusText, View.GONE)
            } else {
                views.setViewVisibility(R.id.widgetStatusText, View.VISIBLE)
                views.setTextViewText(R.id.widgetStatusText, snapshot.message)
            }

            views.setOnClickPendingIntent(
                R.id.widgetHeaderRow,
                RelayWidgetActions.buildOpenAppPendingIntent(context, appWidgetId * 10)
            )
            views.setOnClickPendingIntent(
                R.id.widgetUnlockAction,
                RelayWidgetActions.buildActivityPendingIntent(
                    context,
                    RelayWidgetActions.ACTION_UNLOCK,
                    appWidgetId * 10 + 1
                )
            )
            views.setOnClickPendingIntent(
                R.id.widgetLockAction,
                RelayWidgetActions.buildActivityPendingIntent(
                    context,
                    RelayWidgetActions.ACTION_LOCK,
                    appWidgetId * 10 + 2
                )
            )
            views.setOnClickPendingIntent(
                R.id.widgetStartAction,
                RelayWidgetActions.buildActivityPendingIntent(
                    context,
                    RelayWidgetActions.ACTION_START,
                    appWidgetId * 10 + 3
                )
            )
            return views
        }
    }
}
