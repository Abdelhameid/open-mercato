import { Migration } from '@mikro-orm/migrations';

export class Migration20261208195547_freight_operations extends Migration {

  override name = 'Migration20261208195547';

  override up(): void | Promise<void> {
    this.addSql(`create table "freight_order_movements" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "order_id" uuid not null, "sequence" int not null, "leg_type" text not null default 'other', "status" text not null default 'planned', "origin" text not null, "destination" text not null, "origin_port_id" uuid null, "origin_snapshot" jsonb null, "destination_port_id" uuid null, "destination_snapshot" jsonb null, "planned_start_at" timestamptz null, "planned_end_at" timestamptz null, "actual_start_at" timestamptz null, "actual_end_at" timestamptz null, "assignment_mode" text not null default 'own_fleet', "vehicle_id" uuid null, "driver_id" uuid null, "vehicle_snapshot" jsonb null, "driver_snapshot" jsonb null, "transport_trip_id" uuid null, "carrier_id" uuid null, "carrier_snapshot" jsonb null, "carrier_driver_name" text null, "carrier_vehicle_plate" text null, "distance_km" numeric(18,2) null, "subcontract_cost_net" numeric(18,4) null, "subcontract_vat_rate" numeric(5,2) null, "carrier_invoice_number" text null, "carrier_ap_invoice_id" uuid null, "freight_revenue_net" numeric(18,4) null, "commission_excluded" boolean not null default false, "pod_document_id" uuid null, "pod_reference" text null, "pod_received_at" timestamptz null, "pod_received_by_name" text null, "notes" text null, "created_by" uuid null, "created_at" timestamptz not null, "updated_at" timestamptz null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "freight_order_movements_sequence_unique_idx" on "freight_order_movements" ("organization_id", "tenant_id", "order_id", "sequence") where deleted_at is null;`);
    this.addSql(`create index "freight_order_movements_carrier_idx" on "freight_order_movements" ("organization_id", "carrier_id", "status");`);
    this.addSql(`create index "freight_order_movements_driver_idx" on "freight_order_movements" ("organization_id", "driver_id", "actual_start_at");`);
    this.addSql(`create index "freight_order_movements_status_idx" on "freight_order_movements" ("organization_id", "status", "planned_start_at");`);
    this.addSql(`create index "freight_order_movements_order_idx" on "freight_order_movements" ("organization_id", "order_id", "sequence");`);
    this.addSql(`create index "freight_order_movements_scope_idx" on "freight_order_movements" ("tenant_id", "organization_id");`);

    this.addSql(`alter table "freight_order_movements" add constraint "freight_order_movements_leg_type_check" check ("leg_type" in ('port_to_yard', 'yard_to_warehouse', 'warehouse_to_destination', 'port_to_destination', 'other'));`);
    this.addSql(`alter table "freight_order_movements" add constraint "freight_order_movements_status_check" check ("status" in ('planned', 'assigned', 'in_transit', 'delivered', 'completed', 'cancelled'));`);
    this.addSql(`alter table "freight_order_movements" add constraint "freight_order_movements_assignment_mode_check" check ("assignment_mode" in ('own_fleet', 'subcontracted'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "freight_order_movements" cascade;`);
  }

}
