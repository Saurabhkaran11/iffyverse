# Demo data

A repeatable set of fictional creators and connected sample content, so the app looks lived-in during a demo.
Everything is invented. No real people, no real activity, no generated media passed off as model output.

## Commands

| Command | What it does |
|---|---|
| `npm run demo:seed` | Creates the demo network. Safe to run again: every record has a fixed id, so nothing is duplicated. |
| `npm run demo:cleanup` | Shows what would be removed. Add `-- --yes` to delete the 18 demo accounts and everything they own. |
| `npm run demo:check` | 36 automated checks against the local database and a local server. |
| `npm run demo:assets` | Redraws the illustrations and avatars in `public/demo/`. |

Options for `demo:seed` (environment variables):

- `DEMO_PASSWORD=<your choice>`: lets the demo accounts sign in with that password. It is stored only as a bcrypt
  hash and is never written to the repository. Without it, the accounts exist but nobody can sign in to them.
- `DEMO_VIEWER=<username>`: connects one existing real account to the network: it follows the 18 creators (so its
  Feed fills), 8 of them follow back, 2 of them message it, and it gets one project invitation. `demo:cleanup` removes all of that.
- `DEMO_SEED_ALLOW_REMOTE=yes`: required for any database that is not on localhost. Without it the scripts refuse to run.

### Running it on staging or production

The scripts only add rows owned by the 18 fixed demo accounts and never update or delete anyone else's data.
Before seeding they stop if any demo username or email already belongs to another account. To seed the live
site, run this yourself from a terminal that has the production `DATABASE_URL` (the images ship with the app in
`public/demo/`, so deploy first):

    DEMO_SEED_ALLOW_REMOTE=yes DEMO_VIEWER=<your username> DEMO_PASSWORD=<pick one> npm run demo:seed

To remove it again: `DEMO_SEED_ALLOW_REMOTE=yes npm run demo:cleanup -- --yes`.

## Feature inventory: what exists and what was seeded

| Area | Exists in the product | Seeded |
|---|---|---|
| Profiles | name, username, bio, avatar | 18 creators, bios include interests and skills, generated avatars |
| Follows | yes | 114 (same field plus a few others) |
| Feed posts | text, optional image or video | 38 posts: 20 with a unique illustration, 18 discussions, tips and questions |
| Likes, comments, saves | yes | 331 likes, 46 written comments, 54 saved posts |
| Explore | search over creators and posts, media grid | filled by the posts above; try "robot", "storyboard", "architecture" |
| Studio | universes, AI stories, PAN 2 simulations | 16 universes, 8 notes marked "Sample note (seeded)". **No simulations**: none were generated, so none are recorded |
| Market | listings, favourites, message the seller | 17 listings marked "Sample listing for demonstration", 46 favourites. No purchases exist in the product or the data |
| Messages | one-to-one chats, photos, read state | 7 conversations, 34 messages, the last message of each unread |
| Notifications | follow, like, comment, message, project member, project invite | 201, older than two days already read |
| Work | projects, members, invitations, tasks, notes | 5 projects, 10 members, 2 pending invitations, 23 tasks, 5 notes |

### Asked for but not in the product, so not seeded

Communities, saved collections (only a flat Saved list exists), group chats, post categories and tags as fields
(hashtags are in the post text instead), cover images (profiles use the latest media post as the cover),
separate interests and skills fields, video posts (there is no genuine video to attach), verification badges,
purchases and revenue. Building any of these is feature work, not seeding.

## How demo records are identified

- Every demo account has an email at `demo.iffyverse.app`, a bio ending in "Demo profile." and a fixed id
  derived from its username (`uid("user:<username>")` in `scripts/demo/lib.mjs`).
- Everything else is owned by those accounts, so deleting the accounts removes all of it (database cascades).
- No migration was needed and no table was changed.

## Images

`public/demo/*.svg` (20 illustrations) and `public/demo/avatars/*.svg` (18 avatars) are drawn by
`scripts/demo/make-assets.mjs`. They are project-owned vector drawings: no stock photos, no third-party art, no
AI-generated images. `public/demo/manifest.json` lists each file with its title and source. Posts describe them
as starting frames and concepts, never as PAN 2 output.

## Demo accounts

alexmorgan, sophiachen, danielrivera, oliviaparker, ethanbrooks, miajohnson, noahwilliams, isabellamartinez,
liamanderson, avathompson, lucaswilson, emmadavis, jamestaylor, charlottelee, benjaminclark, ameliawhite,
henryscott, harperlewis. All fictional. They can sign in only if you seed with `DEMO_PASSWORD`.

## Known limits

- Explore's "PAN 2 clips" tab stays empty for demo creators, because no clips were generated for them.
- Studio universes are private to their owner, so the 16 seeded universes are visible only when signed in as that creator.
- Feed shows people you follow. Without `DEMO_VIEWER`, a real account sees the demo content in Explore, Market and profiles, not in its Feed.
- The older `npm run seed` script (maya, leo, zara) is separate and untouched.
