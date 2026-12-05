
// World Pulse RSS backend - Node.js 18+
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const FEEDS = {
  india: 'https://trends.google.com/trending/rss?geo=IN',
  world: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en',
  'world-cat': 'https://feeds.bbci.co.uk/news/world/rss.xml',
  'india-cat': 'https://news.google.com/rss/search?q=India+OR+Tamil+Nadu+news&hl=en-IN&gl=IN&ceid=IN:en',
  'tech-cat': 'https://news.google.com/rss/search?q=technology+OR+artificial+intelligence&hl=en-US&gl=US&ceid=US:en',
  'business-cat': 'https://news.google.com/rss/search?q=business+OR+economy+OR+markets&hl=en-US&gl=US&ceid=US:en',
  'sports-cat': 'https://news.google.com/rss/search?q=sports+cricket+football&hl=en-IN&gl=IN&ceid=IN:en',
  'entertainment-cat': 'https://news.google.com/rss/search?q=entertainment+movies+cinema&hl=en-IN&gl=IN&ceid=IN:en',
  'history-cat': 'https://news.google.com/rss/search?q=history+OR+archaeology+OR+ancient+civilizations&hl=en-US&gl=US&ceid=US:en',
  'science-cat': 'https://www.nasa.gov/feed/',
  'weather-cat': 'https://news.google.com/rss/search?q=weather+OR+climate+environment&hl=en-IN&gl=IN&ceid=IN:en',
  'viral-cat': 'https://trends.google.com/trending/rss?geo=IN'
};

const cache = new Map();
const CACHE_MS = 5 * 60 * 1000;

function decodeXml(s = '') {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function tag(block, name) {
  const m = block.match(new RegExp(
    '<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'
  ));
  return m ? decodeXml(m[1]).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
}

function parseRss(xml) {
  const blocks = [...xml.matchAll(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi)].map(m => m[0]);

  return blocks.slice(0, 20).map(b => {
    const linkMatch = b.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
    return {
      title: tag(b, 'title'),
      description: tag(b, 'description') || tag(b, 'summary') || tag(b, 'content'),
      pubDate: tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated'),
      link: tag(b, 'link') || (linkMatch ? decodeXml(linkMatch[1]) : '')
    };
  }).filter(x => x.title);
}

async function getFeed(key) {
  if (!Object.prototype.hasOwnProperty.call(FEEDS, key)) {
    throw new Error('Unknown feed');
  }

  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.items;

  const response = await fetch(FEEDS[key], {
    headers: {
      'User-Agent': 'WorldPulse/1.0 (RSS reader)',
      'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml'
    }
  });

  if (!response.ok) throw new Error('Upstream feed returned ' + response.status);

  const xml = await response.text();
  const items = parseRss(xml);

  if (!items.length) throw new Error('No stories found in upstream feed');

  cache.set(key, { at: Date.now(), items });
  return items;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: true, service: 'World Pulse API' }));
  }

  if (url.pathname === '/api/news') {
    try {
      const feed = url.searchParams.get('feed') || '';
      const items = await getFeed(feed);

      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });

      return res.end(JSON.stringify({
        feed,
        updatedAt: new Date().toISOString(),
        items
      }));
    } catch (e) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        error: 'Feed temporarily unavailable',
        detail: e.message,
        items: []
      }));
    }
  }

  const requested = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = path.resolve(ROOT, requested);

  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    return res.end('Not found');
  }

  const type = file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type });
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, () => console.log(`World Pulse running at http://localhost:${PORT}`));
