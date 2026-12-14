// Seeds the fictional demo network. Safe to run again: every row has a fixed id and inserts skip existing rows.
//   npm run demo:seed
// Options (environment):
//   DEMO_PASSWORD=...          let the demo accounts sign in with this password (stored only as a bcrypt hash).
//                              Without it the accounts exist but nobody can sign in to them.
//   DEMO_VIEWER=<username>     connect one existing real account to the demo network (follows, two chats, one invite)
//                              so its Feed, Messages and Notifications are populated. Removed again by demo:cleanup.
//   DEMO_SEED_ALLOW_REMOTE=yes required for any non-local database.
import bcrypt from "bcryptjs";
import { COMMENTS, CONVERSATIONS, LISTINGS, POSTS, PROJECTS, UNIVERSES, USERS } from "./data.mjs";
import { connect, demoCounts, demoUserIds, emailOf, hashInt, uid } from "./lib.mjs";
import { writeAssets } from "./make-assets.mjs";

const sql = connect();
const U = Object.fromEntries(USERS.map(([username]) => [username, uid("user:" + username)]));
const names = USERS.map(([u]) => u);
const ago = (days) => new Date(Date.now() - days * 86400000);
const img = (key) => (key ? `/demo/${key}.svg` : null);
/** Deterministic "random" pick of n items from pool for a key. */
const pick = (key, n, pool) => [...pool].sort((a, b) => hashInt(key + a) - hashInt(key + b)).slice(0, n);

writeAssets("public/demo", USERS);

// Never overwrite a real account that happens to use one of our usernames or emails.
const clash = await sql`select username from users where (username = any(${names}) or email = any(${names.map(emailOf)})) and id <> all(${demoUserIds()})`;
if (clash.length) { console.error("Stopped: these usernames or emails already belong to other accounts:", clash.map((c) => c.username).join(", ")); await sql.end(); process.exit(1); }

const passwordHash = process.env.DEMO_PASSWORD ? await bcrypt.hash(process.env.DEMO_PASSWORD, 10) : null;
const viewerName = process.env.DEMO_VIEWER?.trim().toLowerCase();

await sql.begin(async (tx) => {
  // Users
  for (const [i, [username, name, , bio]] of USERS.entries()) {
    await tx`insert into users (id, email, username, name, bio, avatar_url, password_hash, created_at)
      values (${U[username]}, ${emailOf(username)}, ${username}, ${name}, ${bio + " Demo profile."}, ${`/demo/avatars/${username}.svg`}, ${passwordHash}, ${ago(60 - i * 2)})
      on conflict (id) do update set name = excluded.name, bio = excluded.bio, avatar_url = excluded.avatar_url`;
  }
  if (passwordHash) await tx`update users set password_hash = ${passwordHash} where id = any(${demoUserIds()})`;

  // Follows: everyone in the same field, plus a few others.
  const notif = []; // [key, recipient, actor, type, entityId, date]
  for (const [username, , group] of USERS) {
    const same = USERS.filter(([u, , g]) => g === group && u !== username).map(([u]) => u);
    const others = pick("follow:" + username, 4, names.filter((u) => u !== username && !same.includes(u)));
    for (const [j, other] of [...same, ...others].entries()) {
      const at = ago(1 + (hashInt(username + other) % 30));
      await tx`insert into follows (follower_id, following_id, created_at) values (${U[username]}, ${U[other]}, ${at}) on conflict do nothing`;
      if (j % 2 === 0) notif.push([`follow:${username}:${other}`, U[other], U[username], "follow", null, at]);
    }
  }

  // Posts, likes, comments, saves
  const postAt = {};
  for (const [key, author, image, days, body] of POSTS) {
    postAt[key] = ago(days);
    await tx`insert into posts (id, author_id, body, image_url, created_at) values (${uid("post:" + key)}, ${U[author]}, ${body}, ${img(image)}, ${postAt[key]}) on conflict do nothing`;
    const likers = pick("like:" + key, 4 + (hashInt("n" + key) % 9), names.filter((u) => u !== author));
    for (const [j, liker] of likers.entries()) {
      const at = new Date(Math.min(Date.now() - 60000, postAt[key].getTime() + (j + 1) * 23 * 60000));
      await tx`insert into likes (post_id, user_id, created_at) values (${uid("post:" + key)}, ${U[liker]}, ${at}) on conflict do nothing`;
      if (j < 2) notif.push([`like:${key}:${liker}`, U[author], U[liker], "like", uid("post:" + key), at]);
    }
  }
  const perPost = {};
  for (const [i, [key, author, body]] of COMMENTS.entries()) {
    perPost[key] = (perPost[key] ?? 0) + 1;
    const at = new Date(Math.min(Date.now() - 30000 - (COMMENTS.length - i) * 1000, postAt[key].getTime() + perPost[key] * 41 * 60000));
    await tx`insert into comments (id, post_id, author_id, body, created_at) values (${uid("comment:" + i)}, ${uid("post:" + key)}, ${U[author]}, ${body}, ${at}) on conflict do nothing`;
    const owner = POSTS.find((p) => p[0] === key)[1];
    if (owner !== author) notif.push([`comment:${i}`, U[owner], U[author], "comment", uid("post:" + key), at]);
  }
  for (const username of names) {
    for (const [key] of pick("save:" + username, 3, POSTS.filter((p) => p[1] !== username && p[2]))) {
      await tx`insert into saved_posts (user_id, post_id, created_at) values (${U[username]}, ${uid("post:" + key)}, ${ago(0.1)}) on conflict do nothing`;
    }
  }

  // Studio: universes with seeded notes. No simulation rows: nothing was generated, so nothing is marked as generated.
  for (const [i, [key, owner, name, description, creation]] of UNIVERSES.entries()) {
    await tx`insert into universes (id, owner_id, name, description, created_at) values (${uid("universe:" + key)}, ${U[owner]}, ${name}, ${description}, ${ago(14 - i * 0.7)}) on conflict do nothing`;
    if (creation) await tx`insert into creations (id, universe_id, kind, prompt, content, created_at) values (${uid("creation:" + key)}, ${uid("universe:" + key)}, ${creation[0]}, ${creation[1]}, ${creation[2]}, ${ago(13 - i * 0.7)}) on conflict do nothing`;
  }

  // Market: sample listings and a few favourites. No purchases or payments are recorded anywhere.
  for (const [i, [key, seller, title, description, price, category, image]] of LISTINGS.entries()) {
    await tx`insert into listings (id, seller_id, title, description, price_cents, category, image_url, created_at) values (${uid("listing:" + key)}, ${U[seller]}, ${title}, ${description}, ${price}, ${category}, ${img(image)}, ${ago(0.5 + i * 0.6)}) on conflict do nothing`;
    for (const fan of pick("fav:" + key, 1 + (hashInt("f" + key) % 4), names.filter((u) => u !== seller))) {
      await tx`insert into listing_favorites (user_id, listing_id, created_at) values (${U[fan]}, ${uid("listing:" + key)}, ${ago(0.3)}) on conflict do nothing`;
    }
  }

  // Messages: the last message of each conversation stays unread.
  for (const [c, [key, a, b, listing, lines]] of CONVERSATIONS.entries()) {
    const end = Date.now() - (c + 1) * 47 * 60000;
    for (const [i, [who, text]] of lines.entries()) {
      const from = who === 0 ? a : b, to = who === 0 ? b : a, at = new Date(end - (lines.length - 1 - i) * 9 * 60000), last = i === lines.length - 1;
      await tx`insert into messages (id, sender_id, recipient_id, listing_id, body, read_at, created_at) values (${uid(`message:${key}:${i}`)}, ${U[from]}, ${U[to]}, ${listing && i === 0 ? uid("listing:" + listing) : null}, ${text}, ${last ? null : new Date(at.getTime() + 120000)}, ${at}) on conflict do nothing`;
      if (last) notif.push([`message:${key}`, U[to], U[from], "message", null, at]);
    }
  }

  // Work: projects, members, pending invitations, tasks, notes
  for (const [i, [key, owner, name, description, members, invited, tasks, notes]] of PROJECTS.entries()) {
    const pid = uid("project:" + key), at = ago(9 - i);
    await tx`insert into projects (id, owner_id, name, description, created_at) values (${pid}, ${U[owner]}, ${name}, ${description}, ${at}) on conflict do nothing`;
    for (const m of members) {
      await tx`insert into project_members (project_id, user_id) values (${pid}, ${U[m]}) on conflict do nothing`;
      notif.push([`member:${key}:${m}`, U[owner], U[m], "project_member", pid, ago(8 - i)]);
    }
    for (const m of invited) {
      await tx`insert into project_invites (project_id, user_id, invited_by, created_at) values (${pid}, ${U[m]}, ${U[owner]}, ${ago(0.4)}) on conflict do nothing`;
      notif.push([`invite:${key}:${m}`, U[m], U[owner], "project_invite", pid, ago(0.4)]);
    }
    for (const [j, [title, status, assignee]] of tasks.entries()) {
      await tx`insert into tasks (id, project_id, title, status, assignee_id, created_at) values (${uid(`task:${key}:${j}`)}, ${pid}, ${title}, ${status}, ${assignee ? U[assignee] : null}, ${ago(8 - i - j * 0.2)}) on conflict do nothing`;
    }
    for (const [j, [author, title, body]] of notes.entries()) {
      await tx`insert into notes (id, project_id, author_id, title, body, updated_at) values (${uid(`note:${key}:${j}`)}, ${pid}, ${U[author]}, ${title}, ${body}, ${ago(2 + i * 0.5)}) on conflict do nothing`;
    }
  }

  // Optional: connect one real account so its own pages are populated.
  if (viewerName) {
    const [viewer] = await tx`select id, username from users where username = ${viewerName} and id <> all(${demoUserIds()})`;
    if (!viewer) throw new Error(`DEMO_VIEWER: no real account with the username "${viewerName}".`);
    for (const username of names) await tx`insert into follows (follower_id, following_id, created_at) values (${viewer.id}, ${U[username]}, ${ago(0.05)}) on conflict do nothing`;
    for (const [j, username] of pick("viewer", 8, names).entries()) {
      await tx`insert into follows (follower_id, following_id, created_at) values (${U[username]}, ${viewer.id}, ${ago(0.2 + j * 0.3)}) on conflict do nothing`;
      notif.push([`viewer-follow:${username}`, viewer.id, U[username], "follow", null, ago(0.2 + j * 0.3)]);
    }
    const chats = [["alexmorgan", ["Welcome in. If you post a starting frame, I will storyboard three scenes from it.", "Tip: describe the change, not the scene."]], ["danielrivera", ["Saw you joined. Are you into the robotics what-ifs or the creative ones?", "Either way, the gripper drawings are in the Market if you want a look."]]];
    for (const [c, [from, lines]] of chats.entries()) for (const [i, text] of lines.entries()) {
      const at = new Date(Date.now() - (c + 1) * 31 * 60000 + i * 60000);
      await tx`insert into messages (id, sender_id, recipient_id, body, created_at) values (${uid(`viewer-message:${from}:${i}`)}, ${U[from]}, ${viewer.id}, ${text}, ${at}) on conflict do nothing`;
      if (i === lines.length - 1) notif.push([`viewer-message:${from}`, viewer.id, U[from], "message", null, at]);
    }
    const pid = uid("project:p-launch");
    const already = await tx`select 1 from project_members where project_id = ${pid} and user_id = ${viewer.id}`;
    if (!already.length) {
      await tx`insert into project_invites (project_id, user_id, invited_by, created_at) values (${pid}, ${viewer.id}, ${U.ethanbrooks}, ${ago(0.1)}) on conflict do nothing`;
      notif.push(["viewer-invite", viewer.id, U.ethanbrooks, "project_invite", pid, ago(0.1)]);
    }
    console.log(`Connected @${viewer.username} to the demo network.`);
  }

  // Notifications: older than two days are already read.
  for (const [key, userId, actorId, type, entityId, at] of notif) {
    await tx`insert into notifications (id, user_id, actor_id, type, entity_id, read_at, created_at) values (${uid("notification:" + key)}, ${userId}, ${actorId}, ${type}, ${entityId}, ${Date.now() - at.getTime() > 2 * 86400000 ? new Date(at.getTime() + 3600000) : null}, ${at}) on conflict do nothing`;
  }
});

console.table(await demoCounts(sql));
console.log(passwordHash ? "Demo accounts can sign in with the DEMO_PASSWORD you supplied." : "No DEMO_PASSWORD given: demo accounts exist but cannot sign in.");
await sql.end();
