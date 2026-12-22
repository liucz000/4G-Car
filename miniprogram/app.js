App({
  globalData: {},
  onLaunch() {
    try {
      wx.setKeepScreenOn({ keepScreenOn: false });
    } catch (ignored) {
    }
  }
});
