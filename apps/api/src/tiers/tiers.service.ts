import { Injectable } from '@nestjs/common';
import { type CupVariant, WorldcupsService } from '../worldcups/worldcups.service';

export const hiddenTierMessage = '관리자가 확인하고 가린 티어표예요.';

/** 회원이 만든 티어표. 월드컵과 같은 테이블을 쓰고 kind로 나눈다. 넣을 것은 후보(candidates)로 저장한다. */
@Injectable()
export class TiersService extends WorldcupsService {
  protected override readonly variant: CupVariant = {
    kind: 'tier', reportKind: 'tiers',
    full: '티어표는 10개까지 만들 수 있어요. 안 쓰는 것을 지우고 다시 만들어 주세요.',
    changed: '넣을 것이 바뀌었어요. 화면을 새로 열고 다시 고쳐 주세요.',
    photo: (number) => `${number}번 사진을 쓸 수 없어요. 사진을 다시 올려 주세요.`,
  };
}
