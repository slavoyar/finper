import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

// ponytail: 30-day months, not calendar months. Switch if filters need month-end dates.
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PAGE = 500;

export type BondSort = 'yield' | 'maturity';
export type BondOrder = 'asc' | 'desc';

export type BondListParams = {
  risks: number[];
  sort: BondSort;
  order: BondOrder;
  minMonths: number | null;
  maxMonths: number | null;
  page: number;
  limit: number;
};

function first(value: unknown): string | null {
  if (Array.isArray(value)) return first(value[0]);
  if (typeof value !== 'string' || value.trim() === '') return null;
  return value;
}

function numberOf(value: unknown): number | null {
  const raw = first(value);
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function risksOf(value: unknown): number[] {
  const parts = Array.isArray(value)
    ? value.flatMap((item) => String(item).split(','))
    : typeof value === 'string'
      ? value.split(',')
      : [];
  return [...new Set(parts.map((part) => Number(part)).filter((n) => n === 1 || n === 2 || n === 3))].sort(
    (a, b) => a - b
  );
}

export function parseBondListQuery(query: Record<string, unknown>): BondListParams {
  const min = numberOf(query.minMonths);
  const max = numberOf(query.maxMonths);
  const page = numberOf(query.page);
  const limit = numberOf(query.limit);
  const parsedPage = page != null && page >= 1 ? Math.floor(page) : 1;
  if (parsedPage > MAX_PAGE) throw new BadRequestException('page must be <= 500');
  return {
    risks: risksOf(query.risk),
    sort: query.sort === 'maturity' ? 'maturity' : 'yield',
    order: query.order === 'asc' ? 'asc' : 'desc',
    minMonths: min != null && min >= 0 ? Math.floor(min) : null,
    maxMonths: max != null && max >= 0 ? Math.floor(max) : null,
    page: parsedPage,
    limit: limit != null && limit >= 1 ? Math.min(50, Math.floor(limit)) : 20,
  };
}

export function maturityWindow(params: BondListParams, now: Date) {
  const minMonths = params.minMonths ?? 0;
  return {
    after: new Date(now.getTime() + minMonths * MONTH_MS),
    before: params.maxMonths == null ? null : new Date(now.getTime() + params.maxMonths * MONTH_MS),
  };
}

export function bondListWhere(params: BondListParams, now: Date): Prisma.BondWhereInput {
  const { after, before } = maturityWindow(params, now);
  const maturity: { gte: Date; lte?: Date } = { gte: after };
  if (before) maturity.lte = before;
  return {
    AND: [
      { amortizationFlag: { not: true } },
      { floatingCouponFlag: { not: true } },
      { yield: { gt: 0 } },
      { riskLevel: { in: params.risks.length ? params.risks : [1, 2, 3] } },
      { maturityDate: maturity },
      { ticker: { not: null } },
      { currency: { not: null } },
      { name: { not: null } },
    ],
  };
}
