package com.fourgcar.app.widget

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import com.fourgcar.app.MainActivity
import com.fourgcar.app.util.TokenStore

object RelayWidgetActions {
    const val ACTION_WIDGET_PERFORM = "com.fourgcar.app.action.WIDGET_PERFORM"
    const val EXTRA_WIDGET_ACTION = "com.fourgcar.app.extra.WIDGET_ACTION"
    const val ACTION_UNLOCK = "unlock"
    const val ACTION_LOCK = "lock"
    const val ACTION_START = "start"

    @JvmStatic
    fun buildCommandPendingIntent(context: Context, action: String, requestCode: Int): PendingIntent {
        val intent = Intent(context, RelayWidgetCommandService::class.java)
        intent.action = "$ACTION_WIDGET_PERFORM.$action"
        intent.data = Uri.parse("fourgcar://widget/$action/$requestCode")
        intent.putExtra(EXTRA_WIDGET_ACTION, action)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            PendingIntent.getForegroundService(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        } else {
            PendingIntent.getService(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }
    }

    @JvmStatic
    fun buildOpenAppPendingIntent(context: Context, requestCode: Int): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_MAIN
            addCategory(Intent.CATEGORY_LAUNCHER)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    @JvmStatic
    fun resolveAction(intent: Intent?): String? {
        val action = intent?.getStringExtra(EXTRA_WIDGET_ACTION) ?: return null
        return if (action == ACTION_UNLOCK || action == ACTION_LOCK || action == ACTION_START) {
            action
        } else {
            null
        }
    }

    @JvmStatic
    fun resolveActionLabel(action: String?): String {
        return when (action) {
            ACTION_UNLOCK -> "解锁"
            ACTION_LOCK -> "锁车"
            ACTION_START -> "启动"
            else -> "控制"
        }
    }

    @JvmStatic
    fun resolveActionLabel(context: Context, action: String?): String {
        if (action == ACTION_START) {
            return if (TokenStore(context.applicationContext).isCenterActionActive()) "熄火" else "启动"
        }
        return resolveActionLabel(action)
    }
}
