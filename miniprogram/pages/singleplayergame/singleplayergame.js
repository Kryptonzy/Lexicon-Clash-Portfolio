// pages/singleplayergame/singleplayergame.js
const db = wx.cloud.database();
const _ = db.command;

function formatType(typeStr) {
  if (!typeStr) return '';
  return `${typeStr}.`;
}

Page({
  data: {
    // 通用数据
    viewState: 'selection',
    identityLevel: '',
    debugMode: true,
    
    // Wordle 游戏相关数据
    targetWord: '',
    grid: [],
    currentRow: 0,
    currentGuess: '',
    gameStatus: 'playing', // 'playing', 'won', 'lost'
    keyStates: {},
    keyboardRows: [
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
      ['enter', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'backspace']
    ],
    
    // 记忆卡片游戏相关数据
    difficulties: {
      easy: { rows: 4, cols: 3, pairs: 6, levelName: 'easy' },
      medium: { rows: 5, cols: 4, pairs: 10, levelName: 'medium' },
      hard: { rows: 6, cols: 6, pairs: 18, levelName: 'hard' }
    },
    currentDifficulty: null,
    cards: [],
    flippedCards: [],
    isChecking: false,
    matchedPairs: 0,
    isGameEnd: false,
    isGameStarted: false,
    timer: null,
    seconds: 0,
    timeDisplay: '00:00',
    leaderboard: { easy: [], medium: [], hard: [] },
    currentLeaderboardTab: 'easy',
  },

  /**
   * 生命周期函数--监听页面加载
   * 
   * @function onLoad
   * @param {Object} options - 页面参数
   * @param {string} options.identityLevel - 用户身份等级
   * @description
   * 1. 验证身份等级参数
   * 2. 加载排行榜数据
   * 
   * 错误处理：
   * - 缺少身份信息：显示错误提示并返回
   * @memberof pages/singleplayergame
   */
  onLoad(options) {
    if (options.identityLevel) {
      this.setData({ identityLevel: options.identityLevel });
    } else {
      wx.showToast({
        title: '缺少身份信息',
        icon: 'error',
        complete: () => wx.navigateBack()
      });
      return;
    }
    this.loadLeaderboard();
  },

  /**
   * 生命周期函数--监听页面卸载
   * 
   * @function onUnload
   * @description
   * 清理工作：
   * - 停止计时器
   * @memberof pages/singleplayergame
   */
  onUnload() {
    this.stopTimer();
  },

  // =======================================
  // 公共方法
  // =======================================

  /**
   * 返回游戏选择菜单
   * 
   * @function goToSelectionMenu
   * @description
   * 处理流程：
   * 1. 重置所有游戏状态
   * 2. 切换视图到选择界面
   * 3. 更新导航栏标题
   * @memberof pages/singleplayergame
   */
  goToSelectionMenu() {
    this.resetGameState();
    this.setData({ viewState: 'selection' });
    wx.setNavigationBarTitle({ title: '选择单人模式' });
  },

  /**
   * 重置所有游戏状态
   * 
   * @function resetGameState
   * @description
   * 重置内容：
   * 1. 记忆游戏状态：
   *    - 难度设置
   *    - 卡片数据
   *    - 游戏进度
   *    - 计时器
   * 
   * 2. Wordle游戏状态：
   *    - 网格数据
   *    - 当前进度
   *    - 键盘状态
   *    - 目标单词
   * @memberof pages/singleplayergame
   */
  resetGameState() {
    // 重置所有游戏状态
    this.stopTimer();
    this.setData({
      // 记忆游戏状态重置
      currentDifficulty: null,
      cards: [],
      flippedCards: [],
      isChecking: false,
      matchedPairs: 0,
      isGameEnd: false,
      seconds: 0,
      timeDisplay: '00:00',
      isGameStarted: false,
      
      // Wordle游戏状态重置
      grid: [],
      currentRow: 0,
      currentGuess: '',
      gameStatus: 'playing',
      keyStates: {},
      targetWord: '',
    });
  },

  // =======================================
  // 导航方法
  // =======================================

  /**
   * 切换到Wordle游戏界面
   * 
   * @function navigateToWordle
   * @description
   * 处理流程：
   * 1. 重置游戏状态
   * 2. 切换视图到Wordle游戏
   * 3. 更新导航栏标题
   * 4. 初始化Wordle游戏
   * @memberof pages/singleplayergame
   */
  navigateToWordle() {
    this.resetGameState();
    this.setData({ viewState: 'wordle_game' });
    wx.setNavigationBarTitle({ title: 'Wordle 猜词游戏' });
    this.initWordleGame();
  },

  /**
   * 切换到记忆卡片游戏界面
   * 
   * @function switchToMemoryMatch
   * @description
   * 处理流程：
   * 1. 重置游戏状态
   * 2. 切换视图到记忆卡片游戏
   * 3. 更新导航栏标题
   * @memberof pages/singleplayergame
   */
  switchToMemoryMatch() {
    this.resetGameState();
    this.setData({ viewState: 'memory_match' });
    wx.setNavigationBarTitle({ title: '记忆卡片挑战' });
  },

  // =======================================
  // Wordle 游戏相关方法
  // =======================================

  /**
   * 初始化Wordle游戏
   * 
   * @async
   * @function initWordleGame
   * @description
   * 初始化流程：
   * 1. 重置游戏状态：
   *    - 创建空网格
   *    - 重置行号和猜测
   *    - 重置键盘状态
   * 
   * 2. 获取目标单词：
   *    - 从数据库随机获取5字母单词
   *    - 转换为小写
   * 
   * 错误处理：
   * - 数据库查询失败：使用备用单词
   * - 未找到合适单词：使用备用单词
   * 
   * 状态更新：
   * - 游戏网格
   * - 目标单词
   * - 游戏状态
   * @memberof pages/singleplayergame
   */
  async initWordleGame() {
    this.setData({
      grid: this.createEmptyGrid(),
      currentRow: 0,
      currentGuess: '',
      gameStatus: 'playing',
      keyStates: {},
      targetWord: '',
    });
    
    wx.showLoading({ title: '获取单词中...' });
    try {
      // 从数据库中随机获取一个5字母的单词
      const res = await db.collection('words').aggregate()
        .match({
          // 正则表达式匹配长度为5的单词
          word: db.RegExp({ regexp: '^[a-zA-Z]{5}$' })
        })
        .sample({ size: 1 })
        .end();
      
      if (res.list.length === 0) {
        throw new Error('未找到5字母单词');
      }
      const word = res.list[0].word.toLowerCase();
      this.setData({ targetWord: word });
      console.log("本局目标单词:", word); // 在控制台打印答案，方便测试
    } catch(err) {
      console.error("获取单词失败", err);
      wx.showToast({ title: '获取单词失败', icon: 'none' });
      // 降级处理，使用一个备用单词
      this.setData({ targetWord: 'apple' });
    } finally {
      wx.hideLoading();
    }
  },

  /**
   * 创建Wordle游戏空网格
   * 
   * @function createEmptyGrid
   * @returns {Array<Array<Object>>} 6x5的二维数组，每个元素包含letter和state属性
   * @description
   * 网格结构：
   * - 6行（最大尝试次数）
   * - 每行5列（单词长度）
   * - 每个格子包含：
   *   - letter: 字母
   *   - state: 状态（correct/present/absent）
   * @memberof pages/singleplayergame
   */
  createEmptyGrid() {
    const grid = [];
    for (let i = 0; i < 6; i++) {
      const row = [];
      for (let j = 0; j < 5; j++) {
        row.push({ letter: '', state: '' }); // state: correct, present, absent
      }
      grid.push(row);
    }
    return grid;
  },

  /**
   * 处理Wordle游戏键盘点击事件
   * 
   * @function handleKeyPress
   * @param {Object} e - 事件对象
   * @param {Object} e.currentTarget.dataset - 事件目标数据集
   * @param {string} e.currentTarget.dataset.key - 按键值
   * @description
   * 按键处理流程：
   * 1. 检查游戏状态是否为进行中
   * 2. 根据按键类型执行不同操作：
   *    - enter: 提交猜测
   *    - backspace: 删除最后一个字母
   *    - 字母键: 添加到当前猜测（限制长度为5）
   * 
   * 状态更新：
   * - 当前猜测字符串
   * - 网格显示
   * 
   * 限制条件：
   * - 游戏必须在进行中
   * - 猜测长度不超过5个字母
   * @memberof pages/singleplayergame
   */
  handleKeyPress(e) {
    if (this.data.gameStatus !== 'playing') return;

    const key = e.currentTarget.dataset.key;
    let guess = this.data.currentGuess;
    
    if (key === 'enter') {
      this.submitGuess();
    } else if (key === 'backspace') {
      this.setData({
        currentGuess: guess.slice(0, -1)
      });
      this.updateGrid();
    } else if (guess.length < 5) {
      this.setData({
        currentGuess: guess + key
      });
      this.updateGrid();
    }
  },
  
  /**
   * 实时更新Wordle游戏网格显示
   * 
   * @function updateGrid
   * @description
   * 更新流程：
   * 1. 获取当前行
   * 2. 更新每个格子：
   *    - 填入当前猜测的字母
   *    - 清空未输入的格子
   * 
   * 状态维护：
   * - 保持网格显示与当前猜测同步
   * - 确保未输入的格子为空
   * @memberof pages/singleplayergame
   */
  updateGrid() {
    const { grid, currentRow, currentGuess } = this.data;
    const row = grid[currentRow];
    for (let i = 0; i < 5; i++) {
      row[i].letter = currentGuess[i] || '';
    }
    this.setData({
      [`grid[${currentRow}]`]: row
    });
  },

  /**
   * 提交当前行的猜测
   * 
   * @function submitGuess
   * @description
   * 处理流程：
   * 1. 验证猜测长度
   * 2. 评估猜测结果：
   *    - 计算每个字母的状态
   *    - 更新网格显示
   *    - 更新键盘状态
   * 
   * 游戏状态更新：
   * - 猜对：设置为胜利
   * - 用完6次机会：设置为失败
   * - 继续：进入下一行
   * 
   * 状态维护：
   * - 网格状态
   * - 键盘状态
   * - 当前行号
   * - 当前猜测
   * - 游戏状态
   * 
   * 错误处理：
   * - 字母数量不足：显示提示
   * @memberof pages/singleplayergame
   */
  submitGuess() {
    const { currentGuess, targetWord, currentRow, grid, keyStates } = this.data;
    
    if (currentGuess.length !== 5) {
      wx.showToast({ title: '字母数量不足', icon: 'none' });
      return;
    }

    // 核心验证逻辑
    const evaluation = this.evaluateGuess(currentGuess, targetWord);
    const updatedKeyStates = { ...keyStates };
    
    // 更新网格状态和键盘状态
    const newRow = grid[currentRow];
    evaluation.forEach((state, index) => {
      newRow[index].state = state;
      const letter = currentGuess[index];
      // 更新键盘状态，优先保留 'correct'
      if (!updatedKeyStates[letter] || updatedKeyStates[letter] !== 'correct') {
        updatedKeyStates[letter] = state;
      }
    });

    this.setData({
      [`grid[${currentRow}]`]: newRow,
      keyStates: updatedKeyStates
    });

    // 检查游戏是否结束
    if (currentGuess === targetWord) {
      this.setData({ gameStatus: 'won' });
    } else if (currentRow === 5) {
      this.setData({ gameStatus: 'lost' });
    } else {
      // 进入下一行
      this.setData({
        currentRow: currentRow + 1,
        currentGuess: ''
      });
    }
  },

  /**
   * Wordle游戏猜测评估算法
   * 
   * @function evaluateGuess
   * @param {string} guess - 玩家的猜测单词
   * @param {string} target - 目标单词
   * @returns {Array<string>} 每个字母的状态数组（'correct'/'present'/'absent'）
   * @description
   * 评估流程：
   * 1. 第一遍扫描：
   *    - 检查完全匹配的字母（位置和字母都正确）
   *    - 标记为'correct'（绿色）
   *    - 从目标单词中移除已匹配字母
   * 
   * 2. 第二遍扫描：
   *    - 检查存在但位置不正确的字母
   *    - 标记为'present'（黄色）
   *    - 从目标单词中移除已使用字母
   * 
   * 3. 剩余字母：
   *    - 标记为'absent'（灰色）
   * 
   * 注意事项：
   * - 每个目标字母只能匹配一次
   * - 优先匹配完全正确的位置
   * @memberof pages/singleplayergame
   */
  evaluateGuess(guess, target) {
    const result = Array(5).fill('absent');
    const targetLetters = target.split('');

    // 第一遍：检查完全正确（绿色）的字母
    for (let i = 0; i < 5; i++) {
      if (guess[i] === targetLetters[i]) {
        result[i] = 'correct';
        targetLetters[i] = null; // 标记已使用，防止重复匹配
      }
    }

    // 第二遍：检查存在但位置不正确（黄色）的字母
    for (let i = 0; i < 5; i++) {
      if (result[i] !== 'correct') { // 只检查非绿色的字母
        const letterIndex = targetLetters.indexOf(guess[i]);
        if (letterIndex > -1) {
          result[i] = 'present';
          targetLetters[letterIndex] = null; // 标记已使用
        }
      }
    }
    
    return result;
  },

  // =======================================
  // 记忆卡片游戏相关方法
  // =======================================

  /**
   * 加载记忆卡片游戏排行榜
   * 
   * @async
   * @function loadLeaderboard
   * @description
   * 加载流程：
   * 1. 并行加载三个难度的排行榜：
   *    - 简单模式（easy）
   *    - 中等模式（medium）
   *    - 困难模式（hard）
   * 2. 每个难度获取前5名记录
   * 3. 按完成时间升序排序
   * 
   * 错误处理：
   * - 加载失败时记录错误日志
   * @memberof pages/singleplayergame
   */
  async loadLeaderboard() {
    try {
      const [easyRes, mediumRes, hardRes] = await Promise.all([
        db.collection('leaderboard').where({ difficulty: 'easy' }).orderBy('seconds', 'asc').limit(5).get(),
        db.collection('leaderboard').where({ difficulty: 'medium' }).orderBy('seconds', 'asc').limit(5).get(),
        db.collection('leaderboard').where({ difficulty: 'hard' }).orderBy('seconds', 'asc').limit(5).get()
      ]);
      this.setData({
        'leaderboard.easy': easyRes.data,
        'leaderboard.medium': mediumRes.data,
        'leaderboard.hard': hardRes.data
      });
    } catch (err) {
      console.error("加载排行榜失败", err);
    }
  },

  /**
   * 切换排行榜标签页
   * 
   * @function switchLeaderboardTab
   * @param {Object} e - 事件对象
   * @param {Object} e.currentTarget.dataset - 事件目标数据集
   * @param {string} e.currentTarget.dataset.tab - 目标标签页
   * @memberof pages/singleplayergame
   */
  switchLeaderboardTab(e) {
    this.setData({
      currentLeaderboardTab: e.currentTarget.dataset.tab
    });
  },

  /**
   * 开始记忆卡片游戏
   * 
   * @async
   * @function handleStartGame
   * @param {Object} e - 事件对象
   * @param {Object} e.currentTarget.dataset - 事件目标数据集
   * @param {string} e.currentTarget.dataset.level - 游戏难度级别
   * @description
   * 初始化流程：
   * 1. 重置游戏状态
   * 2. 加载对应难度的词库
   * 3. 初始化游戏面板
   * 4. 启动计时器
   * 
   * 错误处理：
   * - 词库加载失败：返回选择菜单
   * - 游戏初始化异常：显示错误提示
   * 
   * 状态维护：
   * - 游戏难度
   * - 游戏状态标记
   * - 计时器
   * - 匹配状态
   * - 翻牌状态
   * @memberof pages/singleplayergame
   */
  async handleStartGame(e) {
    const level = e.currentTarget.dataset.level;
    const difficulty = this.data.difficulties[level];

    this.setData({
      currentDifficulty: difficulty,
      isGameStarted: true,
      isGameEnd: false,
      seconds: 0,
      timeDisplay: '00:00',
      matchedPairs: 0,
      flippedCards: [],
      isChecking: false
    });

    wx.showLoading({ title: '正在加载词库...', mask: true });

    try {
      const wordPairs = await this.fetchWordPairs(difficulty.pairs);
      if (!wordPairs) {
        wx.hideLoading();
        this.goToSelectionMenu();
        return;
      }

      this.initGameboard(wordPairs);
      wx.hideLoading();
      this.startTimer();
    } catch (err) {
      console.error("开始游戏流程异常", err);
      wx.hideLoading();
      wx.showToast({ title: '开始游戏失败', icon: 'none' });
      this.goToSelectionMenu();
    }
  },

  /**
   * 获取记忆卡片游戏的单词对
   * 
   * @async
   * @function fetchWordPairs
   * @param {number} numPairs - 需要获取的单词对数量
   * @returns {Promise<Array<Object>|null>} 单词对数组或null（获取失败时）
   * @description
   * 获取流程：
   * 1. 根据用户身份等级确定CEFR等级范围
   * 2. 从数据库随机获取指定数量的单词
   * 3. 处理单词数据：
   *    - 提取主要翻译
   *    - 获取词性信息
   *    - 格式化返回数据
   * 
   * 错误处理：
   * - 词库数量不足：显示提示并返回null
   * - 数据库查询失败：显示错误提示并返回null
   * 
   * 返回数据格式：
   * - en: 英文单词
   * - zh: 中文翻译
   * - type: 词性
   * @memberof pages/singleplayergame
   */
  async fetchWordPairs(numPairs) {
    const cefrMap = {
      'beginner': ['A1', 'A2'],
      'intermediate': ['B1'],
      'advanced': ['B2'],
      'expert': ['B2'],
    };
    
    const identityLevel = this.data.identityLevel;
    const cefrLevels = cefrMap[identityLevel] || ['A1', 'A2'];

    try {
      const res = await db.collection('words')
        .aggregate()
        .match({ cefr: _.in(cefrLevels) })
        .sample({ size: numPairs })
        .end();

      if (res.list && res.list.length >= numPairs) {
        return res.list.map(item => {
          const mainTranslation = (item.translations && item.translations[0]) 
            ? item.translations[0].translation.split('，')[0].split(',')[0] 
            : '无释义';
          const type = (item.translations && item.translations[0]) 
            ? item.translations[0].type || '' 
            : '';
          return {
            en: item.word,
            zh: mainTranslation,
            type: type
          };
        });
      } else {
        const returnedCount = res.list ? res.list.length : 0;
        wx.showToast({ title: `该等级词库不足(需${numPairs},仅${returnedCount})`, icon: 'none' });
        return null;
      }
    } catch (err) {
      console.error('数据库查询失败', err);
      wx.showToast({ title: '网络错误，请重试', icon: 'none' });
      return null;
    }
  },

  /**
   * 初始化记忆卡片游戏面板
   * 
   * @function initGameboard
   * @param {Array<Object>} wordPairs - 单词对数组
   * @description
   * 初始化流程：
   * 1. 创建卡片列表：
   *    - 为每个单词对创建两张卡片（英文和中文）
   *    - 设置卡片属性（ID、单词、词性、匹配ID等）
   * 2. 随机打乱卡片顺序
   * 3. 重置游戏状态：
   *    - 清空已翻开的卡片
   *    - 重置检查状态
   *    - 重置匹配对数
   * 
   * 卡片属性：
   * - id: 唯一标识
   * - word: 显示的文字
   * - type: 词性
   * - matchId: 匹配对ID
   * - isFlipped: 是否翻开
   * - isMatched: 是否已匹配
   * @memberof pages/singleplayergame
   */
  initGameboard(wordPairs) {
    let cardList = [];
    wordPairs.forEach((pair, index) => {
      cardList.push({ 
        id: index * 2, 
        word: pair.en, 
        type: formatType(pair.type), 
        matchId: index, 
        isFlipped: false, 
        isMatched: false 
      });
      cardList.push({ 
        id: index * 2 + 1, 
        word: pair.zh, 
        type: formatType(pair.type), 
        matchId: index, 
        isFlipped: false, 
        isMatched: false 
      });
    });
    this.shuffle(cardList);
    this.setData({ 
      cards: cardList, 
      flippedCards: [], 
      isChecking: false, 
      matchedPairs: 0 
    });
  },

  /**
   * 随机打乱数组顺序
   * 
   * @function shuffle
   * @param {Array} arr - 需要打乱的数组
   * @description
   * 使用Fisher-Yates洗牌算法
   * 从数组末尾开始，将当前元素与随机位置的元素交换
   * @memberof pages/singleplayergame
   */
  shuffle(arr) {
    let i = arr.length;
    while (i) {
      let j = Math.floor(Math.random() * i--);
      [arr[j], arr[i]] = [arr[i], arr[j]];
    }
  },

  /**
   * 处理卡片翻转事件
   * 
   * @function flipCard
   * @param {Object} e - 事件对象
   * @param {Object} e.currentTarget.dataset - 事件目标数据集
   * @param {number} e.currentTarget.dataset.index - 卡片索引
   * @description
   * 处理流程：
   * 1. 检查游戏状态：
   *    - 游戏是否结束
   *    - 是否正在检查匹配
   *    - 游戏是否已开始
   * 
   * 2. 检查卡片状态：
   *    - 是否已翻开
   *    - 是否已匹配
   *    - 当前翻开数量是否已达上限
   * 
   * 3. 更新状态：
   *    - 更新卡片翻转状态
   *    - 更新已翻开卡片列表
   * 
   * 4. 检查匹配：
   *    - 当翻开两张卡片时触发匹配检查
   * 
   * 限制条件：
   * - 游戏必须在进行中
   * - 卡片必须未翻开且未匹配
   * - 同时翻开的卡片不超过2张
   * @memberof pages/singleplayergame
   */
  flipCard(e) {
    if (this.data.isGameEnd || this.data.isChecking || !this.data.isGameStarted) {
      console.log('游戏状态不允许翻牌:', {
        isGameEnd: this.data.isGameEnd,
        isChecking: this.data.isChecking,
        isGameStarted: this.data.isGameStarted
      });
      return;
    }

    const index = e.currentTarget.dataset.index;
    const card = this.data.cards[index];
    
    if (card.isFlipped || card.isMatched) {
      console.log('卡片状态不允许翻牌:', {
        isFlipped: card.isFlipped,
        isMatched: card.isMatched
      });
      return;
    }

    if (this.data.flippedCards.length >= 2) {
      console.log('已有两张卡片翻开');
      return;
    }

    // 使用兼容的方式更新卡片状态
    this.setData({
      [`cards[${index}].isFlipped`]: true
    });

    // 使用兼容的方式更新翻开的卡片数组
    const newFlippedCards = this.data.flippedCards.concat([card]);
    this.setData({
      flippedCards: newFlippedCards
    });

    console.log('翻牌成功:', card.word, '已翻开数量:', newFlippedCards.length);

    if (newFlippedCards.length === 2) {
      this.checkForMatch();
    }
  },

  /**
   * 检查已翻开卡片是否匹配
   * 
   * @function checkForMatch
   * @description
   * 检查流程：
   * 1. 设置检查状态标记
   * 2. 获取已翻开的两张卡片
   * 3. 比较卡片matchId：
   *    - 匹配成功：标记卡片为已匹配
   *    - 匹配失败：延迟翻回卡片
   * 
   * 状态更新：
   * - 卡片匹配状态
   * - 已匹配对数
   * - 游戏结束检查
   * 
   * 注意事项：
   * - 使用兼容的方式更新数据
   * - 延迟处理不匹配的情况
   * @memberof pages/singleplayergame
   */
  checkForMatch() {
    this.setData({ isChecking: true });
    const flippedCards = this.data.flippedCards;
    const card1 = flippedCards[0];
    const card2 = flippedCards[1];
    
    if (card1.matchId === card2.matchId) {
      // 匹配成功 - 使用兼容的方式更新所有匹配的卡片
      const cards = this.data.cards;
      for (let i = 0; i < cards.length; i++) {
        if (cards[i].matchId === card1.matchId) {
          this.setData({
            [`cards[${i}].isMatched`]: true
          });
        }
      }
      
      const newMatchedPairs = this.data.matchedPairs + 1;
      
      this.setData({ 
        matchedPairs: newMatchedPairs, 
        flippedCards: [], 
        isChecking: false 
      });
      
      if (newMatchedPairs === this.data.currentDifficulty.pairs) {
        this.stopTimer();
        this.updateLeaderboard(this.data.seconds);
        this.setData({ isGameEnd: true });
        wx.showToast({ title: '挑战成功！', icon: 'success' });
      }
    } else {
      // 匹配失败，延迟翻回
      setTimeout(() => {
        const cards = this.data.cards;
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          if (!card.isMatched && (card.id === card1.id || card.id === card2.id)) {
            this.setData({
              [`cards[${i}].isFlipped`]: false
            });
          }
        }
        
        this.setData({ 
          flippedCards: [], 
          isChecking: false 
        });
      }, 1000);
    }
  },

  /**
   * 更新游戏排行榜记录
   * 
   * @async
   * @function updateLeaderboard
   * @param {number} timeInSeconds - 完成游戏所用的时间（秒）
   * @description
   * 更新流程：
   * 1. 获取用户信息
   * 2. 显示上传加载提示
   * 3. 向数据库添加新记录：
   *    - 完成时间（秒数和显示格式）
   *    - 难度级别
   *    - 用户信息（ID、昵称、头像）
   *    - 时间戳
   * 4. 刷新排行榜显示
   * 
   * 错误处理：
   * - 无用户信息时终止操作
   * - 上传失败时记录错误信息
   * @memberof pages/singleplayergame
   */
  async updateLeaderboard(timeInSeconds) {
    const userInfo = wx.getStorageSync('userInfo');
    if (!userInfo) return;
    
    wx.showLoading({ title: '上传记录中...' });
    try {
      await db.collection('leaderboard').add({
        data: {
          seconds: timeInSeconds,
          displayTime: this.data.timeDisplay,
          difficulty: this.data.currentDifficulty.levelName,
          userId: userInfo._id || userInfo.openId,
          nickName: userInfo.nickName,
          avatarUrl: userInfo.avatarUrl,
          timestamp: new Date()
        }
      });
      wx.hideLoading();
      this.loadLeaderboard();
    } catch (err) {
      wx.hideLoading();
      console.error("排行榜记录上传失败", err);
    }
  },

  /**
   * 调试模式下立即完成游戏
   * 
   * @function handleWinNow
   * @description
   * 处理流程：
   * 1. 检查调试模式和游戏状态
   * 2. 停止计时器
   * 3. 计算最终时间（至少1秒）
   * 4. 更新排行榜
   * 5. 设置所有卡片为已匹配状态
   * 6. 更新游戏状态为结束
   * 
   * 限制条件：
   * - 仅在调试模式下可用
   * - 游戏未结束时可用
   * @memberof pages/singleplayergame
   */
  handleWinNow() {
    if (!this.data.debugMode || this.data.isGameEnd) return;
    
    this.stopTimer();
    const finalSeconds = this.data.seconds > 0 ? this.data.seconds : 1;
    this.updateLeaderboard(finalSeconds);
    
    // 使用兼容的方式设置所有卡片为匹配状态
    const cards = this.data.cards;
    for (let i = 0; i < cards.length; i++) {
      this.setData({
        [`cards[${i}].isFlipped`]: true,
        [`cards[${i}].isMatched`]: true
      });
    }
    
    this.setData({ 
      isGameEnd: true 
    });
    wx.showToast({ title: '测试通关成功！', icon: 'success' });
  },

  /**
   * 启动游戏计时器
   * 
   * @function startTimer
   * @description
   * 处理流程：
   * 1. 停止已存在的计时器
   * 2. 创建新的计时器实例：
   *    - 每秒更新计数
   *    - 计算分钟和秒数
   *    - 更新显示格式（MM:SS）
   * 3. 保存计时器实例
   * 
   * 更新内容：
   * - 总秒数
   * - 显示时间（格式化）
   * - 计时器实例
   * @memberof pages/singleplayergame
   */
  startTimer() {
    this.stopTimer();
    const timerInstance = setInterval(() => {
      const newSeconds = this.data.seconds + 1;
      const minutes = Math.floor(newSeconds / 60);
      const seconds = newSeconds % 60;
      this.setData({
        seconds: newSeconds,
        timeDisplay: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
      });
    }, 1000);
    this.setData({ timer: timerInstance });
  },

  /**
   * 停止游戏计时器
   * 
   * @function stopTimer
   * @description
   * 处理流程：
   * 1. 检查计时器是否存在
   * 2. 清除计时器间隔
   * 3. 重置计时器实例
   * 
   * 注意事项：
   * - 安全处理，避免重复停止
   * - 清理资源，防止内存泄漏
   * @memberof pages/singleplayergame
   */
  stopTimer() {
    if (this.data.timer) {
      clearInterval(this.data.timer);
      this.setData({ timer: null });
    }
  }
});