// T05 — Réseau de la synchro : reprises, délai d'attente, concurrence bornée.
// Agent générique : aucune donnée personnelle dans les requêtes.

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface NetOptions {
  fetch: FetchLike;
  /** Tentatives au total (défaut 4). */
  attempts?: number;
  /** Délai de base de la reprise exponentielle, en ms (défaut 500). */
  baseDelayMs?: number;
  /** Délai d'attente par requête, en ms (défaut 30 s). */
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export const USER_AGENT = 'league-of-skins-catalog/1.0';

const defaultSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** 408, 429 et 5xx sont transitoires ; 403 et 404 sont des réponses définitives. */
export const isRetryable = (status: number): boolean => status === 408 || status === 429 || status >= 500;

export class HttpError extends Error {
  readonly url: string;
  readonly status: number;
  constructor(url: string, status: number) {
    super(`${url} → HTTP ${status}`);
    this.name = 'HttpError';
    this.url = url;
    this.status = status;
  }
}

async function withRetries<T>(opts: NetOptions, run: (attempt: number) => Promise<{ done: true; value: T } | { done: false; error: unknown }>): Promise<T> {
  const attempts = opts.attempts ?? 4;
  const sleep = opts.sleep ?? defaultSleep;
  let last: unknown = new Error('aucune tentative');
  for (let attempt = 0; attempt < attempts; attempt++) {
    const r = await run(attempt);
    if (r.done) return r.value;
    last = r.error;
    if (attempt < attempts - 1) await sleep((opts.baseDelayMs ?? 500) * 2 ** attempt);
  }
  throw last;
}

const init = (opts: NetOptions, method: 'GET' | 'HEAD'): RequestInit => ({
  method,
  headers: { 'user-agent': USER_AGENT },
  signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
});

/** GET d'un JSON. Échec définitif (403, 404…) : HttpError sans reprise. */
export async function getJson(url: string, opts: NetOptions): Promise<unknown> {
  return JSON.parse(await getText(url, opts)) as unknown;
}

/** GET d'un texte (notes de patch, T19), avec les mêmes reprises. */
export async function getText(url: string, opts: NetOptions): Promise<string> {
  return withRetries(opts, async () => {
    let res: Response;
    try {
      res = await opts.fetch(url, init(opts, 'GET'));
    } catch (error) {
      return { done: false, error };
    }
    if (res.ok) {
      return { done: true, value: await res.text() };
    }
    await res.body?.cancel();
    const error = new HttpError(url, res.status);
    if (!isRetryable(res.status)) throw error;
    return { done: false, error };
  });
}

/** Statut HTTP d'une ressource : HEAD, GET en repli si HEAD est refusé (405). 0 si le réseau échoue. */
export async function headStatus(url: string, opts: NetOptions): Promise<number> {
  try {
    return await withRetries(opts, async () => {
      try {
        let res = await opts.fetch(url, init(opts, 'HEAD'));
        if (res.status === 405) {
          res = await opts.fetch(url, init(opts, 'GET'));
          await res.body?.cancel();
        }
        if (isRetryable(res.status)) return { done: false, error: new HttpError(url, res.status) };
        return { done: true, value: res.status };
      } catch (error) {
        return { done: false, error };
      }
    });
  } catch (error) {
    return error instanceof HttpError ? error.status : 0;
  }
}

/** Exécute `fn` sur chaque élément avec au plus `size` appels simultanés ; l'ordre des résultats suit l'entrée. */
export async function pool<T, R>(items: readonly T[], size: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T, i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, size), items.length) }, worker));
  return out;
}
