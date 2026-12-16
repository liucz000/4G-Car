package com.fourgcar.app.widget

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import com.fourgcar.app.MainActivity

object RelayWidgetActions {
    const val ACTION_WIDGET_PERFORM = "com.fourgcar.app.action.WIDGET_PERFORM"
    const val EXTRA_WIDGET_ACTION = "com.fourgcar.app.extra.WIDGET_ACTION"
    const val ACTION_UNLOCK = "unlock"
    const val ACTION_LOCK = "lock"
    const val ACTION_START = "start"

    @JvmStatic
    fun buildActivityPendingIntent(context: Context, action: String, requestCode: Int): PendingIntent {
        val intent = Intent(context, RelayWidgetBridgeActivity::class.java)
        intent.putExtra(EXTRA_WIDGET_ACTION, action)
        intent.action = "$ACTION_WIDGET_PERFORM.$action.$requestCode"
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_NO_ANIMATION
        )
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    @JvmStatic
    fun buildOpenAppPendingIntent(context: Context, requestCode: Int): PendingIntent {
        val intent = Intent(context, MainActivity::class.java)
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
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
            ACTION_LOCK -> "关锁"
            ACTION_START -> "启动"
            else -> "控制"
        }
    }
}
