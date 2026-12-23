# Rupees Route — Security Specification (Payload-First TDD)

## 1. Data Invariants
1. Every document lives under `/users/{userId}` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. PII (`email`, `name`) is stored strictly on `/users/{userId}` and is readable only by its owner. No blanket signed-in reads exist anywhere.
3. Every subcollection document (`transactions`, `budgets`, `goals`, `recurring`) requires an immutable `ownerId == request.auth.uid == userId` and verifies parent `/users/{userId}` exists on create.
4. All IDs match `^[a-zA-Z0-9_\-]+$` with length <= 128.
5. All strings have explicit `.size()` min/max bounds, amounts are strictly numeric and bounded (`<= 100000000`), and timestamps (`createdAt`, `updatedAt`) strictly match `request.time`.
6. Every `create` uses `hasAll(...) && hasOnly(...)` and every `update` starts with `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user read**: User B attempts `get /users/userA` or `list /users/userA/transactions`.
2. **Identity spoofing on create**: User A creates `/users/userA/transactions/t1` with `ownerId: "userB"`.
3. **Unverified email write**: Token has `email_verified: false`, attempts to write `/users/userA/goals/g1`.
4. **Shadow/Ghost field injection**: User A creates `/users/userA` including `isAdmin: true`.
5. **Immutable field mutation**: User A updates `/users/userA` changing `createdAt` or `uid`.
6. **Client-forged timestamp**: User A creates transaction with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **Negative or zero amount**: User A creates transaction with `amount: -500` or `amount: 0`.
8. **Oversized string poisoning**: User A creates transaction with `merchant` of length 5000.
9. **ID poisoning**: User A creates goal with document ID containing invalid characters or length > 128.
10. **Invalid enum category**: User A creates budget with `category: "Crypto Hacking"`.
11. **Value poisoning on update**: User A updates goal `saved` to a string `"99999"`.
12. **Orphaned subcollection write**: User A creates transaction before `/users/userA` profile exists.
