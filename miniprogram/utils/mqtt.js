function utf8Encode(str) {
  const out = [];
  const text = String(str == null ? '' : str);
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c < 0x80) {
      out.push(c);
    } else if (c < 0x800) {
      out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(++i);
      const cp = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
  }
  return new Uint8Array(out);
}

function utf8Decode(bytes) {
  let s = '';
  let i = 0;
  while (i < bytes.length) {
    const c = bytes[i++];
    if (c < 0x80) {
      s += String.fromCharCode(c);
    } else if (c >= 0xc0 && c < 0xe0) {
      s += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63));
    } else if (c >= 0xe0 && c < 0xf0) {
      s += String.fromCharCode(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
    } else {
      let cp = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
      cp -= 0x10000;
      s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
    }
  }
  return s;
}

function encodeRemainingLength(length) {
  const out = [];
  let value = length;
  do {
    let digit = value % 128;
    value = Math.floor(value / 128);
    if (value > 0) digit |= 0x80;
    out.push(digit);
  } while (value > 0);
  return out;
}

function lengthPrefixedBytes(bytes) {
  const len = bytes.length;
  return [(len >> 8) & 255, len & 255].concat(Array.from(bytes));
}

function buildStringField(text) {
  return lengthPrefixedBytes(utf8Encode(text));
}

function buildConnectPacket(clientId, username, password) {
  const variable = [0, 4, 77, 81, 84, 84, 4, 0xc2, 0, 60];
  const payload = []
    .concat(buildStringField(clientId))
    .concat(buildStringField(username))
    .concat(buildStringField(password));
  const body = variable.concat(payload);
  return new Uint8Array([0x10].concat(encodeRemainingLength(body.length)).concat(body));
}

function buildSubscribePacket(packetId, topics) {
  const body = [(packetId >> 8) & 255, packetId & 255];
  for (const topic of topics) {
    const topicBytes = utf8Encode(topic);
    body.push((topicBytes.length >> 8) & 255, topicBytes.length & 255);
    for (let i = 0; i < topicBytes.length; i++) body.push(topicBytes[i]);
    body.push(1);
  }
  return new Uint8Array([0x82].concat(encodeRemainingLength(body.length)).concat(body));
}

function buildPublishPacket(packetId, topic, payload, qos) {
  const topicBytes = utf8Encode(topic);
  const payloadBytes = utf8Encode(payload);
  const body = [];
  const header = qos === 1 ? 0x32 : 0x30;
  body.push((topicBytes.length >> 8) & 255, topicBytes.length & 255);
  for (let i = 0; i < topicBytes.length; i++) body.push(topicBytes[i]);
  if (qos === 1) {
    body.push((packetId >> 8) & 255, packetId & 255);
  }
  for (let i = 0; i < payloadBytes.length; i++) body.push(payloadBytes[i]);
  return new Uint8Array([header].concat(encodeRemainingLength(body.length)).concat(body));
}

function buildPubAckPacket(packetId) {
  return new Uint8Array([0x40, 0x02, (packetId >> 8) & 255, packetId & 255]);
}

function randomHex(length) {
  let out = '';
  const chars = '0123456789abcdef';
  for (let i = 0; i < length; i++) out += chars.charAt(Math.floor(Math.random() * 16));
  return out;
}

class MiniMqtt {
  constructor(url, username, password, logger) {
    this.url = url;
    this.username = username;
    this.password = password;
    this.clientId = 'wx_' + randomHex(16);
    this.logger = logger || function () {};
    this.subscribed = new Set();
    this.connected = false;
    this.manual = false;
    this.hasConnected = false;
    this.heartbeatTimer = null;
    this.ackTimer = null;
    this.reconnectTimer = null;
    this.connectTimer = null;
    this.lastAck = 0;
    this.ackTopic = '/tp18/heart_ack/' + this.clientId;
    this.packetId = 1;
    this.socketTask = null;
    this.buffer = new Uint8Array(0);
    this.onMessage = null;
    this.onConnected = null;
    this.onLost = null;
  }

  log(message) {
    if (this.logger) this.logger(message);
  }

  nextPacketId() {
    this.packetId = this.packetId >= 65535 ? 1 : this.packetId + 1;
    return this.packetId;
  }

  setTopics(topics) {
    if (!topics) return;
    Array.from(topics).forEach((topic) => {
      if (topic) this.subscribed.add(topic);
    });
  }

  subscribe(topics) {
    if (!topics) return;
    const added = [];
    Array.from(topics).forEach((topic) => {
      if (topic && !this.subscribed.has(topic)) {
        this.subscribed.add(topic);
        added.push(topic);
      }
    });
    if (this.connected && added.length > 0) this.subscribeInternal(added);
  }

  start() {
    this.manual = false;
    this.connectOnce();
  }

  connectOnce() {
    if (this.manual || this.socketTask) return;
    const task = wx.connectSocket({
      url: this.url,
      protocols: ['mqtt'],
      timeout: 20000,
      success: () => {},
      fail: (err) => {
        this.log('MQTT 连接失败：' + (err && err.errMsg ? err.errMsg : ''));
      }
    });
    this.socketTask = task;
    this.buffer = new Uint8Array(0);

    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = setTimeout(() => {
      if (this.socketTask === task && !this.connected) {
        this.log('MQTT 连接超时，准备重连');
        this.forceReconnect();
      }
    }, 20000);

    task.onOpen(() => {
      if (this.socketTask !== task) return;
      try {
        this.sendRaw(buildConnectPacket(this.clientId, this.username, this.password));
      } catch (e) {
        this.log('MQTT 发送登录包失败：' + (e && e.message ? e.message : e));
        this.forceReconnect();
      }
    });

    task.onMessage((res) => {
      if (this.socketTask !== task) return;
      let bytes;
      if (res.data instanceof ArrayBuffer) {
        bytes = new Uint8Array(res.data);
      } else if (ArrayBuffer.isView(res.data)) {
        bytes = new Uint8Array(res.data.buffer, res.data.byteOffset, res.data.byteLength);
      } else {
        return;
      }
      this.feed(bytes);
    });

    task.onClose(() => {
      this.handleClosed(task);
    });

    task.onError((err) => {
      if (this.socketTask !== task) return;
      this.log('MQTT 错误：' + (err && err.errMsg ? err.errMsg : ''));
      this.handleClosed(task);
    });
  }

  handleClosed(task) {
    if (this.socketTask !== task) return;
    this.socketTask = null;
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    const wasConnected = this.connected;
    this.connected = false;
    this.stopHeartbeat();
    if (wasConnected) this.log('MQTT 已断开，正在自动重连');
    if (this.onLost) this.onLost();
    this.scheduleReconnect();
  }

  sendRaw(bytes) {
    if (!this.socketTask) throw new Error('MQTT 未连接');
    const payload = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    this.socketTask.send({ data: payload });
  }

  feed(chunk) {
    const merged = new Uint8Array(this.buffer.length + chunk.length);
    merged.set(this.buffer, 0);
    merged.set(chunk, this.buffer.length);
    this.buffer = merged;
    while (this.buffer.length >= 2) {
      let multiplier = 1;
      let remaining = 0;
      let index = 1;
      let completeLength = false;
      while (index < this.buffer.length) {
        const digit = this.buffer[index++];
        remaining += (digit & 127) * multiplier;
        if ((digit & 128) === 0) {
          completeLength = true;
          break;
        }
        multiplier *= 128;
        if (multiplier > 128 * 128 * 128 * 128) break;
      }
      if (!completeLength) return;
      const total = index + remaining;
      if (this.buffer.length < total) return;
      const headerByte = this.buffer[0];
      const packet = this.buffer.slice(index, total);
      this.buffer = this.buffer.slice(total);
      try {
        this.handlePacket(headerByte, packet);
      } catch (e) {
        this.log('MQTT 解析异常：' + (e && e.message ? e.message : e));
      }
    }
  }

  handlePacket(headerByte, packet) {
    const type = headerByte >> 4;
    if (type === 2) {
      const returnCode = packet.length > 1 ? packet[1] : 1;
      if (returnCode !== 0) {
        this.log('MQTT 认证失败，返回码：' + returnCode);
        this.forceReconnect();
        return;
      }
      if (this.connectTimer) {
        clearTimeout(this.connectTimer);
        this.connectTimer = null;
      }
      const reconnect = this.hasConnected;
      this.hasConnected = true;
      this.connected = true;
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.subscribeInternal(Array.from(this.subscribed));
      this.subscribeInternal([this.ackTopic]);
      this.startHeartbeat();
      this.log(reconnect ? 'MQTT 已重连' : 'MQTT 已连接');
      if (this.onConnected) this.onConnected(reconnect);
      return;
    }
    if (type === 3) {
      const qos = (headerByte >> 1) & 3;
      if (packet.length < 2) return;
      const topicLen = (packet[0] << 8) | packet[1];
      let pos = 2;
      if (pos + topicLen > packet.length) return;
      const topic = utf8Decode(packet.slice(pos, pos + topicLen));
      pos += topicLen;
      let packetId = 0;
      if (qos > 0) {
        if (pos + 2 > packet.length) return;
        packetId = (packet[pos] << 8) | packet[pos + 1];
        pos += 2;
      }
      const payloadText = utf8Decode(packet.slice(pos)).replace(/\u0000/g, '');
      if (qos === 1 && packetId > 0) {
        try {
          this.sendRaw(buildPubAckPacket(packetId));
        } catch (ignored) {
        }
      }
      if (topic === this.ackTopic) {
        this.lastAck = Date.now();
        return;
      }
      if (this.onMessage) this.onMessage(topic, payloadText);
    }
  }

  scheduleReconnect() {
    if (this.manual || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectOnce();
    }, 1000);
  }

  subscribeInternal(topics) {
    if (!this.socketTask || !this.connected) return;
    const list = [];
    for (const topic of topics) {
      if (topic) list.push(topic);
    }
    if (list.length === 0) return;
    try {
      this.sendRaw(buildSubscribePacket(this.nextPacketId(), list));
    } catch (e) {
      this.log('订阅失败：' + (e && e.message ? e.message : e));
    }
  }

  publish(topic, payload) {
    if (!this.connected || !this.socketTask) throw new Error('MQTT 未连接');
    this.sendRaw(buildPublishPacket(this.nextPacketId(), topic, payload, 1));
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.lastAck = 0;
    const tick = () => {
      if (!this.connected || this.manual || !this.socketTask) return;
      this.subscribeInternal([this.ackTopic]);
      const sentAt = Date.now();
      this.lastAck = 0;
      try {
        this.publish('/tp18/heart/' + this.clientId, JSON.stringify({ sid: '3', code: this.clientId }));
      } catch (e) {
        this.log('心跳发送失败：' + (e && e.message ? e.message : e));
      }
      if (this.ackTimer) clearTimeout(this.ackTimer);
      this.ackTimer = setTimeout(() => {
        if (this.manual || !this.connected) return;
        if (this.lastAck < sentAt) {
          this.log('MQTT 心跳超时，准备重连');
          this.forceReconnect();
        }
      }, 10000);
    };
    tick();
    this.heartbeatTimer = setInterval(tick, 20000);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ackTimer) {
      clearTimeout(this.ackTimer);
      this.ackTimer = null;
    }
  }

  forceReconnect() {
    if (this.manual) return;
    const task = this.socketTask;
    this.connected = false;
    this.stopHeartbeat();
    this.socketTask = null;
    if (task) {
      try {
        task.close({ code: 1000, reason: 'reconnect' });
      } catch (ignored) {
      }
    }
    this.scheduleReconnect();
  }

  disconnect() {
    this.manual = true;
    this.connected = false;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    const task = this.socketTask;
    this.socketTask = null;
    if (task) {
      try {
        task.close({ code: 1000, reason: 'logout' });
      } catch (ignored) {
      }
    }
  }
}

module.exports = { MiniMqtt };
