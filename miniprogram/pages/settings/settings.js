const conf = require('../../utils/config');
const api = require('../../utils/api');
const proto = require('../../utils/protocol');
const sceneUtil = require('../../utils/scene');
const { MiniMqtt } = require('../../utils/mqtt');

function formatNum(value, fallback) {
  let n = Number(value);
  if (!Number.isFinite(n)) n = fallback;
  return String(Math.round(n * 100) / 100);
}

function parseNum(value, fallback) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return fallback;
  const n = Number(text);
  return Number.isFinite(n) ? n : fallback;
}

function parseOptionalNum(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function boolValue(value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (Array.isArray(value)) return value.length > 0;
  const text = String(value).trim().toLowerCase();
  if (text === 'false' || text === '0' || text === 'off' || text === 'no') return false;
  if (text === 'true' || text === '1' || text === 'on' || text === 'yes') return true;
  return fallback;
}

function deepCopy(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch (ignored) {
    return {};
  }
}

function defaultChannelName(index) {
  if (index === 0) return '1开锁';
  if (index === 1) return '2关锁';
  if (index === 2) return '3V供电';
  if (index === 3) return '后背箱';
  if (index === 4) return '寻车';
  return (index + 1) + '路';
}

function resolveChannelCount(prodCode, lu) {
  const key = prodCode ? String(prodCode).trim() : '';
  if (key === '4g_ble_t8') return 9;
  if (key === '4g_ble_n6') return 7;
  if (key === '4g_ble_n5') return 5;
  if (key === '4g_ble_n3') return 3;
  if (Array.isArray(lu) && lu.length > 0) return lu.length;
  return 7;
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function articleIdFor(prodCode) {
  const code = String(prodCode || '').trim();
  if (code === '4g_ble_n6') return '2122884077651759106';
  if (code === '4g_ble_n5') return '2122884077651759105';
  if (code === '4g_ble_n3') return '2122884077651759103';
  return '2122884077651759108';
}

Page({
  data: {
    statusBarHeight: 20,
    loading: true,
    saving: false,
    savingNames: false,
    loadError: '',
    deviceName: '',
    deviceCode: '',
    prodCode: '',
    qidongName: '启动',
    xihuoName: '熄火',
    kongName: '空调',
    open: { name: '解锁', val0: '0.8', val1: '3', window: false, mod: 0 },
    close: { name: '关锁', val0: '0.8', val1: '3', window: false, mod: 0 },
    lockPowerCut: true,
    back: { name: '后背箱', type: 0, channelName: '', offtime: '' },
    duo: { name: '多功能', type: 0, channelName: '', offtime: '' },
    bat: '12',
    qidongRows: [],
    stopRows: [],
    kongRows: [],
    qidongSceneId: '',
    qidongSceneName: '',
    xihuoSceneId: '',
    xihuoSceneName: '',
    openSceneId: '',
    openSceneName: '',
    closeSceneId: '',
    closeSceneName: '',
    scenePickerVisible: false,
    scenePickerTarget: '',
    scenePickerLoading: false,
    scenePickerError: '',
    scenePickerSelectedId: '',
    sceneList: [],
    qidongTpl: { section: 'qidongList', rows: [] },
    stopTpl: { section: 'stop', rows: [] },
    kongTpl: { section: 'kong', rows: [] },
    channels: [],
    channelPickerVisible: false,
    channelPickerTitle: '',
    channelPickerTarget: '',
    channelNamesVisible: false,
    channelNameInputs: [],
    guideVisible: false,
    guideTitle: '',
    guideText: ''
  },

  onLoad() {
    const info = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: info.statusBarHeight || 20 });
    this.deviceId = String(api.storageGet(conf.STORAGE.deviceId, '') || '').trim();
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
      this.deviceMeta = data.dev;
      this.deviceStatus = data.dev.status == null ? 0 : Number(data.dev.status);
      this.deviceConf = proto.parseJsonObject(data.dev.conf) || {};
      this.root = this.normalizeRoot(proto.parseJsonObject(data.scnConf));
      this.buildChannels();
      const root = this.root;
      const btns = root.btns;
      const open = root.open || {};
      const close = root.close || {};
      const back = root.back || {};
      const duo = root.duo || {};
      const backType = Number(back.type) || 0;
      const duoType = Number(duo.type) || 0;
      const code = String(data.dev.code || '').trim();
      const maskedCode = code.length > 6 ? '**' + code.slice(-6) : code;
      const openSta = Array.isArray(open.sta) ? open.sta : [];
      const closeSta = Array.isArray(close.sta) ? close.sta : [];
      const openVal0 = open.val0 == null ? 0.8 : Number(open.val0);
      const openVal1 = open.val1 == null ? 3 : Number(open.val1);
      const closeVal0 = close.val0 == null ? 0.8 : Number(close.val0);
      const closeVal1 = close.val1 == null ? 3 : Number(close.val1);
      const backOff = back.offtime == null ? '' : formatNum(back.offtime, 0.5);
      const duoOff = duo.offtime == null ? '' : formatNum(duo.offtime, 0.5);
      const backName = backType > 0 ? (String(back.name || '').trim() || this.channelNameByType(backType)) : '';
      const duoName = duoType > 0 ? (String(duo.name || '').trim() || this.channelNameByType(duoType)) : '';
      const qidongRows = this.rowsForData('qidongList', root.qidongList);
      const stopRows = this.rowsForData('stop', root.stop);
      const kongRows = this.rowsForData('kong', root.kong);
      const qidongBinding = this.sceneBindingOf(root, 'qidong');
      const xihuoBinding = this.sceneBindingOf(root, 'xihuo');
      const openBinding = this.sceneBindingOf(root, 'open');
      const closeBinding = this.sceneBindingOf(root, 'close');
      this.setData({
        loading: false,
        deviceName: String(data.dev.devName || '').trim(),
        qidongName: this.buttonName('qidong', '启动'),
        xihuoName: this.buttonName('xihuo', '熄火'),
        kongName: this.buttonName('kong', '空调'),
        qidongSceneId: qidongBinding.id,
        qidongSceneName: qidongBinding.name,
        xihuoSceneId: xihuoBinding.id,
        xihuoSceneName: xihuoBinding.name,
        openSceneId: openBinding.id,
        openSceneName: openBinding.name,
        closeSceneId: closeBinding.id,
        closeSceneName: closeBinding.name,
        deviceCode: maskedCode,
        prodCode: String(data.dev.prodCode || '').trim(),
        open: {
          name: this.buttonName('open', '解锁'),
          val0: formatNum(openVal0, 0.8),
          val1: formatNum(openVal1, 3),
          window: openSta.indexOf('开窗') >= 0,
          mod: Number(open.mod) === 0 ? 0 : 1
        },
        close: {
          name: this.buttonName('close', '关锁'),
          val0: formatNum(closeVal0, 0.8),
          val1: formatNum(closeVal1, 3),
          window: closeSta.indexOf('关窗') >= 0,
          mod: Number(close.mod) === 0 ? 0 : 1
        },
        lockPowerCut: boolValue(root.blelong, true),
        back: {
          name: this.buttonName('back', '后备箱'),
          type: backType,
          channelName: backName,
          offtime: backOff
        },
        duo: {
          name: this.buttonName('duo', '多功能'),
          type: duoType,
          channelName: duoName,
          offtime: duoOff
        },
        bat: formatNum(root.bat == null ? 12 : root.bat, 12),
        qidongRows,
        stopRows,
        kongRows,
        qidongTpl: { section: 'qidongList', rows: qidongRows },
        stopTpl: { section: 'stop', rows: stopRows },
        kongTpl: { section: 'kong', rows: kongRows },
        channels: this.channelListForData()
      });
    }).catch((err) => {
      const message = (err && err.message) || '加载配置失败';
      this.setData({ loading: false, loadError: message });
      this.toast(message);
    });
  },

  normalizeRoot(source) {
    const root = deepCopy(source && typeof source === 'object' && !Array.isArray(source) ? source : {});
    if (!Array.isArray(root.qidongList)) root.qidongList = [];
    if (!Array.isArray(root.stop)) root.stop = [];
    if (!Array.isArray(root.kong)) root.kong = [];
    root.qidongList = root.qidongList.filter((item) => item && typeof item === 'object');
    root.stop = root.stop.filter((item) => item && typeof item === 'object');
    root.kong = root.kong.filter((item) => item && typeof item === 'object');
    if (!root.open || typeof root.open !== 'object' || Array.isArray(root.open)) root.open = { mod: 0, val0: 0.8, val1: 3, sta: [] };
    if (!root.close || typeof root.close !== 'object' || Array.isArray(root.close)) root.close = { mod: 0, val0: 0.8, val1: 3, sta: [] };
    if (!root.back || typeof root.back !== 'object' || Array.isArray(root.back)) root.back = { name: '', type: 0, ud: 1 };
    if (!root.duo || typeof root.duo !== 'object' || Array.isArray(root.duo)) root.duo = { name: '', type: 0, ud: 1 };
    const defaults = {
      qidong: '启动', xihuo: '熄火', open: '解锁', close: '关锁',
      back: '后背箱', duo: '多功能', kong: '空调'
    };
    const existing = root.btns && typeof root.btns === 'object' && !Array.isArray(root.btns) ? root.btns : {};
    Object.keys(defaults).forEach((key) => {
      let entry = existing[key];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) entry = { show: 1 };
      const name = entry.name == null ? '' : String(entry.name).trim();
      if (!name) entry.name = defaults[key];
      if (entry.show === undefined) entry.show = 1;
      existing[key] = entry;
    });
    root.btns = existing;
    return root;
  },

  buildChannels() {
    const lu = this.deviceConf && Array.isArray(this.deviceConf.lu) ? this.deviceConf.lu : [];
    const count = resolveChannelCount(this.deviceMeta && this.deviceMeta.prodCode, lu);
    const list = [];
    for (let i = 0; i < count; i++) {
      const source = lu[i] && typeof lu[i] === 'object' && !Array.isArray(lu[i]) ? lu[i] : null;
      const rawName = source && source.name != null ? String(source.name).trim() : '';
      list.push({
        type: i,
        name: rawName || defaultChannelName(i),
        keyMode: source && source.keyMode ? String(source.keyMode).trim() : '',
        source
      });
    }
    this.channelsRaw = list;
  },

  channelListForData() {
    return (this.channelsRaw || []).map((item) => ({ type: item.type, name: item.name }));
  },

  channelNameByType(type) {
    const found = (this.channelsRaw || []).find((item) => item.type === type);
    return found ? found.name : '';
  },

  buttonName(key, fallback) {
    const btns = this.root && this.root.btns ? this.root.btns : {};
    const entry = btns[key];
    const name = entry && typeof entry === 'object' && entry.name != null ? String(entry.name).trim() : '';
    return name || fallback;
  },

  sceneBindingOf(root, key) {
    const btns = root && root.btns && typeof root.btns === 'object' ? root.btns : {};
    const entry = btns[key];
    if (!entry || typeof entry !== 'object') return { id: '', name: '' };
    const rawId = entry.sceneJobid == null ? '' : String(entry.sceneJobid).trim();
    const id = rawId && rawId !== '0' ? rawId : '';
    if (!id) return { id: '', name: '' };
    return {
      id,
      name: String(entry.sceneName || '').trim() || ('场景 ' + id)
    };
  },

  onPickScene(e) {
    const rawTarget = String(e.currentTarget.dataset.target || '');
    const target = ['qidong', 'xihuo', 'open', 'close'].indexOf(rawTarget) >= 0 ? rawTarget : 'qidong';
    const selectedMap = {
      qidong: this.data.qidongSceneId,
      xihuo: this.data.xihuoSceneId,
      open: this.data.openSceneId,
      close: this.data.closeSceneId
    };
    this.setData({
      scenePickerVisible: true,
      scenePickerTarget: target,
      scenePickerLoading: true,
      scenePickerError: '',
      scenePickerSelectedId: selectedMap[target] || '',
      sceneList: []
    });
    api.getScenJobs({ type: 1, pageIndex: 1, pageSize: 50, shopId: conf.SHOP_ID }).then((data) => {
      const list = (data && Array.isArray(data.list) ? data.list : []).map((item) => ({
        id: String(item.scnJobid),
        name: String(item.scnName || '').trim() || '未命名场景',
        summary: sceneUtil.summarizeManualScene(item.scnConf)
      }));
      this.setData({ scenePickerLoading: false, sceneList: list });
    }).catch((err) => {
      this.setData({
        scenePickerLoading: false,
        scenePickerError: (err && err.message) || '加载场景失败'
      });
    });
  },

  closeScenePicker() {
    this.setData({ scenePickerVisible: false });
  },

  onPickSceneOption(e) {
    const index = Number(e.currentTarget.dataset.index);
    const target = this.data.scenePickerTarget;
    const fieldMap = {
      qidong: ['qidongSceneId', 'qidongSceneName'],
      xihuo: ['xihuoSceneId', 'xihuoSceneName'],
      open: ['openSceneId', 'openSceneName'],
      close: ['closeSceneId', 'closeSceneName']
    };
    const fields = fieldMap[target] || fieldMap.qidong;
    if (index < 0) {
      this.setData({ [fields[0]]: '', [fields[1]]: '' });
    } else {
      const item = this.data.sceneList[index];
      if (!item) return;
      this.setData({ [fields[0]]: item.id, [fields[1]]: item.name });
    }
    this.setData({ scenePickerVisible: false });
  },

  rowsForData(section, array) {
    const list = Array.isArray(array) ? array : [];
    const guanFromFirst = section === 'stop';
    return list.map((item, index) => {
      const delay = item.delay == null ? '' : formatNum(item.delay, 0);
      const offtime = item.offtime == null ? '' : formatNum(item.offtime, 0);
      const guan = Array.isArray(item.ud) && item.ud.indexOf('关') >= 0;
      const allowDelay = index > 0;
      const allowGuan = index > 0 || guanFromFirst;
      return {
        name: String(item.name == null ? '' : item.name),
        type: Number(item.type) || 0,
        delay,
        offtime,
        guan: allowGuan && guan,
        allowDelay,
        allowGuan
      };
    });
  },

  normalizeRows(section, rows) {
    const guanFromFirst = section === 'stop';
    return rows.map((row, index) => Object.assign({}, row, {
      allowDelay: index > 0,
      allowGuan: index > 0 || guanFromFirst
    }));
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

  onQidongNameInput(e) { this.setData({ qidongName: e.detail.value }); },
  onXihuoNameInput(e) { this.setData({ xihuoName: e.detail.value }); },
  onKongNameInput(e) { this.setData({ kongName: e.detail.value }); },

  onOpenNameInput(e) { this.setData({ 'open.name': e.detail.value }); },
  onOpenVal0Input(e) { this.setData({ 'open.val0': e.detail.value }); },
  onOpenVal1Input(e) { this.setData({ 'open.val1': e.detail.value }); },
  onOpenWindowChange(e) {
    const value = Array.isArray(e.detail.value) ? e.detail.value.length > 0 : !!e.detail.value;
    this.setData({ 'open.window': value });
  },
  onOpenModChange(e) { this.setData({ 'open.mod': Number(e.detail.value) === 0 ? 0 : 1 }); },

  onCloseNameInput(e) { this.setData({ 'close.name': e.detail.value }); },
  onCloseVal0Input(e) { this.setData({ 'close.val0': e.detail.value }); },
  onCloseVal1Input(e) { this.setData({ 'close.val1': e.detail.value }); },
  onCloseWindowChange(e) {
    const value = Array.isArray(e.detail.value) ? e.detail.value.length > 0 : !!e.detail.value;
    this.setData({ 'close.window': value });
  },
  onCloseModChange(e) { this.setData({ 'close.mod': Number(e.detail.value) === 0 ? 0 : 1 }); },

  onBackNameInput(e) { this.setData({ 'back.name': e.detail.value }); },
  onBackOfftimeInput(e) { this.setData({ 'back.offtime': e.detail.value }); },
  onDuoNameInput(e) { this.setData({ 'duo.name': e.detail.value }); },
  onDuoOfftimeInput(e) { this.setData({ 'duo.offtime': e.detail.value }); },
  onBatInput(e) { this.setData({ bat: e.detail.value }); },

  onClearBack() {
    this.setData({ 'back.type': 0, 'back.channelName': '', 'back.offtime': '' });
  },

  onClearDuo() {
    this.setData({ 'duo.type': 0, 'duo.channelName': '', 'duo.offtime': '' });
  },

  onPickBack() {
    this.openChannelPicker('back', '选择后背箱通道');
  },

  onPickDuo() {
    this.openChannelPicker('duo', '选择多功能通道');
  },

  onAddQidong() {
    this.openChannelPicker('qidongList', '选择启动通道');
  },

  onAddStop() {
    this.openChannelPicker('stop', '选择熄火通道');
  },

  onAddKong() {
    this.openChannelPicker('kong', '选择空调通道');
  },

  openChannelPicker(target, title) {
    if (!this.channelsRaw || this.channelsRaw.length === 0) {
      this.toast('未读取到通道');
      return;
    }
    this.setData({
      channelPickerVisible: true,
      channelPickerTitle: title,
      channelPickerTarget: target,
      channels: this.channelListForData()
    });
  },

  closeChannelPicker() {
    this.setData({ channelPickerVisible: false });
  },

  onPickChannel(e) {
    const index = Number(e.currentTarget.dataset.index);
    const channel = this.channelsRaw && this.channelsRaw[index];
    if (!channel) return;
    const target = this.data.channelPickerTarget;
    this.setData({ channelPickerVisible: false });
    if (target === 'back') {
      this.setData({
        'back.type': channel.type,
        'back.channelName': channel.type > 0 ? channel.name : '',
        'back.offtime': this.data.back.offtime || '0.5'
      });
      return;
    }
    if (target === 'duo') {
      this.setData({
        'duo.type': channel.type,
        'duo.channelName': channel.type > 0 ? channel.name : '',
        'duo.offtime': this.data.duo.offtime || '0.5'
      });
      return;
    }
    const key = target === 'qidongList' ? 'qidongRows' : (target === 'stop' ? 'stopRows' : 'kongRows');
    const rows = (this.data[key] || []).slice();
    rows.push({
      name: channel.name,
      type: channel.type,
      delay: '',
      offtime: target === 'kong' ? '1' : '',
      guan: false,
      allowDelay: rows.length > 0,
      allowGuan: target === 'stop' || rows.length > 0
    });
    this.updateRows(target, rows);
  },

  rowsKey(section) {
    if (section === 'qidongList') return 'qidongRows';
    if (section === 'stop') return 'stopRows';
    return 'kongRows';
  },

  updateRows(section, rows) {
    const normalized = this.normalizeRows(section, rows);
    const patch = {};
    if (section === 'qidongList') {
      patch.qidongRows = normalized;
      patch.qidongTpl = { section: 'qidongList', rows: normalized };
    } else if (section === 'stop') {
      patch.stopRows = normalized;
      patch.stopTpl = { section: 'stop', rows: normalized };
    } else {
      patch.kongRows = normalized;
      patch.kongTpl = { section: 'kong', rows: normalized };
    }
    this.setData(patch);
  },

  onActionInput(e) {
    const section = e.currentTarget.dataset.section;
    const index = Number(e.currentTarget.dataset.index);
    const field = e.currentTarget.dataset.field;
    const key = this.rowsKey(section);
    const rows = (this.data[key] || []).slice();
    if (!rows[index]) return;
    rows[index] = Object.assign({}, rows[index], { [field]: e.detail.value });
    this.updateRows(section, rows);
  },

  onActionGuanChange(e) {
    const section = e.currentTarget.dataset.section;
    const index = Number(e.currentTarget.dataset.index);
    const key = this.rowsKey(section);
    const rows = (this.data[key] || []).slice();
    if (!rows[index]) return;
    const checked = Array.isArray(e.detail.value) ? e.detail.value.length > 0 : !!e.detail.value;
    rows[index] = Object.assign({}, rows[index], { guan: checked });
    this.updateRows(section, rows);
  },

  onRemoveAction(e) {
    const section = e.currentTarget.dataset.section;
    const index = Number(e.currentTarget.dataset.index);
    const key = this.rowsKey(section);
    const rows = (this.data[key] || []).slice();
    rows.splice(index, 1);
    this.updateRows(section, rows);
  },

  onOpenChannelNames() {
    if (!this.channelsRaw || this.channelsRaw.length === 0) {
      this.toast('未读取到通道');
      return;
    }
    this.setData({
      channelNamesVisible: true,
      channelNameInputs: this.channelsRaw.map((item) => item.name)
    });
  },

  closeChannelNames() {
    this.setData({ channelNamesVisible: false });
  },

  onChannelNameInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    const inputs = (this.data.channelNameInputs || []).slice();
    inputs[index] = e.detail.value;
    this.setData({ channelNameInputs: inputs });
  },

  onSaveChannelNames() {
    if (this.data.savingNames) return;
    const inputs = this.data.channelNameInputs || [];
    if (inputs.length !== this.channelsRaw.length) return;
    const names = [];
    for (let i = 0; i < inputs.length; i++) {
      const name = String(inputs[i] || '').trim();
      if (!name) {
        this.toast('通道名称不能为空');
        return;
      }
      names.push(name);
    }
    const existing = this.deviceConf && Array.isArray(this.deviceConf.lu) ? this.deviceConf.lu : [];
    const lu = [];
    let lockCount = 0;
    for (let i = 0; i < this.channelsRaw.length; i++) {
      const entry = this.channelsRaw[i];
      const source = existing[i] && typeof existing[i] === 'object' ? existing[i] : null;
      const keyMode = (source && source.keyMode ? String(source.keyMode).trim() : '') || (entry.type <= 1 ? '点动' : '自锁');
      if (keyMode === '互锁') lockCount++;
      const item = { name: names[i], keyMode };
      if (keyMode === '智能点动') {
        ['delay', 'interval', 'ddcs'].forEach((field) => {
          if (source && source[field] != null && Number.isFinite(Number(source[field]))) item[field] = Number(source[field]);
        });
      } else if (keyMode === '互锁') {
        if (this.deviceConf && this.deviceConf.delaygj != null) item.delaygj = this.deviceConf.delaygj;
      } else {
        const off = source && source.offtime != null ? Number(source.offtime) : null;
        item.offtime = off !== null && Number.isFinite(off) && off >= 0 ? Math.round(off * 10) / 10 : '';
      }
      lu.push(item);
    }
    if (lockCount === 1) {
      this.toast('互锁模式必须设置两个以上');
      return;
    }
    const deviceName = String(this.data.deviceName || '').trim() || String(this.deviceMeta.devName || '').trim();
    const payloadConf = {
      cat: this.deviceConf && this.deviceConf.cat != null && String(this.deviceConf.cat).trim() !== '' ? String(this.deviceConf.cat) : '0',
      name: deviceName,
      lu
    };
    if (this.deviceConf && this.deviceConf.jy !== undefined && this.deviceConf.jy !== null) payloadConf.jy = this.deviceConf.jy;
    this.setData({ savingNames: true });
    api.saveDevConf({
      prodId: null,
      status: this.deviceStatus || 1,
      shopId: conf.SHOP_ID,
      devId: this.deviceId,
      conf: JSON.stringify(payloadConf)
    }).then(() => {
      for (let i = 0; i < this.channelsRaw.length; i++) this.channelsRaw[i].name = names[i];
      this.deviceConf = Object.assign({}, this.deviceConf, payloadConf, { lu });
      const backPatch = this.data.back.type > 0 && this.channelNameByType(this.data.back.type)
        ? { 'back.channelName': this.channelNameByType(this.data.back.type) } : {};
      const duoPatch = this.data.duo.type > 0 && this.channelNameByType(this.data.duo.type)
        ? { 'duo.channelName': this.channelNameByType(this.data.duo.type) } : {};
      this.setData(Object.assign({
        savingNames: false,
        channelNamesVisible: false,
        channels: this.channelListForData()
      }, backPatch, duoPatch));
      api.storageSet('fgc_settings_dirty', '1');
      this.toast('保存成功！');
    }).catch((err) => {
      this.setData({ savingNames: false });
      this.toast('保存失败：' + ((err && err.message) || '未知错误'));
    });
  },

  collectSection(section, rows) {
    const array = [];
    (rows || []).forEach((row, index) => {
      const item = {
        name: String(row.name || ''),
        type: Number(row.type) || 0
      };
      const delay = parseOptionalNum(row.delay);
      if (delay !== null) item.delay = delay;
      const offTime = parseOptionalNum(row.offtime);
      if (offTime !== null) item.offtime = offTime;
      const allowGuan = row.allowGuan != null ? row.allowGuan : (section === 'stop' || index > 0);
      if (allowGuan && row.guan) item.ud = ['关'];
      array.push(item);
    });
    this.root[section] = array;
    return array;
  },

  buildLu(openVal0, closeVal0, backOffTime, duoOffTime) {
    const existing = this.deviceConf && Array.isArray(this.deviceConf.lu) ? this.deviceConf.lu : [];
    const back = this.root.back || {};
    const duo = this.root.duo || {};
    const backType = Number(back.type) || 0;
    const duoType = Number(duo.type) || 0;
    const lu = [];
    for (const entry of this.channelsRaw) {
      const existingItem = existing[entry.type] && typeof existing[entry.type] === 'object' ? existing[entry.type] : null;
      const keyMode = (existingItem && existingItem.keyMode ? String(existingItem.keyMode).trim() : '') || (entry.type <= 1 ? '点动' : '自锁');
      const item = { keyMode, name: entry.name };
      let offTime = null;
      if (keyMode === '自锁' || keyMode === '点动') {
        const raw = existingItem ? existingItem.offtime : null;
        if (raw !== undefined && raw !== null && raw !== '' && Number.isFinite(Number(raw))) offTime = Number(raw);
      }
      if (entry.type === 0) offTime = openVal0;
      if (entry.type === 1) offTime = closeVal0;
      if (backType > 0 && backType === entry.type) offTime = backOffTime;
      if (duoType > 0 && duoType === entry.type) offTime = duoOffTime;
      if (offTime !== null) item.offtime = offTime;
      lu.push(item);
    }
    return lu;
  },

  buildGjConf(bat) {
    if (bat <= 0) return { freq: 0 };
    let fix = '55';
    if (Math.abs(bat - 12) <= 2) fix = '66';
    if (Math.abs(bat - 5) <= 2) fix = '35';
    return {
      val: 0,
      rap: ['公众号'],
      freqUnit: '小时',
      gtstr: '大于',
      icon: '电量',
      freq: 4320,
      type: 0,
      gt: 0,
      ud: 2,
      silentime: 21600,
      bat,
      fix,
      fat: 34,
      tel: ''
    };
  },

  buildLockSection(mod, val0, val1, sta) {
    return { mod, val0, val1, sta };
  },

  buildSpecialSection(section, offTime) {
    const source = this.root[section] || {};
    const type = Number(source.type) || 0;
    const obj = {
      name: String(source.name || ''),
      type,
      ud: source.ud !== undefined && source.ud !== null ? deepCopy(source.ud) : 1
    };
    if (type > 0) obj.offtime = offTime;
    return obj;
  },

  calculateHodesec(qidong) {
    let total = 0;
    (qidong || []).forEach((item) => {
      if (item.offtime != null && Number.isFinite(Number(item.offtime))) total += Number(item.offtime);
      if (item.delay != null && Number.isFinite(Number(item.delay))) total += Number(item.delay);
    });
    return Math.round(total * 100) / 100;
  },

  onSave() {
    if (this.data.saving) return;
    if (!this.root || !this.scnData) {
      this.toast('配置尚未加载完成');
      return;
    }
    const qidong = this.collectSection('qidongList', this.data.qidongRows);
    const stop = this.collectSection('stop', this.data.stopRows);
    const kong = this.collectSection('kong', this.data.kongRows);
    if (qidong.length > 5) {
      this.toast('启动最多设置5条！');
      return;
    }
    if (stop.length > 2) {
      this.toast('熄火最多设置2条！');
      return;
    }
    const open = this.root.open || {};
    const openVal0 = Math.max(0.5, parseNum(this.data.open.val0, 0.8));
    const openVal1 = parseNum(this.data.open.val1, 3);
    const openMod = Number(this.data.open.mod) === 0 ? 0 : 1;
    const openSta = this.data.open.window ? ['开窗'] : [];
    this.root.open = this.buildLockSection(openMod, openVal0, openVal1, openSta);

    const closeVal0 = Math.max(0.5, parseNum(this.data.close.val0, 0.8));
    const closeVal1 = parseNum(this.data.close.val1, 3);
    const closeMod = Number(this.data.close.mod) === 0 ? 0 : 1;
    const closeSta = this.data.close.window ? ['关窗'] : [];
    this.root.close = this.buildLockSection(closeMod, closeVal0, closeVal1, closeSta);

    const backOffTime = parseNum(this.data.back.offtime, 0.5);
    const duoOffTime = parseNum(this.data.duo.offtime, 0.5);
    const back = this.root.back || {};
    back.name = this.data.back.channelName || '';
    back.type = Number(this.data.back.type) || 0;
    if (back.type > 0) back.offtime = backOffTime;
    else delete back.offtime;
    this.root.back = back;

    const duo = this.root.duo || {};
    duo.name = this.data.duo.channelName || '';
    duo.type = Number(this.data.duo.type) || 0;
    if (duo.type > 0) duo.offtime = duoOffTime;
    else delete duo.offtime;
    this.root.duo = duo;

    const bat = parseNum(this.data.bat, 12);
    this.root.bat = bat;
    const btns = this.root.btns || {};
    const nameMap = {
      qidong: this.data.qidongName,
      xihuo: this.data.xihuoName,
      open: this.data.open.name,
      close: this.data.close.name,
      back: this.data.back.name,
      duo: this.data.duo.name,
      kong: this.data.kongName
    };
    Object.keys(nameMap).forEach((key) => {
      let entry = btns[key];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) entry = { show: 1 };
      const value = String(nameMap[key] == null ? '' : nameMap[key]).trim();
      if (value) entry.name = value;
      else if (!entry.name) entry.name = key;
      if (entry.show === undefined) entry.show = 1;
      const sceneFieldMap = {
        qidong: ['qidongSceneId', 'qidongSceneName'],
        xihuo: ['xihuoSceneId', 'xihuoSceneName'],
        open: ['openSceneId', 'openSceneName'],
        close: ['closeSceneId', 'closeSceneName']
      };
      if (sceneFieldMap[key]) {
        const fields = sceneFieldMap[key];
        const sceneId = this.data[fields[0]];
        const sceneName = this.data[fields[1]];
        if (sceneId) {
          entry.sceneJobid = String(sceneId);
          entry.sceneName = String(sceneName || '').trim() || ('场景 ' + sceneId);
        } else {
          delete entry.sceneJobid;
          delete entry.sceneName;
        }
      }
      btns[key] = entry;
    });
    this.root.btns = btns;
    this.root.blelong = !!this.data.lockPowerCut;
    this.root.hodesec = this.calculateHodesec(qidong);

    const deviceName = String(this.data.deviceName || '').trim() || String(this.deviceMeta.devName || '').trim();
    const lu = this.buildLu(openVal0, closeVal0, backOffTime, duoOffTime);
    const gjConf = this.buildGjConf(bat);
    const confPayload = { lu, name: deviceName, gjConf };
    const scnConfPayload = {
      qidongList: qidong,
      stop,
      open: this.root.open,
      close: this.root.close,
      back: this.buildSpecialSection('back', backOffTime),
      duo: this.buildSpecialSection('duo', duoOffTime),
      kong,
      bat,
      hodesec: this.root.hodesec,
      btns: deepCopy(btns),
      blelong: this.root.blelong
    };
    this.setData({ saving: true });
    api.saveConf({
      targetId: this.deviceId,
      conf: JSON.stringify(confPayload),
      shopId: conf.SHOP_ID,
      scnName: deviceName,
      scnConf: JSON.stringify(scnConfPayload)
    }).then(() => {
      this.root = scnConfPayload;
      this.deviceConf = Object.assign({}, this.deviceConf, { lu, name: deviceName, gjConf });
      this.scnData.dev.conf = JSON.stringify(this.deviceConf);
      api.storageSet(conf.STORAGE.lockPowerCut(this.deviceId), this.data.lockPowerCut ? '1' : '0');
      api.storageSet('fgc_settings_dirty', '1');
      this.setData({ saving: false, deviceName });
      this.toast('保存成功！');
    }).catch((err) => {
      this.setData({ saving: false });
      this.toast('保存失败：' + ((err && err.message) || '未知错误'));
    });
  },

  onLockPowerCutChange(e) {
    const enabled = !!e.detail.value;
    const previous = this.data.lockPowerCut;
    this.setData({ lockPowerCut: enabled });
    if (this.deviceId) {
      api.storageSet(conf.STORAGE.lockPowerCut(this.deviceId), enabled ? '1' : '0');
    }
    if (this.root) this.root.blelong = enabled;
    if (this.deviceStatus !== 1) return;
    this.publishSignal((controller) => controller.setKeyPowerCut(enabled)).catch((err) => {
      this.setData({ lockPowerCut: previous });
      if (this.root) this.root.blelong = previous;
      if (this.deviceId) api.storageSet(conf.STORAGE.lockPowerCut(this.deviceId), previous ? '1' : '0');
      this.toast('关锁断电设置失败：' + ((err && err.message) || '未知错误'));
    });
  },

  confirmRemote(reset) {
    if (this.deviceStatus !== 1) {
      this.toast('设备未在线！');
      return;
    }
    const actionName = reset ? '复位' : '重启';
    wx.showModal({
      title: '确定执行' + actionName + '操作？',
      content: '请确认车辆处于安全状态后再执行。',
      confirmText: '确定',
      confirmColor: '#E5484D',
      success: (res) => {
        if (res.confirm) this.performRemote(reset);
      }
    });
  },

  onRemoteReset() {
    this.confirmRemote(true);
  },

  onRemoteReboot() {
    this.confirmRemote(false);
  },

  performRemote(reset) {
    this.toast('正在下发指令…');
    this.publishSignal((controller) => {
      if (reset) controller.resetDevice();
      else controller.reboot();
    }).then(() => {
      this.toast('下发完成，请等待5-8秒');
    }).catch((err) => {
      this.toast((err && err.message) || '指令下发失败');
    });
  },

  publishSignal(action) {
    return new Promise((resolve, reject) => {
      if (!this.scnData || !this.scnData.dev) {
        reject(new Error('设备信息缺失'));
        return;
      }
      const topic = this.scnData.tps && this.scnData.tps.pub ? String(this.scnData.tps.pub).trim() : '';
      if (!topic) {
        reject(new Error('设备主题缺失'));
        return;
      }
      const device = this.scnData.dev;
      const session = api.getSession();
      const userCode = session && session.user && session.user.code != null ? String(session.user.code) : '';
      const runtime = {
        deviceCode: device.code == null ? '' : String(device.code),
        publishTopic: topic,
        controlSid: conf.DEFAULT_SID,
        userCode
      };
      const mqtt = new MiniMqtt(conf.MQTT_URL, conf.MQTT_USERNAME, conf.MQTT_PASSWORD, () => {});
      let settled = false;
      let timer = null;
      const finish = (err) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try {
          mqtt.disconnect();
        } catch (ignored) {
        }
        if (err) reject(err);
        else resolve();
      };
      timer = setTimeout(() => finish(new Error('MQTT 连接超时')), 12000);
      mqtt.onConnected = () => {
        try {
          const controller = new proto.RelayController((t, p) => mqtt.publish(t, p), runtime, () => {}, () => true);
          action(controller);
          setTimeout(() => finish(null), 600);
        } catch (err) {
          finish(err);
        }
      };
      mqtt.start();
    });
  },

  onOpenGuide() {
    const prodCode = this.deviceMeta && this.deviceMeta.prodCode ? String(this.deviceMeta.prodCode) : '';
    const articleId = articleIdFor(prodCode);
    wx.showLoading({ title: '加载中', mask: true });
    api.showArticle(articleId).then((article) => {
      wx.hideLoading();
      const title = article && article.title ? String(article.title) : '操作说明';
      const content = stripHtml(article && article.content ? article.content : '');
      this.setData({
        guideVisible: true,
        guideTitle: title,
        guideText: content || '暂无操作说明'
      });
    }).catch((err) => {
      wx.hideLoading();
      this.toast('操作说明加载失败：' + ((err && err.message) || '未知错误'));
    });
  },

  closeGuide() {
    this.setData({ guideVisible: false });
  },

  onOpenLog() {
    const raw = api.storageGet('fgc_logs', []);
    const logs = Array.isArray(raw) ? raw : [];
    this.setData({ showLog: true, logText: logs.join('\n') });
  },

  onCloseLog() {
    this.setData({ showLog: false });
  },

  noop() {},

  toast(title) {
    wx.showToast({ title: String(title), icon: 'none', duration: 1800 });
  }
});

