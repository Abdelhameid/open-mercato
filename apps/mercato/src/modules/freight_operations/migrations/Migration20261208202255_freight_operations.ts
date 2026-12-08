import { Migration } from '@mikro-orm/migrations';

export class Migration20261208202255_freight_operations extends Migration {

  override name = 'Migration20261208202255';

  override up(): void | Promise<void> {
    this.addSql(`create table "freight_document_extractions" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "order_id" uuid not null, "movement_id" uuid null, "attachment_id" uuid not null, "document_kind" text not null, "status" text not null default 'pending', "source" text not null default 'ai', "provider" text null, "model" text null, "schema_version" text not null, "extracted_data" jsonb null, "normalized_data" jsonb null, "applied_data" jsonb null, "confidence" numeric(5,4) null, "warnings" jsonb null, "error_code" text null, "error_message" text null, "applied_at" timestamptz null, "applied_by" uuid null, "extracted_at" timestamptz null, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_document_extractions_attachment_unique_idx" on "freight_document_extractions" ("organization_id", "tenant_id", "attachment_id", "document_kind") where deleted_at is null;`);
    this.addSql(`create index "freight_document_extractions_order_idx" on "freight_document_extractions" ("organization_id", "order_id", "status");`);
    this.addSql(`create index "freight_document_extractions_scope_idx" on "freight_document_extractions" ("tenant_id", "organization_id");`);

    this.addSql(`create table "freight_document_links" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "order_id" uuid not null, "movement_id" uuid null, "expense_id" uuid null, "extraction_id" uuid null, "attachment_id" uuid not null, "document_kind" text not null, "reference" text null, "linked_by" uuid null, "linked_at" timestamptz null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_document_links_unique_idx" on "freight_document_links" ("organization_id", "tenant_id", "attachment_id", "order_id", "document_kind") where deleted_at is null;`);
    this.addSql(`create index "freight_document_links_order_idx" on "freight_document_links" ("organization_id", "order_id", "document_kind");`);
    this.addSql(`create index "freight_document_links_scope_idx" on "freight_document_links" ("tenant_id", "organization_id");`);

    this.addSql(`alter table "freight_document_extractions" add constraint "freight_document_extractions_document_kind_check" check ("document_kind" in ('bill_of_lading', 'shipping_invoice', 'carrier_invoice', 'yard_invoice', 'appointment_invoice', 'other'));`);
    this.addSql(`alter table "freight_document_extractions" add constraint "freight_document_extractions_status_check" check ("status" in ('pending', 'processing', 'completed', 'failed', 'applied', 'discarded'));`);
    this.addSql(`alter table "freight_document_extractions" add constraint "freight_document_extractions_source_check" check ("source" in ('ai', 'manual'));`);

    this.addSql(`alter table "freight_document_links" add constraint "freight_document_links_document_kind_check" check ("document_kind" in ('bill_of_lading', 'shipping_invoice', 'carrier_invoice', 'yard_invoice', 'appointment_invoice', 'other'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "freight_document_links" drop constraint if exists "freight_document_links_document_kind_check";`);
    this.addSql(`alter table "freight_document_extractions" drop constraint if exists "freight_document_extractions_source_check";`);
    this.addSql(`alter table "freight_document_extractions" drop constraint if exists "freight_document_extractions_status_check";`);
    this.addSql(`alter table "freight_document_extractions" drop constraint if exists "freight_document_extractions_document_kind_check";`);
    this.addSql(`drop table if exists "freight_document_links" cascade;`);
    this.addSql(`drop table if exists "freight_document_extractions" cascade;`);
  }

}
