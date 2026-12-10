import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import IntegrationGuide from "./pages/IntegrationGuide";

function BrowserEntry() {
  if (typeof window !== "undefined") {
    window.location.replace("/proxy-browser/");
  }
  return null;
}

function Router() {
  return (
      <Switch>
        <Route path={"/"} component={BrowserEntry} />
        <Route path={"/docs"} component={IntegrationGuide} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster
            theme="dark"
            toastOptions={{
              style: {
                background: "oklch(0.12 0 0)",
                border: "1px solid oklch(0.22 0 0)",
                color: "oklch(0.95 0 0)",
              },
            }}
          />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
