# 架构说明

本文档说明 `Lexicon-Clash` 微信小程序前端的页面组织、状态流与模块职责。

## 总体结构

项目采用微信小程序原生结构：

```text
app.js       # 应用生命周期、云开发初始化、全局用户状态
app.json     # 路由、导航栏、tabBar 与云能力声明
app.wxss     # 全局样式
pages/*      # 页面级 WXML / WXSS / JS / JSON
images/*     # 静态图片与图标
```

前端以页面为主要模块边界，每个页面保持独立的视图、样式和交互逻辑。全局只保存登录态、用户信息、token 与身份等级等跨页面必要状态。

## 页面职责

| 页面 | 职责 |
| --- | --- |
| `pages/index` | 登录入口、头像选择、昵称输入、用户资料同步 |
| `pages/identity` | 用户英语学习阶段/身份等级选择 |
| `pages/game` | 游戏大厅，承接各玩法入口 |
| `pages/matching` | 随机匹配等待与匹配结果跳转 |
| `pages/room` | 好友房间创建、加入、邀请、准备状态 |
| `pages/battle` | 多人对战答题、计时、得分与结果反馈 |
| `pages/singleplayergame` | Wordle 猜词与记忆卡片单人挑战 |
| `pages/profile` | 个人信息、统计数据、身份修改、战绩入口 |
| `pages/battleHistory` | 历史对战记录展示 |

## 主要用户路径

### 首次进入

```text
index 登录/资料设置
  ↓
identity 选择身份等级
  ↓
game 游戏大厅
```

### 随机匹配

```text
game 点击随机匹配
  ↓
matching 等待匹配
  ↓
battle 多人答题
  ↓
battleHistory / game 查看结果或返回大厅
```

### 好友对战

```text
game 点击好友对战
  ↓
room 创建或加入房间
  ↓
room 等待双方准备
  ↓
battle 开始对战
```

### 单人练习

```text
game 点击单人模式
  ↓
singleplayergame 选择 Wordle 或记忆卡片
  ↓
singleplayergame 完成练习并展示结果
```

## 状态管理

### 全局状态

`app.js` 中维护：

- `userInfo`：用户基础资料。
- `token`：登录态标识。
- `identityLevel`：英语水平/身份等级。
- `isNewUser`：是否首次进入身份选择流程。

### 本地缓存

通过 `wx.getStorageSync` 与 `wx.setStorageSync` 保存：

- 用户登录资料。
- token。
- 临时战绩列表。

本地缓存主要用于减少重复登录和跨页面传递大型数据。

### 页面状态

页面通过 `data` 与 `setData` 管理视图状态。复杂页面会使用显式状态字段，例如：

- `gamePhase`：多人对战阶段。
- `viewState`：单人模式中的玩法视图。
- `loading` / `isLoading`：异步请求状态。
- `showResult` / `showGameResult`：弹窗显示状态。

## 云能力调用边界

前端中保留了云开发调用接口，但公开仓库不包含真实云环境：

- `wx.cloud.init`：初始化云环境，环境 ID 已用占位符替换。
- `wx.cloud.callFunction`：调用登录、匹配、房间、对战、资料等云函数。
- `wx.cloud.uploadFile`：上传用户头像。

公开仓库适合阅读和展示前端实现；如需完整运行，需要接入自己的云函数与数据库。

## 设计取舍

- **页面级组织**：符合微信小程序原生开发习惯，便于课程项目快速迭代。
- **轻量状态管理**：未引入额外状态库，降低运行与维护成本。
- **条件渲染驱动流程**：用 `wx:if` 和状态枚举控制复杂游戏阶段。
- **脱敏公开**：保留前端能力展示，同时避免暴露真实账号、环境和用户数据。

## 可维护性优化方向

- 抽离 `services/` 层统一管理云函数调用。
- 抽离 `utils/storage.js` 统一管理缓存 key。
- 将多人对战流程改造成显式有限状态机。
- 增加 mock 数据开关，支持无需云环境的演示模式。
