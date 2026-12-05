const express = require("express");
const Parser = require("rss-parser");
const path = require("path");

const app = express();
const parser = new Parser({ timeout: 20000 });
const PORT = process.env.PORT || 3000;

const FEEDS = {
  india: "https://news.google.com/rss/search?q=India+Tamil+Nadu&hl=en-IN&gl=IN&ceid=IN:en",
  world: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en",
  technology: "https://news.google.com/rss/search?q=technology+AI&hl=en-US&gl=US&ceid=US:en",
  business: "https://news.google.com/rss/search?q=business+economy&hl=en-IN&gl=IN&ceid=IN:en",
  sports: "https://news.google.com/rss/search?q=sports+cricket+football&hl=en-IN&gl=IN&ceid=IN:en",
  entertainment: "https://news.google.com/rss/search?q=entertainment+movies&hl=en-IN&gl=IN&ceid=IN:en",
  science: "https://news.google.com/rss/search?q=science+space+NASA&hl=en-US&gl=US&ceid=US:en",
  history: "https://news.google.com/rss/search?q=history+archaeology&hl=en-US&gl=US&ceid=US:en",
  politics: "https://news.google.com/rss/search?q=India+world+politics+government+elections&hl=en-IN&gl=IN&ceid=IN:en",
  weather: "https://news.google.com/rss/search?q=India+weather+climate&hl=en-IN&gl=IN&ceid=IN:en",
  health: "https://news.google.com/rss/search?q=health+medicine&hl=en-IN&gl=IN&ceid=IN:en",
  viral: "https://trends.google.com/trending/rss?geo=IN"
};

app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "World Pulse API" });
});

app.get("/api/feeds", (req, res) => {
  res.json({ feeds: Object.keys(FEEDS) });
});

app.get("/api/news", async (req, res) => {
  const feedName = String(req.query.feed || "india").toLowerCase();

  if (!Object.prototype.hasOwnProperty.call(FEEDS, feedName)) {
    return res.status(400).json({
      error: "Invalid feed",
      availableFeeds: Object.keys(FEEDS)
    });
  }

  try {
    const feed = await parser.parseURL(FEEDS[feedName]);

    const items = (feed.items || []).slice(0, 25).map(item => ({
      title: item.title || "News headline",
      description: item.contentSnippet || item.summary || "",
      pubDate: item.pubDate || item.isoDate || "",
      link: item.link || "",
      source: item.source || feed.title || "News source"
    }));

    res.set("Cache-Control", "public, max-age=300");

    res.json({
      feed: feedName,
      updatedAt: new Date().toISOString(),
      total: items.length,
      items
    });
  } catch (error) {
    console.error("RSS error:", feedName, error.message);

    res.status(502).json({
      error: "Unable to load news feed",
      feed: feedName,
      items: []
    });
  }
});

app.use(express.static(path.join(__dirname)));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("World Pulse API running on port " + PORT);
});
