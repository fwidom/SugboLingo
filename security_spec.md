# SugboLingo Firestore Security Specification (Phase 0 — Public Multi-User)

## 1. Data Invariants
1. **Strict Per-User Ownership & PII Isolation**: Any authenticated user with a verified email (`request.auth != null && request.auth.token.email_verified == true && request.auth.token.email is string && request.auth.token.email.size() <= 100`) may read and write ONLY their own document at `sugbolingo_users/{userId}` where `userId == request.auth.uid`.
2. **Path Variable Hardening (`isValidId`)**: `{userId}` MUST be a non-empty string (`1..128` chars) matching `^[a-zA-Z0-9_\-]+$`.
3. **No Collection Scraping (`list` denied)**: `allow list: if false;` prevents any user from enumerating `sugbolingo_users` or discovering other users' email addresses/progress.
4. **Identity & Immutability Integrity**: `ownerUid` must equal `request.auth.uid` on create and remain immutable on update; `signedInEmail` must equal `request.auth.token.email` on create and remain immutable on update; `createdAt` must equal `request.time` on create and remain immutable on update.
5. **Temporal Integrity**: `updatedAt` must always equal `request.time` (enforced via `serverTimestamp()`).
6. **Strict Schema & Bounds**: No unknown/shadow fields are permitted (`hasAll` + `hasOnly`). Numeric counters cannot be negative (`correctReviews <= totalReviews`), strings are length-capped, and `completedLessons` (`<= 500`) / `srs` (`<= 5000`) maps are bounded.
7. **Legacy Read-Only Migration Safety**: The pre-public legacy document `sugbolingo_users/freedommendoza40@gmail.com` allows `get` strictly for the verified account `freedommendoza40@gmail.com` so prior progress migrates seamlessly into `sugbolingo_users/{uid}`, while denying `list`, `create`, `update`, and `delete` for everyone.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `auth: null` attempting `get` or `create` on `sugbolingo_users/uid-alice` -> `PERMISSION_DENIED`.
2. **Cross-User PII Read/Write**: Verified user `uid-bob` attempting `get`, `create`, or `update` on `sugbolingo_users/uid-alice` -> `PERMISSION_DENIED`.
3. **Unverified Email Spoofing**: `auth: { uid: "uid-alice", token: { email: "alice@gmail.com", email_verified: false } }` -> `PERMISSION_DENIED`.
4. **Path ID Poisoning**: Authenticated user targeting a 1.5KB junk ID or invalid characters (`../evil`) -> `PERMISSION_DENIED`.
5. **Collection Enumeration (`list`)**: Authenticated user attempting `list` on `sugbolingo_users` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: User adding `isAdmin: true` or `role: "superuser"` -> `PERMISSION_DENIED`.
7. **Owner UID Spoofing**: User creating doc with `ownerUid: "someone-else"` != `request.auth.uid` -> `PERMISSION_DENIED`.
8. **Signed-In Email Spoofing**: User `alice@gmail.com` setting `signedInEmail: "bob@gmail.com"` -> `PERMISSION_DENIED`.
9. **Immutable Field Tampering**: User modifying `createdAt`, `ownerUid`, or `signedInEmail` during `update` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: User passing a forged client timestamp for `createdAt` or `updatedAt` != `request.time` -> `PERMISSION_DENIED`.
11. **Value Poisoning & Integrity Violation**: User setting `xp: "999999"` (string) or `correctReviews: 50, totalReviews: 10` -> `PERMISSION_DENIED`.
12. **Resource Exhaustion / Legacy Migration Theft**: User setting `activeTab` to 5,000 chars / `activeUnit: 99`, OR non-owner attempting to read `sugbolingo_users/freedommendoza40@gmail.com` -> `PERMISSION_DENIED`.
