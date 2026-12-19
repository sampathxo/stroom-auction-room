export type AuctionHistoryEventType =
  | 'opening'
  | 'increment'
  | 'hammer_sold'
  | 'hammer_unsold'
  | 'sale_reversed'
  | 'set_started'
  | 'set_reopened'
  | 'auction_paused'
  | 'auction_resumed'
  | 'undo';

export interface AuctionHistoryRecord {
  id: string;
  playerId: string;
  playerName: string;
  setId: string;
  teamId: string | null;
  teamCode: string | null;
  amountInRupees: number;
  type: AuctionHistoryEventType;
  note?: string;
  createdByUid: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  action:
    | 'SALE_CONFIRMED'
    | 'SALE_REVERSED'
    | 'PLAYER_UNSOLD'
    | 'SET_STARTED'
    | 'SET_ADVANCED'
    | 'SET_REOPENED'
    | 'AUCTION_PAUSED'
    | 'AUCTION_RESUMED'
    | 'DATABASE_IMPORTED'
    | 'PURSES_RECONCILED'
    | 'UNSOLD_REOPENED';
  actorUid: string;
  actorEmail?: string | null;
  targetId: string;
  summary: string;
  details?: Record<string, unknown>;
  createdAt: string;
}
