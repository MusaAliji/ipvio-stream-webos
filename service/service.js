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
