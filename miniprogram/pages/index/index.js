/**
 * index.js - 用户登录与信息设置页面
 * 
 * 该页面负责处理用户的初始登录流程，包括：
 * 1. 头像选择与上传
 * 2. 昵称设置
 * 3. 用户信息的云端同步
 * 4. 登录状态管理
 * 
 * @module pages/index
 */

const app = getApp();

Page({
  /**
   * 页面的初始数据
   * @property {string} avatarUrl - 用户头像URL，可以是临时文件路径或云文件ID
   * @property {string} nickName - 用户昵称
   * @property {boolean} isAvatarChosen - 标记用户是否选择了新头像
   * @property {string} finalAvatarFileID - 已上传到云存储的头像文件ID
   * @property {boolean} loading - 页面加载状态标记
   */
  data: {
    avatarUrl: '',          // 用于展示的头像URL（可以是本地临时路径或云文件ID）
    nickName: '',           
    isAvatarChosen: false,  // 标记用户是否新选了头像
    finalAvatarFileID: '',  // 用于存储上传成功后的云文件ID
    loading: false
  },

  /**
   * 生命周期函数--监听页面加载
   * 
   * 页面加载时从本地缓存获取用户信息：
   * 1. 读取本地存储的用户信息
   * 2. 如果存在缓存信息，更新页面显示
   * 3. 将缓存的头像URL同时保存为finalAvatarFileID
   * 
   * @function onLoad
   * @memberof pages/index
   */
  onLoad() {
    // 页面加载时，尝试获取缓存的用户信息进行展示
    const cachedUserInfo = wx.getStorageSync('userInfo');
    if (cachedUserInfo) {
      this.setData({
        avatarUrl: cachedUserInfo.avatarUrl,
        nickName: cachedUserInfo.nickName,
        // 如果缓存里有头像，就把它也存到 finalAvatarFileID，因为这很可能是一个云文件ID
        finalAvatarFileID: cachedUserInfo.avatarUrl 
      });
    }
  },
  
  /**
   * 响应用户选择头像的事件，并立即上传
   * 
   * 该函数实现了以下功能：
   * 1. 获取用户选择的头像临时文件
   * 2. 立即将头像上传到云存储
   * 3. 更新界面显示
   * 4. 错误处理和状态恢复
   * 
   * @async
   * @function onChooseAvatar
   * @param {Object} e - 事件对象，包含用户选择的头像信息
   * @param {string} e.detail.avatarUrl - 临时文件路径
   * @memberof pages/index
   */
  async onChooseAvatar(e) {
    const { avatarUrl } = e.detail; // 这是本地临时路径
    
    // 1. 先在界面上展示新选择的头像
    this.setData({
      avatarUrl, // 临时路径可以直接在 <image> 中显示
      loading: true // 开始显示加载状态
    });
    wx.showLoading({ title: '头像上传中...' });

    try {
      // 2. 立即上传文件
      const uploadRes = await wx.cloud.uploadFile({
        // 使用 openId 可以确保路径唯一性，如果此时还没有，就用时间戳
        cloudPath: `user_avatars/${app.globalData.openId || Date.now()}-${Math.floor(Math.random()*1000)}.png`,
        filePath: avatarUrl, // 使用刚刚获取的临时路径
      });

      // 3. 上传成功后，保存云文件的 FileID
      console.log('头像上传成功, FileID:', uploadRes.fileID);
      this.setData({
        finalAvatarFileID: uploadRes.fileID, // 保存最终要存入数据库的 FileID
        isAvatarChosen: true, // 标记已选择新头像
      });
      wx.hideLoading();

    } catch (err) {
      console.error('头像上传失败', err);
      wx.hideLoading();
      wx.showToast({ title: '头像上传失败', icon: 'error' });
      // 上传失败了，可以把头像重置回原来的样子
      const cachedUserInfo = wx.getStorageSync('userInfo');
      this.setData({
        avatarUrl: cachedUserInfo ? cachedUserInfo.avatarUrl : ''
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  /**
   * 响应用户输入/选择昵称的事件
   * 
   * 实时更新用户输入的昵称到页面数据中
   * 
   * @function onNicknameInput
   * @param {Object} e - 输入事件对象
   * @param {Object} e.detail - 事件详情
   * @param {string} e.detail.value - 用户输入的昵称值
   * @memberof pages/index
   */
  onNicknameInput(e) {
    this.setData({
      nickName: e.detail.value
    });
  },

  /**
   * 最终的登录处理函数
   * 
   * 该函数实现完整的登录流程：
   * 1. 输入验证（昵称和头像）
   * 2. 调用登录云函数
   * 3. 更新本地存储和全局状态
   * 4. 根据用户状态跳转到相应页面
   * 
   * 错误处理：
   * - 输入验证失败：提示用户完善信息
   * - 云函数调用失败：显示错误信息
   * - 网络异常：提示重试
   * 
   * @async
   * @function handleLogin
   * @throws {Error} 当云函数调用失败时抛出错误
   * @memberof pages/index
   */
  async handleLogin() {
    if (this.data.loading) return;
    if (!this.data.nickName) {
      wx.showToast({ title: '请输入或选择昵称', icon: 'none' });
      return;
    }
    // 校验条件改为 finalAvatarFileID
    if (!this.data.finalAvatarFileID) {
      wx.showToast({ title: '请选择一个头像', icon: 'none' });
      return;
    }

    this.setData({ loading: true });

    try {
      // 直接使用已经上传好的 FileID
      const finalAvatarUrl = this.data.finalAvatarFileID;
      
      const loginRes = await wx.cloud.callFunction({
        name: 'login',
        data: {
          userInfo: {
            nickName: this.data.nickName,
            avatarUrl: finalAvatarUrl
          }
        }
      });
      
      if (!loginRes.result.success) {
        throw new Error(loginRes.result.error || '云函数登录失败');
      }

      const { isNewUser, profile } = loginRes.result;
      
      // 更新全局和本地缓存
      app.globalData.userInfo = profile;
      wx.setStorageSync('userInfo', profile);
      
      // 跳转
      if (isNewUser || !profile.identityLevel) {
        wx.redirectTo({ url: '/pages/identity/identity' });
      } else {
        wx.switchTab({ url: '/pages/game/game' });
      }

    } catch (error) {
      console.error('登录全流程失败:', error);
      wx.showToast({ title: error.message || '登录失败，请重试', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  }
});