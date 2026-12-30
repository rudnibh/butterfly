export function guestId() {
  let id = localStorage.getItem('butterfly-guest');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('butterfly-guest', id);
  }
  return id;
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-Guest-ID': guestId(), ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body?.detail;
    throw new Error(
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((e: { msg: string }) => e.msg).join('; ')
          : 'The simulation service is unavailable. Check that the API is running.',
    );
  }
  return response;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await request(path, init);
  return response.status === 204 ? (undefined as T) : response.json();
}

export async function apiList<T>(path: string, init?: RequestInit): Promise<{ items: T[]; total: number }> {
  const response = await request(path, init);
  const items: T[] = await response.json();
  const totalHeader = response.headers?.get('X-Total-Count');
  return { items, total: totalHeader ? Number(totalHeader) : items.length };
}

export function download(name: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
