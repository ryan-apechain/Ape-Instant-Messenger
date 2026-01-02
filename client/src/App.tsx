import { useEffect } from "react";
import { Switch, Route } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { GlyphWalletProvider } from "@use-glyph/sdk-react";
import { setActiveQueryClient } from "@/lib/queryClient";
import Landing from "@/pages/Landing";
import Messenger from "@/pages/Messenger";
import Docs from "@/pages/Docs";
import Invite from "@/pages/Invite";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/messenger" component={Messenger} />
      <Route path="/docs" component={Docs} />
      <Route path="/invite/:code" component={Invite} />
      <Route component={NotFound} />
    </Switch>
  );
}

// Captures Glyph's QueryClient for use in non-hook contexts
function QueryClientCapture({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  
  useEffect(() => {
    setActiveQueryClient(queryClient);
  }, [queryClient]);
  
  return <>{children}</>;
}

function App() {
  return (
    <ThemeProvider>
      <GlyphWalletProvider askForSignature={true}>
        <QueryClientCapture>
          <AuthProvider>
            <TooltipProvider>
              <Router />
              <Toaster />
            </TooltipProvider>
          </AuthProvider>
        </QueryClientCapture>
      </GlyphWalletProvider>
    </ThemeProvider>
  );
}

export default App;
