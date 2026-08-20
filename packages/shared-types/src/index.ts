export * from './database';

export type ProfileRole = 'teacher' | 'student';
export type SubscriptionTier = 'free' | 'premium';

// Response shape of the `join_room` Postgres RPC (see supabase/migrations),
// called by the mobile app instead of a direct INSERT into room_members.
export type JoinRoomResult =
  | { status: 'ok'; roomId: string; roomName: string }
  | { status: 'not_found' }
  | { status: 'room_full' }
  | { status: 'already_member'; roomId: string };

// Contracts for the subscription-gated Edge Functions (supabase/functions).
// Shared so the mobile client and the function handler can't drift apart.
export type GradeAnswerRequest = {
  wordId: string;
  userAnswer: string;
  expectedAnswer: string;
};

export type GradeAnswerResponse = {
  correct: boolean;
  feedback?: string;
};

export type GetHintRequest = {
  wordId: string;
};

export type GetHintResponse = {
  hint: string;
};
