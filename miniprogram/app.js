App({
  onLaunch() {
    // 初始化云开发
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
      return
    }
    
    wx.cloud.init({
      env: 'your-cloud-env-id', // 已脱敏：请替换为自己的云开发环境ID
      traceUser: true,
    })
    
    // 检查用户登录状态
    this.checkUserStatus()
  },
  
  globalData: {
    userInfo: null,
    token: null,
    identityLevel: null,
    isNewUser: false
  },
  
  checkUserStatus() {
    const token = wx.getStorageSync('token')
    const userInfo = wx.getStorageSync('userInfo')
    
    if (token && userInfo) {
      this.globalData.token = token
      this.globalData.userInfo = userInfo
      this.globalData.identityLevel = userInfo.identityLevel
    }
  }
})
