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
import com.fourgcar.app.util.TokenStore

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
        private const val COMPACT_MAX_HEIGHT_DP = 100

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

        private fun isCompactLayout(context: Context, appWidgetId: Int): Boolean {
            val manager = AppWidgetManager.getInstance(context) ?: return true
            val options = manager.getAppWidgetOptions(appWidgetId) ?: return true
            val minHeight = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
            return minHeight < COMPACT_MAX_HEIGHT_DP
        }

        private fun buildRemoteViews(
            context: Context,
            appWidgetId: Int,
            snapshot: RelayWidgetSnapshot
        ): RemoteViews {
            val compact = isCompactLayout(context, appWidgetId)
            val views = RemoteViews(
                context.packageName,
                if (compact) {
                    R.layout.widget_relay_control_compact
                } else {
                    R.layout.widget_relay_control
                }
            )
            views.setTextViewText(R.id.widgetDeviceName, snapshot.deviceName)
            views.setTextViewText(
                R.id.widgetVoltageText,
                if (compact) snapshot.voltage else "电压 " + snapshot.voltage
            )

            if (!compact) {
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
                        else -> "未知"
                    }
                )
            }

            val startLabel = RelayWidgetActions.resolveActionLabel(
                context,
                RelayWidgetActions.ACTION_START
            )
            views.setTextViewText(R.id.widgetStartAction, startLabel)
            views.setTextViewText(R.id.widgetStartActionActive, startLabel)

            views.setViewVisibility(
                R.id.widgetUnlockActionActive,
                if (snapshot.locked == false) View.VISIBLE else View.GONE
            )
            views.setViewVisibility(
                R.id.widgetLockActionActive,
                if (snapshot.locked == true) View.VISIBLE else View.GONE
            )
            views.setViewVisibility(
                R.id.widgetStartActionActive,
                if (TokenStore(context.applicationContext).isCenterActionActive()) View.VISIBLE else View.GONE
            )

            if (!compact) {
                if (snapshot.message.isBlank()) {
                    views.setViewVisibility(R.id.widgetStatusText, View.GONE)
                } else {
                    views.setViewVisibility(R.id.widgetStatusText, View.VISIBLE)
                    views.setTextViewText(R.id.widgetStatusText, snapshot.message)
                }
            }

            val unlockIntent = RelayWidgetActions.buildCommandPendingIntent(
                context,
                RelayWidgetActions.ACTION_UNLOCK,
                appWidgetId * 10 + 1
            )
            views.setOnClickPendingIntent(R.id.widgetUnlockAction, unlockIntent)
            views.setOnClickPendingIntent(R.id.widgetUnlockActionActive, unlockIntent)

            val lockIntent = RelayWidgetActions.buildCommandPendingIntent(
                context,
                RelayWidgetActions.ACTION_LOCK,
                appWidgetId * 10 + 2
            )
            views.setOnClickPendingIntent(R.id.widgetLockAction, lockIntent)
            views.setOnClickPendingIntent(R.id.widgetLockActionActive, lockIntent)

            val startIntent = RelayWidgetActions.buildCommandPendingIntent(
                context,
                RelayWidgetActions.ACTION_START,
                appWidgetId * 10 + 3
            )
            views.setOnClickPendingIntent(R.id.widgetStartAction, startIntent)
            views.setOnClickPendingIntent(R.id.widgetStartActionActive, startIntent)
            return views
        }
    }
}
