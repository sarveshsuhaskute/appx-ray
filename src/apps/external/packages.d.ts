/**
 * The two releases ship without types. Only what the adapter needs is described.
 * The fields after `size` are the library's bookkeeping, read by tests only.
 */
interface LruCache {
  set(key: string, value: string): unknown;
  get(key: string): string | undefined;
  delete(key: string): unknown;
  readonly size: number;
  readonly keyMap: ReadonlyMap<string, number>;
  readonly keyList: readonly unknown[];
  readonly valList: readonly unknown[];
  readonly next: ArrayLike<number>;
  readonly prev: ArrayLike<number>;
  readonly head: number;
  readonly tail: number;
  readonly initialFill: number;
  readonly free: { readonly heap: ArrayLike<number>; readonly length: number };
}

declare module "lru-cache-buggy" {
  const LruCacheClass: new (options: { max: number }) => LruCache;
  export default LruCacheClass;
}

declare module "lru-cache-fixed" {
  const LruCacheClass: new (options: { max: number }) => LruCache;
  export default LruCacheClass;
}
