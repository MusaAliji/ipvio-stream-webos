// IPVIO Stream JS service (T-016). Plain ES5 (no const/let, arrow functions or
// destructuring): webOS TV 4.x runs Node v0.12.2 (LG "JS Service Basics").
'use strict';

var Service = require('webos-service');
var pkg = require('./package.json');

var service = new Service(pkg.name);

// pid and uptime tell the app whether it reached the same process as last time.
service.register('ping', function (message) {
  message.respond({ returnValue: true, pid: process.pid, uptime: process.uptime() });
});

service.register('version', function (message) {
  message.respond({ returnValue: true, node: process.version, service: pkg.version });
});

// Requests the browser cannot make (T-017). Subscription only: the head, the body
// chunks and the end each arrive as one response; the app cancels when it is done.
var httpRequest = require('./http').request;
var requests = {};

// Named functions keep the register call on one line: Prettier would put an ES5-invalid
// trailing comma after a multi-line last argument.
function onHttp(message) {
  var id = message.uniqueToken;
  if (!message.isSubscription) {
    message.respond({ returnValue: false, errorText: 'http needs subscribe: true' });
    return;
  }
  requests[id] = httpRequest(message.payload, function (msg) {
    if (msg.error !== undefined) {
      delete requests[id];
      message.respond({ returnValue: false, errorText: msg.error });
      return;
    }
    if (msg.end) delete requests[id];
    msg.returnValue = true;
    if (msg.status !== undefined) msg.id = id; // for httpAck
    message.respond(msg);
  });
}

function onHttpCancel(message) {
  var h = requests[message.uniqueToken];
  delete requests[message.uniqueToken];
  if (h) h.cancel();
}

service.register('http', onHttp, onHttpCancel);

// The app has consumed one body chunk of request [id]; see WINDOW in http.js.
service.register('httpAck', function (message) {
  var h = requests[message.payload.id];
  if (h) h.ack();
  message.respond({ returnValue: true });
});
