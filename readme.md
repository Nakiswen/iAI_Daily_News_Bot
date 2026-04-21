# 🤖 AI 每日日报机器人

每天早上 8:00（北京时间）自动抓取 HackerNews、Reddit、arxiv、TechCrunch 等来源的 AI 资讯，用 Claude 生成中文日报，推送到你的 Telegram。

## 技术栈

- **运行时**: Node.js 20 + TypeScript（strict 模式，无 any）
- **AI 摘要**: Anthropic Claude API
- **数据来源**: RSS + HackerNews Firebase API
- **定时执行**: GitHub Actions（免费）
- **推送**: Telegram Bot API

---

## 第一步：创建 Telegram Bot

1. 在 Telegram 中搜索并打开 **@BotFather**
2. 发送 `/newbot`
3. 按提示输入 bot 名称（如 `My AI Daily`）和用户名（必须以 `bot` 结尾，如 `my_ai_daily_bot`）
4. BotFather 会返回你的 **Bot Token**，格式如：`110201543:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw`
5. 保存好这个 Token

## 第二步：获取你的 Chat ID

1. 打开刚创建的 bot，发送任意一条消息（如 `/start`）

2. 在浏览器访问：

   ```
   https://api.telegram.org/bot<你的Token>/getUpdates
   ```

3. 在返回的 JSON 中找到 `"chat":{"id":xxxxxxx}` 中的数字，这就是你的 **Chat ID**

---

## 第三步：Fork 并配置 GitHub 仓库

1. 将本项目 fork 到你的 GitHub 账号
2. 进入仓库 → **Settings** → **Secrets and variables** → **Actions**
3. 点击 **New repository secret**，依次添加三个 Secret：

| Secret 名称          | 值                                                   |
| -------------------- | ---------------------------------------------------- |
| `ANTHROPIC_API_KEY`  | 你的 Claude API Key（从 console.anthropic.com 获取） |
| `TELEGRAM_BOT_TOKEN` | 第一步获得的 Bot Token                               |
| `TELEGRAM_CHAT_ID`   | 第二步获得的 Chat ID                                 |

---

## 第四步：启用 GitHub Actions

1. 进入仓库 → **Actions** 标签
2. 如果提示需要启用，点击 **Enable**
3. 在左侧找到 **AI Daily Digest** workflow
4. 点击 **Run workflow** 手动触发一次测试

之后每天北京时间 **08:00** 自动运行。

---

## 日报内容结构

```
📰 AI 日报 · 2025年X月X日 星期X

🔥 今日头条
  - OpenAI 发布 o3 mini...（来源链接）

🤖 模型与研究
  - arxiv: 新的 RAG 优化方法...

🛠️ 工具与产品
  - Cursor 推出 Agent 模式...

📊 行业动态
  - Anthropic 完成 X 亿融资...

🎓 技术深度
  - 值得一读：Transformer 架构演进...

💡 今日洞察
  Agent 化趋势明显，...
```

---

## 本地开发

```bash
npm install

# 配置环境变量
export ANTHROPIC_API_KEY=sk-ant-...
export TELEGRAM_BOT_TOKEN=110201543:AAH...
export TELEGRAM_CHAT_ID=123456789

# 运行
npm run dev
```

## 自定义推送时间

编辑 `.github/workflows/daily-digest.yml` 中的 cron 表达式：

```yaml
# 北京时间 = UTC + 8
# 早上 8:00 BJT = UTC 00:00
- cron: "0 0 * * *"

# 早上 9:00 BJT = UTC 01:00
- cron: "0 1 * * *"
```