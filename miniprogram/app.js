const conf = require('./utils/config');

App({
  globalData: {},
  onLaunch() {
    try {
      if (wx.cloud) {
        wx.cloud.init({ env: conf.CLOUD_ENV, traceUser: true });
      }
    } catch (ignored) {
    }
    try {
      wx.setKeepScreenOn({ keepScreenOn: false });
    } catch (ignored) {
    }
  }
});
