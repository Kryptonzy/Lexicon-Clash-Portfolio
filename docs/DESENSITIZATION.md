# 脱敏与公开说明

本仓库用于作品集展示，已从课程完整项目中提取微信小程序前端代码，并移除或替换不适合公开的个人与环境信息。

## 已处理内容

- `project.config.json`：真实小程序 `appid` 已替换为 `touristappid`。
- `miniprogram/app.js`：真实微信云开发环境 ID 已替换为 `your-cloud-env-id`。
- `project.private.config.json`：个人本地开发配置未纳入仓库，并通过 `.gitignore` 忽略。
- 后端云函数与云数据库真实环境未纳入展示仓库，避免公开运行环境、用户数据结构以外的部署细节。

## 本地运行前需要补充

1. 在微信开发者工具中导入仓库根目录。
2. 将 `project.config.json` 中的 `appid` 替换为自己的小程序 AppID，或继续使用测试号预览。
3. 将 `miniprogram/app.js` 中的 `your-cloud-env-id` 替换为自己的云开发环境 ID。
4. 如需完整联调，请自行创建云函数、集合与测试数据。

## 隐私原则

仓库只展示前端实现、页面结构、交互逻辑与视觉设计，不包含真实用户数据、真实 OpenID、手机号、邮箱、学号、个人账号密钥或生产环境凭据。
