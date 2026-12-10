# Security Specification & TDD Plan — Domino Pro Firestore

## 1. Core Data Invariants
1. **PII Separation**: Email addresses are stored exclusively in `/users_private/{userId}` and NEVER in public `/profiles/{userId}`.
2. **Identity Integrity**: Every document created by a user must bind its owner/author field (`id`, `requester_id`, `sender_id`, `actor_id`, `host_id`, `sender_uid`) to `request.auth.uid`.
3. **Verified Admin Boundary**: Admin checks require both verified token (`request.auth.token.email_verified == true`) and either a bootstrapped admin email or `/admins/{uid}` document. Users cannot self-assign admin roles.
4. **Participant Isolation**: Friendships and direct messages are readable and listable only by users whose UID is in `resource.data.participants`. Notifications are readable/modifiable only by `user_id`.
5. **Room State Integrity & Terminal Locking**: `game_rooms` in `finished` status cannot be mutated by normal players; `created_at` and `host_id` are immutable; updates use strict `affectedKeys().hasOnly(...)`.
6. **Master Gate for Voice Signals**: Voice signals under `/game_rooms/{roomId}/voice_signals/{signalId}` check `get()` on the parent room's `participantIds`.
7. **Server Timestamps**: `created_at` and `updated_at` must equal `request.time` on creation/update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unverified-email token attempting to read/write `/users_private/{uid}` claiming admin email (`email_verified: false`).
2. User A attempting `get`/`list` on `/users_private/{userB}`.
3. User A attempting to insert a Ghost Field (`isAdmin: true`) into `/profiles/{userA}` during create or update.
4. User A attempting `create` on `/admins/{userA}` to escalate privileges.
5. User A attempting `create` on `/profiles/{userB}` (UID spoofing).
6. User A inserting an oversized 10KB string into `/profiles/{userA}.username` or `/friend_messages/{id}.content`.
7. User A reading `/friend_messages` via unrestricted `list` without `participants` scoping.
8. User A forging `/friend_messages/{id}` with `sender_id: userB`.
9. User A forging `/friend_messages/{id}` with backdated `created_at` (`Timestamp` != `request.time`).
10. User A updating someone else's `/user_notifications/{id}` `body` instead of `is_read` on their own notification.
11. Non-participant User C updating `game_state` on an active `'playing'` `/game_rooms/{roomId}`.
12. Player attempting to mutate `/game_rooms/{roomId}` after `status == 'finished'`, or injecting `voice_signals` into a room they do not belong to.
