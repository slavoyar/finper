import { PrismaService } from '@common/prisma/prisma.service';
import { asCoupons, type CouponJson, type LastPriceJson } from '@common/utils';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { bondListWhere, parseBondListQuery } from './bond-query';
import { bondDtoMapper } from './mappers/bond-dto.mapper';
import { buildMockBonds } from './mock-bonds';

@Injectable()
export class BondService implements OnModuleInit {
  constructor(private prismaService: PrismaService) {}

  private readonly logger = new Logger('BondService');

  // helper to split arrays into chunks
  private chunkArray<T>(arr: T[], size: number): T[][] {
    const res: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
      res.push(arr.slice(i, i + size));
    }
    return res;
  }

  // run tasks (functions that return promises) in batches and log rejections without throwing
  private async runAllSettledBatched<T = any>(tasks: Array<() => Promise<T>>, batchSize = 50, context = '') {
    if (!tasks || tasks.length === 0) {
      return;
    }

    const batches = this.chunkArray(tasks, batchSize);
    for (let bIndex = 0; bIndex < batches.length; bIndex++) {
      const batch = batches[bIndex].map((task) => {
        try {
          return task();
        } catch (err) {
          // If task factory throws synchronously, wrap in rejected promise so it's handled uniformly
          // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
          return Promise.reject(err);
        }
      });

      const results = await Promise.allSettled(batch);
      results.forEach((res, idx) => {
        if (res.status === 'rejected') {
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          const err = res.reason;
          this.logger.error(
            `Batch ${bIndex} task ${idx} failed${context ? ` (${context})` : ''}`,
            // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
            err?.stack ?? String(err),
            {
              // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
              reason: err,
              batch: bIndex,
              index: idx,
              context,
            }
          );
        }
      });
    }
  }

  async onModuleInit() {
    if (process.env.NODE_ENV === 'production') return;
    try {
      await this.seedMocks();
    } catch (error) {
      this.logger.error('Mock bond seed failed', error instanceof Error ? error.stack : String(error));
    }
  }

  public async listBonds(query: Record<string, unknown>) {
    const params = parseBondListQuery(query);
    const now = new Date();
    const where = bondListWhere(params, now);
    const rows = await this.prismaService.bond.findMany({
      where,
      orderBy: [
        params.sort === 'yield' ? { yield: params.order } : { maturityDate: params.order },
        { id: 'asc' },
      ],
      skip: (params.page - 1) * params.limit,
      take: params.limit + 1,
    });
    const hasMore = rows.length > params.limit;
    const items = rows
      .slice(0, params.limit)
      .map((bond) => bondDtoMapper(bond))
      .filter((bond) => !!bond);
    return { items, page: params.page, limit: params.limit, hasMore };
  }

  private async seedMocks() {
    const foreign = await this.prismaService.bond.count({
      where: { OR: [{ ticker: null }, { NOT: { ticker: { startsWith: 'MOCK' } } }] },
    });
    if (foreign > 0) return;
    const mocks = await this.prismaService.bond.count({ where: { ticker: { startsWith: 'MOCK' } } });
    if (mocks >= 30) return;
    await this.prismaService.$transaction([
      this.prismaService.bond.deleteMany({ where: { ticker: { startsWith: 'MOCK' } } }),
      this.prismaService.bond.createMany({ data: buildMockBonds() }),
    ]);
    this.logger.log('Seeded 30 mock bonds');
  }

  public getBonds(filtered = true) {
    if (!filtered) {
      return this.prismaService.bond.findMany();
    }
    return this.prismaService.bond.findMany({
      where: {
        AND: [
          {
            NOT: {
              amortizationFlag: true,
            },
          },
          {
            NOT: {
              floatingCouponFlag: true,
            },
          },
        ],
      },
    });
  }

  public async updateOrInsertBonds(bonds: Prisma.BondCreateInput[]) {
    // build tasks (functions) so DB calls start per-batch
    const tasks = bonds.map(
      (bond) => () =>
        this.prismaService.bond.upsert({
          where: { uid: bond.uid ?? '' },
          update: { ...bond, coupons: undefined, lastPrice: undefined },
          create: bond,
        })
    );

    await this.runAllSettledBatched(tasks, 50, 'updateOrInsertBonds');
  }

  public async fillCoupons(couponsPerBond: { uid: string; coupons: CouponJson[] }[]) {
    const tasks = couponsPerBond.map(
      ({ uid, coupons }) =>
        () =>
          this.prismaService.bond.update({
            where: { uid },
            data: {
              coupons,
            },
          })
    );

    await this.runAllSettledBatched(tasks, 50, 'fillCoupons');
  }

  public async updateCoupons() {
    const bonds = await this.getBonds();
    const tasks = bonds
      .map((bond) => {
        const coupons = asCoupons(bond.coupons);
        const updateCoupons = coupons.filter((coupon) => {
          return coupon.couponEndDate && new Date(coupon.couponEndDate) > new Date();
        });

        if (updateCoupons.length !== coupons.length) {
          return () =>
            this.prismaService.bond.update({
              where: { uid: bond.uid },
              data: {
                coupons: updateCoupons,
              },
            });
        }
        return null;
      })
      .filter((op) => !!op) as Array<() => Promise<any>>;

    await this.runAllSettledBatched(tasks, 50, 'updateCoupons');
  }

  public async updatePrices(prices: LastPriceJson[]) {
    const tasks = prices
      .filter((price) => !!price.instrumentUid)
      .map(
        (price) => () =>
          this.prismaService.bond.update({
            where: { uid: price.instrumentUid! },
            data: {
              lastPrice: price,
            },
          })
      );

    await this.runAllSettledBatched(tasks, 50, 'updatePrices');
  }

  public async updateYieldToMaturity(ytm: { uid: string; ytm: number }[]) {
    const tasks = ytm.map(
      ({ uid, ytm }) =>
        () =>
          this.prismaService.bond.update({
            where: { uid },
            data: {
              yield: ytm,
            },
          })
    );

    await this.runAllSettledBatched(tasks, 50, 'updateYieldToMaturity');
  }

  public async removeBonds(ids: string[]) {
    if (!ids || ids.length === 0) {
      return;
    }

    // chunk deletes to avoid huge single queries and to reduce memory/DB pressure
    const idBatches = this.chunkArray(ids, 500);
    const tasks = idBatches.map(
      (batch) => () =>
        this.prismaService.bond.deleteMany({
          where: {
            uid: {
              in: batch,
            },
          },
        })
    );

    await this.runAllSettledBatched(tasks, 10, 'removeBonds');
  }
}
