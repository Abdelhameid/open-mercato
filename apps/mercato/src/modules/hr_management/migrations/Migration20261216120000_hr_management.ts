import { Migration } from '@mikro-orm/migrations';

export class Migration20261216120000_hr_management extends Migration {

  override name = 'Migration20261216120000';

  override up(): void | Promise<void> {
    this.addSql(`alter table "hr_driver_profiles" add "license_issue_date" date null, add "operation_card_number" text null, add "operation_card_issue_date" date null, add "operation_card_expiry" date null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "hr_driver_profiles" drop column "license_issue_date", drop column "operation_card_number", drop column "operation_card_issue_date", drop column "operation_card_expiry";`);
  }

}
