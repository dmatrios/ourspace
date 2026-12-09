import type { connect } from './supabase';

type Client = NonNullable<ReturnType<typeof connect>>;

export async function allRows<T>(client: Client, table: string, columns: string): Promise<T[]> {
  return readPages<T>((from, to) => client.from(table).select(columns, { count: 'exact' }).order('id').range(from, to));
}

type PageResult = { data: unknown[] | null; error: unknown; count?: number | null };
export async function readPages<T>(fetchPage: (from: number, to: number) => PromiseLike<PageResult>): Promise<T[]> {
 const rows: T[] = [];
 for (;;) {
  const { data, error, count } = await fetchPage(rows.length, rows.length + 499);
  if (error) throw error;
  if (!data?.length) { if (count != null && rows.length < count) throw new Error('Incomplete result'); return rows; }
  rows.push(...data as T[]);
  if (count != null ? rows.length >= count : data.length < 500) return rows;
 }
}
