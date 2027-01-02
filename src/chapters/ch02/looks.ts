import { BUILDING_CHECK, PARCEL_LEDGER, STATION_CHECK } from './act01/data';
import { CHECKS } from './act02/data';

/** Things in CHAPTER 02 that only show their state, by the id they have in the save (`examined`): each is looked at once. */
export const LOOKS = {
  'a01.door2f': BUILDING_CHECK.door2f,
  'a01.doorb1': BUILDING_CHECK.doorb1,
  'a01.lift': BUILDING_CHECK.lift,
  'a01.parcels': PARCEL_LEDGER,
  'a01.board': STATION_CHECK.board,
  'a01.ellisdesk': STATION_CHECK.ellisdesk,
  'a02.ellisdesk': CHECKS.ellisdesk,
  'a02.coffee': CHECKS.coffee,
};
