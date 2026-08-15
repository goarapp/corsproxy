import http from "node:http";

const fixtures = {
  "/html": {
    type: "text/html; charset=utf-8",
    body: "<!doctype html><html><head><title>Fixture page</title></head><body><article><h1>Headline</h1><p>Body copy</p><div class=\"ads\">Ad content</div></article></body></html>",
  },
  "/csv": {
    type: "text/csv; charset=utf-8",
    body: "name,score\nAda,10\nGrace,9\n",
  },
  "/xml": {
    type: "application/xml; charset=utf-8",
    body: "<feed><item><title>Fixture item</title></item></feed>",
  },
};

const server = http.createServer((req, res) => {
  const fixture = fixtures[req.url ?? ""];
  if (!fixture) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
    return;
  }
  res.writeHead(200, { "content-type": fixture.type, "x-upstream-fixture": "true" });
  res.end(fixture.body);
});

server.listen(4100, "127.0.0.1", () => {
  console.log("fixture upstream listening on http://127.0.0.1:4100");
});
