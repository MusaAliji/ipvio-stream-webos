// HTTP requests for the web app (T-017): what a browser may not send (User-Agent,
// Referer, Cookie) or may not read (no CORS). Plain ES5 and Node 0.12 built-ins.
'use strict';

var http = require('http');
var https = require('https');
var url = require('url');
var zlib = require('zlib');

// OkHttp follows up to 20 redirects.
var MAX_REDIRECTS = 20;
// Chunks the app has not acknowledged yet; then the body pauses, so a fast network
// cannot queue a whole playlist in the app while its parser is busy.
var WINDOW = 8;
// Node hands out 16–64 KB pieces; each bus message has a cost on the TV. A slow
// server's pieces still go out after FLUSH_MS.
var CHUNK = 65536;
var FLUSH_MS = 20;
// Android `Net.base` read timeout.
var DEFAULT_TIMEOUT_MS = 15000;
var REDIRECT_CODES = [300, 301, 302, 303, 307, 308];

function has(headers, name) {
  for (var key in headers) if (key.toLowerCase() === name) return true;
  return false;
}

function remove(headers, name) {
  for (var key in headers) if (key.toLowerCase() === name) delete headers[key];
}

/** Response headers for the app: single strings; several values (Set-Cookie) joined by newlines. */
function flat(headers) {
  var out = {};
  for (var key in headers) {
    var v = headers[key];
    out[key] = typeof v === 'string' ? v : v.join('\n');
  }
  return out;
}

/**
 * Starts one request: `{url, method?, headers?, body?, timeoutMs?}`. [send] gets, in
 * order: `{status, headers, url}`, then `{data}` (base64) per body chunk, each to be
 * acknowledged with `ack()`, then `{end: true}`; or `{error}` at any point, after which
 * nothing more is sent. `cancel()` aborts and sends nothing.
 */
exports.request = function (params, send) {
  var finished = false;
  var req = null;
  var body = null;
  var unacked = 0;
  var pieces = [];
  var size = 0;
  var timer = null;
  var method = params.method || 'GET';
  var payload = params.body;
  var redirects = 0;
  // shortcut: one idle timeout covers connecting and reading (Android has 10 s connect and 15 s read); split it if a slow connect needs to fail sooner.
  var timeoutMs = params.timeoutMs || DEFAULT_TIMEOUT_MS;
  var headers = {};
  for (var key in params.headers) headers[key] = params.headers[key];
  // Like OkHttp: gzip only when the caller asked for no encoding and no range, and then unpacked here.
  var gzip = !has(headers, 'accept-encoding') && !has(headers, 'range');
  if (gzip) headers['Accept-Encoding'] = 'gzip';

  function finish(msg) {
    if (finished) return;
    finished = true;
    if (req) req.abort();
    if (msg) send(msg);
  }

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!size || finished) return;
    send({ data: Buffer.concat(pieces, size).toString('base64') });
    pieces = [];
    size = 0;
    if (++unacked >= WINDOW) {
      body.pause();
      req.setTimeout(0); // waiting for the app, not the server
    }
  }

  function fail(e) {
    finish({ error: e.message });
  }

  function start(address) {
    if (finished) return;
    var u = typeof address === 'string' ? url.parse(address) : {};
    // Only web addresses: anything else would reach local files or localhost.
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname) {
      return finish({ error: 'Bad address' });
    }
    var opts = {
      hostname: u.hostname,
      port: u.port,
      path: u.path,
      method: method,
      headers: headers,
    };
    req = (u.protocol === 'https:' ? https : http).request(opts, function (res) {
      var code = res.statusCode;
      if (REDIRECT_CODES.indexOf(code) >= 0 && res.headers.location) {
        res.resume();
        if (++redirects > MAX_REDIRECTS) return finish({ error: 'Too many redirects' });
        // Like OkHttp: 307/308 keep the method and body, the others continue as GET.
        if (code < 307) {
          method = 'GET';
          payload = undefined;
          remove(headers, 'content-type');
          remove(headers, 'content-length');
          remove(headers, 'transfer-encoding');
        }
        var next = url.resolve(address, res.headers.location);
        var n = url.parse(next);
        if (n.protocol !== u.protocol || n.host !== u.host) remove(headers, 'authorization');
        return start(next);
      }
      var head = flat(res.headers);
      body = res;
      if (gzip && String(head['content-encoding']).toLowerCase() === 'gzip') {
        body = res.pipe(zlib.createGunzip());
        delete head['content-encoding'];
        delete head['content-length'];
      }
      send({ status: code, headers: head, url: address });
      body.on('data', function (chunk) {
        if (finished) return;
        pieces.push(chunk);
        size += chunk.length;
        if (size >= CHUNK) flush();
        else if (!timer) timer = setTimeout(flush, FLUSH_MS);
      });
      body.on('end', function () {
        flush();
        req = null;
        finish({ end: true });
      });
      body.on('error', fail);
      res.on('error', fail);
    });
    req.setTimeout(timeoutMs, function () {
      finish({ error: 'Timed out' });
    });
    req.on('error', fail);
    req.end(payload);
  }

  // Next tick: the caller gets the handle before the first message, even an error.
  process.nextTick(function () {
    start(params.url);
  });
  return {
    ack: function () {
      if (--unacked < WINDOW && body && !finished && body.isPaused()) {
        req.setTimeout(timeoutMs);
        body.resume();
      }
    },
    cancel: function () {
      finish(null);
    },
  };
};
