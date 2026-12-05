const express = require("express");
const Parser = require("rss-parser");
const path = require("path");

const app = express();
const parser = new Parser({ timeout: 20000 });
const PORT = process.env.PORT || 3000;

const LANGUAGES = {
  en:["en-US","US","US:en"],
  ta:["ta-IN","IN","IN:ta"],
  hi:["hi-IN","IN","IN:hi"],
  ml:["ml-IN","IN","IN:ml"],
  te:["te-IN","IN","IN:te"],
  kn:["kn-IN","IN","IN:kn"],
  bn:["bn-IN","IN","IN:bn"],
  mr:["mr-IN","IN","IN:mr"],
  gu:["gu-IN","IN","IN:gu"],
  pa:["pa-IN","IN","IN:pa"],
  ur:["ur","IN","IN:ur"],
  ar:["ar","AE","AE:ar"],
  es:["es-ES","ES","ES:es"],
  fr:["fr-FR","FR","FR:fr"],
  de:["de-DE","DE","DE:de"],
  pt:["pt-PT","PT","PT:pt"],
  ru:["ru-RU","RU","RU:ru"],
  ja:["ja-JP","JP","JP:ja"],
  ko:["ko-KR","KR","KR:ko"],
  zh:["zh-CN","CN","CN:zh-Hans"]
};

const FEEDS = {
  india:"India Tamil Nadu",
  world:"world international",
  technology:"technology artificial intelligence",
  business:"business economy",
  sports:"sports cricket football",
  entertainment:"entertainment movies",
  science:"science space",
  history:"history archaeology",
  politics:"politics government elections",
  weather:"weather climate",
  health:"health medicine",
  viral:"trending"
};

function buildFeedUrl(feed,lang) {
  const locale = LANGUAGES[lang] || LANGUAGES.en;
  return "https://news.google.com/rss/search?q=" +
    encodeURIComponent(FEEDS[feed]) +
    "&hl=" + encodeURIComponent(locale[0]) +
    "&gl=" + encodeURIComponent(locale[1]) +
    "&ceid=" + encodeURIComponent(locale[2]);
}

app.get("/api/health",(req,res)=>{
  res.json({ok:true,service:"World Pulse API"});
});

app.get("/api/languages",(req,res)=>{
  res.json({
    languages:Object.keys(LANGUAGES).map(code=>({code}))
  });
});

app.get("/api/feeds",(req,res)=>{
  res.json({feeds:Object.keys(FEEDS)});
});

app.get("/api/news",async(req,res)=>{
  const feed = String(req.query.feed || "india").toLowerCase();
  const lang = String(req.query.lang || "en").toLowerCase();

  if(!FEEDS[feed]){
    return res.status(400).json({error:"Invalid feed"});
  }

  if(!LANGUAGES[lang]){
    return res.status(400).json({
      error:"Unsupported language",
      availableLanguages:Object.keys(LANGUAGES)
    });
  }

  try{
    const parsed = await parser.parseURL(buildFeedUrl(feed,lang));

    const items = (parsed.items || []).slice(0,25).map(item=>({
      title:item.title || "News headline",
      description:item.contentSnippet || item.summary || "",
      pubDate:item.pubDate || item.isoDate || "",
      link:item.link || "",
      source:item.source || parsed.title || "News source",
      language:lang
    }));

    res.set("Cache-Control","public, max-age=300");

    res.json({
      feed,
      language:lang,
      updatedAt:new Date().toISOString(),
      total:items.length,
      items
    });
  }catch(error){
    console.error("RSS error:",feed,lang,error.message);
    res.status(502).json({
      error:"Unable to load news feed",
      feed,
      language:lang,
      items:[]
    });
  }
});

app.use(express.static(path.join(__dirname)));

app.get("/",(req,res)=>{
  res.sendFile(path.join(__dirname,"index.html"));
});

app.listen(PORT,"0.0.0.0",()=>{
  console.log("World Pulse API running on port "+PORT);
});
