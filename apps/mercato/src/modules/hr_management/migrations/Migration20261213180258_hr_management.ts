import { Migration } from '@mikro-orm/migrations';

export class Migration20261213180258_hr_management extends Migration {

  override name = 'Migration20261213180258';

  override up(): void | Promise<void> {
    this.addSql(`alter table "hr_employees" add "name_ar" text null, add "nationality" text null, add "date_of_birth" date null, add "gender" text null, add "marital_status" text null, add "passport_number" text null, add "passport_expiry" date null, add "gosi_registration_number" text null, add "probation_end_date" date null, add "contract_end_date" date null, add "address" text null, add "bank_name" text null, add "salary_note" text null, add "payroll_cycle" text not null default 'monthly';`);
    this.addSql(`alter table "hr_employees" add constraint "hr_employees_gender_check" check ("gender" in ('male', 'female'));`);
    this.addSql(`alter table "hr_employees" add constraint "hr_employees_marital_status_check" check ("marital_status" in ('single', 'married', 'divorced', 'widowed'));`);
    this.addSql(`alter table "hr_employees" add constraint "hr_employees_payroll_cycle_check" check ("payroll_cycle" in ('monthly', 'semi_monthly', 'weekly'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "hr_employees" drop constraint if exists "hr_employees_gender_check";`);
    this.addSql(`alter table "hr_employees" drop constraint if exists "hr_employees_marital_status_check";`);
    this.addSql(`alter table "hr_employees" drop constraint if exists "hr_employees_payroll_cycle_check";`);
    this.addSql(`alter table "hr_employees" drop column "name_ar", drop column "nationality", drop column "date_of_birth", drop column "gender", drop column "marital_status", drop column "passport_number", drop column "passport_expiry", drop column "gosi_registration_number", drop column "probation_end_date", drop column "contract_end_date", drop column "address", drop column "bank_name", drop column "salary_note", drop column "payroll_cycle";`);
  }

}
