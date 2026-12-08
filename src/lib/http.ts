import { NextResponse } from "next/server";

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error, ...extra }, { status });

export const toPaise = (inr: number) => Math.round(inr * 100);
export const toInr = (paise: number | string) => Number(paise) / 100;
