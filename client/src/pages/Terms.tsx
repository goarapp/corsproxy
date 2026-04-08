import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";

export default function Terms() {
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
          <h1 className="text-4xl font-bold mb-2">Terms of Service</h1>
          <p className="text-sm text-muted-foreground mb-8">Last updated: April 2026</p>

          <div className="prose prose-invert max-w-none space-y-6">
            <section>
              <h2 className="text-2xl font-semibold mb-4">1. Acceptance of Terms</h2>
              <p className="text-muted-foreground leading-relaxed">
                By using NULL Proxys, you agree to comply with these terms and conditions. If you do not agree, please do not use the service.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">2. Service Description</h2>
              <p className="text-muted-foreground leading-relaxed">
                NULL Proxys is a CORS proxy service that forwards HTTP requests to target servers and returns responses with appropriate CORS headers. The service is provided "as-is" without warranties of any kind.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">3. API Key Usage</h2>
              <ul className="list-disc list-inside space-y-2 text-muted-foreground">
                <li>API keys are personal and non-transferable</li>
                <li>You are responsible for keeping your API key confidential</li>
                <li>You are liable for all activity under your API key</li>
                <li>Do not share your API key publicly or with unauthorized parties</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">4. Prohibited Uses</h2>
              <p className="text-muted-foreground leading-relaxed">
                You agree not to use NULL Proxys for:
              </p>
              <ul className="list-disc list-inside space-y-2 text-muted-foreground mt-3">
                <li>Illegal activities or violating any laws</li>
                <li>Accessing unauthorized systems or data</li>
                <li>Denial of service attacks or abuse</li>
                <li>Sending spam or malicious content</li>
                <li>Circumventing security measures or rate limits</li>
                <li>Proxying content that violates intellectual property rights</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">5. Rate Limiting</h2>
              <p className="text-muted-foreground leading-relaxed">
                We reserve the right to implement rate limits, throttle, or suspend API keys that abuse the service. Excessive usage may result in temporary or permanent suspension.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">6. Liability Disclaimer</h2>
              <p className="text-muted-foreground leading-relaxed">
                NULL Proxys is provided "as-is" without any warranties. We are not liable for any direct, indirect, incidental, or consequential damages arising from your use of the service.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">7. Service Availability</h2>
              <p className="text-muted-foreground leading-relaxed">
                We strive to maintain high availability, but do not guarantee uninterrupted service. We may perform maintenance or updates that temporarily affect service availability.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">8. Termination</h2>
              <p className="text-muted-foreground leading-relaxed">
                We reserve the right to terminate or suspend your access to NULL Proxys at any time for violations of these terms or abuse of the service.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">9. Changes to Terms</h2>
              <p className="text-muted-foreground leading-relaxed">
                We may update these terms at any time. Continued use of the service constitutes acceptance of updated terms.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">10. Contact</h2>
              <p className="text-muted-foreground leading-relaxed">
                For questions about these terms, please contact us through our GitHub repository or support channels.
              </p>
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
