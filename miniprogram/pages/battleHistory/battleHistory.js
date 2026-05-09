/**
 * battleHistory.js - 战斗历史记录页面
 * 
 * 该页面负责展示用户的对战历史：
 * 1. 显示历史对战记录（包括对手、分数、时间等）
 * 2. 提供战绩筛选功能（全部、胜利、失败）
 * 3. 展示战绩统计数据
 * 4. 支持分页加载更多记录
 * 
 * @module pages/battleHistory
 */

Page({
  /**
   * 页面的初始数据
   * @property {Object} data - 页面数据对象
   * @property {Array} data.battles - 所有战斗记录
   * @property {Array} data.filteredBattles - 筛选后的战斗记录
   * @property {boolean} data.isEmpty - 是否没有战斗记录
   * @property {boolean} data.isLoading - 页面加载状态
   * @property {Object} data.userInfo - 用户基本信息
   * @property {string} data.filterType - 筛选类型（all-全部, win-胜利, loss-失败）
   * @property {number} data.winCount - 胜利场次统计
   * @property {number} data.lossCount - 失败场次统计
   * @property {number} data.currentPage - 当前页码
   * @property {boolean} data.hasMore - 是否还有更多记录
   */
  data: {
    battles: [],
    filteredBattles: [], // 新增：筛选后的战绩
    isEmpty: false,
    isLoading: true,
    userInfo: {},
    filterType: 'all', // 'all', 'win', 'loss'
    winCount: 0, // 新增：胜场统计
    lossCount: 0, // 新增：负场统计
    currentPage: 1,
    hasMore: true
  },

  /**
   * 生命周期函数--监听页面加载
   * 
   * @function onLoad
   * @description
   * 页面初始化流程：
   * 1. 获取用户信息
   * 2. 从缓存加载历史记录（快速显示）
   * 3. 从服务器获取最新数据
   * @memberof pages/battleHistory
   */
  onLoad() {
    console.log('=== 战绩历史页面加载 ===');
    
    // 获取用户信息
    const userInfo = wx.getStorageSync('userInfo');
    this.setData({ userInfo });
    
    // 先尝试从缓存加载，然后刷新
    this.loadFromCache();
    this.loadBattleHistory();
  },

  /**
   * 生命周期函数--监听页面卸载
   * 
   * @function onUnload
   * @description
   * 清理工作：
   * - 清除本地缓存的战斗历史记录
   * @memberof pages/battleHistory
   */
  onUnload() {
    // 清除缓存
    wx.removeStorageSync('battleHistory');
  },

  /**
   * 从本地缓存加载战斗历史记录
   * 
   * @function loadFromCache
   * @description
   * 加载流程：
   * 1. 从本地存储获取历史记录
   * 2. 格式化数据
   * 3. 更新页面显示
   * 
   * 目的：提供快速的初始显示，
   * 避免用户等待服务器响应
   * @memberof pages/battleHistory
   */
  loadFromCache() {
    const battleHistory = wx.getStorageSync('battleHistory');
    
    if (battleHistory && battleHistory.length > 0) {
      const formattedBattles = this.formatBattleData(battleHistory);
      this.setBattleData(formattedBattles);
      this.setData({ 
        isEmpty: false,
        isLoading: false
      });
    }
  },

  /**
   * 从服务器加载最新战斗历史记录
   * 
   * @async
   * @function loadBattleHistory
   * @description
   * 加载流程：
   * 1. 验证用户信息
   * 2. 调用云函数获取历史记录
   * 3. 格式化并更新数据
   * 4. 更新本地缓存
   * 
   * 错误处理：
   * - 用户信息缺失：显示错误提示
   * - 网络错误：显示加载失败提示
   * - 服务器错误：显示错误信息
   * @memberof pages/battleHistory
   */
  async loadBattleHistory() {
    if (!this.data.userInfo._id) {
      wx.showToast({ title: '用户信息错误', icon: 'none' });
      return;
    }

    try {
      const res = await wx.cloud.callFunction({
        name: 'profile',
        data: {
          action: 'getBattleHistory',
          userId: this.data.userInfo._id,
          limit: 50 // 加载更多数据
        }
      });

      if (res.result && res.result.success) {
        const battles = this.formatBattleData(res.result.battles);
        this.setBattleData(battles);
        
        this.setData({
          isEmpty: battles.length === 0,
          isLoading: false
        });

        // 更新缓存
        wx.setStorageSync('battleHistory', res.result.battles);
      } else {
        throw new Error(res.result?.message || '获取战绩失败');
      }

    } catch (error) {
      console.error('加载战绩失败:', error);
      this.setData({ isLoading: false });
      
      if (this.data.battles.length === 0) {
        this.setData({ isEmpty: true });
      }
      
      wx.showToast({ title: '加载失败', icon: 'none' });
    }
  },

  /**
   * 设置战绩数据并计算统计信息
   * 
   * @function setBattleData
   * @param {Array} battles - 战斗历史记录数组
   * @description
   * 数据处理流程：
   * 1. 计算胜负场次统计
   * 2. 更新页面数据
   * 3. 根据当前筛选条件更新显示
   * @memberof pages/battleHistory
   */
  setBattleData(battles) {
    // 计算胜负场次
    const winCount = battles.filter(item => item.result === 'win').length;
    const lossCount = battles.filter(item => item.result === 'loss').length;
    
    this.setData({
      battles: battles,
      winCount: winCount,
      lossCount: lossCount
    });
    
    // 更新筛选结果
    this.updateFilteredBattles();
  },

  /**
   * 更新筛选后的战绩列表
   * 
   * @function updateFilteredBattles
   * @description
   * 筛选逻辑：
   * - all: 显示所有记录
   * - win: 仅显示胜利记录
   * - loss: 仅显示失败记录
   * @memberof pages/battleHistory
   */
  updateFilteredBattles() {
    const { battles, filterType } = this.data;
    let filteredBattles = [];
    
    if (filterType === 'all') {
      filteredBattles = battles;
    } else {
      filteredBattles = battles.filter(battle => battle.result === filterType);
    }
    
    this.setData({ filteredBattles });
  },

  /**
   * 格式化战绩数据
   * 
   * @function formatBattleData
   * @param {Array} battles - 原始战斗记录数组
   * @returns {Array} 格式化后的战斗记录数组
   * @description
   * 数据处理：
   * 1. 格式化时间显示
   * 2. 转换对战类型文本
   * 3. 生成分数显示文本
   * 4. 添加结果图标和颜色
   * @memberof pages/battleHistory
   */
  formatBattleData(battles) {
    return battles.map(battle => ({
      ...battle,
      timeText: this.formatTime(battle.finishedAt || battle.startedAt),
      matchTypeText: battle.matchType === 'friend' ? '好友对战' : '随机匹配',
      scoreText: `${battle.userScore} : ${battle.opponentScore}`,
      resultIcon: this.getResultIcon(battle.result),
      resultColor: this.getResultColor(battle.result)
    }));
  },

  /**
   * 格式化时间显示
   * 
   * @function formatTime
   * @param {string} timeStr - 时间字符串
   * @returns {string} 格式化后的时间显示
   * @description
   * 时间显示规则：
   * - 1分钟内：显示"刚刚"
   * - 1小时内：显示"X分钟前"
   * - 24小时内：显示"X小时前"
   * - 7天内：显示"X天前"
   * - 其他：显示具体日期时间
   * @memberof pages/battleHistory
   */
  formatTime(timeStr) {
    const date = new Date(timeStr);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) { // 1分钟内
      return '刚刚';
    } else if (diff < 3600000) { // 1小时内
      return `${Math.floor(diff / 60000)}分钟前`;
    } else if (diff < 86400000) { // 24小时内
      return `${Math.floor(diff / 3600000)}小时前`;
    } else if (diff < 604800000) { // 7天内
      return `${Math.floor(diff / 86400000)}天前`;
    } else {
      return date.toLocaleDateString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric'
      });
    }
  },

  /**
   * 获取结果图标
   * 
   * @function getResultIcon
   * @param {string} result - 对战结果
   * @returns {string} 对应的表情图标
   * @memberof pages/battleHistory
   */
  getResultIcon(result) {
    const icons = {
      'win': '🎉',
      'loss': '😔',
      'draw': '🤝'
    };
    return icons[result] || '❓';
  },

  /**
   * 获取结果颜色
   * 
   * @function getResultColor
   * @param {string} result - 对战结果
   * @returns {string} 对应的样式类名
   * @memberof pages/battleHistory
   */
  getResultColor(result) {
    const colors = {
      'win': 'win',
      'loss': 'loss',
      'draw': 'draw'
    };
    return colors[result] || 'draw';
  },

  /**
   * 处理筛选类型切换
   * 
   * @function onFilterChange
   * @param {Object} e - 事件对象
   * @description
   * 1. 获取新的筛选类型
   * 2. 更新筛选状态
   * 3. 重新筛选显示的战斗记录
   * @memberof pages/battleHistory
   */
  onFilterChange(e) {
    const filterType = e.currentTarget.dataset.filter;
    console.log('筛选类型:', filterType);
    
    this.setData({ filterType });
    this.updateFilteredBattles();
  },

  /**
   * 查看战绩详情
   */
  onViewBattleDetail(e) {
    const matchId = e.currentTarget.dataset.matchId;
    console.log('查看战绩详情:', matchId);
    
    // 这里可以跳转到详细的对战回放页面
    wx.showModal({
      title: '功能提示',
      content: '对战详情功能即将上线',
      showCancel: false
    });
  },

  /**
   * 下拉刷新
   */
  onPullDownRefresh() {
    console.log('下拉刷新战绩');
    this.loadBattleHistory().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  /**
   * 分享战绩
   */
  onShareBattleRecord() {
    const { battles, winCount } = this.data;
    const totalMatches = battles.length;
    const winRate = totalMatches > 0 ? Math.round((winCount / totalMatches) * 100) : 0;
    
    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline']
    });
    
    return {
      title: `我在 Lexicon Clash 中已进行 ${totalMatches} 场对战，胜率 ${winRate}%！`,
      path: '/pages/index/index',
      imageUrl: '/images/share-battle.png'
    };
  },

  /**
   * 返回上一页
   */
  onGoBack() {
    wx.navigateBack();
  }
});