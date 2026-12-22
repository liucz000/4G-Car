const conf = require('../../utils/config');
const api = require('../../utils/api');
const proto = require('../../utils/protocol');

const BUTTON_FIELDS = [
  { key: 'qidong', label: '启动按钮', fallback: '启动' },
  { key: 'xihuo', label: '熄火按钮', fallback: '熄火' },
  { key: 'open', label: '开锁按钮', fallback: '开锁' },
  { key: 'close', label: '关锁按钮', fallback: '关锁' },
  { key: 'back', label: '后备箱按钮', fallback: '后备箱' },
  { key: 'duo', label: '多功能按钮', fallback: '多功能' },
  { key: 'kong', label: '空调按钮', fallback: '空调' },
  { key: 'xiche', label: '洗车模式按钮', fallback: '洗车模式' }
];

Page({
  data: {
    statusBarHeight: 20,
    loading: true,
    saving: false,
    loadError: '',
    deviceName: '',
    fields: [],
    lockPowerCut: true,
    showLog: false,
    logText: ''
  },

  onLoad() {
    const info = wx.getSystemInfoSync();
    this.deviceId = String(api.storageGet(conf.STORAGE.deviceId, '') || '').trim();
    this.setData({
      statusBarHeight: info.statusBarHeight || 20,
      fields: BUTTON_FIELDS.map((item) => ({ key: item.key, label: item.label, fallback: item.fallback, value: item.fallback }))
    });
    if (!this.deviceId) {
      this.setData({ loading: false, loadError: '请先返回首页选择设备' });
      return;
    }
    this.loadConfig();
  },

  loadConfig() {
    this.setData({ loading: true, loadError: '' });
    api.loadScnConf(this.deviceId).then((data) => {
      if (!data || !data.dev) throw new Error('未读取到设备配置');
      this.scnData = data;
      this.root = proto.parseJsonObject(data.scnConf) || {};
      this.deviceConf = proto.parseJsonObject(data.dev.conf) || {};
      const btns = this.root.btns && typeof this.root.btns === 'object' ? this.root.btns : {};
      const fields = BUTTON_FIELDS.map((item) => {
        const entry = btns[item.key];
        const rawName = entry && typeof entry === 'object' && entry.name != null ? String(entry.name).trim() : '';
        return {
          key: item.key,
          label: item.label,
          fallback: item.fallback,
          value: rawName || item.fallback
        };
      });
      const override = api.storageGet(conf.STORAGE.lockPowerCut(this.deviceId), '');
      const lockPowerCut = override === ''
        ? proto.isLockPowerCutEnabled(this.root)
        : (override === '1' || override === 'true');
      this.setData({
        loading: false,
        deviceName: String(data.dev.devName || data.dev.code || '').trim(),
        fields,
        lockPowerCut
      });
    }).catch((err) => {
      const message = (err && err.message) || '加载配置失败';
      this.setData({ loading: false, loadError: message });
      this.toast(message);
    });
  },

  onBack() {
    wx.navigateBack({
      fail: () => {
        wx.reLaunch({ url: '/pages/index/index' });
      }
    });
  },

  onDeviceNameInput(e) {
    this.setData({ deviceName: e.detail.value });
  },

  onNameInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    const fields = this.data.fields.slice();
    if (!fields[index]) return;
    fields[index].value = e.detail.value;
    this.setData({ fields });
  },

  onLockPowerCutChange(e) {
    this.setData({ lockPowerCut: !!e.detail.value });
  },

  onSave() {
    if (this.data.saving) return;
    if (!this.root || !this.scnData) {
      this.toast('配置尚未加载完成');
      return;
    }
    const deviceName = String(this.data.deviceName || '').trim() || String(this.scnData.dev.devName || '').trim();
    if (!deviceName) {
      this.toast('请输入设备名称');
      return;
    }
    this.setData({ saving: true });
    const root = this.root;
    if (!root.btns || typeof root.btns !== 'object' || Array.isArray(root.btns)) root.btns = {};
    const fieldMap = {};
    this.data.fields.forEach((field) => {
      const name = String(field.value || '').trim() || field.fallback;
      fieldMap[field.key] = name;
      let entry = root.btns[field.key];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) entry = { show: 1 };
      entry.name = name;
      if (entry.show === undefined) entry.show = 1;
      root.btns[field.key] = entry;
    });
    const confObj = this.deviceConf || {};
    confObj.name = deviceName;
    const payload = {
      targetId: this.deviceId,
      conf: JSON.stringify(confObj),
      shopId: conf.SHOP_ID,
      scnName: deviceName,
      scnConf: JSON.stringify(root)
    };
    api.saveConf(payload).then(() => {
      api.storageSet(conf.STORAGE.deviceId, this.deviceId);
      api.storageSet(conf.STORAGE.lockPowerCut(this.deviceId), this.data.lockPowerCut ? '1' : '0');
      api.storageSet('fgc_settings_dirty', '1');
      this.setData({ saving: false, deviceName });
      this.toast('保存成功！');
      this.log('按钮设置已保存：' + Object.keys(fieldMap).map((k) => fieldMap[k]).join(' / '));
    }).catch((err) => {
      const message = (err && err.message) || '保存失败';
      this.setData({ saving: false });
      this.toast('保存失败：' + message);
    });
  },

  log(message) {
    try {
      const time = new Date();
      const stamp = [time.getHours(), time.getMinutes(), time.getSeconds()]
        .map((v) => String(v).padStart(2, '0')).join(':');
      const logs = api.storageGet('fgc_logs', []);
      const list = Array.isArray(logs) ? logs.slice(-100) : [];
      list.push('[' + stamp + '] ' + message);
      api.storageSet('fgc_logs', list);
    } catch (ignored) {
    }
  },

  openLog() {
    const logs = api.storageGet('fgc_logs', []);
    const list = Array.isArray(logs) ? logs : [];
    this.setData({ showLog: true, logText: list.join('\n') || '暂无日志' });
  },

  closeLog() {
    this.setData({ showLog: false });
  },

  noop() {
  },

  toast(title) {
    wx.showToast({ title: String(title), icon: 'none', duration: 1800 });
  }
});
