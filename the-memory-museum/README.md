# THE MEMORY MUSEUM — LAUGNA DIGITALE

*Every love story deserves its own museum.*

A private, two-visitor 3D palace built from a couple's photographs.
Next.js · React · TypeScript · Tailwind · Three.js / React Three Fiber / Drei · Supabase.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

Without any configuration the site runs in **demo mode**: open `/museum/demo`, choose a visitor and
walk. Open the same address in a second tab and enter as the other person to see two visitors together
(tabs are linked with BroadcastChannel — same browser only).

Controls: **W A S D** walk (Shift strides) · drag to look · click a frame or press **E** beside it ·
**1** dance · **2** hug · **3** kiss · **4** heart hands · **5** wave · **F** sit / stand at a bench or
table · on touch screens a joystick, drag-to-look and round activity buttons · "Test partner (arrows)"
adds a second local avatar on the arrow keys · `?room=2` starts in that room.

Visiting alone, the partner's avatar walks beside you, sits with you and joins dances, hugs and
kisses (toggle "With …" in the top bar). With two real visitors, a dance, hug or kiss is proposed
to the other person and only starts when they accept.

## Packages

| | Free | Starter $5 | Premium $9 | Luxury $19 | Custom $39+ |
|---|---|---|---|---|---|
| Rooms | 2 | 3 | 5 | 8 | 16 |
| Photographs | 5 | 20 | 60 | 150 | 500 |
| Video memories | – | – | ✓ | ✓ | ✓ |
| Background music | – | – | ✓ | ✓ | ✓ |
| Pets | – | cat, dog | + rabbit | + parrot | + fox |
| "Buy us a coffee · $2" when leaving | ✓ (skippable) | – | – | – | – |

Limits live in `src/lib/plans.ts` and are enforced again in the database (`plan_limit`,
`enforce_plan_limits`). Set `NEXT_PUBLIC_COFFEE_URL` (in Vercel → Settings → Environment Variables)
to your Buy Me a Coffee / Ko-fi / PayPal.me / Stripe payment link.

## Connect Supabase (accounts, uploads, real two-device multiplayer)

1. Create a free Supabase project.
2. SQL editor → paste and run `supabase/migrations/0001_init.sql`.
3. `cp .env.example .env.local` and fill in the project URL and anon key (Settings → API).
4. Sign up in the app, then make yourself an administrator in the SQL editor:
   `update public.users set role = 'admin' where email = 'you@example.com';`
5. Deploy: import the repository in Vercel and add the same two environment variables.
   In Supabase → Authentication → URL configuration, set the site URL to the Vercel address.

No service-role key is used anywhere; the browser only ever holds the public anon key.

## How it is organised

```
src/lib/types.ts                 domain types the 3D layer consumes
src/lib/palace/layout.ts         rooms + memories  →  walls, doors, frame slots, colliders
src/lib/data/museum.ts           loads a museum for a visitor (signed URLs), or the demo
src/lib/data/editor.ts           every dashboard mutation (uploads, rooms, invitations, deletion)
src/lib/net/transport.ts         multiplayer: Supabase Realtime channel / local demo transport
src/components/museum/           Palace, PhotoFrame, Avatar, Players, Controls, MemoryViewer
src/components/dashboard/        MuseumEditor (shared by customers and admins), AvatarEditor
src/app/                         landing, login, signup, dashboard, editor, invite, museum, admin
supabase/migrations/0001_init.sql  12 tables, RLS, storage + realtime policies, RPCs
```

Nothing about a couple is in the 3D code. The palace is generated from the `rooms` and `memories`
rows: add a room in the dashboard and a new gallery and corridor appear; add photographs and the
gallery lengthens to make wall space.

## Security model

- Row-level security on every table; membership helpers are `SECURITY DEFINER` functions.
- One **private** storage bucket; images are served only through signed URLs that expire.
- A museum has exactly one owner and at most one partner (unique constraint).
- Invitation tokens: 256-bit random, shown once, stored only as a SHA-256 hash, single use, 14-day expiry, revocable.
- Realtime Authorization restricts the `museum:<id>` channel to members.
- Uploads: type and size checked in the browser and again by the bucket; images are re-encoded
  (max 2048 px, EXIF/GPS stripped) before leaving the device.
- Consent is recorded for photographs (`photo_assets.consent_confirmed_at`) and avatar reference photos.
- Rate limits: invitations (10/hour/museum) and museum creation in the database; sign-in/sign-up by Supabase Auth.
- Customers cannot change their role, a museum's package or its owner (trigger).
- Deleting a museum or an account removes rows (cascade) and stored files.

## Status — what is verified and what is not

Verified in this build (production build + headless Chrome): the palace renders, walking and wall
collision, camera, arrow-key test partner, photo frames loading from data, the memory viewer (click and
E), two visitors seeing each other move through the demo transport, a departed visitor disappearing,
the touch joystick layout, and all site pages rendering.

**Not yet exercised against a live Supabase project:** the SQL migration, sign-up/sign-in, uploads,
the dashboards' save actions, invitations, and Realtime multiplayer across two devices. The code is
written against the documented APIs, but expect to fix small things on first contact.

Not built yet:
- **Payments.** Packages and limits exist; choosing one is free until Stripe (or similar) is added.
  The coffee button opens whatever link `NEXT_PUBLIC_COFFEE_URL` points to.
- **Photo-to-avatar generation.** Avatars are stylised figures customised by hand; a reference photo
  can be stored with consent, but no likeness is generated.
- **Blender architecture.** The palace is procedural geometry and canvas textures (zero binary assets).
  Modelled GLB rooms with compressed textures can replace `Palace.tsx` room by room.
- Server-side rendering of signed-in pages (auth is client-side; RLS is the security boundary),
  automated tests, email delivery of invitations, moderation tools.

## Gift reveal, cinema room and Modern White (November 2026)

- **Send as a gift** — Dashboard → Sharing → *Create private link* now shows a gift link (`/gift/<token>`), a QR code,
  a Share button (WhatsApp / native share) and a downloadable heart card PNG. The recipient taps a sealed heart card,
  it opens with a burst of hearts, and then they accept and walk in. It uses the same single-use invitation token.
- **Cinema room** — the final room has a large screen above the dais playing the couple's video (or a slideshow of their
  photographs) with a loveseat in front where both can sit (F).
- **Museum styles** — `museum_settings.theme`: `modern` (Modern White, included in every package) or `palace`
  (Royal Palace, Premium and above; enforced by a database trigger). Run `supabase/migrations/0002_theme.sql`.
- **Characters** — the signature looks (blue sweater + grey jeans, pink sweater + cream skirt) use rigged, textured models
  generated with Higgsfield from the reference sheet, re-skinned in Blender and optimised with meshopt + WebP
  (`public/models/*_rig.glb`, ~0.7 MB each). Set `NEXT_PUBLIC_RIGGED=boy,girl` to list the ones present (default: boy).
  Other colours use the recolourable Blender models; anything else uses the simple character.
