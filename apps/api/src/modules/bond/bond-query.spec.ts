import { BadRequestException } from '@nestjs/common';

import { maturityWindow, parseBondListQuery } from './bond-query';

describe('bond list query', () => {
  it('parses risk, sort, month bounds, and page clamps', () => {
    const params = parseBondListQuery({
      risk: ['2', '1'],
      sort: 'maturity',
      order: 'asc',
      minMonths: '6',
      maxMonths: '24',
      page: '0',
      limit: '500',
    });

    expect(params).toEqual({
      risks: [1, 2],
      sort: 'maturity',
      order: 'asc',
      minMonths: 6,
      maxMonths: 24,
      page: 1,
      limit: 50,
    });

    const now = new Date('2026-01-01T00:00:00.000Z');
    const window = maturityWindow(params, now);
    expect(window.after.toISOString()).toBe(new Date(now.getTime() + 6 * 30 * 86400000).toISOString());
    expect(window.before?.toISOString()).toBe(new Date(now.getTime() + 24 * 30 * 86400000).toISOString());
    expect(parseBondListQuery({}).sort).toBe('yield');
    expect(parseBondListQuery({}).order).toBe('desc');
    expect(parseBondListQuery({ risk: '1,3' }).risks).toEqual([1, 3]);
    expect(parseBondListQuery({ page: '500' }).page).toBe(500);
    expect(() => parseBondListQuery({ page: '501' })).toThrow(BadRequestException);
  });
});
