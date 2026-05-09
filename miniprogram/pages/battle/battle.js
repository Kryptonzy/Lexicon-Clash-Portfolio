/**
 * battle.js - 对战页面
 * 
 * 该页面负责处理实时对战的核心逻辑：
 * 1. 匹配状态管理（等待、对战中、结束）
 * 2. 题目展示和答题计时
 * 3. 答案提交和结果显示
 * 4. 实时分数统计
 * 5. 对战结果展示
 */

Page({
  data: {
    // 基础信息
    matchId: null,        // 当前对局的唯一标识符
    userInfo: null,       // 当前用户的信息，包含头像、昵称等
    
    // 游戏状态相关
    gamePhase: 'loading', // 游戏阶段：loading(加载中), answering(答题中), waiting_for_next_question(等待下一题), finished(已结束)
    currentQuestion: null, // 当前题目的详细信息
    currentQuestionIndex: -1, // 当前是第几题，从0开始计数
    totalQuestions: 0,    // 本局游戏的总题目数
    players: [],         // 玩家信息数组，包含得分等状态

    // UI 控制相关
    ROUND_TIME_LIMIT: 10, // 每道题的答题时限（秒）
    timeRemaining: 10,    // 当前剩余答题时间（秒）
    selectedAnswer: null, // 用户选择的答案
    hasSubmitted: false,  // 用户是否已提交答案
    showResult: false,    // 是否显示单题答案结果
    resultInfo: {},      // 单题结果信息，包含正确答案、得分等
    showGameResult: false,// 是否显示游戏最终结果
    gameResult: {},      // 游戏最终结果信息，包含胜负、总分等

    // 定时器管理
    statusTimer: null,    // 用于定期检查游戏状态的定时器
    countdownTimer: null, // 答题倒计时定时器
    resultTimer: null     // 显示结果的定时器
  },

  /**
   * 页面加载时的初始化函数
   * @param {Object} options - 页面参数，包含matchId（对局ID）
   * @description
   * 1. 获取并验证必要的对局参数和用户信息
   * 2. 初始化页面数据
   * 3. 启动游戏状态轮询（每2秒检查一次）
   */
  onLoad: function (options) {
    console.log('=== battle页面加载 ===');
    
    const { matchId } = options;
    const userInfo = wx.getStorageSync('userInfo');
    
    // 参数校验
    if (!matchId || !userInfo) {
      wx.showToast({ title: '对局参数错误', icon: 'error' });
      wx.navigateBack();
      return;
    }
    
    // 初始化页面数据
    this.setData({
      matchId: matchId,
      userInfo: userInfo
    });
    
    // 启动状态轮询，间隔2秒
    this.startStatusPolling(2000); 
  },

  /**
   * 页面卸载时的清理函数
   * @description
   * 清理所有定时器，防止内存泄漏和重复执行
   * 包括：状态轮询定时器、倒计时定时器、结果显示定时器
   */
  onUnload: function () {
    console.log('=== battle页面卸载 ===');
    this.clearAllTimers();
  },

  // ===================================================================
  //  状态同步与轮询
  // ===================================================================

  /**
   * 启动游戏状态轮询
   * @param {number} interval - 轮询间隔时间（毫秒）
   * @description
   * 1. 清理可能存在的旧定时器
   * 2. 立即执行一次状态检查
   * 3. 设置定期检查定时器
   * 用于实时同步游戏状态，包括：
   * - 玩家状态更新
   * - 题目切换
   * - 游戏阶段变化
   */
  startStatusPolling: function(interval) {
    console.log(`=== 启动低频轮询, 频率: ${interval}ms ===`);
    this.clearStatusTimer();
    this.checkGameStatus();
    this.data.statusTimer = setInterval(() => {
      this.checkGameStatus();
    }, interval);
  },

  /**
   * 检查游戏状态
   * @description
   * 通过云函数获取最新的游戏状态信息，包括：
   * - 当前游戏阶段
   * - 当前题目信息
   * - 玩家得分情况
   * - 答题时间限制等
   * 
   * 状态获取成功后，会触发updateGameState进行状态更新
   * 失败则会在控制台输出错误信息，但不会中断游戏流程
   */
  checkGameStatus: async function() {
    if (!this.data.matchId) return;
    try {
      // 调用云函数获取最新游戏状态
      const res = await wx.cloud.callFunction({
        name: 'game',
        data: {
          action: 'getGameStatus',
          matchId: this.data.matchId
        }
      });

      // 状态获取成功，更新游戏状态
      if (res.result && res.result.success) {
        this.updateGameState(res.result.gameState);
      } else {
        console.error('获取游戏状态失败:', res.result?.error);
      }
    } catch (error) {
      console.error('状态轮询云函数调用失败:', error);
    }
  },

  /**
   * 更新游戏状态
   * @param {Object} gameState - 从服务器获取的最新游戏状态
   * @description
   * 根据服务器返回的游戏状态，更新本地状态并触发相应的UI更新
   * 主要处理以下几种状态变化：
   * 1. 游戏阶段变化（phase）
   * 2. 题目切换（currentQuestionIndex）
   * 3. 玩家状态更新（得分等）
   * 
   * 不同游戏阶段的处理：
   * - answering: 展示新题目，启动倒计时
   * - waiting_for_next_question: 清理倒计时，等待下一题
   * - finished: 清理所有定时器，显示游戏结果
   */
  updateGameState: function(gameState) {
    // 检查状态是否发生实质性变化
    const phaseChanged = gameState.phase !== this.data.gamePhase;
    const questionChanged = gameState.currentQuestionIndex !== this.data.currentQuestionIndex;

    // 如果只有玩家状态更新（如得分），仅更新players数据
    if (!phaseChanged && !questionChanged) {
      this.setData({ players: gameState.players });
      return; 
    }
    
    console.log(`状态变化: ${this.data.gamePhase} -> ${gameState.phase} | 题目: ${this.data.currentQuestionIndex} -> ${gameState.currentQuestionIndex}`);
    
    // 更新基础游戏状态
    this.setData({
      gamePhase: gameState.phase,
      currentQuestionIndex: gameState.currentQuestionIndex,
      totalQuestions: gameState.totalQuestions,
      players: gameState.players
    });

    // 根据不同游戏阶段进行特殊处理
    switch (gameState.phase) {
      case 'answering':
        // 新题目开始，重置UI状态
        this.clearResultTimer();
        this.setData({ 
          currentQuestion: gameState.currentQuestion, 
          showResult: false, 
          hasSubmitted: false, 
          selectedAnswer: null 
        });
        
        // 启动智能混合倒计时系统
        this.startSmartCountdown(gameState.roundEndTime);
        break;
        
      case 'waiting_for_next_question':
      case 'waiting_for_first_question':
        // 等待阶段，清理倒计时
        this.clearCountdownTimer();
        break;
        
      case 'finished':
        // 游戏结束，清理所有定时器并显示结果
        this.clearAllTimers();
        this.showGameResult(gameState);
        break;
    }
  },

  // ===================================================================
  //  倒计时逻辑（核心优化）
  // ===================================================================

  /**
   * 智能混合倒计时
   * @param {string} serverEndTime - 后端传来的权威结束时间
   * @description 
   * - UI体验：固定从10秒开始倒计时，保证一致性
   * - 安全性：以服务器时间为准，防止作弊
   * - 容错性：双重检查，任一条件满足都结束
   */
  startSmartCountdown: function(serverEndTime) {
    this.clearCountdownTimer();
    
    // UI倒计时：从10秒开始，保证用户体验一致性
    let uiTimeLeft = this.data.ROUND_TIME_LIMIT;
    this.setData({ timeRemaining: uiTimeLeft });
    
    console.log(`开始智能倒计时 - UI:${uiTimeLeft}秒, 服务器结束时间:${serverEndTime}`);
    
    const update = () => {
      // 1. UI倒计时递减
      uiTimeLeft--;
      this.setData({ timeRemaining: Math.max(0, uiTimeLeft) });
      
      // 2. 计算服务器剩余时间（权威）
      const serverTimeLeft = Math.ceil((new Date(serverEndTime) - new Date()) / 1000);
      
      // 3. 双重检查：UI时间到 OR 服务器时间到
      const uiTimeUp = uiTimeLeft <= 0;
      const serverTimeUp = serverTimeLeft <= 0;
      
      if (uiTimeUp || serverTimeUp) {
        console.log(`倒计时结束 - UI倒计时:${uiTimeLeft}秒, 服务器剩余:${serverTimeLeft}秒`);
        console.log(`结束原因: ${uiTimeUp ? 'UI时间到' : ''} ${serverTimeUp ? '服务器时间到' : ''}`);
        
        this.clearCountdownTimer();
        this.setData({ 
          hasSubmitted: true,
          timeRemaining: 0 
        });
        return;
      }
      
      // 4. 可选：如果服务器时间异常（比UI快太多），同步调整
      if (serverTimeLeft < uiTimeLeft - 2) {
        console.log(`时间同步调整: UI:${uiTimeLeft} -> 服务器:${serverTimeLeft}`);
        uiTimeLeft = serverTimeLeft;
        this.setData({ timeRemaining: Math.max(0, uiTimeLeft) });
      }
    };
    
    // 立即执行一次，然后每秒更新
    update();
    this.data.countdownTimer = setInterval(update, 1000);
  },

  // ===================================================================
  //  用户交互
  // ===================================================================

  /**
   * 处理用户选择答案事件
   * 
   * @function selectAnswer
   * @param {Object} e - 事件对象
   * @param {Object} e.currentTarget.dataset.answer - 用户选择的答案
   * @description
   * 1. 检查是否可以选择答案（未提交且在答题阶段）
   * 2. 记录用户选择
   * 3. 自动触发答案提交
   * @memberof pages/battle
   */
  selectAnswer: function(e) {
    if (this.data.hasSubmitted || this.data.gamePhase !== 'answering') return;
    
    const answer = e.currentTarget.dataset.answer;
    console.log(`选择答案: ${answer}`);
    
    this.setData({ selectedAnswer: answer });
    this.submitAnswer();
  },

  /**
   * 提交用户答案到服务器
   * 
   * @async
   * @function submitAnswer
   * @description
   * 提交流程：
   * 1. 验证提交条件（未提交且已选择答案）
   * 2. 调用云函数提交答案
   * 3. 处理提交结果
   * 
   * 错误处理：
   * - 提交失败：显示错误信息，允许重新提交
   * - 网络错误：显示错误信息，允许重新提交
   * 
   * @memberof pages/battle
   */
  submitAnswer: async function() {
    if (this.data.hasSubmitted || !this.data.selectedAnswer) return;

    console.log(`提交答案: ${this.data.selectedAnswer}`);
    this.setData({ hasSubmitted: true });
    
    try {
      const res = await wx.cloud.callFunction({
        name: 'game',
        data: {
          action: 'submitAnswer',
          matchId: this.data.matchId,
          userId: this.data.userInfo._id,
          answer: this.data.selectedAnswer
        }
      });

      if (res.result && res.result.success) {
        console.log('答案提交成功:', res.result);
        this.showAnswerResult(res.result);
      } else {
        console.log('答案提交失败:', res.result?.message);
        wx.showToast({ title: res.result?.message || '提交失败', icon: 'none' });
        this.setData({ hasSubmitted: false });
      }
    } catch (error) {
      console.error('提交答案异常:', error);
      this.setData({ hasSubmitted: false });
    }
  },

  // ===================================================================
  //  结果显示
  // ===================================================================

  /**
   * 显示单题答题结果
   * 
   * @function showAnswerResult
   * @param {Object} result - 服务器返回的答题结果
   * @param {string} result.message - 结果提示信息
   * @param {number} result.points - 获得的分数
   * @param {boolean} result.isCorrect - 是否回答正确
   * @description
   * 显示流程：
   * 1. 获取正确答案
   * 2. 更新UI显示结果
   * 3. 设置自动隐藏定时器
   * @memberof pages/battle
   */
  showAnswerResult: function(result) {
    console.log('显示答题结果:', result);
    
    // 获取正确答案（从当前题目中获取）
    const correctAnswer = this.data.currentQuestion?.correctAnswer || '未知';
    
    this.setData({
      showResult: true,
      resultInfo: {
        message: result.message,
        points: result.points || 0,
        isCorrect: result.isCorrect,
        correctAnswer: correctAnswer,
        selectedAnswer: this.data.selectedAnswer
      }
    });

    console.log('结果信息已设置:', this.data.resultInfo);

    // 2秒后自动隐藏结果
    this.data.resultTimer = setTimeout(() => {
      this.setData({ showResult: false });
    }, 2000);
  },

  /**
   * 显示整场游戏结果
   * 
   * @function showGameResult
   * @param {Object} gameState - 游戏最终状态
   * @param {Array} gameState.players - 玩家信息数组
   * @description
   * 结果处理流程：
   * 1. 计算玩家得分
   * 2. 确定胜负状态
   * 3. 更新UI显示
   * 
   * 结果类型：
   * - 胜利：我方分数高
   * - 惜败：对方分数高
   * - 平局：分数相同
   * @memberof pages/battle
   */
  showGameResult: function(gameState) {
    console.log('显示游戏最终结果:', gameState);
    
    const myInfo = gameState.players.find(p => p.userId === this.data.userInfo._id) || { score: 0 };
    const opponentInfo = gameState.players.find(p => p.userId !== this.data.userInfo._id) || { score: 0 };
    
    let resultText = '平局';
    let resultClass = 'draw';
    
    if (myInfo.score > opponentInfo.score) {
      resultText = '胜利！';
      resultClass = 'victory';
    } else if (myInfo.score < opponentInfo.score) {
      resultText = '惜败';
      resultClass = 'defeat';
    }

    this.setData({
      showGameResult: true,
      gameResult: {
        text: resultText,
        class: resultClass,
        myInfo: myInfo,
        opponentInfo: opponentInfo
      }
    });
    
    console.log('游戏结果已设置:', this.data.gameResult);
  },

  /**
   * 返回游戏主页
   * 
   * @function goHome
   * @description
   * 使用reLaunch完全重置页面栈，
   * 确保用户不能通过返回按钮重新进入已结束的对战
   * @memberof pages/battle
   */
  goHome: function() {
    console.log('返回游戏主页');
    wx.reLaunch({
      url: '/pages/game/game'
    });
  },

  // ===================================================================
  //  工具函数
  // ===================================================================

  /**
   * 清理所有定时器
   * 
   * @function clearAllTimers
   * @description
   * 清理三类定时器：
   * 1. 状态轮询定时器
   * 2. 答题倒计时定时器
   * 3. 结果显示定时器
   * 
   * 在以下情况调用：
   * - 页面卸载时
   * - 游戏结束时
   * - 需要重置所有定时器时
   * @memberof pages/battle
   */
  clearAllTimers: function() {
    this.clearStatusTimer();
    this.clearCountdownTimer();
    this.clearResultTimer();
  },
  
  /**
   * 清理状态轮询定时器
   * 
   * @function clearStatusTimer
   * @description
   * 停止游戏状态的定期检查，
   * 在切换页面或游戏结束时调用
   * @memberof pages/battle
   */
  clearStatusTimer: function() {
    if (this.data.statusTimer) {
      clearInterval(this.data.statusTimer);
      this.data.statusTimer = null;
    }
  },
  
  /**
   * 清理答题倒计时定时器
   * 
   * @function clearCountdownTimer
   * @description
   * 停止答题时间的倒计时，
   * 在以下情况调用：
   * - 答题完成时
   * - 切换题目时
   * - 游戏结束时
   * @memberof pages/battle
   */
  clearCountdownTimer: function() {
    if (this.data.countdownTimer) {
      clearInterval(this.data.countdownTimer);
      this.data.countdownTimer = null;
    }
  },

  /**
   * 清理结果显示定时器
   * 
   * @function clearResultTimer
   * @description
   * 停止结果自动隐藏的定时器，
   * 在以下情况调用：
   * - 手动隐藏结果时
   * - 切换题目时
   * - 游戏结束时
   * @memberof pages/battle
   */
  clearResultTimer: function() {
    if (this.data.resultTimer) {
      clearTimeout(this.data.resultTimer);
      this.data.resultTimer = null;
    }
  }
});