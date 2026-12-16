import { Migration } from '@mikro-orm/migrations';

export class Migration20261216121000_saudi_localization extends Migration {

  override name = 'Migration20261216121000';

  override up(): void | Promise<void> {
    this.addSql(`update "currencies" set "is_base" = ("code" = 'SAR'), "updated_at" = now() where "code" in ('USD', 'SAR') and "deleted_at" is null and exists (select 1 from "currencies" "base" where "base"."organization_id" = "currencies"."organization_id" and "base"."tenant_id" = "currencies"."tenant_id" and "base"."code" = 'USD' and "base"."is_base" = true and "base"."deleted_at" is null) and exists (select 1 from "currencies" "sar" where "sar"."organization_id" = "currencies"."organization_id" and "sar"."tenant_id" = "currencies"."tenant_id" and "sar"."code" = 'SAR' and "sar"."deleted_at" is null);`);
    this.addSql(`update "catalog_price_kinds" set "currency_code" = 'SAR', "updated_at" = now() where "code" in ('regular', 'sale') and "currency_code" = 'USD' and "deleted_at" is null;`);
  }

}
