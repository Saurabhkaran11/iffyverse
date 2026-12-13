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
    createdAt: createdAt(),
  },
  (t) => [index("posts_author_idx").on(t.authorId, t.createdAt)],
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

export const messages = pgTable(
  "messages",
  {
    id: id(),
    senderId: uuid("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id").references(() => listings.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("messages_pair_idx").on(t.senderId, t.recipientId, t.createdAt)],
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

export type User = typeof users.$inferSelect;
