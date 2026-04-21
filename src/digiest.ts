import Parser from "rss-parser";
import { GoogleGenerativeAI } from "@google/generative-ai";
import fs from "fs";
import path from "path";

// ─── Types ────────────────────────────────────────────────────────────────────

interface RawArticle {
  title: string;
  link: string;
  summary: string;
  source: string;
  pubDate?: string;
}

interface DigestSection {
  title: string;
  items: string[];
}

interface DailyDigest {
  date: string;
  headline: string;
  sections: DigestSection[];
  footer: string;
}

// ─── Config ───────────────────────────────────────────────────────────────────

const RSS_FEEDS = [
  // ── HackerNews ──────────────────────────────────────────────────────────
  { url: "https://hnrss.org/frontpage?q=AI+OR+LLM+OR+GPT+OR+Claude+OR+Gemini&count=15", name: "HackerNews" },
  { url: "https://hnrss.org/newest?q=OpenAI+OR+Anthropic+OR+Gemini+OR+DeepMind&count=10", name: "HackerNews New" },

  // ── Reddit 社区 ──────────────────────────────────────────────────────────
  { url: "https://www.reddit.com/r/MachineLearning/.rss?limit=10", name: "Reddit/MachineLearning" },
  { url: "https://www.reddit.com/r/artificial/.rss?limit=10", name: "Reddit/artificial" },
  { url: "https://www.reddit.com/r/ChatGPT/.rss?limit=10", name: "Reddit/ChatGPT" },
  { url: "https://www.reddit.com/r/ClaudeAI/.rss?limit=10", name: "Reddit/ClaudeAI" },
  { url: "https://www.reddit.com/r/Bard/.rss?limit=10", name: "Reddit/Gemini" },
  { url: "https://www.reddit.com/r/LocalLLaMA/.rss?limit=10", name: "Reddit/LocalLLaMA" },
  { url: "https://www.reddit.com/r/singularity/.rss?limit=8", name: "Reddit/singularity" },

  // ── 官方博客 ─────────────────────────────────────────────────────────────
  { url: "https://openai.com/news/rss.xml", name: "OpenAI 官方" },
  { url: "https://www.anthropic.com/rss.xml", name: "Anthropic 官方" },
  { url: "https://deepmind.google/blog/rss.xml", name: "Google DeepMind" },
  { url: "https://blog.google/technology/ai/rss/", name: "Google AI Blog" },
  { url: "https://research.google/blog/rss/", name: "Google Research" },
  { url: "https://blogs.microsoft.com/ai/feed/", name: "Microsoft AI" },
  { url: "https://ai.meta.com/blog/rss/", name: "Meta AI" },
  { url: "https://mistral.ai/news/rss.xml", name: "Mistral AI" },

  // ── 学术 ─────────────────────────────────────────────────────────────────
  { url: "https://arxiv.org/rss/cs.AI", name: "arxiv cs.AI" },
  { url: "https://arxiv.org/rss/cs.LG", name: "arxiv cs.LG" },
  { url: "https://arxiv.org/rss/cs.CL", name: "arxiv cs.CL (NLP)" },

  // ── 科技媒体 ─────────────────────────────────────────────────────────────
  { url: "https://techcrunch.com/feed/", name: "TechCrunch" },
  { url: "https://venturebeat.com/feed/", name: "VentureBeat" },
  { url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", name: "The Verge AI" },
  { url: "https://www.wired.com/feed/tag/ai/latest/rss", name: "Wired AI" },
];

// ─── RSS Fetcher ──────────────────────────────────────────────────────────────

async function fetchRSSArticles(): Promise<RawArticle[]> {
  const parser = new Parser({
    timeout: 15000,
    headers: { "User-Agent": "AI-Daily-Bot/1.0" },
  });

  const results: RawArticle[] = [];
  const AI_KEYWORDS = /\b(ai|llm|gpt|claude|gemini|openai|anthropic|deepmind|mistral|llama|model|neural|machine learning|artificial intelligence|transformer|agent|rag|fine.?tun)\b/i;

  const fetchPromises = RSS_FEEDS.map(async (feed) => {
    try {
      const parsed = await parser.parseURL(feed.url);
      for (const item of parsed.items.slice(0, 10)) {
        const title = item.title ?? "";
        const summary = item.contentSnippet ?? item.summary ?? "";
        if (!AI_KEYWORDS.test(title) && !AI_KEYWORDS.test(summary)) continue;

        results.push({
          title,
          link: item.link ?? "",
          summary: summary.slice(0, 300),
          source: feed.name,
          pubDate: item.pubDate,
        });
      }
    } catch (err) {
      console.warn(`⚠️  Failed to fetch ${feed.name}: ${(err as Error).message}`);
    }
  });

  await Promise.allSettled(fetchPromises);

  // Deduplicate by title similarity
  const seen = new Set<string>();
  return results.filter((a) => {
    const key = a.title.toLowerCase().slice(0, 60);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ─── Scraper: HackerNews Top AI Stories ──────────────────────────────────────

async function fetchHNTopStories(): Promise<RawArticle[]> {
  try {
    const res = await fetch("https://hacker-news.firebaseio.com/v0/topstories.json");
    const ids: number[] = (await res.json() as number[]).slice(0, 50);

    const stories = await Promise.allSettled(
      ids.map((id) =>
        fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then(
          (r) => r.json() as Promise<{ title?: string; url?: string; score?: number; time?: number }>
        )
      )
    );

    const AI_KEYWORDS = /\b(ai|llm|gpt|claude|gemini|openai|anthropic|deepmind|mistral|llama|model|neural|machine learning|artificial intelligence|transformer|agent)\b/i;

    return stories
      .filter((r): r is PromiseFulfilledResult<{ title?: string; url?: string; score?: number }> => r.status === "fulfilled")
      .map((r) => r.value)
      .filter((s) => s.title && AI_KEYWORDS.test(s.title))
      .map((s) => ({
        title: s.title ?? "",
        link: s.url ?? `https://news.ycombinator.com`,
        summary: "",
        source: "HackerNews Top",
      }));
  } catch {
    return [];
  }
}

// ─── Gemini Digest Generator ──────────────────────────────────────────────────

async function generateDigestWithGemini(articles: RawArticle[]): Promise<DailyDigest> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

  const today = new Date().toLocaleDateString("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });

  const articleList = articles
    .slice(0, 40)
    .map((a, i) => `[${i + 1}] 来源: ${a.source}\n标题: ${a.title}\n摘要: ${a.summary}\n链接: ${a.link}`)
    .join("\n\n");

  const prompt = `你是一位专业的AI科技记者，负责每天为技术从业者整理AI领域的最新资讯。

今天是 ${today}。

以下是从 HackerNews、Reddit、arxiv 和科技媒体收集到的AI相关文章原始数据：

${articleList}

请根据上述原始数据，生成一份结构清晰、信息密度高的中文AI日报。要求：

1. 选取最重要、最有价值的10-15条内容
2. 按以下板块分类：
   - 🔥 今日头条（最重磅的2-3条）
   - 🤖 模型与研究（新模型发布、论文突破）
   - 🛠️ 工具与产品（新工具、产品更新）
   - 📊 行业动态（融资、竞争、政策）
   - 🎓 技术深度（值得深读的技术文章）
3. 每条资讯包含：一句话摘要 + 来源链接
4. 语言简洁专业，适合技术人员快速阅读
5. 最后写一句今日洞察（你对当天AI趋势的简短判断）

请直接输出日报内容，使用标准 Markdown 格式（## 作为板块标题，- 作为列表项，**粗体**），不要输出任何前言或解释。`;

  const result = await model.generateContent(prompt);
  const text = result.response.text();

  return {
    date: today,
    headline: `📰 AI 日报 · ${today}`,
    sections: [],
    footer: text,
  };
}

// ─── Markdown File Saver ──────────────────────────────────────────────────────

function saveMdFile(digest: DailyDigest): string {
  // File path: digests/YYYY/YYYY-MM-DD.md
  const now = new Date();
  const yyyy = now.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai", year: "numeric" });
  const dateStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" }); // YYYY-MM-DD

  const dir = path.join("digests", yyyy);
  fs.mkdirSync(dir, { recursive: true });

  const filePath = path.join(dir, `${dateStr}.md`);

  const mdContent = [
    `# 📰 AI 日报 · ${digest.date}`,
    "",
    `> 自动生成于 ${new Date().toISOString()} | 来源：HackerNews · Reddit · arxiv · OpenAI · Anthropic · Google DeepMind 等`,
    "",
    "---",
    "",
    digest.footer,
    "",
    "---",
    "",
    `*本文由 [ai-daily-bot](https://github.com) 自动生成*`,
  ].join("\n");

  fs.writeFileSync(filePath, mdContent, "utf-8");
  console.log(`📝 Saved markdown: ${filePath}`);
  return filePath;
}

// ─── Telegram Sender ──────────────────────────────────────────────────────────

async function sendToTelegram(digest: DailyDigest): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    throw new Error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID");
  }

  const header = `*${escapeMarkdown(digest.headline)}*\n\n`;
  const body = digest.footer;
  const fullMessage = header + body;

  // Telegram max message length is 4096 chars
  const chunks = splitMessage(fullMessage, 4000);

  for (const chunk of chunks) {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: chunk,
        parse_mode: "Markdown",
        disable_web_page_preview: false,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("Telegram API error:", err);
      // Retry without parse_mode if markdown fails
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: chunk.replace(/[*_`\[\]]/g, ""),
          disable_web_page_preview: false,
        }),
      });
    }

    // Rate limit: 1 msg/sec
    await new Promise((r) => setTimeout(r, 1100));
  }
}

function escapeMarkdown(text: string): string {
  return text.replace(/[_[\]()~`>#+=|{}.!-]/g, "\\$&");
}

function splitMessage(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = start + maxLen;
    if (end < text.length) {
      const lastNewline = text.lastIndexOf("\n", end);
      if (lastNewline > start) end = lastNewline;
    }
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log("🚀 Starting AI Daily Bot...");

  console.log("📡 Fetching RSS feeds...");
  const [rssArticles, hnStories] = await Promise.all([
    fetchRSSArticles(),
    fetchHNTopStories(),
  ]);

  const allArticles = [...hnStories, ...rssArticles];
  console.log(`✅ Collected ${allArticles.length} articles`);

  console.log("🤖 Generating digest with Gemini...");
  const digest = await generateDigestWithGemini(allArticles);

  console.log("📝 Saving markdown file...");
  const mdFilePath = saveMdFile(digest);

  // Export file path for GitHub Actions (used by git commit step)
  fs.writeFileSync(".digest-output", mdFilePath, "utf-8");

  console.log("📨 Sending to Telegram...");
  await sendToTelegram(digest);

  console.log(`✅ Done! Digest saved to ${mdFilePath} and sent to Telegram.`);
}

main().catch((err) => {
  console.error("❌ Fatal error:", err);
  process.exit(1);
});
