import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { storage } from "./storage";
import { privateRequestLogger, securityHeaders } from "./httpHardening";

const app = express();
const httpServer = createServer(app);
app.use(securityHeaders);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use(privateRequestLogger(log));

(async () => {
  await registerRoutes(httpServer, app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    // Raw errors (including JSON parser errors) may carry the request body.
    log("Request failed");
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
    },
  );

  // Scheduled message processor - runs every 30 seconds
  setInterval(async () => {
    try {
      const pendingMessages = await storage.getPendingScheduledMessages();
      for (const scheduled of pendingMessages) {
        try {
          // Create the actual message
          await storage.createMessage({
            conversationId: scheduled.conversationId,
            senderId: scheduled.senderId,
            content: scheduled.content,
            formatting: scheduled.formatting as any,
          });
          
          // Mark as sent
          await storage.updateScheduledMessageStatus(scheduled.id, "sent");
          log("Scheduled message sent successfully");
        } catch {
          log("Failed to send scheduled message");
          await storage.updateScheduledMessageStatus(scheduled.id, "failed");
        }
      }
    } catch {
      log("Scheduled message processor error");
    }
  }, 30000); // Every 30 seconds
})();
