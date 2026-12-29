const conf = require('../../utils/config');
const api = require('../../utils/api');
const sceneUtil = require('../../utils/scene');

const PAGE_SIZE = 10;

Page({
  data: {
    statusBarHeight: 20,
    tabIndex: 0,
    loading: false,
    error: '',
    manualList: [],
    autoList: [],
    linkList: [],
    manualPage: 1,
    autoPage: 1,
    linkPage: 1,
    manualMore: false,
    autoMore: false,
    linkMore: false,
    runningId: '',
    showScenePicker: false,
    sceneOptions: []
  },

  onLoad() {
    const info = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: info.statusBarHeight || 20 });
    this.loadCurrent(true);
  },

  onShow() {
    if (this._needReload) {
      this._needReload = false;
      this.loadCurrent(true);
    }
  },

  onReachBottom() {
    if (this.data.tabIndex === 0 && this.data.manualMore) this.loadManual(false);
    else if (this.data.tabIndex === 1 && this.data.autoMore) this.loadAuto(false);
    else if (this.data.tabIndex === 2 && this.data.linkMore) this.loadLink(false);
  },

  onBack() {
    wx.navigateBack({ delta: 1 });
  },

  noop() {},

  onTabTap(e) {
    const index = Number(e.currentTarget.dataset.index);
    if (index === this.data.tabIndex) return;
    this.setData({ tabIndex: index, error: '' });
    this.loadCurrent(true);
  },

  loadCurrent(reset) {
    if (this.data.tabIndex === 0) this.loadManual(reset);
    else if (this.data.tabIndex === 1) this.loadAuto(reset);
    else this.loadLink(reset);
  },

  loadManual(reset) {
    if (this.data.loading && !reset) return;
    const page = reset ? 1 : this.data.manualPage;
    this.setData({ loading: true, error: '' });
    return api.getScenJobs({ type: 1, pageIndex: page, pageSize: PAGE_SIZE, shopId: conf.SHOP_ID })
      .then((data) => {
        const list = (data && Array.isArray(data.list) ? data.list : []).map((item) => Object.assign({}, item, {
          sid: String(item.scnJobid),
          summary: sceneUtil.summarizeManualScene(item.scnConf)
        }));
        this.setData({
          loading: false,
          manualList: reset ? list : this.data.manualList.concat(list),
          manualPage: page + 1,
          manualMore: !!(data && data.hasNextPage)
        });
      })
      .catch((err) => {
        this.setData({ loading: false, error: (err && err.message) || '加载场景失败' });
      });
  },

  loadAuto(reset) {
    if (this.data.loading && !reset) return;
    const page = reset ? 1 : this.data.autoPage;
    this.setData({ loading: true, error: '' });
    return api.getAutoList({ pageIndex: page, pageSize: PAGE_SIZE, shopId: conf.SHOP_ID })
      .then((data) => {
        const list = (data && Array.isArray(data.list) ? data.list : []).map((item) => Object.assign({}, item, {
          enabled: String(item.status) === '1',
          scheduleText: sceneUtil.planScheduleText(item)
        }));
        this.setData({
          loading: false,
          autoList: reset ? list : this.data.autoList.concat(list),
          autoPage: page + 1,
          autoMore: !!(data && data.hasNextPage)
        });
      })
      .catch((err) => {
        this.setData({ loading: false, error: (err && err.message) || '加载自动化失败' });
      });
  },

  loadLink(reset) {
    if (this.data.loading && !reset) return;
    const page = reset ? 1 : this.data.linkPage;
    this.setData({ loading: true, error: '' });
    return api.getScenJobs({ type: 5, pageIndex: page, pageSize: PAGE_SIZE, shopId: conf.SHOP_ID })
      .then((data) => {
        const list = (data && Array.isArray(data.list) ? data.list : []).map((item) => Object.assign({}, item, {
          summary: sceneUtil.summarizeLinkScene(item.scnConf)
        }));
        this.setData({
          loading: false,
          linkList: reset ? list : this.data.linkList.concat(list),
          linkPage: page + 1,
          linkMore: !!(data && data.hasNextPage)
        });
      })
      .catch((err) => {
        this.setData({ loading: false, error: (err && err.message) || '加载联动控制失败' });
      });
  },

  onRetry() {
    this.loadCurrent(true);
  },

  openCreate() {
    if (this.data.tabIndex === 0) {
      this._needReload = true;
      wx.navigateTo({ url: '/pages/scene-edit/scene-edit?id=0&mode=0' });
    } else if (this.data.tabIndex === 1) {
      this.openScenePicker();
    } else {
      this._needReload = true;
      wx.navigateTo({ url: '/pages/scene-link/scene-link' });
    }
  },

  openCate() {
    this._needReload = true;
    wx.navigateTo({ url: '/pages/scene-cate/scene-cate' });
  },

  openScenePicker() {
    const show = (scenes) => {
      if (!scenes.length) {
        wx.showToast({ title: '请先创建手动场景', icon: 'none' });
        return;
      }
      this.setData({
        showScenePicker: true,
        sceneOptions: scenes.map((item) => ({ scnJobid: item.scnJobid, scnName: item.scnName }))
      });
    };
    if (this.data.manualList.length) {
      show(this.data.manualList);
      return;
    }
    api.getScenJobs({ type: 1, pageIndex: 1, pageSize: 50, shopId: conf.SHOP_ID }).then((data) => {
      const list = (data && Array.isArray(data.list) ? data.list : []);
      show(list);
    }).catch((err) => {
      wx.showToast({ title: (err && err.message) || '加载场景失败', icon: 'none' });
    });
  },

  closeScenePicker() {
    this.setData({ showScenePicker: false });
  },

  onPickPlanScene(e) {
    const id = String(e.currentTarget.dataset.id || '');
    const name = String(e.currentTarget.dataset.name || '');
    this.setData({ showScenePicker: false });
    this._needReload = true;
    wx.navigateTo({ url: '/pages/scene-plan/scene-plan?type=0&id=' + encodeURIComponent(id) + '&name=' + encodeURIComponent(name) });
  },

  editManual(e) {
    const id = String(e.currentTarget.dataset.id || '');
    this._needReload = true;
    wx.navigateTo({ url: '/pages/scene-edit/scene-edit?id=' + encodeURIComponent(id) + '&mode=0' });
  },

  createPlanForScene(e) {
    const id = String(e.currentTarget.dataset.id || '');
    const name = String(e.currentTarget.dataset.name || '');
    this._needReload = true;
    wx.navigateTo({ url: '/pages/scene-plan/scene-plan?type=0&id=' + encodeURIComponent(id) + '&name=' + encodeURIComponent(name) });
  },

  editAuto(e) {
    const item = this.data.autoList[Number(e.currentTarget.dataset.index)];
    if (!item) return;
    this._needReload = true;
    wx.navigateTo({
      url: '/pages/scene-plan/scene-plan?autoId=' + encodeURIComponent(item.autoId) +
        '&id=' + encodeURIComponent(item.planId || '') +
        '&type=' + encodeURIComponent(item.type != null ? item.type : 0) +
        '&name=' + encodeURIComponent(item.planName || '')
    });
  },

  editLink(e) {
    const id = String(e.currentTarget.dataset.id || '');
    this._needReload = true;
    wx.navigateTo({ url: '/pages/scene-link/scene-link?id=' + encodeURIComponent(id) });
  },

  runManual(e) {
    const item = this.data.manualList[Number(e.currentTarget.dataset.index)];
    if (!item || this.data.runningId) return;
    const id = String(item.scnJobid);
    this.setData({ runningId: id });
    sceneUtil.runScene(item).then(() => {
      wx.showToast({ title: '场景指令已下发', icon: 'none' });
    }).catch((err) => {
      wx.showToast({ title: (err && err.message) || '执行失败', icon: 'none', duration: 2500 });
    }).then(() => {
      this.setData({ runningId: '' });
    });
  },

  deleteManual(e) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.manualList[index];
    if (!item) return;
    wx.showModal({
      title: '删除场景',
      content: '确定删除“' + (item.scnName || '未命名场景') + '”吗？',
      confirmText: '删除',
      confirmColor: '#D92D20',
      success: (res) => {
        if (!res.confirm) return;
        api.delScenJob({ scnId: item.scnJobid, shopId: conf.SHOP_ID }).then(() => {
          const list = this.data.manualList.slice();
          list.splice(index, 1);
          this.setData({ manualList: list });
          wx.showToast({ title: '已删除', icon: 'none' });
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '删除失败', icon: 'none' });
        });
      }
    });
  },

  toggleAuto(e) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.autoList[index];
    if (!item) return;
    const enabled = !!e.detail.value;
    const status = enabled ? 1 : 0;
    api.changePlan({ status, id: item.autoId }).then(() => {
      const list = this.data.autoList.slice();
      list[index] = Object.assign({}, item, { enabled, status: String(status) });
      this.setData({ autoList: list });
      wx.showToast({ title: enabled ? '已启用' : '已停用', icon: 'none' });
    }).catch((err) => {
      wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
      this.loadAuto(true);
    });
  },

  deleteAuto(e) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.autoList[index];
    if (!item) return;
    wx.showModal({
      title: '删除自动化',
      content: '确定删除“' + (item.planName || '未命名计划') + '”吗？',
      confirmText: '删除',
      confirmColor: '#D92D20',
      success: (res) => {
        if (!res.confirm) return;
        api.delPlan({ autoId: item.autoId, shopId: conf.SHOP_ID }).then(() => {
          const list = this.data.autoList.slice();
          list.splice(index, 1);
          this.setData({ autoList: list });
          wx.showToast({ title: '已删除', icon: 'none' });
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '删除失败', icon: 'none' });
        });
      }
    });
  },

  deleteLink(e) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.linkList[index];
    if (!item) return;
    wx.showModal({
      title: '删除联动控制',
      content: '确定删除“' + (item.scnName || '未命名联动') + '”吗？',
      confirmText: '删除',
      confirmColor: '#D92D20',
      success: (res) => {
        if (!res.confirm) return;
        api.delScenJob({ scnId: item.scnJobid, shopId: conf.SHOP_ID }).then(() => {
          const list = this.data.linkList.slice();
          list.splice(index, 1);
          this.setData({ linkList: list });
          wx.showToast({ title: '已删除', icon: 'none' });
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '删除失败', icon: 'none' });
        });
      }
    });
  }
});
