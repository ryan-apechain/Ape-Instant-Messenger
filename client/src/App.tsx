import { Switch, Route } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { GlyphWalletProvider } from "@use-glyph/sdk-react";
import { apeChain } from "./lib/wagmi";
import { mainnet } from "wagmi/chains";
import type { Chain } from "viem";
import Landing from "@/pages/Landing";
import Messenger from "@/pages/Messenger";
import Docs from "@/pages/Docs";
import NotFound from "@/pages/not-found";

const supportedChains: [Chain, ...Chain[]] = [apeChain as Chain, mainnet];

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
    <ThemeProvider>
      <GlyphWalletProvider chains={supportedChains} askForSignature={true}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <TooltipProvider>
              <Router />
              <Toaster />
            </TooltipProvider>
          </AuthProvider>
        </QueryClientProvider>
      </GlyphWalletProvider>
    </ThemeProvider>
  );
}

export default App;
