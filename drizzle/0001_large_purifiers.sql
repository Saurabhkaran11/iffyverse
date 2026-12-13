CREATE TYPE "public"."simulation_mode" AS ENUM('pan2', 'demo');--> statement-breakpoint
CREATE TYPE "public"."simulation_status" AS ENUM('queued', 'rendering', 'done', 'failed', 'blocked');--> statement-breakpoint
CREATE TABLE "simulations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"universe_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"what_if" text NOT NULL,
	"image_url" text NOT NULL,
	"caption" text NOT NULL,
	"seconds" integer DEFAULT 10 NOT NULL,
	"seed" integer NOT NULL,
	"mode" "simulation_mode" NOT NULL,
	"status" "simulation_status" DEFAULT 'queued' NOT NULL,
	"job_id" text,
	"video_url" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "video_url" text;--> statement-breakpoint
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_universe_id_universes_id_fk" FOREIGN KEY ("universe_id") REFERENCES "public"."universes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "simulations_universe_idx" ON "simulations" USING btree ("universe_id","created_at");