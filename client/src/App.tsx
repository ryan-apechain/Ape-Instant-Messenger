import { Switch, Route } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { GlyphWalletProvider } from "@use-glyph/sdk-react";
import { queryClient } from "./lib/queryClient";
import Landing from "@/pages/Landing";
import Messenger from "@/pages/Messenger";
import Docs from "@/pages/Docs";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/messenger" component={Messenger} />
      <Route path="/docs" component={Docs} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <GlyphWalletProvider askForSignature={true}>
          <AuthProvider>
            <TooltipProvider>
              <Router />
              <Toaster />
            </TooltipProvider>
          </AuthProvider>
        </GlyphWalletProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
