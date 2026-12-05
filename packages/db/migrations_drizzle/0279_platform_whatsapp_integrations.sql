SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "platform_whatsapp_integrations" (
	"id" text PRIMARY KEY DEFAULT 'global' NOT NULL,
	"provider_id" varchar(40) DEFAULT 'meta' NOT NULL,
	"account_id" varchar(255) DEFAULT '' NOT NULL,
	"phone_number_id" varchar(255),
	"sender_id" varchar(255) DEFAULT '' NOT NULL,
	"api_base_url" varchar(255),
	"account_secret" text,
	"connected" boolean DEFAULT false NOT NULL,
	"has_credentials" boolean DEFAULT false NOT NULL,
	"last_test_at" timestamp with time zone,
	"last_test_ok" boolean,
	"last_error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
