# Tet Creative Studio — Firestore Security Specification

## 1. Data Invariants
1. **No regular user accounts**: Visitors browse approved assets and submit new stickers, templates, or AI prompt requests without registering. Each device generates a local `anon-<uuid>` ID stored in `localStorage` for scoping local drafts/assets and remembering submitted codes/requests.
2. **Admin-only moderation**: Only an authenticated, `email_verified == true` user matching the bootstrapped admin email (`huynhtoan30@gmail.com`) or possessing an `/admins/{uid}` document can view `pending`/`rejected` items, read full `/aiRequests`, approve/reject/fulfill, toggle `featured`/`trending`, delete items, or list all codes.
3. **No self-assigned admin**: `/admins/{uid}` denies all `list`, `create`, `update`, and `delete` calls from client SDKs.
4. **Atomic sticker code uniqueness**: Creating `/publicStickers/{code}` requires atomically creating `/stickerCodes/{code}` in the same write batch (`existsAfter` / `getAfter`). Because Firestore `create` fails on an existing document ID, duplicate codes such as `name-1111` are rejected even under concurrent submissions.
5. **Code format**: Every sticker code must match `^[a-z0-9]{2,24}(-[a-z0-9]{1,12})+$` with length `4..40`, and `data.code == code`.
6. **Moderation gate**: Public `get` and `list` on `publicStickers` and `publicTemplates` strictly require `resource.data.status == 'approved'`. Unauthenticated / non-admin `create` must set `status == 'pending'`, `featured == false`, `trending == false`, and `source == 'community'`.
7. **Private AI prompt queue with exact-ID tracking**: Full `/aiRequests/{requestId}` documents (prompts, notes, and up to 2 optional reference images) are **admin-only** for `get`, `list`, `update`, and `delete`. Creating `/aiRequests/{requestId}` requires atomically creating a lightweight `/aiRequestStatus/{requestId}` doc containing only non-sensitive tracking fields (`status`, `kind`, `title`, optional `category`, `adminNote`, `resultTemplateId`, `resultStickerCode`). Public `get` on `aiRequestStatus` requires an exact unguessable `req-<10..24 base36>` ID; `list` is admin-only.
8. **Immutable & server-verified fields**: `createdAt` must equal `request.time` on `create` and cannot change on `update`. `updatedAt` must equal `request.time` on both `create` and `update`. `code` / `id`, `kind`, `deviceId`, and `submittedBy` are immutable after creation.
9. **Strict schema & size bounds**: Every `create` checks `hasAll` + `hasOnly`; every `update` runs `isValid[Entity](incoming())` and `affectedKeys().hasOnly(...)`. Every string has `.size()` bounds; image/thumbnail/reference data URLs are prefix-validated and capped safely under Firestore's 1 MiB document limit; `fabricDoc.objects` is a list of `<= 120` maps.
10. **Admin-managed studio catalog (`catalogColors`, `catalogAssets`, `catalogMeta`)**: All writes (`create`, `update`, `delete`) require `isAdmin()`, strict schema validation (`isValidCatalogColor`, `isValidCatalogAsset`, `isValidCatalogMeta`), `updatedBy == request.auth.uid`, and server timestamps. Visitors may only `get`/`list` items with `active == true` (plus `get /catalogMeta/state` to know whether defaults have been seeded into Firestore). Hidden (`active == false`) catalog items are strictly admin-only. SVG payloads are capped at `60,000` chars, must start with `<svg`, and reject dangerous embedded elements and `javascript:` schemes.

## 2. Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Self-approve sticker as guest**: `create /publicStickers/meo-1111` with `status: "approved"`.
2. **Self-approve & pin template as guest**: `create /publicTemplates/tpl-hack-1` with `status: "approved", featured: true, trending: true, source: "admin"`.
3. **Orphan sticker without code reservation**: `create /publicStickers/meo-1111` alone without a paired `create /stickerCodes/meo-1111`.
4. **Orphan code reservation without sticker**: `create /stickerCodes/meo-1111` alone without a paired `create /publicStickers/meo-1111`.
5. **Duplicate sticker code overwrite**: `create /stickerCodes/meo-1111` when `meo-1111` already exists.
6. **Shadow / ghost field injection**: `create` with extra keys like `isVerified: true` or `isAdmin: true`.
7. **ID poisoning**: Invalid code/request ID or mismatched `data.id != path id`.
8. **Unverified admin email spoofing**: `update` with `token.email == "huynhtoan30@gmail.com"` and `token.email_verified == false`.
9. **Self-promote to admin**: `create /admins/{myUid}`.
10. **Blanket list / scrape pending items or AI prompts**: `list /publicStickers` unfiltered, `list /aiRequests`, `get /aiRequests/{id}`, or `list /aiRequestStatus` as guest.
11. **Self-completed AI request or orphan status**: `create /aiRequests/{id}` with `status: "completed"` or `resultTemplateId` set, or `create /aiRequestStatus/{id}` without paired `aiRequests/{id}`.
12. **Backdated timestamp / oversized payload**: `createdAt` not equal to `request.time`, `referenceImages.size() > 2`, image `> 230,000` bytes, `javascript:` URI, or `fabricDoc.objects.size() > 120`.
13. **Guest catalog tampering**: `create`/`update`/`delete` on `/catalogColors/{id}`, `/catalogAssets/{id}`, or `/catalogMeta/state` as an unauthenticated or non-admin user.
14. **Guest scraping hidden catalog items**: `list /catalogColors` or `list /catalogAssets` without `where('active', '==', true)` or `get` on an `active == false` document.
15. **Malformed color / gradient**: `solid` color missing `hex` or supplying invalid hex (`red`), or `gradient` with `< 2` or `> 4` stops or mixing `hex` with `stops`.
16. **Unsafe SVG / oversized catalog asset**: `catalogAssets` with `format: "svg"` containing `<script>` or `javascript:` or `> 60,000` chars, or `format: "image"` without PNG/WebP data URL prefix.
