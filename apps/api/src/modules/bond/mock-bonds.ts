import { Prisma } from '@prisma/client';

const NAMES = [
  'OFZ 26207',
  'OFZ 26212',
  'OFZ 26218',
  'OFZ 26224',
  'OFZ 26228',
  'OFZ 26233',
  'OFZ 26238',
  'OFZ 26243',
  'OFZ 26247',
  'OFZ 29006',
  'OFZ 29014',
  'OFZ 29024',
  'Moscow 74',
  'RZD 001P-05',
  'Dom.RF 5',
  'VEB 1P-12',
  'FGC UES 28',
  'RusHydro 8',
  'Transneft 4',
  'Russian Rail 28',
  'Sber 001P-SBER42',
  'VTB 3B',
  'Gazprom 4B',
  'Lukoil 26',
  'Rosneft 26',
  'MTS 001P',
  'Norilsk 5',
  'X5 002P',
  'Magnit 3',
  'Aeroflot 2',
];

function uid(index: number) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

export function buildMockBonds(now = Date.now()): Prisma.BondCreateManyInput[] {
  return NAMES.map((name, index) => {
    const n = index + 1;
    const id = uid(n);
    const yieldRank = (index * 7) % NAMES.length;
    const riskLevel = index < 22 ? 1 : index < 26 ? 2 : 3;
    const pct = 92 + (index % 11);
    return {
      uid: id,
      ticker: `MOCK${String(n).padStart(2, '0')}`,
      name,
      currency: 'RUB',
      riskLevel,
      yield: Number((0.108 + yieldRank * 0.004).toFixed(4)),
      maturityDate: new Date(now + (4 + index * 3) * 30 * 24 * 60 * 60 * 1000),
      nominal: { units: 1000, nano: 0 },
      aciValue: { units: 8, nano: 0 },
      lastPrice: {
        figi: null,
        price: { units: pct, nano: 0 },
        time: null,
        instrumentUid: id,
        lastPriceType: null,
      },
      coupons: [],
      amortizationFlag: false,
      floatingCouponFlag: false,
    };
  });
}
