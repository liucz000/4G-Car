package com.fourgcar.app.widget

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.RemoteViews
import com.fourgcar.app.R

class RelayControlWidgetProvider : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (Intent.ACTION_MY_PACKAGE_REPLACED == intent.action) {
            updateAllWidgets(context, context.getString(R.string.widget_status_idle))
        }
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            appWidgetManager.updateAppWidget(
                appWidgetId,
                buildRemoteViews(context, appWidgetId, context.getString(R.string.widget_status_idle))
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
            buildRemoteViews(context, appWidgetId, context.getString(R.string.widget_status_idle))
        )
    }

    companion object {
        @JvmStatic
        fun updateAllWidgets(context: Context, statusText: String) {
            val appWidgetManager = AppWidgetManager.getInstance(context) ?: return
            val provider = ComponentName(context, RelayControlWidgetProvider::class.java)
            val ids = appWidgetManager.getAppWidgetIds(provider)
            if (ids == null || ids.isEmpty()) {
                return
            }
            for (appWidgetId in ids) {
                appWidgetManager.updateAppWidget(
                    appWidgetId,
                    buildRemoteViews(context, appWidgetId, statusText)
                )
            }
        }

        private fun buildRemoteViews(context: Context, appWidgetId: Int, statusText: String): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_relay_control)
            views.setTextViewText(R.id.widgetStatusText, statusText)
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
            return views
        }
    }
}
