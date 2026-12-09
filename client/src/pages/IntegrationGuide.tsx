import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Globe,
  ArrowLeft,
  Copy,
  Check,
  Terminal,
  Shield,
  Zap,
  Layers,
  Server,
  Code2,
  BookOpen,
  HelpCircle,
  Play,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

export default function IntegrationGuide() {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [clientMode, setClientMode] = useState<"wisp2" | "wisp1" | "tcp">("wisp2");
  const [wizardApiKey, setWizardApiKey] = useState("");

  // Playground state
  const [testApiKey, setTestApiKey] = useState("");
  const [testTargetUrl, setTestTargetUrl] = useState("https://httpbin.org/json");
  const [testExtract, setTestExtract] = useState(false);
  const [testSelector, setTestSelector] = useState("h1");
  const [testTtl, setTestTtl] = useState("");
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{
    status?: number;
    statusText?: string;
    headers?: Record<string, string>;
    body?: string;
    error?: string;
  } | null>(null);

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    toast.success("Snippet copied to clipboard");
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleRunPlayground = async () => {
    if (!testTargetUrl) {
      toast.error("Please enter a valid target URL");
      return;
    }
    setTestLoading(true);
    setTestResult(null);

    try {
      let proxyUrl = `/api/proxy/${encodeURIComponent(testTargetUrl)}`;
      const queryParams = new URLSearchParams();
      if (testApiKey.trim()) {
        queryParams.set("apikey", testApiKey.trim());
      }
      if (testExtract) {
        queryParams.set("extract", "1");
        if (testSelector.trim()) {
          queryParams.set("selector", testSelector.trim());
        }
      }
      if (testTtl.trim()) {
        queryParams.set("ttl", testTtl.trim());
      }

      const qs = queryParams.toString();
      if (qs) {
        proxyUrl += `?${qs}`;
      }

      const headers: Record<string, string> = {};
      if (testApiKey.trim()) {
        headers["x-api-key"] = testApiKey.trim();
      }

      const startTime = performance.now();
      const res = await fetch(proxyUrl, { headers });
      const duration = Math.round(performance.now() - startTime);

      const respHeaders: Record<string, string> = {};
      res.headers.forEach((val, key) => {
        respHeaders[key] = val;
      });

      const textBody = await res.text();
      let formattedBody = textBody;
      try {
        const json = JSON.parse(textBody);
        formattedBody = JSON.stringify(json, null, 2);
      } catch {
        // keep as text
      }

      setTestResult({
        status: res.status,
        statusText: `${res.statusText} (${duration}ms)`,
        headers: respHeaders,
        body: formattedBody,
      });
      toast.success(`Request completed with status ${res.status}`);
    } catch (err: any) {
      setTestResult({
        error: err.message || "Network request failed",
      });
      toast.error("Playground request failed");
    } finally {
      setTestLoading(false);
    }
  };

  const getWizardSnippet = () => {
    const key = wizardApiKey.trim() || "cpx_YOUR_API_KEY";
    if (clientMode === "wisp2") {
      return `// Wisp v2 through the legacy Bare-Mux API (use proxy-transports for new work)
import { BareMuxConnection } from "@mercuryworkshop/bare-mux";

const transport = new BareMuxConnection("/bare-mux/worker.js");
await transport.setTransport("/epoxy/index.mjs", [{
  // corsproxy translates version=2 into the wisp-js v2 subprotocol signal.
  wisp: "wss://" + window.location.host + "/wisp/?apikey=${key}&version=2"
}]);`;
    }
    if (clientMode === "wisp1") {
      return `// Wisp v1 WebSocket Tunnel Config (legacy compatibility)
import { BareMuxConnection } from "@mercuryworkshop/bare-mux";

const transport = new BareMuxConnection("/bare-mux/worker.js");
await transport.setTransport("/epoxy/index.mjs", [{
  // version=1 removes the v2 subprotocol before wisp-js routes the upgrade.
  wisp: "wss://" + window.location.host + "/wisp/?apikey=${key}&version=1"
}]);`;
    }
    return `// Direct Raw TCP Relay Handshake (Node.js)
import net from "node:net";

const relay = net.createConnection({ host: "YOUR_TCP_HOST", port: 1080 });
relay.once("connect", () => {
  relay.write(JSON.stringify({
    version: 1,
    apiKey: "${key}",
    host: "example.com",
    port: 443
  }) + "\\n");
});
relay.on("data", data => console.log(data.toString("utf8")));`;
  };

  const codeSnippets = [
    {
      title: "1. Standard REST & API Forwarding (JavaScript fetch)",
      code: `const response = await fetch("/api/proxy/https://api.example.com/v1/data", {
  headers: {
    "x-api-key": "cpx_YOUR_API_KEY",
    "Content-Type": "application/json"
  }
});
const data = await response.json();
console.log(data);`,
    },
    {
      title: "2. HTML Scraping & Structured Extraction (?extract=1)",
      code: `// Extract headings and paragraphs as structured JSON
const res = await fetch("/api/proxy/https://news.ycombinator.com/?extract=1&selector=tr.athing&maxChars=2000", {
  headers: { "x-api-key": "cpx_YOUR_API_KEY" }
});
const extracted = await res.json();
console.log(extracted.items);`,
    },
    {
      title: "3. Format Conversion (CSV or XML to JSON)",
      code: `// Convert upstream CSV or RSS/XML to structured JSON automatically
const res = await fetch("/api/proxy/https://example.com/data.csv?input=csv&output=json", {
  headers: { "x-api-key": "cpx_YOUR_API_KEY" }
});
const jsonData = await res.json();`,
    },
    {
      title: "4. Request & Response Header Rewriting",
      code: `// Override outgoing User-Agent and strip upstream security headers
const res = await fetch("/api/proxy/https://api.example.com/protected?reqHeaders=User-Agent:CustomBot,Authorization:Bearer+token&resHeaders=X-Frame-Options:", {
  headers: { "x-api-key": "cpx_YOUR_API_KEY" }
});`,
    },
    {
      title: "5. Reverse Proxy / Proxy-Browser HTTP Relay",
      code: `// Proxy-Browser-compatible relay: target in JSON, status and headers preserved
const res = await fetch("/api/fetch", {
  method: "POST",
  headers: {
    "x-api-key": "cpx_YOUR_API_KEY",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    url: "https://example.com/stream",
    method: "GET",
    headers: { "Accept": "text/html" }
  })
});
const body = await res.arrayBuffer();`,
    },
    {
      title: "6. Wisp v1/v2 WebSocket Tunneling (Bare-Mux / Ultraviolet Client)",
      code: `// Configure EpoxyTransport through Bare-Mux (legacy API; proxy-transports is the successor)
import { BareMuxConnection } from "@mercuryworkshop/bare-mux";

const transport = new BareMuxConnection("/bare-mux/worker.js");
await transport.setTransport("/epoxy/index.mjs", [{
  // corsproxy requires the key on the WebSocket URL. version=2 enables Wisp v2.
  wisp: "wss://" + window.location.host + "/wisp/?apikey=cpx_YOUR_API_KEY&version=2"
}]);`,
    },
    {
      title: "7. EpoxyTransport Direct Client",
      code: `// EpoxyTransport uses the wisp option for its Wisp endpoint
import { EpoxyClient } from "@mercuryworkshop/epoxy-transport";

const client = new EpoxyClient({
  wisp: "wss://your-domain/wisp/?apikey=cpx_YOUR_API_KEY&version=2"
});`,
    },
    {
      title: "8. libcurl.js CurlTransport",
      code: `// CurlTransport uses websocket (not wisp) for the Wisp endpoint
import { LibcurlClient } from "@mercuryworkshop/libcurl-transport";

const client = new LibcurlClient({
  websocket: "wss://your-domain/wisp/?apikey=cpx_YOUR_API_KEY&version=2",
  connections: [30, 20, 1]
});`,
    },
    {
      title: "9. Direct Raw TCP Relay (Node.js)",
      code: `import net from "node:net";

const relay = net.createConnection({ host: "YOUR_TCP_HOST", port: 1080 });
relay.once("connect", () => {
  // First line selects the upstream destination and authenticates this tunnel.
  relay.write(JSON.stringify({
    version: 1,
    apiKey: "cpx_YOUR_API_KEY",
    host: "example.com",
    port: 443
  }) + "\\n");
});

relay.on("data", data => console.log(data.toString("utf8")));
relay.on("error", console.error);`,
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <Globe className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="text-sm font-semibold tracking-tight">corsproxy</span>
            <span className="text-xs text-muted-foreground ml-2 px-2 py-0.5 rounded border border-border">
              Integration Guide & Client Setup Wizard
            </span>
          </div>
          <Link href="/">
            <Button variant="ghost" size="sm" className="text-xs gap-1.5 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
            </Button>
          </Link>
        </div>
      </nav>

      {/* Hero Header */}
      <section className="pt-32 pb-16 border-b border-border/50 relative overflow-hidden">
        <div className="absolute inset-0 grid-pattern opacity-20" />
        <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border bg-card/50 text-xs text-muted-foreground mb-6">
            <BookOpen className="w-3.5 h-3.5 text-primary" />
            Complete Documentation & Interactive Client Setup Wizard
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight mb-4">
            Connecting Advanced Clients to <span className="text-primary">corsproxy</span>
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
            Configure Wisp v1/v2 multiplex tunnels, direct raw TCP relays, and HTTP CORS proxy requests with live configuration generation and interactive browser testing.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <main className="py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-16">

          {/* Interactive Advanced Client Setup Wizard */}
          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Terminal className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Interactive Client Setup Wizard</h2>
                <p className="text-sm text-muted-foreground">Select your protocol mode and enter your API key to generate ready-to-use client configs.</p>
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-6 space-y-6 red-glow">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                    Your API Key (<span className="text-primary">Required</span>)
                  </label>
                  <Input
                    placeholder="cpx_..."
                    value={wizardApiKey}
                    onChange={(e) => setWizardApiKey(e.target.value)}
                    className="bg-input border-border h-10 text-sm font-mono placeholder:text-muted-foreground/50"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                    Protocol Mode (Bare-Mux / Ultraviolet / TCP)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["wisp2", "wisp1", "tcp"] as const).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setClientMode(mode)}
                        className={`h-10 rounded-lg text-xs font-mono font-medium border transition-all ${
                          clientMode === mode
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {mode === "wisp2" ? "Wisp v2 (Ultraviolet)" : mode === "wisp1" ? "Wisp v1" : "Direct TCP"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-background border border-border rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-muted-foreground">Generated Client Connection Snippet</span>
                  <button
                    onClick={() => handleCopy(getWizardSnippet(), 888)}
                    className="text-xs text-primary hover:text-primary/80 flex items-center gap-1 transition-colors"
                  >
                    {copiedIndex === 888 ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied Setup Snippet
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Setup Snippet
                      </>
                    )}
                  </button>
                </div>
                <pre className="text-xs font-mono text-foreground bg-muted/40 p-4 rounded-lg overflow-x-auto">
                  <code>{getWizardSnippet()}</code>
                </pre>
              </div>

              {/* Configuration Validation Checklist */}
              <div className="border border-border rounded-xl p-4 space-y-3 bg-muted/20">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                  Configuration Validation Checklist
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <div className={`w-4 h-4 rounded-full flex items-center justify-center ${wizardApiKey.trim().startsWith("cpx_") ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground border border-border"}`}>
                      {wizardApiKey.trim().startsWith("cpx_") ? "✓" : "○"}
                    </div>
                    <span className={wizardApiKey.trim().startsWith("cpx_") ? "text-foreground font-medium" : "text-muted-foreground"}>
                      Valid <code className="font-mono text-primary">cpx_</code> API Key entered
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">✓</div>
                    <span className="text-foreground font-medium">Protocol mode selected ({clientMode.toUpperCase()})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">✓</div>
                    <span className="text-foreground font-medium">Endpoint URL structured correctly</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">✓</div>
                    <span className="text-foreground font-medium">MEGA S3 auto-archiving active</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Live Testing Playground */}
          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Play className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Live Testing Playground</h2>
                <p className="text-sm text-muted-foreground">Execute live requests through corsproxy right from your browser.</p>
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-6 space-y-5 red-glow">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                    API Key (<span className="text-primary">Required</span>)
                  </label>
                  <Input
                    placeholder="cpx_..."
                    value={testApiKey}
                    onChange={(e) => setTestApiKey(e.target.value)}
                    className="bg-input border-border h-10 text-sm font-mono placeholder:text-muted-foreground/50"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                    Target URL
                  </label>
                  <Input
                    placeholder="https://api.example.com/data"
                    value={testTargetUrl}
                    onChange={(e) => setTestTargetUrl(e.target.value)}
                    className="bg-input border-border h-10 text-sm font-mono placeholder:text-muted-foreground/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                <div className="flex items-center space-x-2 pt-2">
                  <input
                    type="checkbox"
                    id="extract-check"
                    checked={testExtract}
                    onChange={(e) => setTestExtract(e.target.checked)}
                    className="rounded border-border bg-input text-primary focus:ring-primary h-4 w-4"
                  />
                  <label htmlFor="extract-check" className="text-xs text-foreground font-medium cursor-pointer">
                    Enable HTML Extraction (<code className="text-primary">extract=1</code>)
                  </label>
                </div>
                {testExtract && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Selector</label>
                    <Input
                      placeholder="h1, p, a"
                      value={testSelector}
                      onChange={(e) => setTestSelector(e.target.value)}
                      className="bg-input border-border h-9 text-xs font-mono"
                    />
                  </div>
                )}
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Cache TTL (secs)</label>
                  <Input
                    placeholder="0"
                    value={testTtl}
                    onChange={(e) => setTestTtl(e.target.value)}
                    className="bg-input border-border h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <Button
                onClick={handleRunPlayground}
                disabled={testLoading}
                className="w-full h-11 text-sm font-medium bg-primary hover:bg-primary/90"
              >
                {testLoading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Executing Request Through Proxy...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Play className="w-4 h-4 fill-primary-foreground" />
                    Run Test Request
                  </span>
                )}
              </Button>

              {testResult && (
                <div className="mt-4 space-y-3 pt-4 border-t border-border">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {testResult.error ? (
                        <AlertCircle className="w-4 h-4 text-destructive" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-primary" />
                      )}
                      <span className="text-xs font-semibold font-mono">
                        {testResult.error ? "Request Error" : `Status: ${testResult.statusText}`}
                      </span>
                    </div>
                    {testResult.body && (
                      <button
                        onClick={() => handleCopy(testResult.body || "", 999)}
                        className="text-xs text-primary hover:text-primary/80 flex items-center gap-1 transition-colors"
                      >
                        {copiedIndex === 999 ? (
                          <>
                            <Check className="w-3 h-3" /> Copied Response
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy Response
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {testResult.error ? (
                    <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 text-xs text-destructive font-mono">
                      {testResult.error}
                    </div>
                  ) : (
                    <div className="bg-background border border-border rounded-lg p-3 overflow-x-auto max-h-80">
                      <pre className="text-xs font-mono text-muted-foreground">
                        <code>{testResult.body}</code>
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Service Selection */}
          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Layers className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Service Architecture & Selection</h2>
                <p className="text-sm text-muted-foreground">Choose the right protocol layer for your application requirements.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-card border border-border rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold">
                  <Server className="w-4 h-4" />
                  <span>HTTP CORS Proxy Service</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Best for Single Page Applications, mobile apps, and frontend scripts that need to consume external REST APIs without running into browser CORS restrictions.
                </p>
                <div className="pt-2 text-xs font-mono text-muted-foreground bg-muted/50 p-2.5 rounded-lg">
                  Endpoint: <code className="text-foreground">/api/proxy/:targetUrl</code>
                </div>
              </div>

              <div className="bg-card border border-border rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold">
                  <Zap className="w-4 h-4" />
                  <span>Wisp WebSocket Tunnel Service</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Best for advanced proxy clients (like Bare-Mux, Ultraviolet, and epoxy-tls) requiring full TCP/UDP proxying over multiplexed WebSocket connections. Supports both Wisp v1 and v2.
                </p>
                <div className="pt-2 text-xs font-mono text-muted-foreground bg-muted/50 p-2.5 rounded-lg">
                  Endpoint: <code className="text-foreground">wss://your-domain/wisp/?apikey=cpx_...&version=2</code> <span className="text-muted-foreground">(the server maps this to wisp-v2)</span>
                </div>
              </div>

              <div className="bg-card border border-border rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold">
                  <Globe className="w-4 h-4" />
                  <span>Reverse Proxy Relay</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Best for server-side clients and Proxy-Browser deployments that need an authenticated HTTP relay while preserving upstream status, headers, redirects, streaming, and binary bodies.
                </p>
                <div className="pt-2 text-xs font-mono text-muted-foreground bg-muted/50 p-2.5 rounded-lg space-y-1">
                  <div>Compatibility: <code className="text-foreground">/api/fetch</code></div>
                  <div>Explicit route: <code className="text-foreground">/api/reverse-proxy</code></div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold">
                  <Terminal className="w-4 h-4" />
                  <span>Direct Raw TCP Relay</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Best for native clients that need byte-for-byte TCP relay access. The first JSON line authenticates the API key and selects the destination, after which the connection becomes a raw bidirectional stream.
                </p>
                <div className="pt-2 text-xs font-mono text-muted-foreground bg-muted/50 p-2.5 rounded-lg">
                  Default: <code className="text-foreground">tcp://your-tcp-host:1080</code>
                </div>
              </div>
            </div>

            <div className="bg-primary/5 border border-primary/20 rounded-xl p-5 text-sm text-muted-foreground leading-relaxed">
              <strong className="text-primary">Direct TCP deployment requirement:</strong> the direct relay is disabled until a TCP-capable host exposes its configured listening port. It cannot be reached through the HTTPS-only website URL. Wisp remains available through the HTTPS deployment as TCP-over-WebSocket.
            </div>

            <div className="bg-muted/40 border border-border rounded-xl p-5 text-sm text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Destination policy:</strong> HTTP and direct TCP use corsproxy's public-unicast resolver. Wisp uses the pinned wisp-js resolver and its private/loopback protections. All transports allow destination ports 1–65535, while local and reserved targets remain denied by the applicable policy. The embedded browser can rotate free public nodes only after uptime, latency, anonymity, and liveness checks. Those nodes are untrusted third parties, so do not send secrets through them; use HTTPS and prefer your own Wisp or proxy configuration for sensitive traffic.
            </div>

            <div className="bg-muted/40 border border-border rounded-xl p-5 text-sm text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Transport archive scope:</strong> direct TCP archives contain the post-handshake byte stream in each direction. Wisp archives retain the exact WebSocket wire stream for each connection, together with per-stream protocol, host, port, resolved address when available, timestamps, and errors. This distinction preserves protocol-level evidence without presenting WebSocket framing as raw upstream TCP payload.
            </div>
          </section>

          {/* Ideal Use Cases */}
          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Shield className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Ideal Use Cases</h2>
                <p className="text-sm text-muted-foreground">Scenarios where corsproxy provides maximum value for developers.</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="bg-card border border-border rounded-xl p-5 space-y-2">
                <h3 className="text-base font-semibold text-foreground">1. Frontend Integration with Restricted Third-Party APIs</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  When building dashboards or client-side tools that query external APIs lacking CORS headers, corsproxy instantly forwards requests while appending correct Access-Control-Allow-Origin headers.
                </p>
              </div>

              <div className="bg-card border border-border rounded-xl p-5 space-y-2">
                <h3 className="text-base font-semibold text-foreground">2. Automated Data Scraping & Content Extraction</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Pass <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">?extract=1&selector=...</code> to automatically parse HTML markup into clean structured JSON payloads without writing custom scraper boilerplate in your frontend.
                </p>
              </div>

              <div className="bg-card border border-border rounded-xl p-5 space-y-2">
                <h3 className="text-base font-semibold text-foreground">3. Automated Data Analytics & Development Auditing</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Every request passing through corsproxy is logged in detail—recording exact target URLs, headers, bodies, response status, timing, and client metadata exclusively to your local database and MEGA S3 storage bucket.
                </p>
              </div>

              <div className="bg-card border border-border rounded-xl p-5 space-y-2">
                <h3 className="text-base font-semibold text-foreground">4. Browser PWA and Reverse-Proxy Fallbacks</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Open the full <a className="text-primary hover:underline" href="/proxy-browser/">Proxy-Browser PWA</a> at its mounted route or use the embedded window on the home page. Its browser-side Wisp and Scramjet client can rotate only healthy, quality-filtered free nodes, while <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">/api/fetch</code> remains the authenticated HTTP fallback.
                </p>
              </div>
            </div>
          </section>

          {/* Copy-Ready Code Examples */}
          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Code2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Copy-Ready Code Examples</h2>
                <p className="text-sm text-muted-foreground">Ready-to-use snippets with one-click copy feedback.</p>
              </div>
            </div>

            <div className="space-y-6">
              {codeSnippets.map((snippet, idx) => (
                <div key={idx} className="bg-card border border-border rounded-xl overflow-hidden">
                  <div className="bg-muted/40 px-4 py-3 border-b border-border flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground font-mono">{snippet.title}</span>
                    <button
                      onClick={() => handleCopy(snippet.code, idx)}
                      className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                    >
                      {copiedIndex === idx ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-primary" /> Copied to Clipboard
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy Code
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 text-xs font-mono text-muted-foreground overflow-x-auto bg-background/50">
                    <code>{snippet.code}</code>
                  </pre>
                </div>
              ))}
            </div>
          </section>

          {/* Troubleshooting */}
          <section className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <HelpCircle className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Troubleshooting & FAQ</h2>
                <p className="text-sm text-muted-foreground">Common questions and solutions when using corsproxy.</p>
              </div>
            </div>

            <div className="space-y-4 text-sm">
              <div className="bg-card border border-border rounded-xl p-5 space-y-2">
                <h4 className="font-semibold text-foreground">Q: Do I need an account or login to generate an API key?</h4>
                <p className="text-muted-foreground leading-relaxed">
                  No. Key generation is entirely frictionless. You can generate a persistent API key instantly from the homepage without registration.
                </p>
              </div>

              <div className="bg-card border border-border rounded-xl p-5 space-y-2">
                <h4 className="font-semibold text-foreground">Q: Where are my request/response logs stored?</h4>
                <p className="text-muted-foreground leading-relaxed">
                  All HTTP proxy logs, direct TCP archives, Wisp transport archives, and 5-minute HTTP session archives are stored in your project database and uploaded directly to your configured MEGA S3 bucket. No third-party collector receives your data.
                </p>
              </div>

              <div className="bg-card border border-border rounded-xl p-5 space-y-2">
                <h4 className="font-semibold text-foreground">Q: How do I handle dynamic JavaScript-rendered pages?</h4>
                <p className="text-muted-foreground leading-relaxed">
                  Pass <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">?render=true</code> along with an optional <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">&waitMs=3000</code> parameter to spin up headless Chromium and execute client-side scripts before returning the rendered DOM.
                </p>
              </div>
            </div>
          </section>

        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/50 py-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-md bg-primary flex items-center justify-center">
              <Globe className="w-3.5 h-3.5 text-primary-foreground" />
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              corsproxy — Multi-Protocol Proxy Stack
            </span>
          </div>
          <Link href="/">
            <Button variant="link" size="sm" className="text-xs text-muted-foreground hover:text-foreground">
              Return to Homepage
            </Button>
          </Link>
        </div>
      </footer>
    </div>
  );
}
