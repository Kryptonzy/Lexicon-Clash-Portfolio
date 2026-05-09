/**
 * profile.js - 用户档案页面
 * 
 * 该页面负责展示用户的个人信息和游戏统计数据：
 * 1. 显示用户基本信息（头像、昵称、身份等级）
 * 2. 展示游戏统计数据（对战次数、胜率等）
 * 3. 提供战绩查看功能
 * 4. 提供身份修改入口
 * 
 * @module pages/profile
 */

const app = getApp();

Page({
  /**
   * 页面的初始数据
   * @property {Object} userInfo - 用户基本信息
   * @property {string} identityText - 用户身份的显示文本
   * @property {Object} stats - 用户游戏统计数据
   * @property {number} stats.matchesPlayed - 总对战次数
   * @property {number} stats.winRate - 胜率
   * @property {number} stats.winStreak - 最长连胜
   * @property {number} stats.totalWins - 总胜利次数
   * @property {number} stats.totalLosses - 总失败次数
   * @property {number} stats.currentStreak - 当前连胜次数
   * @property {boolean} isLoading - 页面加载状态
   */
  data: {
    userInfo: {},
    identityText: '',
    stats: {
      matchesPlayed: 0,
      winRate: 0,
      winStreak: 0,
      totalWins: 0,
      totalLosses: 0,
      currentStreak: 0
    },
    isLoading: false
  },

  /**
   * 生命周期函数--监听页面显示
   * 每次页面显示时加载最新的用户信息和统计数据
   * 
   * @function onShow
   * @memberof pages/profile
   */
  onShow() {
    this.loadUserProfile();
    this.loadUserStats(); // 加载真实统计数据
  },

  /**
   * 从全局或缓存加载用户资料
   * 优先从全局数据获取，如果没有则使用本地存储
   * 如果用户信息不存在则跳转到首页
   * 
   * @function loadUserProfile
   * @memberof pages/profile
   */
  loadUserProfile() {
    const profile = app.globalData.userInfo || wx.getStorageSync('userInfo');
    if (profile && profile.identityLevel) {
      this.setData({
        userInfo: profile,
        identityText: this.mapIdentityToText(profile.identityLevel)
      });
    } else {
      wx.reLaunch({ url: '/pages/index/index' });
    }
  },

  /**
   * 从服务器加载用户游戏统计数据
   * 
   * 通过云函数获取用户的游戏统计信息：
   * - 总对战次数
   * - 胜率
   * - 连胜记录
   * - 胜负场次
   * 
   * @async
   * @function loadUserStats
   * @memberof pages/profile
   * @throws {Error} 当用户ID不存在时抛出错误
   */
  async loadUserStats() {
    if (!this.data.userInfo._id) {
      console.error('用户ID不存在');
      return;
    }

    this.setData({ isLoading: true });

    try {
      console.log('开始加载用户战绩:', this.data.userInfo._id);
      
      const res = await wx.cloud.callFunction({
        name: 'profile',
        data: {
          action: 'getUserStats',
          userId: this.data.userInfo._id
        }
      });

      console.log('战绩数据返回:', res.result);

      if (res.result && res.result.success) {
        const stats = res.result.stats;
        
        // 计算胜率
        const winRate = stats.matchesPlayed > 0 
          ? Math.round((stats.totalWins / stats.matchesPlayed) * 100) 
          : 0;

        this.setData({
          stats: {
            matchesPlayed: stats.matchesPlayed || 0,
            winRate: winRate,
            winStreak: stats.maxWinStreak || 0,
            totalWins: stats.totalWins || 0,
            totalLosses: stats.totalLosses || 0,
            currentStreak: stats.currentWinStreak || 0
          }
        });

        console.log('战绩数据已更新:', this.data.stats);
      } else {
        throw new Error(res.result?.message || '获取战绩失败');
      }

    } catch (error) {
      console.error('加载用户统计数据失败:', error);
      wx.showToast({ 
        title: '加载战绩失败', 
        icon: 'none' 
      });
      
      // 设置默认值
      this.setData({
        stats: {
          matchesPlayed: 0,
          winRate: 0,
          winStreak: 0,
          totalWins: 0,
          totalLosses: 0,
          currentStreak: 0
        }
      });
    } finally {
      this.setData({ isLoading: false });
    }
  },

  /**
   * 将身份等级映射为用户可读的文本
   * 
   * @function mapIdentityToText
   * @param {string} level - 身份等级代码
   * @returns {string} 完整的身份描述文本
   * @memberof pages/profile
   */
  mapIdentityToText(level) {
    const levelMap = {
      'beginner': '初级',
      'intermediate': '中级',
      'advanced': '高级',
      'expert': '专家级'
    };
    const education = this.data.userInfo.educationChoice || '';
    return `${education} (${levelMap[level] || '未知'})`;
  },

  /**
   * 处理修改身份按钮点击事件
   * 导航到身份选择页面，并传递来源页面参数
   * 
   * @function onChangeIdentity
   * @memberof pages/profile
   */
  onChangeIdentity() {
    wx.navigateTo({
      url: '/pages/identity/identity?from=profile'
    });
  },

  /**
   * 处理查看战绩按钮点击事件
   * 获取并展示用户的战斗历史记录
   * 
   * 流程：
   * 1. 验证用户ID
   * 2. 调用云函数获取战绩数据
   * 3. 将数据存入缓存
   * 4. 导航到战绩详情页
   * 
   * @async
   * @function onViewBattleHistory
   * @memberof pages/profile
   */
  async onViewBattleHistory() {
    if (!this.data.userInfo._id) {
      wx.showToast({ title: '用户信息错误', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '加载中...' });

    try {
      const res = await wx.cloud.callFunction({
        name: 'profile',
        data: {
          action: 'getBattleHistory',
          userId: this.data.userInfo._id,
          limit: 20 // 最近20场比赛
        }
      });

      wx.hideLoading();

      if (res.result && res.result.success) {
        // 将战绩数据传递到战绩详情页
        const battleHistory = res.result.battles;
        
        // 由于小程序页面传参限制，我们先存储到缓存
        wx.setStorageSync('battleHistory', battleHistory);
        
        wx.navigateTo({
          url: '/pages/battleHistory/battleHistory'
        });
      } else {
        throw new Error(res.result?.message || '获取战绩失败');
      }

    } catch (error) {
      wx.hideLoading();
      console.error('获取战绩历史失败:', error);
      wx.showToast({ 
        title: '获取战绩失败', 
        icon: 'none' 
      });
    }
  },

  /**
   * 处理关于我们按钮点击事件
   * 显示应用介绍弹窗
   * 
   * @function onAboutUs
   * @memberof pages/profile
   */
  onAboutUs() {
    wx.showModal({
      title: '关于 Lexicon-Clash',
      content: '这是一款通过趣味对战学习英语单词的小程序。版本号: 1.0.0',
      showCancel: false
    });
  },

  /**
   * 处理退出登录按钮点击事件
   * 
   * 退出流程：
   * 1. 显示确认弹窗
   * 2. 用户确认后清除本地存储和缓存
   * 3. 清除全局用户数据
   * 4. 跳转到首页
   * 
   * @function onLogout
   * @memberof pages/profile
   */
  onLogout() {
    wx.showModal({
      title: '提示',
      content: '确定要退出登录吗？',
      success: (res) => {
        if (res.confirm) {
          app.globalData.userInfo = null;
          wx.removeStorageSync('userInfo');
          wx.removeStorageSync('token');
          wx.removeStorageSync('battleHistory'); // 清除战绩缓存

          wx.reLaunch({
            url: '/pages/index/index'
          });
        }
      }
    });
  }
});