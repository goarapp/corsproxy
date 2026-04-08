import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";

export default function License() {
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
          <h1 className="text-4xl font-bold mb-2">MIT License</h1>
          <p className="text-sm text-muted-foreground mb-8">NULL Proxys is open source and licensed under the MIT License</p>

          <div className="bg-card border border-border rounded-lg p-8 font-mono text-sm text-muted-foreground leading-relaxed">
            <pre className="whitespace-pre-wrap break-words">{`MIT License

Copyright (c) 2026 NULL Proxys Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`}</pre>
          </div>

          <div className="mt-12 space-y-6">
            <section>
              <h2 className="text-2xl font-semibold mb-4">What This Means</h2>
              <p className="text-muted-foreground leading-relaxed">
                The MIT License is a permissive open source license that allows you to:
              </p>
              <ul className="list-disc list-inside space-y-2 text-muted-foreground mt-3">
                <li>Use the software for any purpose</li>
                <li>Copy, modify, and distribute the software</li>
                <li>Include the software in proprietary applications</li>
                <li>Sublicense the software</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">Conditions</h2>
              <p className="text-muted-foreground leading-relaxed">
                The only requirements are:
              </p>
              <ul className="list-disc list-inside space-y-2 text-muted-foreground mt-3">
                <li>Include a copy of the license and copyright notice</li>
                <li>State significant changes made to the software</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">Source Code</h2>
              <p className="text-muted-foreground leading-relaxed">
                The complete source code for NULL Proxys is available on GitHub. You can review, fork, contribute, or self-host your own instance.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">Contributing</h2>
              <p className="text-muted-foreground leading-relaxed">
                We welcome contributions from the community! If you find bugs, have feature requests, or want to contribute code, please open an issue or pull request on our GitHub repository.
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
