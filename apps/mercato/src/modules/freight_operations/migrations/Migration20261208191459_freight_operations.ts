import { Migration } from '@mikro-orm/migrations';

export class Migration20261208191459_freight_operations extends Migration {

  override name = 'Migration20261208191459';

  override up(): void | Promise<void> {
    this.addSql(`create table "freight_carriers" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "code" text not null, "name" text not null, "name_ar" text null, "ap_vendor_id" uuid null, "ap_vendor_snapshot" jsonb null, "vat_number" text null, "cr_number" text null, "contact_name" text null, "phone" text null, "email" text null, "default_expense_account_id" uuid null, "is_active" boolean not null default true, "notes" text null, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_carriers_code_unique_idx" on "freight_carriers" ("organization_id", "tenant_id", "code") where deleted_at is null;`);
    this.addSql(`create index "freight_carriers_vendor_idx" on "freight_carriers" ("organization_id", "ap_vendor_id");`);
    this.addSql(`create index "freight_carriers_scope_idx" on "freight_carriers" ("tenant_id", "organization_id");`);

    this.addSql(`create table "freight_container_types" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "code" text not null, "name" text not null, "iso_code" text null, "teu" numeric(4,2) null, "tare_weight_kg" numeric(18,3) not null default '0', "max_gross_weight_kg" numeric(18,3) null, "is_active" boolean not null default true, "sort_order" int not null default 0, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_container_types_code_unique_idx" on "freight_container_types" ("organization_id", "tenant_id", "code") where deleted_at is null;`);
    this.addSql(`create index "freight_container_types_active_idx" on "freight_container_types" ("organization_id", "is_active", "sort_order");`);
    this.addSql(`create index "freight_container_types_scope_idx" on "freight_container_types" ("tenant_id", "organization_id");`);

    this.addSql(`create table "freight_order_containers" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "order_id" uuid not null, "container_type_id" uuid null, "container_type_snapshot" jsonb null, "container_number" text null, "seal_number" text null, "tare_weight_kg" numeric(18,3) null, "gross_weight_kg" numeric(18,3) null, "payload_weight_kg" numeric(18,3) null, "source" text not null default 'manual', "position" int not null default 0, "notes" text null, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_order_containers_number_unique_idx" on "freight_order_containers" ("organization_id", "tenant_id", "order_id", "container_number") where container_number is not null and deleted_at is null;`);
    this.addSql(`create index "freight_order_containers_type_idx" on "freight_order_containers" ("organization_id", "container_type_id");`);
    this.addSql(`create index "freight_order_containers_order_idx" on "freight_order_containers" ("organization_id", "order_id", "position");`);
    this.addSql(`create index "freight_order_containers_scope_idx" on "freight_order_containers" ("tenant_id", "organization_id");`);

    this.addSql(`create table "freight_ports" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "code" text not null, "name" text not null, "name_ar" text null, "country_code" text not null, "city" text null, "un_locode" text null, "port_type" text not null default 'sea', "is_active" boolean not null default true, "notes" text null, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_ports_code_unique_idx" on "freight_ports" ("organization_id", "tenant_id", "code") where deleted_at is null;`);
    this.addSql(`create index "freight_ports_active_name_idx" on "freight_ports" ("organization_id", "is_active", "name");`);
    this.addSql(`create index "freight_ports_scope_idx" on "freight_ports" ("tenant_id", "organization_id");`);

    this.addSql(`alter table "freight_document_sequences" drop constraint if exists "freight_document_sequences_kind_check";`);
    this.addSql(`alter table "freight_document_sequences" add constraint "freight_document_sequences_kind_check" check ("kind" in ('order', 'port_order', 'movement', 'contract', 'trip', 'abstract', 'delivery_note', 'adjustment_note', 'receipt_voucher'));`);

    this.addSql(`alter table "freight_orders" add "order_type" text not null default 'land', add "bl_number" text null, add "bl_issue_date" date null, add "importer_name" text null, add "shipping_line" text null, add "vessel_name" text null, add "voyage_number" text null, add "country_of_origin" text null, add "port_of_loading_id" uuid null, add "port_of_loading_snapshot" jsonb null, add "port_of_discharge_id" uuid null, add "port_of_discharge_snapshot" jsonb null, add "shipment_weight_kg" numeric(18,3) null, add "include_container_tare" boolean not null default true, add "container_tare_total_kg" numeric(18,3) not null default '0', add "billable_weight_kg" numeric(18,3) null, add "billable_weight_override_kg" numeric(18,3) null, add "close_status" text not null default 'open', add "close_attempt" int not null default 0, add "close_attempted_at" timestamptz null, add "close_key" uuid null, add "close_error" text null, add "close_warnings" jsonb not null default '[]', add "closed_at" timestamptz null;`);
    this.addSql(`create index "freight_orders_close_status_idx" on "freight_orders" ("organization_id", "close_status");`);
    this.addSql(`create index "freight_orders_bl_idx" on "freight_orders" ("organization_id", "bl_number");`);
    this.addSql(`create index "freight_orders_type_status_idx" on "freight_orders" ("organization_id", "order_type", "status");`);
    this.addSql(`alter table "freight_orders" add constraint "freight_orders_order_type_check" check ("order_type" in ('land', 'port_import'));`);
    this.addSql(`alter table "freight_orders" add constraint "freight_orders_close_status_check" check ("close_status" in ('open', 'in_progress', 'closed', 'failed'));`);

    this.addSql(`alter table "freight_order_containers" add constraint "freight_order_containers_source_check" check ("source" in ('manual', 'extracted'));`);

    this.addSql(`alter table "freight_ports" add constraint "freight_ports_port_type_check" check ("port_type" in ('sea', 'land', 'air', 'dry_port'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "freight_order_containers" cascade;`);
    this.addSql(`drop table if exists "freight_carriers" cascade;`);
    this.addSql(`drop table if exists "freight_container_types" cascade;`);
    this.addSql(`drop table if exists "freight_ports" cascade;`);

    this.addSql(`alter table "freight_document_sequences" drop constraint if exists "freight_document_sequences_kind_check";`);
    this.addSql(`alter table "freight_document_sequences" add constraint "freight_document_sequences_kind_check" check ("kind" in ('order', 'contract', 'trip', 'abstract', 'delivery_note', 'adjustment_note', 'receipt_voucher'));`);

    this.addSql(`drop index "freight_orders_close_status_idx";`);
    this.addSql(`drop index "freight_orders_bl_idx";`);
    this.addSql(`drop index "freight_orders_type_status_idx";`);
    this.addSql(`alter table "freight_orders" drop constraint if exists "freight_orders_order_type_check";`);
    this.addSql(`alter table "freight_orders" drop constraint if exists "freight_orders_close_status_check";`);
    this.addSql(`alter table "freight_orders" drop column "order_type", drop column "bl_number", drop column "bl_issue_date", drop column "importer_name", drop column "shipping_line", drop column "vessel_name", drop column "voyage_number", drop column "country_of_origin", drop column "port_of_loading_id", drop column "port_of_loading_snapshot", drop column "port_of_discharge_id", drop column "port_of_discharge_snapshot", drop column "shipment_weight_kg", drop column "include_container_tare", drop column "container_tare_total_kg", drop column "billable_weight_kg", drop column "billable_weight_override_kg", drop column "close_status", drop column "close_attempt", drop column "close_attempted_at", drop column "close_key", drop column "close_error", drop column "close_warnings", drop column "closed_at";`);
  }

}
