package com.fourgcar.app.widget

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import androidx.core.content.ContextCompat
import com.fourgcar.app.R

class RelayWidgetBridgeActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        overridePendingTransition(0, 0)

        val action = RelayWidgetActions.resolveAction(intent)
        if (!action.isNullOrEmpty()) {
            val actionLabel = RelayWidgetActions.resolveActionLabel(action)
            val sendingMessage = actionLabel + getString(R.string.widget_status_sending_suffix)
            RelayControlWidgetProvider.updateAllWidgets(applicationContext, sendingMessage)
            try {
                ContextCompat.startForegroundService(
                    this,
                    RelayWidgetCommandService.createIntent(this, action)
                )
            } catch (e: Exception) {
                val message = e.message?.takeIf { it.isNotBlank() }
                    ?: getString(R.string.widget_error_unknown)
                RelayControlWidgetProvider.updateAllWidgets(
                    applicationContext,
                    actionLabel + "失败：" + message
                )
            }
        }

        finish()
    }

    override fun onPause() {
        super.onPause()
        overridePendingTransition(0, 0)
    }
}
