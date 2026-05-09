/**
 * identity.js - 用户身份认证页面
 * 
 * 该页面实现用户教育背景和英语水平的选择流程：
 * 1. 多步骤选择界面（学生/已毕业）
 * 2. 根据选择动态展示不同选项
 * 3. 最终确定用户的身份等级
 * 4. 数据同步到云端
 * 
 * @module pages/identity
 */

const app = getApp()

Page({
  /**
   * 页面的初始数据
   * @property {number} step - 当前步骤（1-3）
   * @property {string} selectedCategory - 选择的主类别（如：学生、已毕业）
   * @property {string} selectedSubCategory - 选择的子类别（如：小学、初中等）
   * @property {string} selectedIdentity - 具体选择的身份
   * @property {string} identityLevel - 确定的身份等级（beginner/intermediate/advanced/expert）
   * @property {boolean} loading - 页面加载状态
   */
  data: {
    step: 1,
    selectedCategory: '',
    selectedSubCategory: '',
    selectedIdentity: '',
    identityLevel: '',
    loading: false,
    
    /**
     * 小学年级选项配置
     * @property {Array<Object>} primaryGrades - 小学各年级的配置信息
     * @property {string} primaryGrades[].id - 年级唯一标识符
     * @property {string} primaryGrades[].name - 年级名称
     * @property {string} primaryGrades[].level - 对应的英语水平（beginner/intermediate）
     * @property {string} primaryGrades[].icon - 显示的图标
     */
    primaryGrades: [
      { id: 'primary_1', name: '一年级', level: 'beginner', icon: '1️⃣' },
      { id: 'primary_2', name: '二年级', level: 'beginner', icon: '2️⃣' },
      { id: 'primary_3', name: '三年级', level: 'beginner', icon: '3️⃣' },
      { id: 'primary_4', name: '四年级', level: 'beginner', icon: '4️⃣' },
      { id: 'primary_5', name: '五年级', level: 'intermediate', icon: '5️⃣' },
      { id: 'primary_6', name: '六年级', level: 'intermediate', icon: '6️⃣' }
    ],
    
    /**
     * 初中年级选项配置
     * @property {Array<Object>} middleGrades - 初中各年级的配置信息
     * @property {string} middleGrades[].id - 年级唯一标识符
     * @property {string} middleGrades[].name - 年级名称
     * @property {string} middleGrades[].level - 对应的英语水平（intermediate/advanced）
     * @property {string} middleGrades[].icon - 显示的图标
     */
    middleGrades: [
      { id: 'middle_1', name: '初一', level: 'intermediate', icon: '7️⃣' },
      { id: 'middle_2', name: '初二', level: 'intermediate', icon: '8️⃣' },
      { id: 'middle_3', name: '初三', level: 'advanced', icon: '9️⃣' }
    ],
    
    /**
     * 高中年级选项配置
     * @property {Array<Object>} highGrades - 高中各年级的配置信息
     * @property {string} highGrades[].id - 年级唯一标识符
     * @property {string} highGrades[].name - 年级名称
     * @property {string} highGrades[].level - 对应的英语水平（advanced/expert）
     * @property {string} highGrades[].icon - 显示的图标
     */
    highGrades: [
      { id: 'high_1', name: '高一', level: 'advanced', icon: '📘' },
      { id: 'high_2', name: '高二', level: 'advanced', icon: '📚' },
      { id: 'high_3', name: '高三', level: 'expert', icon: '🎓' }
    ],
    
    /**
     * 大学专业类型选项配置
     * @property {Array<Object>} universityTypes - 大学专业类型的配置信息
     * @property {string} universityTypes[].id - 专业类型唯一标识符
     * @property {string} universityTypes[].name - 专业类型名称
     * @property {string} universityTypes[].level - 对应的英语水平（advanced/expert）
     * @property {string} universityTypes[].icon - 显示的图标
     */
    universityTypes: [
      { id: 'university_english', name: '英语专业', level: 'expert', icon: '🌐' },
      { id: 'university_other', name: '非英语专业', level: 'advanced', icon: '🏛️' }
    ],
    
    /**
     * 已毕业人士英语水平选项配置
     * @property {Array<Object>} graduatedLevels - 已毕业人士的英语水平配置
     * @property {string} graduatedLevels[].id - 水平唯一标识符
     * @property {string} graduatedLevels[].name - 水平名称
     * @property {string} graduatedLevels[].level - 标准化的英语水平（beginner/intermediate/advanced/expert）
     * @property {string} graduatedLevels[].icon - 显示的图标
     */
    graduatedLevels: [
      { id: 'beginner_grad', name: '初级', level: 'beginner', icon: '🌱' },
      { id: 'intermediate_grad', name: '中级', level: 'intermediate', icon: '🌿' },
      { id: 'advanced_grad', name: '高级', level: 'advanced', icon: '🌳' },
      { id: 'expert_grad', name: '专家级', level: 'expert', icon: '🏆' }
    ]
  },

  /**
   * 生命周期函数--监听页面加载
   * @function onLoad
   * @memberof pages/identity
   */
  onLoad() {
    console.log('Identity page loaded');
  },

  /**
   * 获取特定教育阶段的选项数组
   * 
   * @function getOptionsForStage
   * @param {string} stage - 教育阶段标识符（primary/middle/high/university）
   * @returns {Array<Object>} 对应阶段的选项数组
   * @memberof pages/identity
   */
  getOptionsForStage(stage) {
    switch (stage) {
      case 'primary': 
        return this.data.primaryGrades;
      case 'middle': 
        return this.data.middleGrades;
      case 'high': 
        return this.data.highGrades;
      case 'university': 
        return this.data.universityTypes;
      default:
        return [];
    }
  },

  /**
   * 选择身份大类（第一步）
   * 
   * 处理用户选择主要身份类别（如学生、已毕业）的逻辑：
   * 1. 获取用户选择的类别
   * 2. 更新选择状态
   * 3. 重置后续选择数据
   * 
   * @function selectCategory
   * @param {Object} e - 事件对象
   * @param {Object} e.currentTarget.dataset - 事件数据集
   * @param {string} e.currentTarget.dataset.category - 选择的类别值
   * @memberof pages/identity
   */
  selectCategory(e) {
    const category = e.currentTarget.dataset.category;
    
    this.setData({
      selectedCategory: category,
      selectedSubCategory: '',
      selectedIdentity: '',
      identityLevel: ''
    });
  },

  /**
   * 选择身份子类（第二步）
   * 
   * 处理用户选择具体类别的逻辑，针对不同身份类型有不同处理：
   * - 已毕业用户：直接选择英语水平，完成身份设置
   * - 在校学生：选择教育阶段，继续下一步
   * 
   * @function selectSubCategory
   * @param {Object} e - 事件对象
   * @param {Object} e.currentTarget.dataset - 事件数据集
   * @param {string} e.currentTarget.dataset.subcategory - 选择的子类别值
   * @memberof pages/identity
   */
  selectSubCategory(e) {
    const subCategory = e.currentTarget.dataset.subcategory;
    
    if (this.data.selectedCategory === 'graduated') {
      // 对于已毕业用户，直接在第二步选择英语水平并设置身份
      const item = this.data.graduatedLevels.find(item => item.id === subCategory);
      if (item) {
        this.setData({
          selectedSubCategory: subCategory,
          selectedIdentity: item.id,
          identityLevel: item.level
        });
      }
    } else {
      // 对于学生，第二步只选择教育阶段
      this.setData({
        selectedSubCategory: subCategory,
        selectedIdentity: '',
        identityLevel: ''
      });
    }
  },

  /**
   * 选择具体身份（第三步）
   * 
   * 处理用户选择具体身份和对应英语水平的逻辑：
   * 1. 获取选择的身份标识和对应的英语水平
   * 2. 更新状态数据
   * 
   * @function selectIdentity
   * @param {Object} e - 事件对象
   * @param {Object} e.currentTarget.dataset - 事件数据集
   * @param {string} e.currentTarget.dataset.identity - 选择的具体身份标识
   * @param {string} e.currentTarget.dataset.level - 对应的英语水平
   * @memberof pages/identity
   */
  selectIdentity(e) {
    const identity = e.currentTarget.dataset.identity;
    const level = e.currentTarget.dataset.level;
    
    this.setData({
      selectedIdentity: identity,
      identityLevel: level
    });
  },

  /**
   * 处理下一步按钮点击事件
   * 
   * 控制身份选择的步骤流程：
   * 1. 特殊处理已毕业用户（第二步直接完成）
   * 2. 普通用户的步骤递进（最多3步）
   * 3. 第三步特殊处理（加载具体选项）
   * 
   * @function nextStep
   * @memberof pages/identity
   */
  nextStep() {
    if (this.data.selectedCategory === 'graduated' && this.data.step === 2 && this.data.selectedSubCategory) {
      // 已毕业用户在第二步选择完后直接完成设置
      this.completeIdentitySetup();
      return;
    }
    
    if (this.data.step < 3) {
      const nextStep = this.data.step + 1;
      
      this.setData({
        step: nextStep
      });
      
      // 如果进入第三步，确认选项是否正确加载
      if (nextStep === 3) {
        const options = this.getStepThreeOptions();
        
        // 直接缓存到数据中供模板使用
        this.setData({
          stepThreeOptions: options
        });
      }
    }
  },

  /**
   * 处理返回上一步按钮点击事件
   * 
   * 控制身份选择的返回流程：
   * 1. 检查当前是否可以返回（步骤>1）
   * 2. 更新步骤状态
   * 
   * @function goBack
   * @memberof pages/identity
   */
  goBack() {
    if (this.data.step > 1) {
      const prevStep = this.data.step - 1;
      
      this.setData({
        step: prevStep
      });
    }
  },

  /**
   * 获取第三步的选项数据
   * 
   * 根据第二步选择的教育阶段，获取对应的具体选项：
   * - 小学：返回小学年级选项
   * - 初中：返回初中年级选项
   * - 高中：返回高中年级选项
   * - 大学：返回专业类型选项
   * 
   * @function getStepThreeOptions
   * @returns {Array<Object>} 对应教育阶段的选项数组
   * @memberof pages/identity
   */
  getStepThreeOptions() {
    const subCategory = this.data.selectedSubCategory;
    
    // 明确地返回对应的数组
    return this.getOptionsForStage(subCategory);
  },

  /**
   * 完成身份设置并提交到服务器
   * 
   * 处理用户完成身份选择后的操作：
   * 1. 验证选择的完整性
   * 2. 调用云函数更新用户档案
   * 3. 更新本地存储和全局状态
   * 4. 完成后跳转到游戏页面
   * 
   * 错误处理：
   * - 选择未完成：提示用户继续选择
   * - 网络错误：显示错误信息
   * - 服务器错误：显示错误信息
   * 
   * @async
   * @function completeIdentitySetup
   * @throws {Error} 当云函数调用失败时抛出错误
   * @memberof pages/identity
   */
  async completeIdentitySetup() {
    // 验证选择的完整性
    if (!this.data.selectedIdentity || !this.data.identityLevel) {
      wx.showToast({
        title: '请选择您的身份',
        icon: 'none'
      });
      return;
    }

    this.setData({ loading: true });

    try {
      // 调用云函数更新用户档案
      const result = await wx.cloud.callFunction({
        name: 'user',
        data: {
          action: 'completeProfile',
          educationChoice: this.data.selectedIdentity,
          identityLevel: this.data.identityLevel
        }
      });

      if (result.result && result.result.success) {
        // 更新全局用户信息
        const updatedProfile = result.result.profile;
        app.globalData.userInfo = updatedProfile;
        app.globalData.identityLevel = updatedProfile.identityLevel;
        
        // 更新本地存储
        wx.setStorageSync('userInfo', updatedProfile);

        // 显示成功提示
        wx.showToast({
          title: '设置成功',
          icon: 'success'
        });

        // 延迟跳转到游戏页面
        setTimeout(() => {
          wx.switchTab({
            url: '/pages/game/game'
          });
        }, 1500);
      } else {
        throw new Error(result.result?.error || '设置失败');
      }

    } catch (error) {
      console.error('身份设置失败:', error);
      wx.showToast({
        title: error.message || '设置失败',
        icon: 'none'
      });
    } finally {
      this.setData({ loading: false });
    }
  }
})