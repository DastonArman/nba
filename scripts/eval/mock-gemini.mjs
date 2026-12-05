// Local stand-in for the Gemini API so the eval pipeline can be tested without a key.
// Reply depends on the model name: "good" quotes the first excerpt verbatim; "bad" fabricates a quote; "none" returns no claims.
import http from "node:http";
http.createServer((req, res) => {
  let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
    const model = req.url.match(/models\/([^:]+):/)?.[1] ?? "";
    const user = JSON.parse(b).contents[0].parts[0].text;
    const ex = user.match(/\[1\] [^\n]*\n([\s\S]*?)(\n\n---|$)/)?.[1] ?? "";
    const quote = ex.replace(/\s+/g, " ").trim().slice(0, 80);
    const claims = model.includes("none") ? [] : model.includes("bad")
      ? [{ claim: "Zach Lowe says something invented.", excerpt: 1, quote: "this sentence does not exist anywhere in the library" }]
      : [{ claim: "Zach Lowe says this.", excerpt: 1, quote }, { claim: "TrueHoop says this.", excerpt: 1, quote }];
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ claims }) }] } }] }));
  });
}).listen(8788, () => console.log("mock gemini on 8788"));
