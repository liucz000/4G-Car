package com.fourgcar.app.widget

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.widget.Toast
import androidx.core.app.NotificationCompat
import com.fourgcar.app.R
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class RelayWidgetCommandService : Service() {
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = RelayWidgetActions.resolveAction(intent)
        if (action.isNullOrEmpty()) {
            stopSelf(startId)
            return START_NOT_STICKY
        }

        val actionLabel = RelayWidgetActions.resolveActionLabel(applicationContext, action)
        val sendingMessage = actionLabel + getString(R.string.widget_status_sending_suffix)
        RelayControlWidgetProvider.updateAllWidgets(applicationContext, sendingMessage)
        startForeground(NOTIFICATION_ID, buildNotification(sendingMessage))
        showToast(sendingMessage)

        executor.execute { runCommand(action, actionLabel, startId) }
        return START_NOT_STICKY
    }

    private fun runCommand(action: String, actionLabel: String, startId: Int) {
        var statusMessage = actionLabel + "失败：" + getString(R.string.widget_error_unknown)
        var snapshot: RelayWidgetSnapshot? = null
        try {
            val result = RelayWidgetCommandExecutor(applicationContext).execute(action)
            statusMessage = result.message
            snapshot = result.snapshot
            showToast(result.message)
        } catch (e: Exception) {
            statusMessage = actionLabel + "失败：" + formatErrorMessage(e)
            showToast(statusMessage)
        } finally {
            val tokenStore = com.fourgcar.app.util.TokenStore(applicationContext)
            val loggedOut = tokenStore.loadToken()?.access_token.isNullOrBlank() &&
                tokenStore.loadSavedPhone().isBlank()
            val updated = if (loggedOut) {
                RelayWidgetSnapshot(
                    deviceName = "未绑定设备",
                    online = null,
                    locked = null,
                    voltage = "--",
                    message = statusMessage
                )
            } else {
                val previous = RelayWidgetStateStore.load(applicationContext)
                (snapshot ?: previous).copy(
                    deviceName = snapshot?.deviceName?.takeIf { it.isNotBlank() && it != "未绑定设备" }
                        ?: previous.deviceName,
                    message = statusMessage
                )
            }
            RelayControlWidgetProvider.updateAllWidgets(applicationContext, updated)
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf(startId)
        }
    }

    private fun buildNotification(text: String): Notification {
        return NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_car)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(text)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setOngoing(true)
            .build()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return
        }
        val manager = getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(NOTIFICATION_CHANNEL_ID) != null) {
            return
        }
        val channel = NotificationChannel(
            NOTIFICATION_CHANNEL_ID,
            getString(R.string.widget_notification_channel_name),
            NotificationManager.IMPORTANCE_DEFAULT
        )
        channel.description = getString(R.string.widget_notification_channel_description)
        manager.createNotificationChannel(channel)
    }

    private fun showToast(message: String) {
        mainHandler.post {
            Toast.makeText(applicationContext, message, Toast.LENGTH_SHORT).show()
        }
    }

    private fun formatErrorMessage(e: Exception): String {
        var cause: Throwable = e
        while (cause.cause != null && cause.cause !== cause) {
            cause = cause.cause!!
        }

        val rawMessage = cause.message
        if (cause is java.net.UnknownHostException ||
            rawMessage?.contains("Unable to resolve host") == true
        ) {
            return getString(R.string.widget_error_host)
        }
        return if (rawMessage.isNullOrBlank()) {
            getString(R.string.widget_error_unknown)
        } else {
            rawMessage
        }
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? {
        return null
    }

    companion object {
        private const val NOTIFICATION_CHANNEL_ID = "relay_widget_command"
        private const val NOTIFICATION_ID = 4101

        @JvmStatic
        fun createIntent(context: Context, action: String): Intent {
            val intent = Intent(context, RelayWidgetCommandService::class.java)
            intent.putExtra(RelayWidgetActions.EXTRA_WIDGET_ACTION, action)
            return intent
        }
    }
}
