# Security Specification — کلینیک تخصصی سوگند (Bookings)

## 1. Data Invariants
1. Any customer booking created at `/bookings/{bookingId}` MUST have a valid alphanumeric/hyphen/underscore document ID (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
2. `treatment` MUST strictly be one of `['فشیال', 'درما پیلینگ', 'پاکسازی پوست']`.
3. `year` MUST be an integer between `1400` and `1450`; `month` MUST be an integer `1..12`; `day` MUST be an integer `1..31`.
4. `fullName` MUST be a string of length `3..80`.
5. `mobile` MUST be an 11-character string matching `^09[0-9]{9}$`.
6. Initial `status` on creation MUST strictly equal `'pending'`.
7. `createdAt` MUST strictly equal `request.time` (server timestamp) on creation and remain immutable on update.
8. Only verified Admin (`benyaminsohbatloo@gmail.com` with `email_verified == true` or doc in `/admins/{uid}`) may `get`, `list`, `update`, or `delete` bookings, protecting customer PII (`fullName`, `mobile`).
9. Admin updates may ONLY modify `['status', 'updatedAt']`, where `updatedAt == request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated List Scrape**: Anonymous user calls `list` on `/bookings` -> DENIED.
2. **Non-Admin Authenticated Get**: Signed-in non-admin user calls `get` on `/bookings/{id}` -> DENIED.
3. **Email Spoofing Attack**: Signed-in user with `email == 'benyaminsohbatloo@gmail.com'` and `email_verified == false` attempts `list` -> DENIED.
4. **Ghost / Shadow Field Injection**: Anonymous create includes `isAdmin: true` or `notes: "hack"` -> DENIED (`hasOnly`).
5. **Status Forgery on Create**: Anonymous create sets `status: "confirmed"` -> DENIED (`status == 'pending'`).
6. **Client Timestamp Forgery**: Anonymous create sends client `Date` instead of `request.time` -> DENIED.
7. **Invalid Mobile PII Format**: Anonymous create sends `mobile: "12345"` -> DENIED (`matches('^09[0-9]{9}$')`).
8. **Resource Exhaustion / Oversized Name**: Anonymous create sends 10,000-char `fullName` -> DENIED (`size() <= 80`).
9. **Path ID Poisoning**: Anonymous create targets `/bookings/invalid$id!...` -> DENIED (`isValidId`).
10. **Treatment Enum Bypass**: Anonymous create sets `treatment: "unknown"` -> DENIED.
11. **Immutable Field Tampering on Update**: Admin update tries to alter `mobile` or `createdAt` -> DENIED (`affectedKeys().hasOnly(['status', 'updatedAt'])`).
12. **Terminal State / Invalid Status Poisoning**: Update sets `status: "hacked"` or omits `updatedAt == request.time` -> DENIED.
