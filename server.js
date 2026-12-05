
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;

const FEEDS = {
  india: "https://news.google.com/rss/search?q=India&hl=en-IN&gl=IN&ceid=IN:en",
  world: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en",
  technology: "https://news.google.com/rss/search?q=technology+AI&hl=en-US&gl=US&ceid=US:en",
  business: "https://news.google.com/rss/search?q=business+economy&hl=en-US&gl=US&ceid=US:en",
  sports: "https://news.google.com/rss/search?q=sports+cricket+football&hl=en-IN&gl=IN&ceid=IN:en",
  entertainment: "https://news.google.com/rss/search?q=entertainment+movies&hl=en-IN&gl=IN&ceid=IN:en",
  science: "https://news.google.com/rss/search?q=science+space+NASA&hl=en-US&gl=US&ceid=US:en",
  history: "https://news.google.com/rss/search?q=history+archaeology&hl=en-US&gl=US&ceid=US:en",
  health: "https://news.google.com/rss/search?q=health+medicine&hl=en-IN&gl=IN&ceid=IN:en",
  viral: "https://trends.google.com/trending/rss?geo=IN"
};

const cache = new Map();
const CACHE_TIME = 5 * 60 * 1000;

function decodeXML(value = "") {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16))
    );
}

function getTag(block, tag) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(
    `<(?:[\\w.-]+:)?${escaped}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${escaped}>`,
    "i"
  );
  const match = block.match(regex);
  return match ? decodeXML(match[1]).trim() : "";
}

function cleanText(value) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getLink(block) {
  const rssLink = getTag(block, "link");
  if (rssLink && /^https?:\/\//i.test(rssLink)) return rssLink;

  const atom = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return atom ? decodeXML(atom[1]) : "";
}

function getImage(block) {
  const match = block.match(
    /<(?:media:content|media:thumbnail|enclosure)\b[^>]*(?:url|href)=["']([^"']+)["']/i
  );
  return match ? decodeXML(match[1]) : "";
}

function parseRSS(xml) {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  return blocks.map(block => {
    const title = cleanText(getTag(block, "title"));
    const description = cleanText(
      getTag(block, "description") ||
      getTag(block, "summary")
    );

    const content = cleanText(
      getTag(block, "encoded") ||
      getTag(block, "content") ||
      description
    );

    const link = getLink(block);
    const source = cleanText(getTag(block, "source"));

    return {
      title,
      description,
      content,
      hasFullText: false,
      pubDate: getTag(block, "pubDate") || getTag(block, "published"),
      source: source || "News source",
      image: getImage(block),
      link
    };
  }).filter(item => item.title && item.link);
}

async function getNews(feed) {
  const url = FEEDS[feed] || FEEDS.india;
  const cached = cache.get(feed);

  if (cached && Date.now() - cached.time < CACHE_TIME) {
    return cached.items;
  }

  const response = await fetch(url, {
    headers: { "User-Agent": "WorldPulseNews/1.0" },
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error("News feed is temporarily unavailable");
  }

  const xml = await response.text();
  const items = parseRSS(xml).slice(0, 30);

  cache.set(feed, { time: Date.now(), items });
  return items;
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/health") {
    return sendJSON(res, 200, {
      ok: true,
      service: "World Pulse API"
    });
  }

  if (url.pathname === "/api/news") {
    try {
      const feed = url.searchParams.get("feed") || "india";
      const items = await getNews(feed);

      return sendJSON(res, 200, {
        feed,
        count: items.length,
        updatedAt: new Date().toISOString(),
        items
      });
    } catch (error) {
      return sendJSON(res, 502, {
        error: "Unable to load news right now",
        details: error.message
      });
    }
  }

  const requested = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  const filePath = path.join(__dirname, requested);

  if (!filePath.startsWith(__dirname + path.sep) ||
      !fs.existsSync(filePath) ||
      !fs.statSync(filePath).isFile()) {
    res.writeHead(404);
    return res.end("Page not found");
  }

  const ext = path.extname(filePath);
  const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8"
  };

  res.writeHead(200, {
    "Content-Type": types[ext] || "application/octet-stream"
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`World Pulse running on port ${PORT}`);
});
