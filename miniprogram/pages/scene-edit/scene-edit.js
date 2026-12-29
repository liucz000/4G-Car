const conf = require('../../utils/config');
const api = require('../../utils/api');
const sceneUtil = require('../../utils/scene');

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const SECONDS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function delayIndexFromText(text) {
  const total = sceneUtil.parseDelaySeconds(text);
  return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
}

function normalizeGroupForEdit(group) {
  return {
    delaystr: group.delaystr || '',
    delay: Number(group.delay) || 0,
    delayIndex: delayIndexFromText(group.delaystr),
    list: (group.list || []).map((dev) => ({
      devId: dev.devId,
      devName: dev.devName,
      code: dev.code,
      v: dev.v,
      lu: (dev.lu || []).map((action) => ({
        name: action.name,
        type: action.type,
        ud: action.ud,
        udstr: action.udstr || sceneUtil.udText(action.ud),
        delaystr: action.delaystr || '',
        delay: Number(action.delay) || 0,
        delayIndex: delayIndexFromText(action.delaystr)
      }))
    }))
  };
}

Page({
  data: {
    statusBarHeight: 20,
    id: '0',
    title: '创建手动控制',
    scnName: '',
    groups: [{ delaystr: '', delay: 0, delayIndex: [0, 0, 0], list: [] }],
    loading: false,
    error: '',
    saving: false,
    delayRange: [HOURS, MINUTES, SECONDS],
    showActionModal: false,
    actionDevName: '',
    actionChannels: [],
    actionTarget: { gi: -1, di: -1 },
    actionLoading: false
  },

  onLoad(options) {
    const info = wx.getSystemInfoSync();
    const id = String(options && options.id ? options.id : '0');
    const isEdit = id && id !== '0';
    this.setData({
      statusBarHeight: info.statusBarHeight || 20,
      id,
      title: isEdit ? '编辑手动控制' : '创建手动控制'
    });
    if (isEdit) this.loadJob();
  },

  onBack() {
    wx.navigateBack({ delta: 1 });
  },

  noop() {},

  loadJob() {
    this.setData({ loading: true, error: '' });
    api.getJobInfo({ scnJobid: this.data.id, shopId: conf.SHOP_ID }).then((data) => {
      const groups = sceneUtil.normalizeSceneConf(data && data.scnConf).map(normalizeGroupForEdit);
      this.setData({
        loading: false,
        scnName: data && data.scnName ? String(data.scnName) : '',
        groups: groups.length ? groups : [{ delaystr: '', delay: 0, delayIndex: [0, 0, 0], list: [] }]
      });
    }).catch((err) => {
      this.setData({ loading: false, error: (err && err.message) || '加载场景失败' });
    });
  },

  onNameInput(e) {
    this.setData({ scnName: e.detail.value });
  },

  onGroupDelayChange(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    const values = e.detail.value || [0, 0, 0];
    const seconds = Number(values[0]) * 3600 + Number(values[1]) * 60 + Number(values[2]);
    if (seconds <= 0) {
      wx.showToast({ title: '延时不能设置为0秒', icon: 'none' });
      return;
    }
    const groups = this.data.groups.slice();
    if (!groups[gi]) return;
    groups[gi] = Object.assign({}, groups[gi], {
      delaystr: sceneUtil.formatDelay(seconds),
      delay: seconds,
      delayIndex: [Number(values[0]), Number(values[1]), Number(values[2])]
    });
    this.setData({ groups });
  },

  addNextGroup() {
    if (this.data.groups.length >= 16) {
      wx.showToast({ title: '最多添加16组', icon: 'none' });
      return;
    }
    const groups = this.data.groups.slice();
    groups.push({ delaystr: '00:00:05', delay: 5, delayIndex: [0, 0, 5], list: [] });
    this.setData({ groups });
  },

  deleteGroup(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    if (gi <= 0) return;
    const groups = this.data.groups.slice();
    groups.splice(gi, 1);
    this.setData({ groups });
  },

  openDevicePicker(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    wx.navigateTo({
      url: '/pages/scene-device/scene-device',
      events: {
        pick: (devices) => this.appendDevices(gi, devices)
      }
    });
  },

  appendDevices(gi, devices) {
    if (!Array.isArray(devices) || !devices.length) return;
    const groups = this.data.groups.slice();
    const group = groups[gi];
    if (!group) return;
    const existing = new Set((group.list || []).map((dev) => String(dev.devId)));
    const toAdd = devices.filter((dev) => !existing.has(String(dev.devId)));
    if (!toAdd.length) {
      wx.showToast({ title: '设备已在本组中', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '读取设备配置…', mask: true });
    Promise.all(toAdd.map((dev) => sceneUtil.fetchDeviceChannels(dev).then((result) => ({ dev, result }))))
      .then((results) => {
        wx.hideLoading();
        const nextGroups = this.data.groups.slice();
        const nextGroup = nextGroups[gi];
        if (!nextGroup) return;
        const list = (nextGroup.list || []).slice();
        results.forEach(({ dev, result }) => {
          const channels = result.channels || [];
          let lu;
          if (channels.length === 1) {
            lu = [{
              name: channels[0].name,
              type: channels[0].type,
              ud: 1,
              udstr: '开',
              delaystr: '',
              delay: 0,
              delayIndex: [0, 0, 0]
            }];
          } else {
            lu = channels.map((channel) => ({
              name: channel.name,
              type: channel.type,
              ud: 2,
              udstr: '无',
              delaystr: '',
              delay: 0,
              delayIndex: [0, 0, 0]
            }));
          }
          list.push({
            devId: String(dev.devId),
            devName: dev.devName || '设备',
            code: dev.code || '',
            v: dev.v || '',
            lu
          });
        });
        nextGroup.list = list;
        nextGroups[gi] = nextGroup;
        this.setData({ groups: nextGroups });
      }).catch((err) => {
        wx.hideLoading();
        wx.showToast({ title: (err && err.message) || '读取设备配置失败', icon: 'none' });
      });
  },

  deleteDevice(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    const di = Number(e.currentTarget.dataset.di);
    const groups = this.data.groups.slice();
    if (!groups[gi] || !groups[gi].list) return;
    const list = groups[gi].list.slice();
    list.splice(di, 1);
    groups[gi] = Object.assign({}, groups[gi], { list });
    this.setData({ groups });
  },

  openActionModal(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    const di = Number(e.currentTarget.dataset.di);
    const groups = this.data.groups;
    const dev = groups[gi] && groups[gi].list ? groups[gi].list[di] : null;
    if (!dev) return;
    const channels = (dev.lu || []).map((action) => Object.assign({}, action, {
      delayIndex: action.delayIndex || delayIndexFromText(action.delaystr)
    }));
    this.setData({
      showActionModal: true,
      actionDevName: dev.devName,
      actionChannels: channels,
      actionTarget: { gi, di }
    });
  },

  closeActionModal() {
    this.setData({ showActionModal: false });
  },

  onActionUdTap(e) {
    const ai = Number(e.currentTarget.dataset.ai);
    const ud = Number(e.currentTarget.dataset.ud);
    const channels = this.data.actionChannels.slice();
    if (!channels[ai]) return;
    channels[ai] = Object.assign({}, channels[ai], {
      ud,
      udstr: sceneUtil.udText(ud)
    });
    this.setData({ actionChannels: channels });
  },

  onActionDelayChange(e) {
    const ai = Number(e.currentTarget.dataset.ai);
    const values = e.detail.value || [0, 0, 0];
    const seconds = Number(values[0]) * 3600 + Number(values[1]) * 60 + Number(values[2]);
    const channels = this.data.actionChannels.slice();
    if (!channels[ai]) return;
    channels[ai] = Object.assign({}, channels[ai], {
      delaystr: seconds > 0 ? sceneUtil.formatDelay(seconds) : '',
      delay: seconds,
      delayIndex: [Number(values[0]), Number(values[1]), Number(values[2])]
    });
    this.setData({ actionChannels: channels });
  },

  saveActionModal() {
    const channels = this.data.actionChannels || [];
    const hasAction = channels.some((item) => item.ud === 0 || item.ud === 1);
    if (!hasAction) {
      wx.showToast({ title: '请设置执行动作！', icon: 'none' });
      return;
    }
    const { gi, di } = this.data.actionTarget;
    const groups = this.data.groups.slice();
    if (!groups[gi] || !groups[gi].list || !groups[gi].list[di]) return;
    groups[gi].list[di] = Object.assign({}, groups[gi].list[di], { lu: channels });
    this.setData({ groups, showActionModal: false });
  },

  onSave() {
    if (this.data.saving) return;
    const scnName = String(this.data.scnName || '').trim();
    if (!scnName) {
      wx.showToast({ title: '请输入场景名称', icon: 'none' });
      return;
    }
    let groups = this.data.groups.map((group) => ({
      delaystr: group.delaystr || '',
      delay: Number(group.delay) || 0,
      list: (group.list || []).map((dev) => ({
        devId: dev.devId,
        devName: dev.devName,
        code: dev.code,
        v: dev.v,
        lu: (dev.lu || []).map((action) => ({
          name: action.name,
          type: action.type,
          ud: action.ud,
          udstr: action.udstr || sceneUtil.udText(action.ud),
          delaystr: action.delaystr || ''
        }))
      }))
    }));
    groups = groups.filter((group, index) => index === 0 || group.list.length > 0);
    for (let i = 0; i < groups.length; i++) {
      const list = groups[i].list;
      for (let j = 0; j < list.length; j++) {
        const dev = list[j];
        if (!dev.lu || !dev.lu.length) {
          wx.showToast({ title: '请设置动作-' + (dev.devName || ''), icon: 'none' });
          return;
        }
        dev.lu = dev.lu.filter((action) => action.ud === 0 || action.ud === 1);
        if (!dev.lu.length) {
          wx.showToast({ title: '请设置动作-' + (dev.devName || ''), icon: 'none' });
          return;
        }
      }
    }
    const computed = sceneUtil.computeSceneDelays(groups);
    const payloadGroups = computed.map((group) => ({
      delaystr: group.delaystr || '',
      delay: Number(group.delay) || 0,
      list: group.list.map((dev) => ({
        devId: dev.devId,
        devName: dev.devName,
        code: dev.code,
        v: dev.v,
        lu: dev.lu.map((action) => ({
          name: action.name,
          type: action.type,
          ud: action.ud,
          udstr: action.udstr,
          delaystr: action.delaystr || '',
          delay: Number(action.delay) || 0
        }))
      }))
    }));
    this.setData({ saving: true });
    api.saveJobConf({
      scnJobid: this.data.id || '0',
      scnName,
      scnConf: JSON.stringify(payloadGroups),
      shopId: conf.SHOP_ID,
      scheduleMode: 0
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
