import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, apiList, guestId } from './api';

afterEach(() => vi.unstubAllGlobals());
function storage() {
  const values = new Map<string,string>();
  vi.stubGlobal('localStorage', { getItem: (key:string) => values.get(key) ?? null, setItem: (key:string,value:string) => values.set(key,value) });
}
describe('guest API contract', () => {
  it('keeps a stable guest identity across requests', () => {
    storage(); expect(guestId()).toBe(guestId()); expect(guestId()).toMatch(/^[\da-f-]{36}$/);
  });
  it('sends ownership headers and preserves request data', async () => {
    storage(); const fetcher = vi.fn().mockResolvedValue({ ok:true, status:200, json: async () => ({id:'saved'}) }); vi.stubGlobal('fetch', fetcher);
    expect(await api('/experiments', {method:'POST',body:'{}'})).toEqual({id:'saved'});
    expect(fetcher).toHaveBeenCalledWith('/api/v1/experiments', expect.objectContaining({method:'POST',headers:expect.objectContaining({'X-Guest-ID':guestId()})}));
  });
  it('makes parameter validation errors readable', async () => {
    storage(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok:false,json:async()=>({detail:[{msg:'Population exceeds limit'}]})}));
    await expect(api('/experiments')).rejects.toThrow('Population exceeds limit');
  });
  it('does not try to parse empty delete responses', async () => {
    storage(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok:true,status:204}));
    expect(await api('/experiments/id',{method:'DELETE'})).toBeUndefined();
  });
  it('reads X-Total-Count header on paginated lists', async () => {
    storage();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'X-Total-Count': '42' }),
      json: async () => [{ id: 'a' }],
    }));
    expect(await apiList('/experiments?limit=1')).toEqual({ items: [{ id: 'a' }], total: 42 });
  });
});
