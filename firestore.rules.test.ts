/**
 * Security Rules Verification Suite for Domino Pro (Dirty Dozen Adversarial Scenarios)
 * Executed against Firestore Emulator via @firebase/rules-unit-testing if enabled locally.
 */
export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Unverified admin email spoof blocked on users_private read',
    collection: 'users_private/user_b',
    operation: 'get',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Non-owner reading another player private PII doc blocked',
    collection: 'users_private/user_b',
    operation: 'get',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Ghost field injection (isAdmin: true) on profile create/update blocked',
    collection: 'profiles/user_a',
    operation: 'create',
    payload: { isAdmin: true },
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Self-assigning admin role document blocked',
    collection: 'admins/user_a',
    operation: 'create',
    payload: { id: 'user_a', role: 'admin' },
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'UID spoofing when creating another user profile blocked',
    collection: 'profiles/user_b',
    operation: 'create',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Oversized username or message content (> maxLength) blocked',
    collection: 'friend_messages/msg_1',
    operation: 'create',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unscoped list query on friend_messages without participants filter blocked',
    collection: 'friend_messages',
    operation: 'list',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Forging sender_id in friend_messages blocked',
    collection: 'friend_messages/msg_2',
    operation: 'create',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Backdating created_at timestamp on friend_messages blocked',
    collection: 'friend_messages/msg_3',
    operation: 'create',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Receiver mutating notification body instead of is_read blocked',
    collection: 'user_notifications/notif_1',
    operation: 'update',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Non-participant mutating active playing game_room blocked',
    collection: 'game_rooms/room_1',
    operation: 'update',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Mutating finished game_room or unauthorized voice_signals write blocked',
    collection: 'game_rooms/room_finished/voice_signals/sig_1',
    operation: 'create',
    expect: 'PERMISSION_DENIED',
  },
] as const
