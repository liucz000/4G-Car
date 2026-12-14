package com.fourgcar.app.mqtt

import org.eclipse.paho.client.mqttv3.IMqttDeliveryToken
import org.eclipse.paho.client.mqttv3.MqttAsyncClient
import org.eclipse.paho.client.mqttv3.MqttCallbackExtended
import org.eclipse.paho.client.mqttv3.MqttConnectOptions
import org.eclipse.paho.client.mqttv3.MqttMessage
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence
import java.nio.charset.StandardCharsets
import java.util.LinkedHashSet
import java.util.UUID

class MqttManager(
    private val serverUri: String,
    private val username: String,
    private val password: String
) {
    fun interface MessageListener {
        fun onMessage(topic: String, payload: String)
    }

    interface ConnectionStateListener {
        fun onConnected(reconnect: Boolean)
        fun onConnectionLost(cause: Throwable?)
    }

    private var client: MqttAsyncClient? = null
    private var connectOptions: MqttConnectOptions? = null
    private var messageListener: MessageListener? = null
    private var connectionStateListener: ConnectionStateListener? = null
    private val subscribedTopics = LinkedHashSet<String>()
    private var manualDisconnect = false
    private var reconnecting = false

    @Synchronized
    @Throws(Exception::class)
    fun connect(listener: MessageListener) {
        connect(listener, null)
    }

    @Synchronized
    @Throws(Exception::class)
    fun connect(listener: MessageListener, stateListener: ConnectionStateListener?) {
        messageListener = listener
        connectionStateListener = stateListener
        manualDisconnect = false

        val existing = client
        if (existing != null && existing.isConnected) {
            return
        }

        val activeClient: MqttAsyncClient
        if (existing == null) {
            val clientId = "android_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16)
            activeClient = MqttAsyncClient(serverUri, clientId, MemoryPersistence())
            activeClient.setCallback(createCallback())
            client = activeClient
        } else {
            activeClient = existing
        }

        val options = buildConnectOptions()
        connectOptions = options
        val token = activeClient.connect(options)
        token.waitForCompletion()
    }

    @Synchronized
    @Throws(Exception::class)
    fun subscribe(topics: Set<String>?) {
        if (topics.isNullOrEmpty()) {
            return
        }
        subscribedTopics.addAll(topics)
        ensureConnected()
        subscribeInternal(topics)
    }

    @Synchronized
    @Throws(Exception::class)
    fun publish(topic: String, payload: String) {
        ensureConnected()
        val message = MqttMessage(payload.toByteArray(StandardCharsets.UTF_8))
        message.qos = 1
        message.isRetained = false
        val activeClient = client ?: throw IllegalStateException("MQTT 未连接")
        val token = activeClient.publish(topic, message)
        token.waitForCompletion()
    }

    @Synchronized
    fun disconnect() {
        val activeClient = client ?: return

        manualDisconnect = true
        reconnecting = false
        (this as java.lang.Object).notifyAll()
        try {
            if (activeClient.isConnected) {
                val token = activeClient.disconnect()
                token.waitForCompletion()
            }
        } catch (ignored: Exception) {
        }

        try {
            activeClient.close()
        } catch (ignored: Exception) {
        } finally {
            client = null
            connectOptions = null
            messageListener = null
            connectionStateListener = null
            subscribedTopics.clear()
            (this as java.lang.Object).notifyAll()
        }
    }

    private fun buildConnectOptions(): MqttConnectOptions {
        val options = MqttConnectOptions()
        options.userName = username
        options.password = password.toCharArray()
        options.mqttVersion = MqttConnectOptions.MQTT_VERSION_3_1_1
        options.isAutomaticReconnect = false
        options.isCleanSession = true
        options.connectionTimeout = 20
        options.keepAliveInterval = 60
        return options
    }

    private fun createCallback(): MqttCallbackExtended {
        return object : MqttCallbackExtended {
            override fun connectComplete(reconnect: Boolean, serverURI: String?) {
                var stateListener: ConnectionStateListener? = null
                synchronized(this@MqttManager) {
                    if (manualDisconnect) {
                        return
                    }
                    reconnecting = false
                    stateListener = connectionStateListener
                    (this@MqttManager as java.lang.Object).notifyAll()
                }

                try {
                    resubscribeIfNeeded()
                } catch (e: Exception) {
                    reconnectNow()
                    return
                }

                stateListener?.onConnected(reconnect)
            }

            override fun connectionLost(cause: Throwable?) {
                var stateListener: ConnectionStateListener? = null
                synchronized(this@MqttManager) {
                    if (manualDisconnect) {
                        return
                    }
                    reconnecting = false
                    stateListener = connectionStateListener
                    (this@MqttManager as java.lang.Object).notifyAll()
                }

                stateListener?.onConnectionLost(cause)
                reconnectNow()
            }

            override fun messageArrived(topic: String?, message: MqttMessage?) {
                var listener: MessageListener? = null
                synchronized(this@MqttManager) {
                    listener = messageListener
                }
                if (listener == null || topic == null || message == null) {
                    return
                }
                val payload = String(message.payload, StandardCharsets.UTF_8).replace("\u0000", "")
                listener.onMessage(topic, payload)
            }

            override fun deliveryComplete(token: IMqttDeliveryToken?) {
            }
        }
    }

    @Synchronized
    @Throws(Exception::class)
    private fun resubscribeIfNeeded() {
        val activeClient = client ?: return
        if (!activeClient.isConnected || subscribedTopics.isEmpty()) {
            return
        }
        subscribeInternal(LinkedHashSet(subscribedTopics))
    }

    private fun reconnectNow() {
        synchronized(this) {
            if (manualDisconnect || client == null || reconnecting) {
                return
            }
            reconnecting = true
        }

        val reconnectThread = Thread { runReconnectLoop() }
        reconnectThread.isDaemon = true
        reconnectThread.name = "mqtt-reconnect"
        reconnectThread.start()
    }

    private fun runReconnectLoop() {
        while (true) {
            var activeClient: MqttAsyncClient? = null
            var activeOptions: MqttConnectOptions? = null
            synchronized(this) {
                val currentClient = client
                if (manualDisconnect || currentClient == null) {
                    reconnecting = false
                    (this as java.lang.Object).notifyAll()
                    return
                }
                if (currentClient.isConnected) {
                    reconnecting = false
                    (this as java.lang.Object).notifyAll()
                    return
                }
                activeClient = currentClient
                activeOptions = connectOptions
            }

            try {
                val options = activeOptions ?: throw IllegalStateException("MQTT 重连参数丢失")
                val token = activeClient!!.connect(options)
                token.waitForCompletion()
                return
            } catch (ignored: Exception) {
                try {
                    Thread.sleep(1000L)
                } catch (e: InterruptedException) {
                    Thread.currentThread().interrupt()
                    synchronized(this) {
                        reconnecting = false
                        (this as java.lang.Object).notifyAll()
                    }
                    return
                }
            }
        }
    }

    @Synchronized
    @Throws(Exception::class)
    private fun subscribeInternal(topics: Set<String>) {
        val topicArray = topics.toTypedArray()
        val qos = IntArray(topicArray.size) { 1 }
        val activeClient = client ?: throw IllegalStateException("MQTT 未连接")
        val token = activeClient.subscribe(topicArray, qos)
        token.waitForCompletion()
    }

    @Synchronized
    @Throws(Exception::class)
    private fun ensureConnected() {
        val activeClient = client
        if (activeClient != null && activeClient.isConnected) {
            return
        }
        if (activeClient == null || manualDisconnect) {
            throw IllegalStateException("MQTT 未连接")
        }

        reconnectNow()
        val deadline = System.currentTimeMillis() + RECONNECT_WAIT_TIMEOUT_MS
        while (!manualDisconnect && client != null && client!!.isConnected.not() && System.currentTimeMillis() < deadline) {
            val remaining = deadline - System.currentTimeMillis()
            val waitMs = minOf(remaining, 500L)
            if (waitMs <= 0L) {
                break
            }
            (this as java.lang.Object).wait(waitMs)
        }

        val currentClient = client
        if (currentClient == null || !currentClient.isConnected) {
            throw IllegalStateException("MQTT 未连接")
        }
    }

    companion object {
        private const val RECONNECT_WAIT_TIMEOUT_MS = 5000L
    }
}
