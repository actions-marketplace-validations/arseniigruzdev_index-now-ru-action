// src/index.js
import { appendFile, writeFile } from "node:fs/promises";
import process from "node:process";

// src/lib.js
import { readFile } from "node:fs/promises";
function parseBoolean(value, fallback = false) {
  if (value === void 0 || value === null || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
}
function parseUrls(value) {
  if (!value) return [];
  return [
    ...new Set(
      String(value).split(/[\n,]+/).map((item) => item.trim()).filter(Boolean)
    )
  ];
}
async function collectUrls(input2, filePath) {
  const inline = parseUrls(input2);
  if (!filePath) return inline;
  const fromFile = parseUrls(await readFile(filePath, "utf8"));
  return [.../* @__PURE__ */ new Set([...inline, ...fromFile])];
}
function validateUrls(urls) {
  if (urls.length > 100) throw new RangeError("\u0417\u0430 \u043E\u0434\u0438\u043D \u0437\u0430\u043F\u0443\u0441\u043A \u043C\u043E\u0436\u043D\u043E \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u043D\u0435 \u0431\u043E\u043B\u0435\u0435 100 URL.");
  for (const value of urls) {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new TypeError(`\u041F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u044E\u0442\u0441\u044F \u0442\u043E\u043B\u044C\u043A\u043E HTTP(S) URL: ${value}`);
    }
  }
}
var ApiClient = class {
  constructor({ token, baseUrl, fetchImpl = globalThis.fetch, timeoutMs = 3e4 }) {
    if (!token) throw new TypeError("\u041D\u0435 \u0443\u043A\u0430\u0437\u0430\u043D api-token.");
    const parsedBase = new URL(baseUrl);
    const isLocal = ["localhost", "127.0.0.1"].includes(parsedBase.hostname);
    if (parsedBase.protocol !== "https:" && !isLocal) throw new TypeError("\u0414\u043B\u044F API \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D \u0442\u043E\u043B\u044C\u043A\u043E HTTPS.");
    this.token = token;
    this.baseUrl = parsedBase.toString().replace(/\/$/, "");
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }
  submit(siteId, urls, engines, submissionMode) {
    return this.request("POST", "/submit", { siteId, urls, engines, submissionMode });
  }
  checkSitemap(sitemapId) {
    return this.request("POST", `/sitemaps/${encodeURIComponent(sitemapId)}/check`, {});
  }
  startCrawlAudit(siteId, maxDepth) {
    return this.request("POST", `/sites/${encodeURIComponent(siteId)}/crawl-audit`, {
      respectRobots: true,
      respectNofollow: true,
      maxDepth
    });
  }
  async request(method, path, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(`${this.baseUrl}${path}`, {
        method,
        redirect: "error",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json; charset=utf-8",
          "User-Agent": "index-now-ru-github-action/1.0"
        },
        body: body === void 0 ? void 0 : JSON.stringify(body),
        signal: controller.signal
      });
      const text = await response.text();
      let data;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        throw new Error(`API \u0432\u0435\u0440\u043D\u0443\u043B \u043E\u0442\u0432\u0435\u0442 \u0432 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u043E\u043C \u0444\u043E\u0440\u043C\u0430\u0442\u0435: HTTP ${response.status}`);
      }
      if (!response.ok) {
        const error = new Error(data?.error || `\u041E\u0448\u0438\u0431\u043A\u0430 API: HTTP ${response.status}`);
        error.status = response.status;
        error.body = data;
        throw error;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }
};

// src/index.js
function input(name, fallback = "") {
  const key = `INPUT_${name.replaceAll("-", "_").toUpperCase()}`;
  return process.env[key]?.trim() || fallback;
}
function command(name, value) {
  process.stdout.write(`::${name}::${String(value).replaceAll("\r", "%0D").replaceAll("\n", "%0A")}
`);
}
async function setOutput(name, value) {
  const rendered = typeof value === "string" ? value : JSON.stringify(value);
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `${name}<<INDEX_NOW_RU_EOF
${rendered}
INDEX_NOW_RU_EOF
`);
  } else {
    process.stdout.write(`OUTPUT ${name}=${rendered}
`);
  }
}
async function summary(lines) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    await writeFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}
`, { flag: "a" });
  }
}
async function run() {
  const token = input("api-token");
  const siteId = input("site-id");
  const failOnError = parseBoolean(input("fail-on-api-error"), true);
  if (token) command("add-mask", token);
  if (!siteId) throw new TypeError("\u041D\u0435 \u0443\u043A\u0430\u0437\u0430\u043D site-id.");
  const client = new ApiClient({
    token,
    baseUrl: input("api-base-url", "https://index-now.ru/api/v1")
  });
  const urls = await collectUrls(input("urls"), input("url-file"));
  validateUrls(urls);
  const report = ["## Index-Now.ru", ""];
  try {
    if (urls.length > 0) {
      const engines = input("engines", "indexnow_org,indexnow_bing,ping").split(",").map((value) => value.trim()).filter(Boolean);
      const submission = await client.submit(siteId, urls, engines, input("submission-mode", "normal"));
      const ids = Array.isArray(submission.data) ? submission.data.map((item) => item.id).filter(Boolean) : [];
      await setOutput("submitted", submission.submitted ?? ids.length);
      await setOutput("submission-ids", ids);
      report.push(`- URL \u043F\u0440\u0438\u043D\u044F\u0442\u043E: **${submission.submitted ?? ids.length}**`);
    } else {
      await setOutput("submitted", 0);
      await setOutput("submission-ids", []);
      report.push("- URL \u0434\u043B\u044F \u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0438 \u043D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u043D\u044B.");
    }
    const sitemapId = input("sitemap-id");
    if (sitemapId) {
      const sitemap = await client.checkSitemap(sitemapId);
      await setOutput("sitemap-check", sitemap);
      report.push("- \u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 Sitemap \u043F\u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u0430 \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u044C.");
    }
    if (parseBoolean(input("start-crawl-audit"))) {
      const maxDepth = Math.min(Math.max(Number.parseInt(input("crawl-max-depth", "50"), 10) || 50, 0), 100);
      const crawl = await client.startCrawlAudit(siteId, maxDepth);
      const runId = crawl?.data?.runId ?? "";
      await setOutput("crawl-run-id", runId);
      report.push(`- \u041E\u0431\u043B\u0430\u0447\u043D\u044B\u0439 \u043A\u0440\u0430\u0443\u043B\u0438\u043D\u0433 \u0437\u0430\u043F\u0443\u0449\u0435\u043D${runId ? `: \`${runId}\`` : "."}`);
    }
    report.push("", "[\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0434\u0430\u0448\u0431\u043E\u0440\u0434 Index-Now.ru](https://index-now.ru/dashboard)");
    await summary(report);
  } catch (error) {
    report.push(`- \u041E\u0448\u0438\u0431\u043A\u0430: ${error instanceof Error ? error.message : String(error)}`);
    await summary(report);
    if (failOnError) throw error;
    command("warning", error instanceof Error ? error.message : String(error));
  }
}
run().catch((error) => {
  command("error", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
