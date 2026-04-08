import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";

export default function About() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold hover:text-primary transition-colors">
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <span className="text-sm font-semibold tracking-tight">NULL Proxys</span>
          <div className="w-8" />
        </div>
      </nav>

      {/* Content */}
      <div className="pt-24 pb-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <h1 className="text-4xl font-bold mb-8">About NULL Proxys</h1>

          <div className="prose prose-invert max-w-none space-y-6">
            <section>
              <h2 className="text-2xl font-semibold mb-4">What is NULL Proxys?</h2>
              <p className="text-muted-foreground leading-relaxed">
                NULL Proxys is a lightweight, open-source CORS proxy server designed to help developers bypass cross-origin restrictions during development and testing. It provides a simple, secure way to proxy HTTP requests while adding proper CORS headers to responses.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">Why NULL Proxys?</h2>
              <p className="text-muted-foreground leading-relaxed">
                Cross-Origin Resource Sharing (CORS) restrictions can be frustrating during development. NULL Proxys eliminates this friction by providing a proxy endpoint that forwards your requests and returns responses with the correct CORS headers. No configuration needed — just generate an API key and start proxying.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">Key Features</h2>
              <ul className="list-disc list-inside space-y-2 text-muted-foreground">
                <li>Zero configuration — generate a key and start using immediately</li>
                <li>API key protection — track usage per key with built-in request counting</li>
                <li>Full CORS support — handles all HTTP methods and preflight requests</li>
                <li>Complete data logging — all requests and responses logged to S3 for analytics</li>
                <li>Open source — MIT licensed, fully transparent, self-hostable</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">Data & Privacy</h2>
              <p className="text-muted-foreground leading-relaxed">
                NULL Proxys logs all proxy requests and responses for analytics and development purposes. This data is stored securely and is only accessible through your dashboard. We take privacy seriously — your data is never shared with third parties.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">Open Source</h2>
              <p className="text-muted-foreground leading-relaxed">
                NULL Proxys is fully open source and available on GitHub. You can review the code, contribute improvements, or self-host your own instance. We believe in transparency and community-driven development.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">Use Cases</h2>
              <ul className="list-disc list-inside space-y-2 text-muted-foreground">
                <li>Development and testing of frontend applications</li>
                <li>API integration testing and debugging</li>
                <li>Learning about HTTP and CORS mechanisms</li>
                <li>Data collection and analytics for API usage patterns</li>
              </ul>
            </section>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-border/50 bg-card/50 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <span className="text-sm font-semibold">NULL Proxys</span>
            <div className="flex items-center gap-6 text-sm text-muted-foreground">
              <Link href="/about" className="hover:text-foreground transition-colors">About</Link>
              <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
              <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
              <Link href="/license" className="hover:text-foreground transition-colors">License</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
