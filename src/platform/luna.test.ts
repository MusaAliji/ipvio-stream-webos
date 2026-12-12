import { afterEach, describe, expect, it, vi } from 'vitest';
import { lunaCall, lunaSubscribe, serviceCall } from './luna';

/** Fake of the bridge webOS injects: answers each call with [reply]. */
function fakeBridge(reply: (uri: string, params: string) => object) {
  const calls: [string, string][] = [];
  class FakeBridge {
    onservicecallback: ((msg: string) => void) | null = null;
    call(uri: string, params: string) {
      calls.push([uri, params]);
      setTimeout(() => this.onservicecallback?.(JSON.stringify(reply(uri, params))));
    }
  }
  vi.stubGlobal('PalmServiceBridge', FakeBridge);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('lunaCall', () => {
  it('sends the parameters as JSON and resolves with the response', async () => {
    const calls = fakeBridge(() => ({ returnValue: true, node: 'v12.22.2' }));
    await expect(lunaCall('luna://a.b/c', { x: 1 })).resolves.toEqual({
      returnValue: true,
      node: 'v12.22.2',
    });
    expect(calls).toEqual([['luna://a.b/c', '{"x":1}']]);
  });

  it('rejects with the error text when returnValue is false', async () => {
    fakeBridge(() => ({ returnValue: false, errorCode: -1, errorText: 'Unknown method' }));
    await expect(lunaCall('luna://a.b/c')).rejects.toThrow('Unknown method');
  });

  it('rejects off the TV, where there is no bridge', async () => {
    await expect(lunaCall('luna://a.b/c')).rejects.toThrow('Luna bus not available');
  });
});

describe('serviceCall', () => {
  it('calls a method of the app’s own JS service', async () => {
    const calls = fakeBridge(() => ({ returnValue: true }));
    await serviceCall('ping');
    expect(calls[0]?.[0]).toBe('luna://com.ipvio.stream.webos.service/ping');
  });
});

/** Fake bridge for subscriptions: the test pushes answers with `answer`. */
function subscribableBridge() {
  const bridges: { uri: string; params: string; cancelled: boolean; answer(o: object): void }[] =
    [];
  class FakeBridge {
    onservicecallback: ((msg: string) => void) | null = null;
    private record = {
      uri: '',
      params: '',
      cancelled: false,
      answer: (o: object) => this.onservicecallback?.(JSON.stringify(o)),
    };
    call(uri: string, params: string) {
      Object.assign(this.record, { uri, params });
      bridges.push(this.record);
    }
    cancel() {
      this.record.cancelled = true;
    }
  }
  vi.stubGlobal('PalmServiceBridge', FakeBridge);
  return bridges;
}

describe('lunaSubscribe', () => {
  it('asks for a subscription, delivers every answer and cancels the bridge', () => {
    const bridges = subscribableBridge();
    const got: object[] = [];
    const cancel = lunaSubscribe('luna://a.b/c', { x: 1 }, (r) => got.push(r), vi.fn());
    expect(bridges[0]?.params).toBe('{"x":1,"subscribe":true}');
    bridges[0]?.answer({ returnValue: true, n: 1 });
    bridges[0]?.answer({ returnValue: true, n: 2 });
    expect(got).toEqual([
      { returnValue: true, n: 1 },
      { returnValue: true, n: 2 },
    ]);
    cancel();
    expect(bridges[0]?.cancelled).toBe(true);
  });

  it('reports an error answer once and stops listening', () => {
    const bridges = subscribableBridge();
    const onError = vi.fn();
    const onAnswer = vi.fn();
    lunaSubscribe('luna://a.b/c', {}, onAnswer, onError);
    bridges[0]?.answer({ returnValue: false, errorText: 'boom' });
    bridges[0]?.answer({ returnValue: true });
    expect(onError).toHaveBeenCalledExactlyOnceWith(new Error('boom'));
    expect(onAnswer).not.toHaveBeenCalled();
    expect(bridges[0]?.cancelled).toBe(true);
  });
});

describe('lunaCall timeout', () => {
  it('rejects when the bus does not answer in time', async () => {
    vi.useFakeTimers();
    subscribableBridge();
    const p = lunaCall('luna://a.b/c');
    vi.advanceTimersByTime(30_000);
    await expect(p).rejects.toThrow('No answer from luna://a.b/c');
    vi.useRealTimers();
  });
});
