import { Migration } from '@mikro-orm/migrations';

export class Migration20261208200823_freight_operations extends Migration {

  override name = 'Migration20261208200823';

  override up(): void | Promise<void> {
    this.addSql(`create table "freight_commission_accruals" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "order_id" uuid not null, "movement_id" uuid not null, "rule_id" uuid null, "rule_snapshot" jsonb null, "driver_id" uuid null, "employee_id" uuid null, "driver_snapshot" jsonb null, "basis" text not null, "basis_quantity" numeric(18,4) not null default '0', "rate_amount" numeric(18,4) not null default '0', "computed_amount_net" numeric(18,4) not null default '0', "currency_code" text not null default 'SAR', "status" text not null default 'accrued', "skip_reason" text null, "hr_incentive_id" uuid null, "hr_sync_status" text not null default 'pending', "hr_synced_at" timestamptz null, "payroll_run_id" uuid null, "voided_at" timestamptz null, "voided_by" uuid null, "void_reason" text null, "reversal_of_id" uuid null, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_commission_accruals_movement_unique_idx" on "freight_commission_accruals" ("organization_id", "tenant_id", "movement_id") where voided_at is null and deleted_at is null;`);
    this.addSql(`create index "freight_commission_accruals_hr_idx" on "freight_commission_accruals" ("organization_id", "hr_incentive_id");`);
    this.addSql(`create index "freight_commission_accruals_driver_idx" on "freight_commission_accruals" ("organization_id", "driver_id", "status");`);
    this.addSql(`create index "freight_commission_accruals_order_idx" on "freight_commission_accruals" ("organization_id", "order_id", "status");`);
    this.addSql(`create index "freight_commission_accruals_scope_idx" on "freight_commission_accruals" ("tenant_id", "organization_id");`);

    this.addSql(`create table "freight_commission_rules" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "code" text not null, "name" text not null, "is_active" boolean not null default true, "priority" int not null default 100, "effective_from" date null, "effective_to" date null, "customer_id" uuid null, "leg_type" text null, "port_of_loading_id" uuid null, "port_of_discharge_id" uuid null, "origin_text" text null, "destination_text" text null, "vehicle_type_id" uuid null, "equipment_type" text null, "basis" text not null, "rate_amount" numeric(18,4) not null default '0', "minimum_amount" numeric(18,4) null, "maximum_amount" numeric(18,4) null, "currency_code" text not null default 'SAR', "include_billable_expenses_in_revenue" boolean not null default false, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_commission_rules_code_unique_idx" on "freight_commission_rules" ("organization_id", "tenant_id", "code") where deleted_at is null;`);
    this.addSql(`create index "freight_commission_rules_ports_idx" on "freight_commission_rules" ("organization_id", "port_of_loading_id", "port_of_discharge_id");`);
    this.addSql(`create index "freight_commission_rules_customer_idx" on "freight_commission_rules" ("organization_id", "customer_id");`);
    this.addSql(`create index "freight_commission_rules_active_idx" on "freight_commission_rules" ("organization_id", "is_active", "priority");`);
    this.addSql(`create index "freight_commission_rules_scope_idx" on "freight_commission_rules" ("tenant_id", "organization_id");`);

    this.addSql(`create table "freight_order_expenses" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "order_id" uuid not null, "movement_id" uuid null, "kind" text not null, "status" text not null default 'planned', "service_provider_type" text not null default 'other', "carrier_id" uuid null, "vendor_id" uuid null, "vendor_name_snapshot" text null, "reference" text null, "slot_number" text null, "booking_reference" text null, "reserved_from" timestamptz null, "reserved_to" timestamptz null, "description" text not null, "service_date" date null, "quantity" numeric(18,3) not null default '1', "unit_amount_net" numeric(18,4) not null default '0', "net_amount" numeric(18,4) not null default '0', "vat_rate" numeric(5,2) not null default '0', "vat_amount" numeric(18,4) not null default '0', "gross_amount" numeric(18,4) not null default '0', "currency_code" text not null default 'SAR', "is_billable" boolean not null default false, "customer_charge_net" numeric(18,4) null, "invoice_number" text null, "invoice_date" date null, "invoice_attachment_id" uuid null, "extraction_id" uuid null, "ap_vendor_invoice_id" uuid null, "position" int not null default 0, "notes" text null, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create index "freight_order_expenses_ap_idx" on "freight_order_expenses" ("organization_id", "ap_vendor_invoice_id");`);
    this.addSql(`create index "freight_order_expenses_movement_idx" on "freight_order_expenses" ("organization_id", "movement_id");`);
    this.addSql(`create index "freight_order_expenses_vendor_idx" on "freight_order_expenses" ("organization_id", "vendor_id", "status");`);
    this.addSql(`create index "freight_order_expenses_order_idx" on "freight_order_expenses" ("organization_id", "order_id", "kind", "service_date");`);
    this.addSql(`create index "freight_order_expenses_scope_idx" on "freight_order_expenses" ("tenant_id", "organization_id");`);

    this.addSql(`alter table "freight_commission_accruals" add constraint "freight_commission_accruals_basis_check" check ("basis" in ('per_movement', 'per_km', 'per_ton', 'percentage_of_revenue', 'fixed_per_order'));`);
    this.addSql(`alter table "freight_commission_accruals" add constraint "freight_commission_accruals_status_check" check ("status" in ('accrued', 'included', 'paid', 'voided', 'skipped'));`);
    this.addSql(`alter table "freight_commission_accruals" add constraint "freight_commission_accruals_hr_sync_status_check" check ("hr_sync_status" in ('pending', 'created', 'failed', 'skipped'));`);

    this.addSql(`alter table "freight_commission_rules" add constraint "freight_commission_rules_leg_type_check" check ("leg_type" in ('port_to_yard', 'yard_to_warehouse', 'warehouse_to_destination', 'port_to_destination', 'other'));`);
    this.addSql(`alter table "freight_commission_rules" add constraint "freight_commission_rules_basis_check" check ("basis" in ('per_movement', 'per_km', 'per_ton', 'percentage_of_revenue', 'fixed_per_order'));`);

    this.addSql(`alter table "freight_order_expenses" add constraint "freight_order_expenses_kind_check" check ("kind" in ('carrier_freight', 'appointment_slot', 'parking', 'waiting_area', 'yard_storage', 'handling', 'toll', 'other'));`);
    this.addSql(`alter table "freight_order_expenses" add constraint "freight_order_expenses_status_check" check ("status" in ('planned', 'received', 'billed', 'void'));`);
    this.addSql(`alter table "freight_order_expenses" add constraint "freight_order_expenses_service_provider_type_check" check ("service_provider_type" in ('carrier', 'yard', 'parking', 'port', 'other'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "freight_order_expenses" drop constraint if exists "freight_order_expenses_service_provider_type_check";`);
    this.addSql(`alter table "freight_order_expenses" drop constraint if exists "freight_order_expenses_status_check";`);
    this.addSql(`alter table "freight_order_expenses" drop constraint if exists "freight_order_expenses_kind_check";`);
    this.addSql(`alter table "freight_commission_rules" drop constraint if exists "freight_commission_rules_basis_check";`);
    this.addSql(`alter table "freight_commission_rules" drop constraint if exists "freight_commission_rules_leg_type_check";`);
    this.addSql(`alter table "freight_commission_accruals" drop constraint if exists "freight_commission_accruals_hr_sync_status_check";`);
    this.addSql(`alter table "freight_commission_accruals" drop constraint if exists "freight_commission_accruals_status_check";`);
    this.addSql(`alter table "freight_commission_accruals" drop constraint if exists "freight_commission_accruals_basis_check";`);
    this.addSql(`drop table if exists "freight_order_expenses" cascade;`);
    this.addSql(`drop table if exists "freight_commission_rules" cascade;`);
    this.addSql(`drop table if exists "freight_commission_accruals" cascade;`);
  }

}
