import {
  pgTable,
  text,
  timestamp,
  integer,
  uuid,
  primaryKey,
  index,
  uniqueIndex,
  pgEnum,
  boolean,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/* ---------- Accounts ---------- */

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    username: text("username").notNull(),
    name: text("name").notNull(),
    bio: text("bio").notNull().default(""),
    avatarUrl: text("avatar_url"),
    passwordHash: text("password_hash"),
    googleId: text("google_id"),
    sessionVersion: integer("session_version").notNull().default(0), // bump to log out every device
    suspendedAt: timestamp("suspended_at", { withTimezone: true }), // set by moderators; blocks sign-in
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    showPresence: boolean("show_presence").notNull().default(true), // privacy: share online / last seen
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("users_email_idx").on(t.email),
    uniqueIndex("users_username_idx").on(t.username),
    uniqueIndex("users_google_idx").on(t.googleId),
  ],
);

/* ---------- Community ---------- */

export const follows = pgTable(
  "follows",
  {
    followerId: uuid("follower_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    followingId: uuid("following_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.followerId, t.followingId] })],
);

export const posts = pgTable(
  "posts",
  {
    id: id(),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    imageUrl: text("image_url"),
    videoUrl: text("video_url"),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("posts_author_idx").on(t.authorId, t.createdAt), index("posts_created_idx").on(t.createdAt)],
);

export const savedPosts = pgTable(
  "saved_posts",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.postId] })],
);

export const likes = pgTable(
  "likes",
  {
    postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
);

export const comments = pgTable(
  "comments",
  {
    id: id(),
    postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_post_idx").on(t.postId)],
);

/* ---------- AI Studio ---------- */

export const universes = pgTable("universes", {
  id: id(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  createdAt: createdAt(),
});

export const creationKind = pgEnum("creation_kind", ["story", "character", "world", "idea", "poem"]);

export const creations = pgTable(
  "creations",
  {
    id: id(),
    universeId: uuid("universe_id").notNull().references(() => universes.id, { onDelete: "cascade" }),
    kind: creationKind("kind").notNull(),
    prompt: text("prompt").notNull(),
    content: text("content").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("creations_universe_idx").on(t.universeId)],
);

export const simulationStatus = pgEnum("simulation_status", ["queued", "rendering", "done", "failed", "blocked"]);
export const simulationMode = pgEnum("simulation_mode", ["pan2", "demo"]);

/** A PAN 2 "what if": starting image + question -> simulated video. */
export const simulations = pgTable(
  "simulations",
  {
    id: id(),
    universeId: uuid("universe_id").notNull().references(() => universes.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    whatIf: text("what_if").notNull(),
    imageUrl: text("image_url").notNull(),
    caption: text("caption").notNull(), // PAN 2 structured JSON caption sent to the model
    seconds: integer("seconds").notNull().default(10),
    seed: integer("seed").notNull(),
    mode: simulationMode("mode").notNull(),
    status: simulationStatus("status").notNull().default("queued"),
    jobId: text("job_id"),
    videoUrl: text("video_url"),
    lastFrameUrl: text("last_frame_url"), // final frame of the clip; starting frame for "What next?"
    parentId: uuid("parent_id"), // the simulation this one continues from
    error: text("error"),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("simulations_universe_idx").on(t.universeId, t.createdAt)],
);

/* ---------- Marketplace ---------- */

export const listingStatus = pgEnum("listing_status", ["active", "sold"]);

export const listings = pgTable(
  "listings",
  {
    id: id(),
    sellerId: uuid("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    priceCents: integer("price_cents").notNull(),
    category: text("category").notNull(),
    imageUrl: text("image_url"),
    status: listingStatus("status").notNull().default("active"),
    createdAt: createdAt(),
  },
  (t) => [index("listings_category_idx").on(t.category)],
);

export const listingFavorites = pgTable(
  "listing_favorites",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.listingId] })],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    senderId: uuid("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id").references(() => listings.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    clientId: text("client_id"), // generated by the sender's browser; makes retries idempotent
    imageUrl: text("image_url"), // optional photo attachment (uploaded, type- and size-checked)
    createdAt: createdAt(),
  },
  (t) => [
    index("messages_pair_idx").on(t.senderId, t.recipientId, t.createdAt),
    index("messages_recipient_unread_idx").on(t.recipientId, t.readAt),
    uniqueIndex("messages_client_idx").on(t.senderId, t.clientId),
  ],
);

/* ---------- Workspace ---------- */

export const projects = pgTable("projects", {
  id: id(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  createdAt: createdAt(),
});

export const projectMembers = pgTable(
  "project_members",
  {
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.userId] })],
);

export const taskStatus = pgEnum("task_status", ["todo", "doing", "done"]);

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    status: taskStatus("status").notNull().default("todo"),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    dueDate: text("due_date"),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_project_idx").on(t.projectId)],
);

export const notes = pgTable(
  "notes",
  {
    id: id(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notes_project_idx").on(t.projectId)],
);

/* ---------- Safety, notifications, security ---------- */

export const blocks = pgTable(
  "blocks",
  {
    blockerId: uuid("blocker_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index("blocks_blocked_idx").on(t.blockedId)],
);

export const reportTarget = pgEnum("report_target", ["post", "comment", "message", "listing", "user", "simulation"]);
export const reportStatus = pgEnum("report_status", ["open", "reviewed", "actioned"]);

export const reports = pgTable(
  "reports",
  {
    id: id(),
    reporterId: uuid("reporter_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    targetType: reportTarget("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    reason: text("reason").notNull(),
    status: reportStatus("status").notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [
    index("reports_status_idx").on(t.status, t.createdAt),
    uniqueIndex("reports_once_idx").on(t.reporterId, t.targetType, t.targetId),
  ],
);

export const notificationType = pgEnum("notification_type", ["follow", "like", "comment", "message", "project_member", "project_invite"]);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }), // recipient
    actorId: uuid("actor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: notificationType("type").notNull(),
    entityId: uuid("entity_id"), // post, project… depending on type
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt), index("notifications_unread_idx").on(t.userId, t.readAt)],
);

/** "Is typing" heartbeat: a row per (typist, conversation partner), fresh for a few seconds. */
export const typing = pgTable(
  "typing",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    peerId: uuid("peer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.peerId] })],
);

/** Pending invitations to a Work project; the invitee accepts or declines. */
export const projectInvites = pgTable(
  "project_invites",
  {
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    invitedBy: uuid("invited_by").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.userId] }), index("project_invites_user_idx").on(t.userId)],
);

/** Failed sign-in attempts, for lockout. Key is "acct:<email>" or "ip:<address>". */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: id(),
    key: text("key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_key_idx").on(t.key, t.createdAt)],
);

/** One row per paid AI request (reserved before the call), for per-user and site-wide caps. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // "simulation" | "creation"
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_user_idx").on(t.userId, t.kind, t.createdAt), index("ai_usage_kind_idx").on(t.kind, t.createdAt)],
);

export type User = typeof users.$inferSelect;
