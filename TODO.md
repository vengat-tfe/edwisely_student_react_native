# TODO / Backlog — deferred improvements

A running list of "later" items. **How to use:** add items as we find them, work them
**one by one when there's time**, and **remove** each when done (or move to a Done log).
Prefer **minimal changes**; these are suggestions/cleanups, not blockers. Each item
notes priority and the files involved so it can be picked up cold.

Legend: 🔴 high · 🟡 medium · 🟢 low/nice-to-have · ⛔ blocked-on-someone

---

## Auth / API

- [ ] 🟡 **Confirm `getProfile` response shape.** `authApi.getProfile()` now calls
  the real `POST /user/v2/getProfile`, but the success `data` field names couldn't
  be verified (login endpoints not deployed → no token to test). It maps
  defensively (`name` OR `first_name`+`last_name`, `roll_number`, `user_id`) —
  verify against a real success response and tighten. ([authApi.ts](src/modules/auth/services/authApi.ts))
- [ ] 🟡 **Protected-endpoint 401 contract.** Refresh-on-401 is wired in the API
  client, but how a *protected* endpoint signals an expired access token (in-body
  status vs message) isn't documented yet — confirm and tighten the detection.
