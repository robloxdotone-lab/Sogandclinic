export interface D1Meta {
  changes?: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
}

export interface EventContext<
  TEnv = Env,
  TParams extends string = string,
> {
  request: Request;
  env: TEnv;
  params: Record<TParams, string>;
}

export type PagesFunction<
  TEnv = Env,
  TParams extends string = string,
> = (context: EventContext<TEnv, TParams>) => Response | Promise<Response>;

export type TreatmentType = 'فشیال' | 'درما پیلینگ' | 'پاکسازی پوست';
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface BookingItem {
  id: string;
  treatment: TreatmentType;
  year: number;
  month: number;
  day: number;
  fullName: string;
  mobile: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt?: string | null;
}

export interface BookingRow {
  id: string;
  treatment: TreatmentType;
  year: number;
  month: number;
  day: number;
  full_name: string;
  mobile: string;
  status: BookingStatus;
  created_at: string;
  updated_at: string | null;
}
