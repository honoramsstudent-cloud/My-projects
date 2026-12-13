# Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` contains PII (`email`, `displayName`) and is readable/writable strictly by `request.auth.uid == userId` with `request.auth.token.email_verified == true` for mutations.
2. A conversation under `/users/{userId}/conversations/{conversationId}` cannot be created unless `/users/{userId}` exists and `ownerId == request.auth.uid == userId`.
3. A message under `/users/{userId}/conversations/{conversationId}/messages/{messageId}` cannot be created unless its parent conversation exists and has `ownerId == request.auth.uid`.
4. All document IDs (`userId`, `conversationId`, `messageId`, `logId`) must match `^[a-zA-Z0-9_\\-]+$` and have length `<= 128`.
5. `createdAt` and `updatedAt` timestamps must equal `request.time`; `createdAt` and `ownerId`/`uid` are immutable after creation.
6. Every update uses `isValid...` validation plus `affectedKeys().hasOnly(...)` action allowlisting.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/users/u1`
2. Unverified email user write on `/users/u1` (`email_verified: false`)
3. Cross-user profile read `/users/u2` by `u1`
4. Shadow field injection `{ ...validProfile, isAdmin: true }`
5. Oversized ID poisoning on `/users/u1/conversations/<129-char-id>`
6. Spoofed `ownerId` on conversation create (`ownerId: "u2"` while authed as `u1`)
7. Client-forged `createdAt` timestamp (`createdAt: new Date(0)`)
8. Immutable `ownerId` mutation on conversation update
9. Orphaned message creation when parent conversation does not exist
10. Oversized message content (`content.length === 32001`)
11. Unbounded `list` scraping on `/users` or `/users/u2/conversations` by `u1`
12. Invalid `role` enum on `ChatMessage` (`role: "system_override"`)
