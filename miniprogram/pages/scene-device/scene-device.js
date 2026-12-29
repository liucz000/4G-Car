const api = require('../../utils/api');

Page({
  data: {
    statusBarHeight: 20,
    title: '选择设备',
    single: false,
    loading: false,
    error: '',
    devices: [],
    selectedCount: 0
  },

  onLoad(options) {
    const info = wx.getSystemInfoSync();
    const single = String(options && options.single) === '1';
    this.setData({
      statusBarHeight: info.statusBarHeight || 20,
      single,
      title: single ? '选择设备' : '添加设备'
    });
    try {
      this.eventChannel = this.getOpenerEventChannel();
    } catch (ignored) {
      this.eventChannel = null;
    }
    this.loadDevices();
  },

  onBack() {
    wx.navigateBack({ delta: 1 });
  },

  loadDevices() {
    this.setData({ loading: true, error: '' });
    api.fetchDeviceList().then((list) => {
      const devices = (list || []).map((item) => {
        const id = String(item.devId || item.id || '').trim();
        const online = Number(item.status) === 1;
        return {
          devId: id,
          devName: String(item.devName || item.code || id || '设备'),
          code: item.code != null ? String(item.code) : '',
          v: item.version != null ? String(item.version) : '',
          online,
          selected: false
        };
      }).filter((item) => item.devId);
      this.setData({ loading: false, devices });
    }).catch((err) => {
      this.setData({ loading: false, error: (err && err.message) || '获取设备列表失败' });
    });
  },

  onToggle(e) {
    const index = Number(e.currentTarget.dataset.index);
    const devices = this.data.devices.slice();
    const item = devices[index];
    if (!item) return;
    if (this.data.single) {
      devices.forEach((dev, i) => {
        dev.selected = i === index;
      });
    } else {
      item.selected = !item.selected;
    }
    this.setData({
      devices,
      selectedCount: devices.filter((dev) => dev.selected).length
    });
  },

  onConfirm() {
    const selected = this.data.devices.filter((item) => item.selected).map((item) => ({
      devId: item.devId,
      devName: item.devName,
      code: item.code,
      v: item.v
    }));
    if (!selected.length) {
      wx.showToast({ title: '请选择设备', icon: 'none' });
      return;
    }
    const payload = this.data.single ? selected.slice(0, 1) : selected;
    if (this.eventChannel && typeof this.eventChannel.emit === 'function') {
      this.eventChannel.emit('pick', payload);
    } else {
      api.storageSet('fgc_scene_picked_devices', payload);
    }
    wx.navigateBack({ delta: 1 });
  }
});
