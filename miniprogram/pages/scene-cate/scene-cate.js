const conf = require('../../utils/config');
const api = require('../../utils/api');

Page({
  data: {
    statusBarHeight: 20,
    loading: false,
    error: '',
    list: [],
    showNameModal: false,
    modalTitle: '新建分类',
    editingId: '',
    editingName: '',
    saving: false,
    showDevModal: false,
    bindingScnId: '',
    bindingName: '',
    devList: [],
    devLoading: false
  },

  onLoad() {
    const info = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: info.statusBarHeight || 20 });
    this.loadList();
  },

  onBack() {
    wx.navigateBack({ delta: 1 });
  },

  noop() {},

  loadList() {
    this.setData({ loading: true, error: '' });
    api.getScenCateList({ pageIndex: 1, pageSize: 50, shopId: conf.SHOP_ID }).then((data) => {
      const list = (data && Array.isArray(data.list) ? data.list : []).map((item) => ({
        scnId: String(item.scnId),
        scnName: item.scnName || '未命名分类'
      }));
      this.setData({ loading: false, list });
    }).catch((err) => {
      this.setData({ loading: false, error: (err && err.message) || '加载分类失败' });
    });
  },

  onAdd() {
    if (this.data.list.length > 10) {
      wx.showToast({ title: '最多支持12个分类', icon: 'none' });
      return;
    }
    this.setData({
      showNameModal: true,
      modalTitle: '新建分类',
      editingId: '',
      editingName: ''
    });
  },

  onEdit(e) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.list[index];
    if (!item) return;
    this.setData({
      showNameModal: true,
      modalTitle: '编辑分类',
      editingId: item.scnId,
      editingName: item.scnName
    });
  },

  closeNameModal() {
    this.setData({ showNameModal: false });
  },

  onNameInput(e) {
    this.setData({ editingName: e.detail.value });
  },

  onSaveName() {
    if (this.data.saving) return;
    const scnName = String(this.data.editingName || '').trim();
    if (!scnName) {
      wx.showToast({ title: '请输入分类名称', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    api.saveScen({
      scnName,
      scnId: this.data.editingId || '',
      shopId: conf.SHOP_ID
    }).then(() => {
      this.setData({ saving: false, showNameModal: false });
      wx.showToast({ title: '已保存', icon: 'none' });
      this.loadList();
    }).catch((err) => {
      this.setData({ saving: false });
      wx.showToast({ title: (err && err.message) || '保存失败', icon: 'none' });
    });
  },

  onDelete(e) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.list[index];
    if (!item) return;
    wx.showModal({
      title: '删除分类',
      content: '删除后将同步解除设备关系，是否继续？',
      confirmText: '删除',
      confirmColor: '#D92D20',
      success: (res) => {
        if (!res.confirm) return;
        api.delScenCate({ scnId: item.scnId, shopId: conf.SHOP_ID }).then(() => {
          wx.showToast({ title: '已删除', icon: 'none' });
          this.loadList();
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '删除失败', icon: 'none' });
        });
      }
    });
  },

  onBind(e) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.list[index];
    if (!item) return;
    this.setData({
      showDevModal: true,
      bindingScnId: item.scnId,
      bindingName: item.scnName,
      devLoading: true,
      devList: []
    });
    api.getScnDevList({ type: item.scnId, pageIndex: 1, pageSize: 100, shopId: conf.SHOP_ID }).then((data) => {
      const list = (data && Array.isArray(data.list) ? data.list : []).map((dev) => {
        const devId = String(dev.devId != null ? dev.devId : '');
        return {
          devId,
          devName: dev.devName || dev.code || devId || '设备',
          code: dev.code != null ? String(dev.code) : '',
          ck: String(dev.scnId) === String(item.scnId) || !!dev.ck
        };
      }).filter((dev) => dev.devId);
      this.setData({ devLoading: false, devList: list });
    }).catch((err) => {
      this.setData({ devLoading: false });
      wx.showToast({ title: (err && err.message) || '加载设备失败', icon: 'none' });
    });
  },

  closeDevModal() {
    this.setData({ showDevModal: false });
  },

  onToggleDev(e) {
    const index = Number(e.currentTarget.dataset.index);
    const devList = this.data.devList.slice();
    if (!devList[index]) return;
    devList[index] = Object.assign({}, devList[index], { ck: !devList[index].ck });
    this.setData({ devList });
  },

  onSaveDev() {
    if (this.data.saving) return;
    const list = this.data.devList.filter((dev) => dev.ck).map((dev) => ({ value: dev.devId }));
    this.setData({ saving: true });
    api.saveDevScen({
      scnId: this.data.bindingScnId,
      list,
      shopId: conf.SHOP_ID
    }).then(() => {
      this.setData({ saving: false, showDevModal: false });
      wx.showToast({ title: '已保存', icon: 'none' });
      this.loadList();
    }).catch((err) => {
      this.setData({ saving: false });
      wx.showToast({ title: (err && err.message) || '保存失败', icon: 'none' });
    });
  }
});
