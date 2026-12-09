import puppeteer, { type Browser, type HTTPRequest } from "puppeteer";
import fs from "node:fs";
import { resolvePublicHttpDestination } from "./transportPolicy";

let browser: Browser | null = null;

function findChromium(): string | undefined {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
  ];
  return candidates.find((candidate): candidate is string => typeof candidate === "string" && fs.existsSync(candidate));
}

async function getBrowser(): Promise<Browser> {
  if (browser) return browser;

  const executablePath = findChromium();
  browser = await puppeteer.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--no-first-run",
      "--no-zygote",
    ],
  });
  return browser;
}

export type DynamicRenderResult = {
  html: string;
  headers: Record<string, string>;
  status: number;
  contentType: string;
};

/** Execute page JavaScript and return the final rendered DOM for GET/HEAD requests. */
export async function renderDynamicContent(
  url: string,
  waitTimeMs = 3000,
  userAgent?: string,
  requestHeaders?: Record<string, string>,
): Promise<DynamicRenderResult> {
  const activeBrowser = await getBrowser();
  const page = await activeBrowser.newPage();

  try {
    if (userAgent) await page.setUserAgent(userAgent);

    if (requestHeaders && Object.keys(requestHeaders).length > 0) {
      await page.setExtraHTTPHeaders(requestHeaders);
    }

    await page.setRequestInterception(true);
    const allowPublicRequest = async (request: HTTPRequest) => {
      const requestUrl = request.url();
      if (!requestUrl.startsWith("http://") && !requestUrl.startsWith("https://")) {
        await request.continue();
        return;
      }
      try {
        await resolvePublicHttpDestination(new URL(requestUrl));
        await request.continue();
      } catch {
        await request.abort("blockedbyclient");
      }
    };
    page.on("request", allowPublicRequest);

    const upstreamResponse = await page.goto(url, {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

    if (!upstreamResponse) {
      throw new Error(`No upstream response received for ${url}`);
    }

    if (waitTimeMs > 0) {
      await new Promise(resolve => setTimeout(resolve, waitTimeMs));
    }

    const html = await page.content();
    const rawHeaders = upstreamResponse.headers();
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawHeaders)) {
      headers[key] = value;
    }

    return {
      html,
      headers,
      status: upstreamResponse.status(),
      contentType: "text/html; charset=utf-8",
    };
  } finally {
    await page.close();
  }
}

export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}

process.once("SIGTERM", () => {
  void closeBrowser();
});
process.once("SIGINT", () => {
  void closeBrowser();
});
