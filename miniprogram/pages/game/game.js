/**
 * game.js - 游戏主页面
 * 
 * 该页面负责游戏模式选择和用户状态管理：
 * 1. 显示用户身份等级
 * 2. 提供多种游戏模式入口（随机匹配、单人模式、好友对战）
 * 3. 处理用户身份验证和跳转逻辑
 * 
 * @module pages/game
 */

const app = getApp();

Page({
  /**
   * 页面的初始数据
   * @property {Object} data - 页面数据对象
   * @property {Object} data.userInfo - 用户基本信息
   * @property {string} data.identityLevel - 用户身份等级（beginner-初级, intermediate-中级, advanced-高级, expert-专家级）
   * @property {string} data.identityText - 用于显示的身份等级文本
   * @property {boolean} data.isProcessing - 防止重复操作的标志位
   */
  data: {
    userInfo: {},
    identityLevel: '', // 'beginner', 'intermediate', 'advanced', 'expert'
    identityText: '', // 用于显示的身份文本
    isProcessing: false, // 防止重复点击
  },

  /**
   * 生命周期函数--监听页面加载
   * 
   * @function onLoad
   * @param {Object} options - 页面参数
   * @description
   * 页面初始化时：
   * 1. 加载用户档案
   * 2. 验证用户登录状态
   * @memberof pages/game
   */
  onLoad(options) {
    this.loadUserProfile();
  },

  /**
   * 生命周期函数--监听页面显示
   * 
   * @function onShow
   * @description
   * 每次页面显示时：
   * 1. 刷新用户档案
   * 2. 确保显示最新的用户状态
   * @memberof pages/game
   */
  onShow() {
    // 确保用户信息是最新的
    this.loadUserProfile();
  },

  /**
   * 加载用户档案信息
   * 
   * @function loadUserProfile
   * @description
   * 数据加载流程：
   * 1. 优先从全局状态获取用户信息
   * 2. 如果全局状态为空，尝试从本地存储获取
   * 3. 验证用户身份等级
   * 4. 更新页面显示
   * 
   * 异常处理：
   * - 用户信息缺失：提示并跳转到登录页
   * - 身份等级缺失：提示并跳转到登录页
   * 
   * @memberof pages/game
   */
  loadUserProfile() {
    const profile = app.globalData.userInfo || wx.getStorageSync('userInfo');
    if (profile && profile.identityLevel) {
      this.setData({
        userInfo: profile,
        identityLevel: profile.identityLevel,
        identityText: this.mapIdentityToText(profile.identityLevel)
      });
    } else {
      // 理论上用户在进入此页面前，必须已完成登录和身份选择
      // 此处做一个保险，如果拿不到用户信息，提示并尝试跳转到首页进行登录流程
      wx.showModal({
        title: '提示',
        content: '无法获取用户信息，请重新登录。',
        showCancel: false,
        success: () => {
          wx.reLaunch({
            url: '/pages/index/index' // 跳转到项目首页
          });
        }
      });
    }
  },

  /**
   * 将身份等级代码映射为用户可读文本
   * 
   * @function mapIdentityToText
   * @param {string} level - 身份等级代码
   * @returns {string} 对应的中文描述文本
   * @description
   * 映射关系：
   * - beginner -> 初级
   * - intermediate -> 中级
   * - advanced -> 高级
   * - expert -> 专家级
   * @memberof pages/game
   */
  mapIdentityToText(level) {
    const map = {
      'beginner': '初级',
      'intermediate': '中级',
      'advanced': '高级',
      'expert': '专家级'
    };
    return map[level] || '未知等级';
  },

  /**
   * 处理随机匹配按钮点击事件
   * 
   * @function onStartRandomMatch
   * @description
   * 处理流程：
   * 1. 验证用户身份等级
   * 2. 跳转到匹配页面
   * 3. 传递身份等级参数
   * 
   * 错误处理：
   * - 身份未选择：显示提示信息
   * @memberof pages/game
   */
  onStartRandomMatch() {
    if (!this.data.identityLevel) {
        wx.showToast({ title: '请先选择身份', icon: 'none' });
        return;
    }
    // 跳转到专门的匹配等待页面，并传递身份等级
    wx.navigateTo({
      url: `/pages/matching/matching?identityLevel=${this.data.identityLevel}`,
    });
  },

  /**
   * 处理单人模式按钮点击事件
   * 
   * @function onStartSinglePlayerMode
   * @description
   * 处理流程：
   * 1. 验证用户身份等级
   * 2. 跳转到单人游戏页面
   * 3. 传递身份等级参数
   * 
   * 错误处理：
   * - 身份未选择：显示提示信息
   * @memberof pages/game
   */
  onStartSinglePlayerMode() {
    if (!this.data.identityLevel) {
        wx.showToast({ title: '请先选择身份', icon: 'none' });
        return;
    }
    // 跳转到单人游戏选择页面，传递身份等级
    wx.navigateTo({
      url: `/pages/singleplayergame/singleplayergame?identityLevel=${this.data.identityLevel}`
    });
  },

  /**
   * 处理好友对战按钮点击事件
   * 
   * @function onStartFriendBattle
   * @description
   * 处理流程：
   * 1. 验证用户身份等级
   * 2. 跳转到房间创建页面
   * 
   * 错误处理：
   * - 身份未选择：显示提示信息
   * @memberof pages/game
   */
  onStartFriendBattle() {
    if (!this.data.identityLevel) {
        wx.showToast({ title: '请先选择身份', icon: 'none' });
        return;
    }
    // 作为房主进入房间页，后续逻辑由 room 页面处理
    wx.navigateTo({
      url: '/pages/room/room'
    });
  },
  
});