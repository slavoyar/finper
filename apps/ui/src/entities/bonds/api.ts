import { BondPageDto } from '@finper/shared';
import { BaseService, CancellablePromise } from '@shared/api';

class BondsService extends BaseService {
  constructor() {
    super('/api/bonds');
  }

  public fetchPage(query: string): CancellablePromise<BondPageDto> {
    return this.api.get<BondPageDto>(`?${query}`, { doNotCancel: true } as RequestInit);
  }
}

export const bondsService = new BondsService();
