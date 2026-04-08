import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import cors from "cors";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Mock News Source
  app.get("/api/news-feed", (req, res) => {
    const mockNews = [
      {
        headline: "Global Semiconductor Shortage Intensifies as Major Factory Faces Shutdown",
        source: "Reuters",
        timestamp: new Date().toISOString(),
        clean_text: "A massive fire at a key semiconductor fabrication plant in Taiwan has halted production of critical automotive chips. Analysts expect supply chain disruptions to last for at least 6 months, affecting major car manufacturers globally.",
        url: "https://example.com/news/1"
      },
      {
        headline: "Federal Reserve Signals Potential Rate Cut in Upcoming Meeting",
        source: "Bloomberg",
        timestamp: new Date().toISOString(),
        clean_text: "In a surprising shift, Fed officials hinted at a possible 25 basis point rate cut next month, citing cooling inflation and a softening labor market. Markets reacted positively to the news.",
        url: "https://example.com/news/2"
      },
      {
        headline: "Tech Giant 'Aether' Facing Massive Antitrust Lawsuit in EU",
        source: "BBC",
        timestamp: new Date().toISOString(),
        clean_text: "The European Commission has launched a formal investigation into Aether's dominant position in the cloud computing market. The company could face fines up to 10% of its global turnover.",
        url: "https://example.com/news/3"
      },
      {
        headline: "Oil Prices Surge as Geopolitical Tensions Rise in Middle East",
        source: "Reuters",
        timestamp: new Date().toISOString(),
        clean_text: "Crude oil futures jumped 4% today following reports of a drone strike on a major refinery. Supply concerns are mounting as regional instability threatens key shipping routes.",
        url: "https://example.com/news/4"
      },
      {
        headline: "New Breakthrough in Solid-State Battery Tech Could Revolutionize EVs",
        source: "TechCrunch",
        timestamp: new Date().toISOString(),
        clean_text: "Researchers have demonstrated a solid-state battery with double the energy density of current lithium-ion cells. Commercial production could begin as early as 2027.",
        url: "https://example.com/news/5"
      }
    ];
    res.json(mockNews);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
