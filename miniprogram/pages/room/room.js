/**
 * room.js - 好友对战房间页面
 * 
 * 该页面负责处理好友对战的房间管理：
 * 1. 创建/加入房间功能
 * 2. 房间状态实时同步
 * 3. 玩家准备状态管理
 * 4. 游戏开始条件检查
 * 5. 房间清理和异常处理
 * 
 * @module pages/room
 */

const app = getApp();
const db = wx.cloud.database();

Page({
  /**
   * 页面的初始数据
   * @property {Object} data - 页面数据对象
   * @property {string} data.pageMode - 页面显示模式（'selection'-选择界面 | 'room'-房间界面）
   * 
   * @property {Object} data.userInfo - 当前用户信息
   * @property {string} data.identityLevel - 用户身份等级
   * 
   * @property {boolean} data.isHost - 是否为房主
   * @property {string|null} data.matchId - 对战ID
   * @property {string} data.roomCode - 房间码
   * 
   * @property {Object} data.player1 - 玩家1（房主）信息
   * @property {Object|null} data.player2 - 玩家2信息
   * 
   * @property {boolean} data.isGameReady - 游戏是否准备就绪
   * @property {boolean} data.myReadyState - 当前玩家准备状态
   * 
   * @property {boolean} data.showJoinDialog - 是否显示加入房间对话框
   * @property {string} data.inputRoomCode - 输入的房间码
   * 
   * @property {boolean} data.shouldCleanupOnExit - 退出时是否需要清理房间
   * 
   * @property {Object|null} data.watcher - 数据库监听器实例
   */
  data: {
    // 页面状态
    pageMode: 'selection',
    
    // 用户相关
    userInfo: {},
    identityLevel: '',
    
    // 房间状态
    isHost: false,
    matchId: null,
    roomCode: '',
    
    // 玩家信息
    player1: {},
    player2: null,
    
    // 游戏状态
    isGameReady: false,
    myReadyState: false,
    
    // UI 控制
    showJoinDialog: false,
    inputRoomCode: '',
    
    // 清理控制
    shouldCleanupOnExit: false,
    
    // 监听器
    watcher: null
  },

  /**
   * 生命周期函数--监听页面加载
   * 
   * @function onLoad
   * @param {Object} options - 页面参数
   * @param {string} [options.isHost] - 是否为房主模式
   * @param {string} [options.matchId] - 房间ID
   * @description
   * 页面初始化流程：
   * 1. 验证用户登录状态
   * 2. 加载用户信息
   * 3. 根据参数确定页面模式：
   *    - isHost=true：创建房间模式
   *    - matchId存在：加入房间模式
   *    - 其他：选择界面模式
   * @memberof pages/room
   */
  onLoad(options) {
    console.log('=== room页面加载 ===', options);
    
    // 获取用户信息
    const userInfo = wx.getStorageSync('userInfo');
    if (!userInfo || !userInfo._id) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      wx.navigateBack();
      return;
    }
    
    this.setData({ 
      userInfo: userInfo,
      identityLevel: userInfo.identityLevel || 'beginner',
      player1: userInfo 
    });

    // 根据参数确定页面状态
    if (options.isHost === 'true') {
      // 场景1：直接创建房间
      console.log('直接创建房间模式');
      this.setData({ 
        isHost: true,
        pageMode: 'room'
      });
      this.createRoomWithUserLevel();
    } else if (options.matchId) {
      // 场景2：已加入房间
      console.log('已加入房间，进入等待状态');
      this.setData({ 
        isHost: false,
        matchId: options.matchId,
        myReadyState: false,
        pageMode: 'room'
      });
      this.listenToRoomChanges(options.matchId);
    } else {
      // 场景3：显示选择界面
      console.log('显示选择界面');
      this.setData({ pageMode: 'selection' });
    }
  },

  /**
   * 生命周期函数--监听页面卸载
   * 
   * @function onUnload
   * @description
   * 资源清理流程：
   * 1. 关闭数据库监听器
   * 2. 如果是房主且房间未开始，清理房间资源
   * @memberof pages/room
   */
  onUnload() {
    console.log('=== room页面卸载 ===');
    this.closeWatcher();
    
    // 如果是房主且房间还在等待状态，清理房间
    if (this.data.shouldCleanupOnExit) {
      this.cleanupRoomOnExit();
    }
  },

  /**
   * 清理房间资源
   * 
   * @async
   * @function cleanupRoomOnExit
   * @description
   * 房主退出时的清理流程：
   * 1. 验证清理条件（是房主且有房间ID）
   * 2. 调用云函数删除房间记录
   * 3. 处理清理结果
   * 
   * 错误处理：
   * - 权限错误：记录错误但不影响退出流程
   * - 网络错误：记录错误但不影响退出流程
   * @memberof pages/room
   */
  async cleanupRoomOnExit() {
    if (!this.data.isHost || !this.data.matchId) return;
    
    try {
      console.log('房主退出，清理房间:', this.data.matchId);
      await wx.cloud.callFunction({
        name: 'room',
        data: {
          action: 'cleanupRoom',
          matchId: this.data.matchId
        }
      });
      console.log('房间清理成功');
    } catch (error) {
      console.error('房间清理失败:', error);
    }
  },

  // ===================================================================
  //  房间创建
  // ===================================================================

  /**
   * 处理用户点击创建房间按钮事件
   * 
   * @function quickCreateRoom
   * @description
   * 处理流程：
   * 1. 更新页面状态为房主模式
   * 2. 切换到房间界面
   * 3. 开始创建房间流程
   * @memberof pages/room
   */
  quickCreateRoom() {
    console.log('用户点击创建房间');
    this.setData({ 
      isHost: true,
      pageMode: 'room'
    });
    this.createRoomWithUserLevel();
  },

  /**
   * 根据用户身份等级选择词书并创建房间
   * 
   * @async
   * @function createRoomWithUserLevel
   * @description
   * 词书选择规则：
   * - beginner: A1, A2级词书
   * - intermediate: B1级词书
   * - advanced: B2级词书
   * - expert: C1, C2级词书
   * 
   * 如果用户等级未知，默认使用A1, A2级词书
   * @memberof pages/room
   */
  async createRoomWithUserLevel() {
    const cefrMap = {
      'beginner': ['A1', 'A2'],
      'intermediate': ['B1'],
      'advanced': ['B2'],
      'expert': ['C1', 'C2'],
    };

    const identityLevel = this.data.identityLevel;
    const selectedCefr = cefrMap[identityLevel] || ['A1', 'A2'];
    
    console.log(`用户等级: ${identityLevel}, 选择词书: ${selectedCefr.join(',')}`);
    
    await this.createRoom(selectedCefr);
  },

  /**
   * 创建好友对战房间
   * 
   * @async
   * @function createRoom
   * @param {Array<string>} selectedCefr - 选择的词书等级数组
   * @description
   * 创建流程：
   * 1. 调用云函数创建房间
   * 2. 更新页面状态：
   *    - 设置房间ID和房间码
   *    - 更新准备状态
   *    - 标记清理标志
   * 3. 启动房间状态监听
   * 
   * 错误处理：
   * - 创建失败：显示错误信息
   * - 网络错误：返回选择界面
   * - 权限错误：返回选择界面
   * @memberof pages/room
   */
  async createRoom(selectedCefr = ['A1', 'A2']) {
    console.log('创建房间，选择的词书:', selectedCefr);
    wx.showLoading({ title: '创建房间中...' });
    
    try {
      const res = await wx.cloud.callFunction({
        name: 'room',
        data: {
          action: 'createRoom',
          selectedCefr: selectedCefr
        }
      });
      
      console.log('创建房间结果:', res.result);
      wx.hideLoading();

      if (res.result && res.result.success) {
        this.setData({
          matchId: res.result.matchId,
          roomCode: res.result.roomCode,
          myReadyState: true,
          isHost: true,
          shouldCleanupOnExit: true // 标记需要清理
        });
        
        console.log('房间创建成功，房间码:', res.result.roomCode);
        this.listenToRoomChanges(res.result.matchId);
        
        wx.showToast({ title: '房间创建成功', icon: 'success' });
      } else {
        throw new Error(res.result?.message || '创建房间失败');
      }
    } catch (err) {
      console.error('创建房间失败:', err);
      wx.hideLoading();
      wx.showToast({ 
        title: '创建失败: ' + (err.message || '网络错误'), 
        icon: 'none',
        duration: 2000
      });
      
      // 创建失败，回到选择界面
      setTimeout(() => {
        this.setData({ pageMode: 'selection' });
      }, 2000);
    }
  },

  // ===================================================================
  //  房间加入
  // ===================================================================

  /**
   * 显示加入房间对话框
   * 
   * @function showJoinRoomDialog
   * @description
   * 显示加入房间的输入对话框，
   * 并清空之前的输入内容
   * @memberof pages/room
   */
  showJoinRoomDialog() {
    this.setData({ 
      showJoinDialog: true,
      inputRoomCode: ''
    });
  },

  /**
   * 隐藏加入房间对话框
   * 
   * @function hideJoinRoomDialog
   * @description
   * 隐藏对话框并清理输入状态，
   * 用于取消加入操作
   * @memberof pages/room
   */
  hideJoinRoomDialog() {
    this.setData({ 
      showJoinDialog: false,
      inputRoomCode: ''
    });
  },

  /**
   * 处理房间码输入事件
   * 
   * @function onRoomCodeInput
   * @param {Object} e - 输入事件对象
   * @description
   * 处理用户输入：
   * 1. 获取输入值
   * 2. 转换为大写
   * 3. 更新页面状态
   * @memberof pages/room
   */
  onRoomCodeInput(e) {
    this.setData({ 
      inputRoomCode: e.detail.value.toUpperCase() 
    });
  },

  /**
   * 处理确认加入房间事件
   * 
   * @async
   * @function confirmJoinRoom
   * @description
   * 加入流程：
   * 1. 验证房间码：
   *    - 非空检查
   *    - 长度检查（6位）
   * 2. 调用云函数加入房间
   * 3. 更新页面状态：
   *    - 设置房间信息
   *    - 更新玩家状态
   *    - 切换到房间模式
   * 4. 启动房间状态监听
   * 
   * 错误处理：
   * - 输入错误：显示提示信息
   * - 加入失败：显示错误原因
   * - 网络错误：显示错误提示
   * @memberof pages/room
   */
  async confirmJoinRoom() {
    const roomCode = this.data.inputRoomCode.trim();
    
    if (!roomCode) {
      wx.showToast({ title: '请输入房间码', icon: 'none' });
      return;
    }
    
    if (roomCode.length !== 6) {
      wx.showToast({ title: '房间码应为6位字符', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '加入房间中...' });
    
    try {
      const res = await wx.cloud.callFunction({
        name: 'room',
        data: {
          action: 'joinRoom',
          roomCode: roomCode
        }
      });
      
      wx.hideLoading();
      console.log('加入房间结果:', res.result);

      if (res.result && res.result.success) {
        this.setData({
          matchId: res.result.matchId,
          roomCode: roomCode,
          isHost: false,
          myReadyState: false,
          showJoinDialog: false,
          pageMode: 'room' // 切换到房间模式
        });
        
        this.listenToRoomChanges(res.result.matchId);
        wx.showToast({ title: '加入成功', icon: 'success' });
      } else {
        throw new Error(res.result?.message || '加入房间失败');
      }
    } catch (err) {
      console.error('加入房间失败:', err);
      wx.hideLoading();
      wx.showToast({ 
        title: err.message || '加入失败', 
        icon: 'none' 
      });
    }
  },

  // ===================================================================
  //  房间监听
  // ===================================================================

  /**
   * 监听房间状态变化
   * 
   * @function listenToRoomChanges
   * @param {string} matchId - 对战ID
   * @description
   * 监听流程：
   * 1. 建立数据库实时监听
   * 2. 处理房间状态变化：
   *    - 房间被删除：返回选择界面
   *    - 玩家变化：更新玩家信息
   *    - 准备状态：更新UI显示
   *    - 游戏开始：跳转对战页面
   * 
   * 错误处理：
   * - 监听失败：显示网络错误
   * - 异常状态：重置页面状态
   * @memberof pages/room
   */
  listenToRoomChanges(matchId) {
    console.log('开始监听房间变化:', matchId);
    
    const watcher = db.collection('matches').doc(matchId)
      .watch({
        onChange: (snapshot) => {
          if(snapshot.docs.length === 0) {
            console.log('房间被删除或清理');
            this.setData({ shouldCleanupOnExit: false }); // 已被清理，无需再清理
            wx.showToast({ title: '房间已解散', icon: 'none' });
            setTimeout(() => {
              this.setData({ pageMode: 'selection' }); // 回到选择界面
            }, 1500);
            return;
          }
          
          console.log('房间数据变化:', snapshot.docs[0]);
          const roomData = snapshot.docs[0];
          
          const host = roomData.players.find(p => p.role === 'host');
          const player = roomData.players.find(p => p.role === 'player');
          
          // 更新当前用户的准备状态
          const currentUser = this.data.userInfo;
          const myPlayerData = roomData.players.find(p => p.userId === currentUser._id);
          
          this.setData({
            player1: host || {},
            player2: player || null,
            isGameReady: roomData.players.length === 2 && roomData.players.every(p => p.ready),
            myReadyState: myPlayerData?.ready || false,
            roomCode: roomData.roomCode || this.data.roomCode
          });
          
          // 游戏开始，跳转到对战页面
          if (roomData.status === 'playing') {
            console.log('游戏开始，跳转到对战页面');
            this.navigateToBattle(matchId);
          }
        },
        onError: (err) => {
          console.error('监听失败', err);
          wx.showToast({ title: '网络连接已断开', icon: 'none' });
        }
      });
    this.setData({ watcher: watcher });
  },

  /**
   * 关闭房间状态监听器
   * 
   * @function closeWatcher
   * @description
   * 清理监听器资源，防止内存泄漏
   * 和重复监听问题
   * @memberof pages/room
   */
  closeWatcher() {
    if (this.data.watcher) {
      this.data.watcher.close();
      this.setData({ watcher: null });
      console.log('Room watcher closed.');
    }
  },

  // ===================================================================
  //  用户交互
  // ===================================================================

  /**
   * 复制房间码到剪贴板
   * 
   * @function copyRoomCode
   * @description
   * 处理流程：
   * 1. 验证房间码是否存在
   * 2. 复制到系统剪贴板
   * 3. 显示操作结果提示
   * 
   * 错误处理：
   * - 房间码不存在：显示提示
   * - 复制失败：显示错误提示
   * @memberof pages/room
   */
  copyRoomCode() {
    if (!this.data.roomCode) {
      wx.showToast({ title: '房间码未生成', icon: 'none' });
      return;
    }
    
    wx.setClipboardData({
      data: this.data.roomCode,
      success: () => {
        wx.showToast({ title: '房间码已复制', icon: 'success' });
      },
      fail: () => {
        wx.showToast({ title: '复制失败', icon: 'none' });
      }
    });
  },

  /**
   * 处理游戏操作按钮事件
   * 
   * @async
   * @function handleGameAction
   * @description
   * 处理流程：
   * 1. 根据角色执行不同操作：
   *    - 房主：开始游戏
   *    - 玩家：切换准备状态
   * 2. 调用对应的云函数
   * 3. 更新UI状态
   * 
   * 状态检查：
   * - 房主：检查对手是否准备
   * - 玩家：无特殊限制
   * 
   * 错误处理：
   * - 条件不满足：显示提示
   * - 操作失败：显示错误信息
   * @memberof pages/room
   */
  handleGameAction: async function() {
    console.log('处理游戏动作，是否房主:', this.data.isHost);
    
    if (this.data.isHost && !this.data.isGameReady) {
      wx.showToast({ title: '等待对手准备', icon: 'none' });
      return;
    }
    
    wx.showLoading({ title: '处理中...' });
    
    try {
      let action, data;
      
      if (this.data.isHost) {
        // 房主：开始游戏
        action = 'startGame';
        data = { 
          action, 
          roomCode: this.data.roomCode 
        };
      } else {
        // 加入者：切换准备状态
        action = 'setReadyStatus';
        data = { 
          action, 
          matchId: this.data.matchId, 
          ready: !this.data.myReadyState 
        };
      }
      
      console.log('调用云函数:', data);
      const res = await wx.cloud.callFunction({ name: 'room', data });
      
      wx.hideLoading();
      console.log('云函数结果:', res.result);
      
      if (!res.result || !res.result.success) {
        throw new Error(res.result?.message || '操作失败');
      }

      // 成功提示
      if (this.data.isHost) {
        wx.showToast({ title: '游戏即将开始', icon: 'success' });
      } else {
        const newState = !this.data.myReadyState;
        wx.showToast({ 
          title: newState ? '已准备' : '已取消准备', 
          icon: 'success' 
        });
      }
      
    } catch(err) {
      console.error('操作失败:', err);
      wx.hideLoading();
      wx.showToast({ 
        title: err.message || '操作失败', 
        icon: 'none' 
      });
    }
  },

  // ===================================================================
  //  导航
  // ===================================================================

  /**
   * 跳转到对战页面
   * 
   * @function navigateToBattle
   * @param {string} matchId - 对战ID
   * @description
   * 处理流程：
   * 1. 关闭房间状态监听
   * 2. 设置无需清理标记
   * 3. 重定向到对战页面
   * 
   * 错误处理：
   * - 跳转失败：显示错误提示
   * 
   * 状态维护：
   * - 关闭房间监听器
   * - 更新清理标记
   * @memberof pages/room
   */
  navigateToBattle(matchId) {
    console.log('跳转到对战页面:', matchId);
    
    // 游戏正常开始，不需要清理
    this.setData({ shouldCleanupOnExit: false });
    
    this.closeWatcher();
    wx.redirectTo({
      url: `/pages/battle/battle?matchId=${matchId}`,
      fail: (err) => {
        console.error('跳转失败:', err);
        wx.showToast({ title: '跳转失败', icon: 'none' });
      }
    });
  },

  /**
   * 返回上一页或选择界面
   * 
   * @function navigateBack
   * @description
   * 处理流程：
   * 1. 判断当前页面模式：
   *    - 房间模式：执行清理和状态重置
   *    - 选择模式：直接返回上一页
   * 
   * 房间模式处理：
   * 1. 执行房间清理（如需要）
   * 2. 关闭状态监听
   * 3. 重置所有房间相关状态
   * 4. 切换到选择界面
   * 
   * 状态重置：
   * - 页面模式
   * - 房主标记
   * - 对战ID
   * - 房间码
   * - 玩家信息
   * - 准备状态
   * - 清理标记
   * @memberof pages/room
   */
  navigateBack() {
    console.log('返回操作');
    
    if (this.data.pageMode === 'room') {
      // 如果在房间内，先尝试清理
      if (this.data.shouldCleanupOnExit) {
        this.cleanupRoomOnExit();
      }
      
      // 回到选择界面
      this.closeWatcher();
      this.setData({
        pageMode: 'selection',
        isHost: false,
        matchId: null,
        roomCode: '',
        player2: null,
        isGameReady: false,
        myReadyState: false,
        shouldCleanupOnExit: false
      });
    } else {
      // 如果在选择界面，直接返回上一页
      wx.navigateBack();
    }
  }
});