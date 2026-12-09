import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Copy,
  Check,
  Zap,
  Shield,
  Globe,
  Key,
  Terminal,
  ChevronDown,
  Github,
  ExternalLink,
} from "lucide-react";

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-block relative group">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border">
        <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
          {language}
        </span>
        <button
          onClick={handleCopy}
          className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>
      <pre className="text-[0.8125rem] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  description,
}: {
  icon: any;
  title: string;
  description: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5 }}
      className="bg-card border border-border rounded-xl p-6 hover:border-primary/30 transition-all duration-300 group"
    >
      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
        <Icon className="w-5 h-5 text-primary" />
      </div>
      <h3 className="text-base font-semibold text-foreground mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
    </motion.div>
  );
}

export default function Home() {
  const [label, setLabel] = useState("");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [keyStats, setKeyStats] = useState<{
    requestCount: number;
    createdAt: Date;
  } | null>(null);
  const [keyCopied, setKeyCopied] = useState(false);
  const keyGenRef = useRef<HTMLDivElement>(null);
  const docsRef = useRef<HTMLDivElement>(null);

  const generateMutation = trpc.apiKey.generate.useMutation({
    onSuccess: (data) => {
      setGeneratedKey(data.key);
      setKeyStats({
        requestCount: data.requestCount,
        createdAt: data.createdAt,
      });
      toast.success("API key generated successfully");
    },
    onError: (error) => {
      toast.error(error.message || "Failed to generate API key");
    },
  });

  const handleGenerate = () => {
    generateMutation.mutate({ label: label || undefined });
  };

  const handleCopyKey = () => {
    if (generatedKey) {
      navigator.clipboard.writeText(generatedKey);
      setKeyCopied(true);
      toast.success("API key copied to clipboard");
      setTimeout(() => setKeyCopied(false), 2000);
    }
  };

  const scrollToKeyGen = () => {
    keyGenRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const scrollToDocs = () => {
    docsRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const [baseUrl, setBaseUrl] = useState("https://corsproxy-hqtpqkwn.manus.space");
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setBaseUrl(window.location.origin);
    }
  }, []);

  const curlExample = `curl "${baseUrl}/api/proxy/https://api.example.com/data?apikey=YOUR_API_KEY"`;

  const jsExample = `const response = await fetch(
  "${baseUrl}/api/proxy/https://api.example.com/data",
  {
    headers: {
      "x-api-key": "YOUR_API_KEY"
    }
  }
);

const data = await response.json();
console.log(data);`;

  const pythonExample = `import requests

response = requests.get(
    "${baseUrl}/api/proxy/https://api.example.com/data",
    headers={"x-api-key": "YOUR_API_KEY"}
)

data = response.json()
print(data)`;

  const postExample = `const response = await fetch(
  "${baseUrl}/api/proxy/https://api.example.com/data",
  {
    method: "POST",
    headers: {
      "x-api-key": "YOUR_API_KEY",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ key: "value" })
  }
);`;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Navigation ─────────────────────────────────────────────── */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <Globe className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="text-sm font-semibold tracking-tight">corsproxy</span>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href="/docs"
              className="text-xs text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-md transition-colors"
            >
              Docs Guide
            </Link>
            <a
              href="/proxy-browser/"
              className="text-xs text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-md transition-colors"
            >
              Proxy Browser
            </a>
            <Button
              size="sm"
              onClick={scrollToKeyGen}
              className="text-xs h-8 px-3 bg-primary hover:bg-primary/90"
            >
              Get API Key
            </Button>
          </div>
        </div>
      </nav>

      {/* ── Hero ───────────────────────────────────────────────────── */}
      <section className="relative pt-32 pb-24 overflow-hidden">
        {/* Subtle grid background */}
        <div className="absolute inset-0 grid-pattern opacity-30" />
        {/* Red gradient orb */}
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />

        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border bg-card/50 text-xs text-muted-foreground mb-8">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Multi-Protocol Development Proxy Stack
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1] mb-6">
              Bypass CORS.
              <br />
              <span className="text-primary">Ship faster.</span>
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-xl mx-auto mb-10 leading-relaxed">
              An open-source proxy stack for CORS forwarding, authenticated reverse-proxy relays, browser PWA fallbacks, and Mercury Workshop Wisp WebSocket tunneling.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                size="lg"
                onClick={scrollToKeyGen}
                className="h-11 px-6 text-sm font-medium bg-primary hover:bg-primary/90 red-glow"
              >
                Generate API Key
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={scrollToDocs}
                className="h-11 px-6 text-sm font-medium border-border hover:bg-card"
              >
                View Documentation
                <ChevronDown className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Embedded Proxy Browser ─────────────────────────────────── */}
      <section className="py-12 border-t border-border/50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-primary mb-2">Proxy Browser</p>
              <h2 className="text-2xl font-bold tracking-tight">A browser window inside corsproxy</h2>
              <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
                The full MIT-licensed Proxy-Browser PWA runs in the mounted window below. Generate an API key, then launch it with <code className="text-foreground">?apikey=</code> to use authenticated Wisp and private session storage.
              </p>
            </div>
            <a href="/proxy-browser/" className="text-sm text-primary hover:underline whitespace-nowrap">Open full window →</a>
          </div>
          <div className="rounded-xl border border-border bg-black p-1 shadow-2xl">
            <iframe
              title="Embedded Proxy-Browser"
              src="/proxy-browser/"
              className="w-full h-[620px] rounded-lg bg-[#0b0f17]"
              loading="lazy"
              allow="fullscreen; clipboard-read; clipboard-write"
              allowFullScreen
            />
          </div>
        </div>
      </section>

      {/* ── Features ───────────────────────────────────────────────── */}
      <section className="py-20 border-t border-border/50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <FeatureCard
              icon={Zap}
              title="Zero Configuration"
              description="No server setup needed. Generate a key and start proxying requests in seconds. Works with any HTTP method."
            />
            <FeatureCard
              icon={Shield}
              title="API Key Protected"
              description="Every request requires a valid API key. Track usage per key with built-in request counting and timestamps."
            />
            <FeatureCard
              icon={Globe}
              title="Full CORS Support"
              description="Adds proper Access-Control headers to every response. Handles preflight OPTIONS requests automatically."
            />
            <FeatureCard
              icon={Terminal}
              title="Reverse Proxy Relay"
              description="Use /api/fetch or /api/reverse-proxy for authenticated relays that preserve upstream status, headers, streaming, redirects, and binary bodies."
            />
          </div>
        </div>
      </section>

      {/* ── API Key Generator ──────────────────────────────────────── */}
      <section ref={keyGenRef} className="py-20 border-t border-border/50">
        <div className="max-w-2xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-center mb-10"
          >
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-5">
              <Key className="w-6 h-6 text-primary" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">
              Generate Your API Key
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              No account required. Generate a key instantly and start using the proxy.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="bg-card border border-border rounded-xl p-6 red-glow"
          >
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                  Label (optional)
                </label>
                <Input
                  placeholder="e.g. My Project, Development, Testing..."
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="bg-input border-border h-10 text-sm placeholder:text-muted-foreground/50"
                />
              </div>

              <Button
                onClick={handleGenerate}
                disabled={generateMutation.isPending}
                className="w-full h-10 text-sm font-medium bg-primary hover:bg-primary/90"
              >
                {generateMutation.isPending ? (
                  <span className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Generating...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Key className="w-4 h-4" />
                    Generate API Key
                  </span>
                )}
              </Button>

              {generatedKey && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  transition={{ duration: 0.3 }}
                  className="space-y-3 pt-2"
                >
                  <div className="bg-background border border-border rounded-lg p-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-muted-foreground">Your API Key</span>
                      <button
                        onClick={handleCopyKey}
                        className="text-xs text-primary hover:text-primary/80 flex items-center gap-1 transition-colors"
                      >
                        {keyCopied ? (
                          <>
                            <Check className="w-3 h-3" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <code className="text-sm font-mono text-foreground break-all select-all">
                      {generatedKey}
                    </code>
                  </div>

                  <div className="bg-primary/5 border border-primary/10 rounded-lg p-3">
                    <p className="text-xs text-primary/80 leading-relaxed">
                      <strong className="text-primary">Important:</strong> Save this key now.
                      It will not be shown again. Use it in the{" "}
                      <code className="text-[0.6875rem] bg-primary/10 px-1 py-0.5 rounded">
                        x-api-key
                      </code>{" "}
                      header or{" "}
                      <code className="text-[0.6875rem] bg-primary/10 px-1 py-0.5 rounded">
                        ?apikey=
                      </code>{" "}
                      query parameter.
                    </p>
                  </div>
                  <a
                    href={`/proxy-browser/?apikey=${encodeURIComponent(generatedKey)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center w-full h-10 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
                  >
                    Launch authenticated Proxy Browser
                  </a>
                </motion.div>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Documentation ──────────────────────────────────────────── */}
      <section ref={docsRef} className="py-20 border-t border-border/50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-center mb-12"
          >
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-5">
              <Terminal className="w-6 h-6 text-primary" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">
              Usage & Documentation
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Send any HTTP request through the proxy. Just provide your API key and the target URL.
            </p>
          </motion.div>

          {/* Endpoint Reference */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="mb-8"
          >
            <h3 className="text-lg font-semibold mb-4">Endpoint</h3>
            <div className="bg-card border border-border rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[0.6875rem] font-mono font-semibold bg-primary/10 text-primary px-2 py-0.5 rounded">
                  ALL
                </span>
                <code className="text-sm font-mono text-foreground">/api/proxy/:targetUrl</code>
              </div>
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-[120px_1fr] gap-2">
                  <span className="text-muted-foreground text-xs font-medium">Query Params</span>
                  <div className="space-y-1.5">
                    <div>
                      <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        path URL
                      </code>
                      <span className="text-xs text-muted-foreground ml-2">
                        Put the target directly after /api/proxy/ (recommended)
                      </span>
                    </div>
                    <div>
                      <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        url
                      </code>
                      <span className="text-xs text-muted-foreground ml-2">
                        Legacy query-form target URL (optional)
                      </span>
                    </div>
                    <div>
                      <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        apikey
                      </code>
                      <span className="text-xs text-muted-foreground ml-2">
                        Your API key (alternative to header)
                      </span>
                    </div>
                    <div>
                      <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        method
                      </code>
                      <span className="text-xs text-muted-foreground ml-2">
                        Override HTTP method (optional)
                      </span>
                    </div>
                    <div>
                      <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        render=true
                      </code>
                      <span className="text-xs text-muted-foreground ml-2">
                        Execute JavaScript and return the final HTML DOM for GET/HEAD
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        extract=1 & selector=...
                      </span>
                      <span className="text-xs text-muted-foreground ml-2">
                        Extract structured JSON or text from HTML pages using CSS selectors
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        input=csv/xml & output=json
                      </span>
                      <span className="text-xs text-muted-foreground ml-2">
                        Convert CSV, XML, or RSS feeds into structured JSON on the fly
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        ttl=seconds
                      </span>
                      <span className="text-xs text-muted-foreground ml-2">
                        Cache responses in-memory for the specified TTL duration
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        reqHeaders & resHeaders
                      </span>
                      <span className="text-xs text-muted-foreground ml-2">
                        Modify, add, or remove request and response headers on the fly
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-[120px_1fr] gap-2">
                  <span className="text-muted-foreground text-xs font-medium">Headers</span>
                  <div className="space-y-1.5">
                    <div>
                      <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        x-api-key
                      </code>
                      <span className="text-xs text-muted-foreground ml-2">
                        Your API key (alternative to query)
                      </span>
                    </div>
                    <div>
                      <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">
                        x-target-url
                      </code>
                      <span className="text-xs text-muted-foreground ml-2">
                        Target URL (alternative to query)
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Multi-Protocol Proxy Stack: Wisp & Bare-Mux */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="mb-12"
          >
            <h3 className="text-lg font-semibold mb-4">Multi-Protocol Proxy Stack (Wisp & Bare-Mux)</h3>
            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                <strong className="text-foreground">corsproxy</strong> is architected as a complete multi-protocol web development proxy stack. Alongside standard HTTP CORS forwarding, it integrates the <strong className="text-foreground">Wisp WebSocket Protocol</strong> (powered by MercuryWorkshop wisp-js) at <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground">/wisp/</code> for Bare-Mux, Epoxy TLS, libcurl.js, and Ultraviolet-compatible tunneling clients.
              </p>
              <div className="grid grid-cols-[140px_1fr] gap-2 text-sm">
                <span className="text-muted-foreground text-xs font-medium">HTTP CORS Proxy</span>
                <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground w-fit">/api/proxy/:targetUrl</code>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 text-sm">
                <span className="text-muted-foreground text-xs font-medium">Wisp Tunnel Endpoint</span>
                <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded text-foreground w-fit">wss://{window.location.host}/wisp/</code>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 text-sm">
                <span className="text-muted-foreground text-xs font-medium">Client Transport</span>
                <span className="text-xs text-muted-foreground">Compatible with Bare-Mux transport protocols, Epoxy TLS sockets, and libcurl.js executors.</span>
              </div>
            </div>
          </motion.div>

          {/* Code Examples */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="space-y-6"
          >
            <h3 className="text-lg font-semibold">Examples</h3>

            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-2">cURL</h4>
              <CodeBlock code={curlExample} language="bash" />
            </div>

            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-2">JavaScript / Fetch</h4>
              <CodeBlock code={jsExample} language="javascript" />
            </div>

            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-2">Python</h4>
              <CodeBlock code={pythonExample} language="python" />
            </div>

            <div>
              <h4 className="text-sm font-medium text-muted-foreground mb-2">POST Request</h4>
              <CodeBlock code={postExample} language="javascript" />
            </div>
          </motion.div>

          {/* Response Headers */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="mt-10"
          >
            <h3 className="text-lg font-semibold mb-4">Response Headers</h3>
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left text-xs font-medium text-muted-foreground px-5 py-3">
                      Header
                    </th>
                    <th className="text-left text-xs font-medium text-muted-foreground px-5 py-3">
                      Value
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-5 py-3">
                      <code className="text-xs font-mono">Access-Control-Allow-Origin</code>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">*</td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3">
                      <code className="text-xs font-mono">Access-Control-Allow-Methods</code>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">
                      GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3">
                      <code className="text-xs font-mono">Access-Control-Allow-Headers</code>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">
                      Content-Type, Authorization, x-api-key, x-target-url
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3">
                      <code className="text-xs font-mono">Access-Control-Expose-Headers</code>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">*</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </motion.div>

          {/* Error Codes */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="mt-10"
          >
            <h3 className="text-lg font-semibold mb-4">Error Codes</h3>
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left text-xs font-medium text-muted-foreground px-5 py-3">
                      Status
                    </th>
                    <th className="text-left text-xs font-medium text-muted-foreground px-5 py-3">
                      Meaning
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-5 py-3">
                      <code className="text-xs font-mono text-primary">400</code>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">
                      Missing or invalid target URL
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3">
                      <code className="text-xs font-mono text-primary">401</code>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">
                      Missing API key
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3">
                      <code className="text-xs font-mono text-primary">403</code>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">
                      Invalid or inactive API key
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3">
                      <code className="text-xs font-mono text-primary">502</code>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground text-xs">
                      Upstream request failed
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────────────── */}
      <footer className="border-t border-border/50 py-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-md bg-primary flex items-center justify-center">
                <Globe className="w-3.5 h-3.5 text-primary-foreground" />
              </div>
              <span className="text-xs font-medium text-muted-foreground">
                corsproxy — Multi-Protocol Proxy Stack
              </span>
            </div>
            <div className="flex items-center gap-4">
              <a
                href="https://github.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <Github className="w-4 h-4" />
              </a>
              <span className="text-xs text-muted-foreground">
                MIT License
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
