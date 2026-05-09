/**
 * matching.js - 匹配对战页面
 * 
 * 该页面负责处理用户匹配对战的核心逻辑：
 * 1. 将用户加入匹配队列
 * 2. 实时监听匹配状态
 * 3. 处理匹配成功/失败的状态转换
 * 4. 管理匹配过程中的资源清理
 * 
 * @module pages/matching
 */

const app = getApp();
const db = wx.cloud.database();

Page({
  /**
   * 页面的初始数据
   * @property {Object} data - 页面数据对象
   * @property {Object} data.userInfo - 当前用户信息
   * @property {boolean} data.matching - 是否正在匹配中
   * @property {string} data.matchStatusText - 匹配状态提示文本
   * @property {Object|null} data.opponentInfo - 对手信息
   * @property {boolean} data.isMatchSuccessful - 是否匹配成功
   * @property {boolean} data.isNavigating - 是否正在跳转到对战页面
   * @property {Object|null} data.watcher - 数据库监听器实例
   * @property {string|null} data.myMatchmakingDocId - 当前用户的匹配记录ID
   */
  data: {
    userInfo: {},
    matching: false,
    matchStatusText: '点击下方按钮开始寻找对手',
    opponentInfo: null,
    isMatchSuccessful: false,
    isNavigating: false,
    watcher: null,
    myMatchmakingDocId: null
  },

  /**
   * 生命周期函数--监听页面加载
   * 
   * @function onLoad
   * @param {Object} options - 页面参数
   * @description
   * 初始化流程：
   * 1. 验证用户登录状态
   * 2. 加载用户信息
   * 3. 初始化页面数据
   * @memberof pages/matching
   */
  onLoad: function (options) {
    console.log('=== matching页面加载 ===');
    const userInfo = wx.getStorageSync('userInfo');
    if (!userInfo || !userInfo._id) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      wx.navigateBack();
      return;
    }
    this.setData({ userInfo });
  },

  /**
   * 生命周期函数--监听页面卸载
   * 
   * @function onUnload
   * @description
   * 资源清理流程：
   * 1. 检查匹配状态
   * 2. 根据状态决定清理方式：
   *    - 匹配成功/正在跳转：只清理监听器
   *    - 其他情况：取消匹配并清理资源
   * @memberof pages/matching
   */
  onUnload: function () {
    console.log('=== matching页面卸载 ===');
    console.log('匹配成功标志:', this.data.isMatchSuccessful);
    console.log('正在跳转标志:', this.data.isNavigating);
    
    // 只有在非成功状态下才取消匹配
    if (!this.data.isMatchSuccessful && !this.data.isNavigating) {
      console.log('执行真正的取消匹配');
      this.cancelMatchingOnly();
    } else {
      console.log('跳过取消，只清理监听器');
      this.cleanupOnly();
    }
  },

  /**
   * 取消匹配并清理资源
   * 
   * @function cancelMatchingOnly
   * @description
   * 执行流程：
   * 1. 关闭数据库监听器
   * 2. 调用云函数取消匹配
   * 3. 清理相关状态
   * @memberof pages/matching
   */
  cancelMatchingOnly: function() {
    // 关闭监听
    if (this.data.watcher) {
      this.data.watcher.close();
      this.setData({ watcher: null });
    }
    
    // 发送取消请求
    if (this.data.matching && this.data.myMatchmakingDocId) {
      wx.cloud.callFunction({
        name: 'matchmaking',
        data: { action: 'cancelMatch' }
      }).catch(err => {
        console.error('取消匹配失败', err);
      });
    }
  },

  /**
   * 清理监听器资源
   * 
   * @function cleanupOnly
   * @description
   * 用于匹配成功后的资源清理，
   * 只关闭监听器，不发送取消请求
   * @memberof pages/matching
   */
  cleanupOnly: function() {
    if (this.data.watcher) {
      this.data.watcher.close();
      this.setData({ watcher: null });
    }
  },

  /**
   * 停止匹配并重置页面状态
   * 
   * @function stopMatchmaking
   * @param {boolean} showToast - 是否显示取消提示
   * @description
   * 执行流程：
   * 1. 取消匹配并清理资源
   * 2. 显示取消提示（可选）
   * 3. 重置所有页面状态
   * @memberof pages/matching
   */
  stopMatchmaking: function(showToast = true) {
    this.cancelMatchingOnly();
    
    if (showToast) {
      wx.showToast({ title: '已取消匹配', icon: 'none' });
    }

    // 重置页面状态
    this.setData({
      matching: false,
      matchStatusText: '点击下方按钮开始寻找对手',
      opponentInfo: null,
      isMatchSuccessful: false,
      myMatchmakingDocId: null
    });
  },

  /**
   * 开始匹配流程
   * 
   * @async
   * @function startMatch
   * @description
   * 匹配流程：
   * 1. 检查当前是否已在匹配中
   * 2. 更新UI状态为匹配中
   * 3. 调用云函数加入匹配队列
   * 4. 成功后开始监听匹配状态
   * 
   * 错误处理：
   * - 重复匹配：直接返回
   * - 加入队列失败：显示错误提示
   * - 网络错误：重置状态并提示重试
   * @memberof pages/matching
   */
  startMatch: async function () {
    if (this.data.matching) return;

    this.setData({
      matching: true,
      matchStatusText: '正在将您加入匹配队列...'
    });

    try {
      // 1. 调用云函数，快速将自己加入队列
      const res = await wx.cloud.callFunction({
        name: 'matchmaking',
        data: { action: 'requestMatch' }
      });

      if (res.result && res.result.success) {
        // 2. 成功加入队列，获取到自己的文档ID，开始监听
        console.log('成功加入匹配队列，文档ID:', res.result.docId);
        this.setData({ 
          myMatchmakingDocId: res.result.docId,
          matchStatusText: '已进入匹配队列，等待有缘人...'
        });
        this.startWatchingMyStatus();
      } else {
        throw new Error(res.result?.message || '加入队列失败');
      }
    } catch (error) {
      console.error('匹配请求失败:', error);
      this.stopMatchmaking(false);
      wx.showToast({ title: '匹配失败，请重试', icon: 'none' });
    }
  },

  /**
   * 启动匹配状态监听
   * 
   * @function startWatchingMyStatus
   * @description
   * 监听流程：
   * 1. 建立数据库实时监听
   * 2. 处理状态变化：
   *    - 记录被删除：可能是取消或超时
   *    - 状态变为matched：处理匹配成功
   * 3. 匹配成功后：
   *    - 更新页面状态
   *    - 清理监听器
   *    - 跳转到对战页面
   * 
   * 错误处理：
   * - 监听失败：提示网络错误
   * - 状态异常：重置匹配状态
   * @memberof pages/matching
   */
  startWatchingMyStatus: function() {
    if (!this.data.myMatchmakingDocId) return;

    console.log('开始监听文档:', this.data.myMatchmakingDocId);

    const watcher = db.collection('matchmaking').doc(this.data.myMatchmakingDocId)
      .watch({
        onChange: (snapshot) => {
          console.log('监听到状态变化:', snapshot);
          
          if (snapshot.docs.length === 0) {
            console.log('自己的匹配记录被删除（可能已取消或超时）');
            this.stopMatchmaking(false);
            return;
          }
          
          const myRecord = snapshot.docs[0];
          
          // 核心：检查状态是否变为 matched
          if (myRecord.status === 'matched' && myRecord.matchId) {
            console.log('匹配成功！Match ID:', myRecord.matchId);
            
            // 立即设置成功标志，防止页面卸载时误取消
            this.setData({
              matching: false,
              isMatchSuccessful: true,
              isNavigating: true,
              matchStatusText: '匹配成功！即将进入对战...'
            });
            
            // 立即关闭监听器，避免后续干扰
            this.cleanupOnly();
            
            // 延迟跳转，确保状态设置完成
            setTimeout(() => {
              wx.redirectTo({
                url: `/pages/battle/battle?matchId=${myRecord.matchId}`
              });
            }, 100);
          }
        },
        onError: (err) => {
          console.error('数据库监听失败:', err);
          wx.showToast({ title: '网络连接断开，请重试', icon: 'none' });
          this.stopMatchmaking(false);
        }
      });
      
    this.setData({ watcher: watcher });
  },

  /**
   * 处理用户主动取消匹配
   * 
   * @function cancelMatch
   * @description
   * 用户点击取消按钮时：
   * 1. 停止匹配流程
   * 2. 显示取消提示
   * 3. 重置页面状态
   * @memberof pages/matching
   */
  cancelMatch: function() {
    console.log('用户主动取消匹配');
    this.stopMatchmaking();
  },

  /**
   * 返回上一页
   * 
   * @function goBack
   * @description
   * 返回处理：
   * 1. 如果正在匹配，先取消匹配
   * 2. 执行页面返回操作
   * @memberof pages/matching
   */
  goBack: function() {
    if (this.data.matching) {
      // 如果正在匹配，先取消匹配再返回
      this.stopMatchmaking(false);
    }
    wx.navigateBack();
  }
});