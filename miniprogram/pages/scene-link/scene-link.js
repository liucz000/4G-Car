const conf = require('../../utils/config');
const api = require('../../utils/api');
const sceneUtil = require('../../utils/scene');

function channelLabel(channels, type) {
  const index = (channels || []).findIndex((item) => Number(item.type) === Number(type));
  if (index >= 0) return channels[index].name;
  return type != null ? ('通道' + (Number(type) + 1)) : '';
}

function normalizeChannels(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item, index) => {
    let type = index;
    if (item && item.type != null) type = Number(item.type);
    else if (item && item.value != null) type = Number(item.value);
    const name = item && (item.name || item.text) ? String(item.name || item.text) : ('通道' + (type + 1));
    return { name, type };
  });
}

Page({
  data: {
    statusBarHeight: 20,
    id: '',
    title: '创建联动控制',
    scnName: '',
    loading: false,
    saving: false,
    error: '',
    modOptions: ['In信号', '通道'],
    modIndex: 1,
    trigger: { devId: '', devName: '', code: '', v: '' },
    target: { devId: '', devName: '', code: '', v: '' },
    triggerChannels: [],
    targetChannels: [],
    triggerChannelIndex: 0,
    targetChannelIndex: 0,
    triggerChannelName: '',
    targetChannelName: '',
    triggerUd: 1,
    targetUd: 1
  },

  onLoad(options) {
    const info = wx.getSystemInfoSync();
    const id = String(options && options.id ? options.id : '');
    this.setData({
      statusBarHeight: info.statusBarHeight || 20,
      id,
      title: id ? '编辑联动控制' : '创建联动控制'
    });
    if (id) this.loadJob();
  },

  onBack() {
    wx.navigateBack({ delta: 1 });
  },

  loadJob() {
    this.setData({ loading: true, error: '' });
    api.getJobInfo({ scnJobid: this.data.id, scheduleType: 5, shopId: conf.SHOP_ID }).then((data) => {
      let scn = null;
      try {
        scn = data && data.scnConf ? (typeof data.scnConf === 'string' ? JSON.parse(data.scnConf) : data.scnConf) : null;
      } catch (ignored) {
        scn = null;
      }
      if (!scn || !scn.loc || !scn.remote) {
        this.setData({ loading: false, error: '联动配置解析失败' });
        return;
      }
      const loc = scn.loc;
      const remote = scn.remote;
      const modIndex = Number(loc.mod) === 1 ? 1 : 0;
      const triggerChannels = normalizeChannels(scn.lu);
      const targetChannels = normalizeChannels(scn.lu2);
      const trigger = {
        devId: loc.devId != null ? String(loc.devId) : '',
        devName: loc.devName || '触发设备',
        code: loc.code != null ? String(loc.code) : '',
        v: loc.v != null ? String(loc.v) : ''
      };
      const target = {
        devId: remote.devId != null ? String(remote.devId) : '',
        devName: remote.devName || '目标设备',
        code: remote.code != null ? String(remote.code) : '',
        v: remote.v != null ? String(remote.v) : ''
      };
      const triggerChannelIndex = Math.max(0, triggerChannels.findIndex((item) => Number(item.type) === Number(loc.type)));
      const targetChannelIndex = Math.max(0, targetChannels.findIndex((item) => Number(item.type) === Number(remote.type)));
      this.setData({
        loading: false,
        scnName: data.scnName || '',
        modIndex,
        trigger,
        target,
        triggerChannels,
        targetChannels,
        triggerChannelIndex,
        targetChannelIndex,
        triggerChannelName: channelLabel(triggerChannels, triggerChannelIndex >= 0 && triggerChannels[triggerChannelIndex] ? triggerChannels[triggerChannelIndex].type : null),
        targetChannelName: channelLabel(targetChannels, targetChannels[targetChannelIndex] ? targetChannels[targetChannelIndex].type : null),
        triggerUd: Number(loc.ud) === 0 ? 0 : 1,
        targetUd: Number(remote.ud) === 0 ? 0 : 1
      });
      this.hydrateChannels(trigger, target);
    }).catch((err) => {
      this.setData({ loading: false, error: (err && err.message) || '加载联动控制失败' });
    });
  },

  hydrateChannels(trigger, target) {
    const tasks = [];
    if (trigger && trigger.code && !this.data.triggerChannels.length) {
      tasks.push(sceneUtil.fetchDeviceChannels(trigger).then((result) => {
        const channels = result.channels || [];
        this.setData({
          triggerChannels: channels,
          triggerChannelIndex: 0,
          triggerChannelName: channels.length ? channels[0].name : ''
        });
      }).catch(() => {}));
    }
    if (target && target.code && !this.data.targetChannels.length) {
      tasks.push(sceneUtil.fetchDeviceChannels(target).then((result) => {
        const channels = result.channels || [];
        this.setData({
          targetChannels: channels,
          targetChannelIndex: 0,
          targetChannelName: channels.length ? channels[0].name : ''
        });
      }).catch(() => {}));
    }
    if (trigger && trigger.code && !trigger.devId) {
      tasks.push(api.fetchDeviceList().then((list) => {
        const found = (list || []).find((item) => String(item.code) === String(trigger.code));
        if (found) {
          const next = Object.assign({}, this.data.trigger, {
            devId: String(found.devId || ''),
            v: found.version != null ? String(found.version) : ''
          });
          this.setData({ trigger: next });
        }
      }).catch(() => {}));
    }
    if (target && target.code && !target.devId) {
      tasks.push(api.fetchDeviceList().then((list) => {
        const found = (list || []).find((item) => String(item.code) === String(target.code));
        if (found) {
          const next = Object.assign({}, this.data.target, {
            devId: String(found.devId || ''),
            v: found.version != null ? String(found.version) : ''
          });
          this.setData({ target: next });
        }
      }).catch(() => {}));
    }
    return Promise.all(tasks);
  },

  onNameInput(e) {
    this.setData({ scnName: e.detail.value });
  },

  onModTap(e) {
    this.setData({ modIndex: Number(e.currentTarget.dataset.index) });
  },

  pickTrigger() {
    wx.navigateTo({
      url: '/pages/scene-device/scene-device?single=1',
      events: {
        pick: (devices) => this.setPickedDevice('trigger', devices && devices[0])
      }
    });
  },

  pickTarget() {
    wx.navigateTo({
      url: '/pages/scene-device/scene-device?single=1',
      events: {
        pick: (devices) => this.setPickedDevice('target', devices && devices[0])
      }
    });
  },

  setPickedDevice(kind, device) {
    if (!device) return;
    const base = {
      devId: String(device.devId || ''),
      devName: device.devName || '设备',
      code: device.code || '',
      v: device.v || ''
    };
    if (kind === 'trigger') {
      this.setData({ trigger: base, triggerChannels: [], triggerChannelIndex: 0, triggerChannelName: '' });
    } else {
      this.setData({ target: base, targetChannels: [], targetChannelIndex: 0, targetChannelName: '' });
    }
    sceneUtil.fetchDeviceChannels(base).then((result) => {
      const channels = result.channels || [];
      if (kind === 'trigger') {
        this.setData({
          triggerChannels: channels,
          triggerChannelIndex: 0,
          triggerChannelName: channels.length ? channels[0].name : ''
        });
      } else {
        this.setData({
          targetChannels: channels,
          targetChannelIndex: 0,
          targetChannelName: channels.length ? channels[0].name : ''
        });
      }
    }).catch((err) => {
      wx.showToast({ title: (err && err.message) || '读取设备配置失败', icon: 'none' });
    });
  },

  onTriggerChannelChange(e) {
    const index = Number(e.detail.value);
    const channel = this.data.triggerChannels[index];
    this.setData({
      triggerChannelIndex: index,
      triggerChannelName: channel ? channel.name : ''
    });
  },

  onTargetChannelChange(e) {
    const index = Number(e.detail.value);
    const channel = this.data.targetChannels[index];
    this.setData({
      targetChannelIndex: index,
      targetChannelName: channel ? channel.name : ''
    });
  },

  onTriggerUdTap(e) {
    this.setData({ triggerUd: Number(e.currentTarget.dataset.ud) });
  },

  onTargetUdTap(e) {
    this.setData({ targetUd: Number(e.currentTarget.dataset.ud) });
  },

  onSave() {
    if (this.data.saving) return;
    const scnName = String(this.data.scnName || '').trim();
    if (!scnName) {
      wx.showToast({ title: '请输入联动名称', icon: 'none' });
      return;
    }
    const trigger = this.data.trigger;
    const target = this.data.target;
    if (!trigger.code) {
      wx.showToast({ title: '请选择触发设备', icon: 'none' });
      return;
    }
    if (!target.code) {
      wx.showToast({ title: '请选择目标设备', icon: 'none' });
      return;
    }
    const mod = Number(this.data.modIndex) === 1 ? 1 : 0;
    const triggerChannel = this.data.triggerChannels[this.data.triggerChannelIndex];
    const targetChannel = this.data.targetChannels[this.data.targetChannelIndex];
    if (mod === 1 && !triggerChannel) {
      wx.showToast({ title: '请选择触发通道', icon: 'none' });
      return;
    }
    if (!targetChannel) {
      wx.showToast({ title: '请选择目标通道', icon: 'none' });
      return;
    }
    const loc = {
      devId: trigger.devId,
      code: trigger.code,
      devName: trigger.devName,
      v: trigger.v,
      mod,
      ud: Number(this.data.triggerUd) === 0 ? 0 : 1
    };
    if (mod === 1) loc.type = triggerChannel.type;
    const remote = {
      devId: target.devId,
      code: target.code,
      devName: target.devName,
      v: target.v,
      type: targetChannel.type,
      ud: Number(this.data.targetUd) === 0 ? 0 : 1
    };
    const scnConf = {
      loc,
      remote,
      lu: this.data.triggerChannels.map((item) => ({ value: item.type, text: item.name })),
      lu2: this.data.targetChannels.map((item) => ({ value: item.type, text: item.name }))
    };
    this.setData({ saving: true });
    api.saveLianDo({
      code: loc.code,
      toc: remote.code,
      shopId: conf.SHOP_ID,
      scnJobid: this.data.id || '0',
      scnName,
      scheduleMode: 0,
      scheduleType: 5,
      op: 0,
      scnConf: JSON.stringify(scnConf)
    }).then(() => {
      this.setData({ saving: false });
      wx.showToast({ title: '已保存', icon: 'none' });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 300);
    }).catch((err) => {
      this.setData({ saving: false });
      wx.showToast({ title: (err && err.message) || '保存失败', icon: 'none' });
    });
  }
});
