const conf = require('../../utils/config');
const api = require('../../utils/api');

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const FREQ_UNITS = [{ label: '分钟', code: 3 }, { label: '小时', code: 4 }];
const OPEN_UNITS = [{ label: '秒', code: 2 }, { label: '分钟', code: 3 }, { label: '小时', code: 4 }];
const CLOSE_UNITS = [{ label: '分钟', code: 3 }, { label: '小时', code: 4 }];

function todayString() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
}

function parseWval(text) {
  const list = String(text || '').split(',').map((item) => item.trim()).filter(Boolean);
  return WEEK_LABELS.map((label) => list.indexOf(label) >= 0);
}

function wvalFromWeekdays(weekdays) {
  return WEEK_LABELS.filter((_, index) => weekdays[index]).join(',');
}

function unitIndex(units, code) {
  const index = units.findIndex((item) => item.code === Number(code));
  return index >= 0 ? index : 0;
}

function hhmm(text) {
  const raw = String(text || '');
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

Page({
  data: {
    statusBarHeight: 20,
    autoId: '',
    scnId: '',
    scnName: '',
    loading: false,
    saving: false,
    error: '',
    planName: '',
    type: 0,
    weekLabels: WEEK_LABELS,
    timeMode: 1,
    date: todayString(),
    time: '08:00',
    weekdays: [false, false, false, false, false, false, false],
    cycleMode: 0,
    spanStart: '08:00',
    spanEnd: '18:00',
    freq: '30',
    freqUnitIndex: 0,
    freqUnitLabel: FREQ_UNITS[0].label,
    freqUnits: FREQ_UNITS,
    openDur: '10',
    openUnitIndex: 1,
    openUnitLabel: OPEN_UNITS[1].label,
    openUnits: OPEN_UNITS,
    closeDur: '10',
    closeUnitIndex: 0,
    closeUnitLabel: CLOSE_UNITS[0].label,
    closeUnits: CLOSE_UNITS,
    loopStart: '08:00',
    loopEnd: '18:00',
    showTestModal: false,
    testTimes: []
  },

  onLoad(options) {
    const info = wx.getSystemInfoSync();
    const autoId = String(options && options.autoId ? options.autoId : '');
    const scnId = String(options && options.id ? options.id : '');
    const scnName = options && options.name ? decodeURIComponent(options.name) : '';
    const type = Number(options && options.type ? options.type : 0);
    this.setData({
      statusBarHeight: info.statusBarHeight || 20,
      autoId,
      scnId,
      scnName,
      type: [0, 1, 2].indexOf(type) >= 0 ? type : 0
    });
    if (autoId) this.loadPlan();
  },

  onBack() {
    wx.navigateBack({ delta: 1 });
  },

  noop() {},

  loadPlan() {
    this.setData({ loading: true, error: '' });
    api.getPlan({ autoId: this.data.autoId }).then((plan) => {
      if (!plan) {
        this.setData({ loading: false, error: '计划不存在' });
        return;
      }
      const type = Number(plan.type);
      const cycle = Number(plan.cycle);
      const time = String(plan.time || '');
      const next = {
        loading: false,
        planName: String(plan.planName || ''),
        scnId: plan.planId != null ? String(plan.planId) : this.data.scnId,
        scnName: plan.scnName || this.data.scnName,
        type: [0, 1, 2].indexOf(type) >= 0 ? type : 0,
        weekdays: parseWval(plan.wval)
      };
      if (next.type === 0) {
        if (cycle === 5) {
          next.timeMode = 1;
          next.time = hhmm(time) || '08:00';
        } else if (cycle === 6) {
          next.timeMode = 2;
          next.time = hhmm(time) || '08:00';
        } else {
          next.timeMode = 0;
          const parts = time.split(' ');
          next.date = parts[0] || todayString();
          next.time = hhmm(parts[1]) || '08:00';
        }
      } else if (next.type === 1) {
        next.cycleMode = cycle === 6 ? 1 : 0;
        const span = time.split('-');
        next.spanStart = hhmm(span[0]) || '08:00';
        next.spanEnd = hhmm(span[1]) || '18:00';
        next.freq = String(plan.freq != null ? plan.freq : '30');
        next.freqUnitIndex = unitIndex(FREQ_UNITS, plan.unit);
        next.freqUnitLabel = (FREQ_UNITS[next.freqUnitIndex] || FREQ_UNITS[0]).label;
      } else {
        next.cycleMode = cycle === 6 ? 1 : 0;
        const span = time.split('-');
        next.loopStart = hhmm(span[0]) || '08:00';
        next.loopEnd = hhmm(span[1]) || '18:00';
        const s1 = String(plan.s1 || '').split(',');
        const s2 = String(plan.s2 || '').split(',');
        next.openDur = s1[0] || '10';
        next.openUnitIndex = unitIndex(OPEN_UNITS, s1[1]);
        next.openUnitLabel = (OPEN_UNITS[next.openUnitIndex] || OPEN_UNITS[0]).label;
        next.closeDur = s2[0] || '10';
        next.closeUnitIndex = unitIndex(CLOSE_UNITS, s2[1]);
        next.closeUnitLabel = (CLOSE_UNITS[next.closeUnitIndex] || CLOSE_UNITS[0]).label;
      }
      this.setData(next);
    }).catch((err) => {
      this.setData({ loading: false, error: (err && err.message) || '加载计划失败' });
    });
  },

  onPlanNameInput(e) {
    this.setData({ planName: e.detail.value });
  },

  onTypeTap(e) {
    const type = Number(e.currentTarget.dataset.type);
    if (type === this.data.type) return;
    this.setData({ type });
  },

  onTimeModeTap(e) {
    this.setData({ timeMode: Number(e.currentTarget.dataset.mode) });
  },

  onCycleModeTap(e) {
    this.setData({ cycleMode: Number(e.currentTarget.dataset.mode) });
  },

  onWeekdayTap(e) {
    const index = Number(e.currentTarget.dataset.index);
    const weekdays = this.data.weekdays.slice();
    weekdays[index] = !weekdays[index];
    this.setData({ weekdays });
  },

  onDateChange(e) {
    this.setData({ date: e.detail.value });
  },

  onTimeChange(e) {
    this.setData({ time: e.detail.value });
  },

  onSpanStartChange(e) {
    this.setData({ spanStart: e.detail.value });
  },

  onSpanEndChange(e) {
    this.setData({ spanEnd: e.detail.value });
  },

  onLoopStartChange(e) {
    this.setData({ loopStart: e.detail.value });
  },

  onLoopEndChange(e) {
    this.setData({ loopEnd: e.detail.value });
  },

  onFreqInput(e) {
    this.setData({ freq: e.detail.value });
  },

  onFreqUnitChange(e) {
    const index = Number(e.detail.value);
    this.setData({
      freqUnitIndex: index,
      freqUnitLabel: (FREQ_UNITS[index] || FREQ_UNITS[0]).label
    });
  },

  onOpenDurInput(e) {
    this.setData({ openDur: e.detail.value });
  },

  onOpenUnitChange(e) {
    const index = Number(e.detail.value);
    this.setData({
      openUnitIndex: index,
      openUnitLabel: (OPEN_UNITS[index] || OPEN_UNITS[0]).label
    });
  },

  onCloseDurInput(e) {
    this.setData({ closeDur: e.detail.value });
  },

  onCloseUnitChange(e) {
    const index = Number(e.detail.value);
    this.setData({
      closeUnitIndex: index,
      closeUnitLabel: (CLOSE_UNITS[index] || CLOSE_UNITS[0]).label
    });
  },

  buildParams() {
    const planName = String(this.data.planName || '').trim();
    if (!planName) throw new Error('请输入计划名称');
    if (!this.data.scnId) throw new Error('缺少关联场景');
    const type = Number(this.data.type);
    const params = {
      autoId: this.data.autoId || '',
      planId: this.data.scnId,
      planName,
      mode: 2,
      type,
      time: '',
      shopId: conf.SHOP_ID
    };
    if (type === 0) {
      if (this.data.timeMode === 0) {
        params.mode = 1;
        params.time = this.data.date + ' ' + this.data.time + ':00';
      } else if (this.data.timeMode === 1) {
        params.cycle = 5;
        params.time = this.data.time + ':00';
      } else {
        const wval = wvalFromWeekdays(this.data.weekdays);
        if (!wval) throw new Error('请选择每周重复日期');
        params.cycle = 6;
        params.wval = wval;
        params.time = this.data.time + ':00';
      }
    } else if (type === 1) {
      const cycleMode = this.data.cycleMode;
      if (cycleMode === 1) {
        const wval = wvalFromWeekdays(this.data.weekdays);
        if (!wval) throw new Error('请选择每周重复日期');
        params.cycle = 6;
        params.wval = wval;
      } else {
        params.cycle = 5;
      }
      if (!this.data.spanStart || !this.data.spanEnd) throw new Error('请选择执行时间段');
      if (this.data.spanStart >= this.data.spanEnd) throw new Error('结束时间需晚于开始时间');
      if (this.data.spanStart.slice(0, 2) !== this.data.spanEnd.slice(0, 2) &&
        (this.data.spanStart.slice(3, 5) !== '00' || this.data.spanEnd.slice(3, 5) !== '00')) {
        throw new Error('固定频率不支持非整点的跨小时时间段');
      }
      const freq = Number(this.data.freq);
      if (!Number.isFinite(freq) || freq <= 0) throw new Error('请输入正确的执行频率');
      const unit = FREQ_UNITS[this.data.freqUnitIndex] || FREQ_UNITS[0];
      params.time = this.data.spanStart + ':00-' + this.data.spanEnd + ':00';
      params.unit = unit.code;
      params.freq = Math.round(freq);
    } else {
      const cycleMode = this.data.cycleMode;
      if (cycleMode === 1) {
        const wval = wvalFromWeekdays(this.data.weekdays);
        if (!wval) throw new Error('请选择每周重复日期');
        params.cycle = 6;
        params.wval = wval;
      } else {
        params.cycle = 5;
      }
      if (!this.data.loopStart || !this.data.loopEnd) throw new Error('请选择循环时间段');
      if (this.data.loopStart >= this.data.loopEnd) throw new Error('结束时间需晚于开始时间');
      const s1 = Number(this.data.openDur);
      const s2 = Number(this.data.closeDur);
      if (!Number.isFinite(s1) || s1 <= 0 || !Number.isFinite(s2) || s2 <= 0) {
        throw new Error('请输入正确的开/关时长');
      }
      const s1u = (OPEN_UNITS[this.data.openUnitIndex] || OPEN_UNITS[0]).code;
      const s2u = (CLOSE_UNITS[this.data.closeUnitIndex] || CLOSE_UNITS[0]).code;
      if (s1u === 2 && s1 >= 10) throw new Error('开启时长不能超过10秒');
      if (s1u === 3 && s1 > 720) throw new Error('开启时长不能超过720分钟');
      if (s1u === 4 && s1 > 12) throw new Error('开启时长不能超过12小时');
      if (s2u === 3 && s2 > 720) throw new Error('关闭时长不能超过720分钟');
      if (s2u === 4 && s2 > 12) throw new Error('关闭时长不能超过12小时');
      params.time = this.data.loopStart + ':00-' + this.data.loopEnd + ':00';
      params.s1 = Math.round(s1) + ',' + s1u;
      params.s2 = Math.round(s2) + ',' + s2u;
    }
    return params;
  },

  onTest() {
    let params;
    try {
      params = this.buildParams();
    } catch (err) {
      wx.showToast({ title: err.message || '请完善计划配置', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '计算中…', mask: true });
    api.testCron(params).then((data) => {
      wx.hideLoading();
      let times = [];
      if (Array.isArray(data)) times = data;
      else if (data && Array.isArray(data.list)) times = data.list;
      else if (data && Array.isArray(data.times)) times = data.times;
      else if (typeof data === 'string') times = [data];
      this.setData({
        showTestModal: true,
        testTimes: times.length ? times : ['暂无执行时间']
      });
    }).catch((err) => {
      wx.hideLoading();
      wx.showToast({ title: (err && err.message) || '测试失败', icon: 'none' });
    });
  },

  closeTestModal() {
    this.setData({ showTestModal: false });
  },

  onSave() {
    if (this.data.saving) return;
    let params;
    try {
      params = this.buildParams();
    } catch (err) {
      wx.showToast({ title: err.message || '请完善计划配置', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    api.savePlan(params).then(() => {
      this.setData({ saving: false });
      wx.showToast({ title: '已保存', icon: 'none' });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 300);
    }).catch((err) => {
      this.setData({ saving: false });
      wx.showToast({ title: (err && err.message) || '保存失败', icon: 'none' });
    });
  }
});
