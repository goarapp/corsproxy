import puppeteer, { type Browser, type BrowserContext, type Page } from "puppeteer";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { resolvePublicHttpDestination } from "./transportPolicy";

type ProfileBrowser = {
  browser: Browser;
  context: BrowserContext;
  pages: Map<string, Page>;
  lastUsedAt: number;
};

const profiles = new Map<string, ProfileBrowser>();
const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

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

function profileKey(apiKeyId: number, profile: string): string {
  return `${apiKeyId}:${profile}`;
}

function profileDirectory(apiKeyId: number, profile: string): string {
  const digest = crypto.createHash("sha256").update(profileKey(apiKeyId, profile)).digest("hex").slice(0, 32);
  return path.join(process.env.HEADLESS_PROFILE_DIR || "/tmp/corsproxy-headless", digest);
}

async function createProfile(apiKeyId: number, profile: string): Promise<ProfileBrowser> {
  const userDataDir = profileDirectory(apiKeyId, profile);
  await fs.promises.mkdir(userDataDir, { recursive: true });
  const executablePath = findChromium();
  const browser = await puppeteer.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    userDataDir,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--no-first-run", "--no-zygote"],
  });
  const context = browser.defaultBrowserContext();
  const state: ProfileBrowser = { browser, context, pages: new Map(), lastUsedAt: Date.now() };
  browser.on("disconnected", () => profiles.delete(profileKey(apiKeyId, profile)));
  return state;
}

async function getProfile(apiKeyId: number, profile: string): Promise<ProfileBrowser> {
  const key = profileKey(apiKeyId, profile);
  let state = profiles.get(key);
  if (!state) {
    state = await createProfile(apiKeyId, profile);
    profiles.set(key, state);
  }
  state.lastUsedAt = Date.now();
  return state;
}

async function getPage(state: ProfileBrowser, pageId?: string): Promise<{ id: string; page: Page }> {
  state.lastUsedAt = Date.now();
  if (pageId && state.pages.has(pageId)) return { id: pageId, page: state.pages.get(pageId)! };
  const existing = Array.from(state.pages.entries()).find(([, page]) => !page.isClosed());
  if (existing) return { id: existing[0], page: existing[1] };
  const page = await state.context.newPage();
  const id = crypto.randomUUID();
  state.pages.set(id, page);
  return { id, page };
}

async function assertPublicNavigation(url: string): Promise<void> {
  const parsed = new URL(url);
  await resolvePublicHttpDestination(parsed);
}

export async function listBrowserTabs(apiKeyId: number, profile: string) {
  const state = await getProfile(apiKeyId, profile);
  const tabs = [];
  for (const [id, page] of Array.from(state.pages.entries())) {
    if (page.isClosed()) continue;
    tabs.push({ id, url: page.url(), title: await page.title().catch(() => "") });
  }
  return tabs;
}

export async function browserNavigate(apiKeyId: number, profile: string, url: string, pageId?: string) {
  await assertPublicNavigation(url);
  const state = await getProfile(apiKeyId, profile);
  const target = await getPage(state, pageId);
  await target.page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  return { pageId: target.id, url: target.page.url(), title: await target.page.title().catch(() => "") };
}

export async function browserReadPage(apiKeyId: number, profile: string, pageId?: string) {
  const state = await getProfile(apiKeyId, profile);
  const target = await getPage(state, pageId);
  return { pageId: target.id, url: target.page.url(), title: await target.page.title().catch(() => ""), text: await target.page.evaluate(() => document.body?.innerText || "") };
}

export async function browserClick(apiKeyId: number, profile: string, selector: string, pageId?: string) {
  const state = await getProfile(apiKeyId, profile);
  const target = await getPage(state, pageId);
  await target.page.click(selector, { delay: 20 });
  return { pageId: target.id, url: target.page.url(), title: await target.page.title().catch(() => "") };
}

export async function browserType(apiKeyId: number, profile: string, selector: string, text: string, pageId?: string) {
  const state = await getProfile(apiKeyId, profile);
  const target = await getPage(state, pageId);
  await target.page.click(selector, { delay: 10 });
  await target.page.type(selector, text, { delay: 10 });
  return { pageId: target.id };
}

export async function browserScreenshot(apiKeyId: number, profile: string, pageId?: string) {
  const state = await getProfile(apiKeyId, profile);
  const target = await getPage(state, pageId);
  const image = await target.page.screenshot({ type: "png", encoding: "base64" });
  return { pageId: target.id, url: target.page.url(), mimeType: "image/png", data: image };
}

export async function browserBack(apiKeyId: number, profile: string, pageId?: string) {
  const state = await getProfile(apiKeyId, profile);
  const target = await getPage(state, pageId);
  await target.page.goBack({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null);
  return { pageId: target.id, url: target.page.url(), title: await target.page.title().catch(() => "") };
}

export async function closeIdleHeadlessProfiles(): Promise<void> {
  const cutoff = Date.now() - IDLE_TIMEOUT_MS;
  for (const [key, state] of Array.from(profiles.entries())) {
    if (state.lastUsedAt < cutoff) {
      await state.browser.close().catch(() => undefined);
      profiles.delete(key);
    }
  }
}

const cleanupTimer = setInterval(() => { void closeIdleHeadlessProfiles(); }, 5 * 60 * 1000);
cleanupTimer.unref();

export async function closeAllHeadlessProfiles(): Promise<void> {
  clearInterval(cleanupTimer);
  await Promise.all(Array.from(profiles.values()).map(state => state.browser.close().catch(() => undefined)));
  profiles.clear();
}

process.once("SIGTERM", () => { void closeAllHeadlessProfiles(); });
process.once("SIGINT", () => { void closeAllHeadlessProfiles(); });
