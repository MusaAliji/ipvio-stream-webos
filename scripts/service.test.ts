import { describe, expect, it } from 'vitest';
import appinfo from '../public/appinfo.json';
import pkg from '../package.json';
import servicePkg from '../service/package.json';
import source from '../service/service.js?raw';
import services from '../service/services.json';

describe('JS service', () => {
  it('uses the service id, which starts with the app id', () => {
    expect(services.id).toBe('com.ipvio.stream.webos.service');
    expect(services.services.map((s) => s.name)).toEqual([services.id]);
    expect(servicePkg.name).toBe(services.id);
    expect(services.id.startsWith(`${appinfo.id}.`)).toBe(true);
  });

  it('carries the package version', () => {
    expect(servicePkg.version).toBe(pkg.version);
  });

  it('declares exactly the methods service.js registers', () => {
    const registered = [...source.matchAll(/service\.register\(['"](\w+)['"]/g)].map((m) => m[1]);
    expect(services.services[0]?.commands.map((c) => c.name)).toEqual(registered);
  });
});
