import { readFile, readdir } from "node:fs/promises";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const a = "00000000-0000-4000-8000-000000000011",
  b = "00000000-0000-4000-8000-000000000012";
let platform;
before(async () => {
  await db.exec(
    "\r\n    create role anon;\r\n    create role authenticated;\r\n    create schema auth;\r\n    create table auth.users(id uuid primary key, email text);\r\n    create function auth.uid() returns uuid language sql stable as\r\n      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;\r\n    grant usage on schema auth to authenticated;\r\n    create schema realtime;\r\n    create table realtime.messages(extension text not null);\r\n    alter table realtime.messages enable row level security;\r\n    grant usage on schema realtime to authenticated;\r\n    grant select, insert on realtime.messages to authenticated;\r\n    create function realtime.topic() returns text language sql stable as\r\n      $$ select current_setting('realtime.topic', true) $$;\r\n    create schema storage;\r\n    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);\r\n    create table storage.objects(name text, bucket_id text);\r\n    alter table storage.objects enable row level security;\r\n    grant usage on schema storage to authenticated;\r\n    grant select, insert, delete on storage.objects to authenticated;\r\n    create function storage.foldername(path text) returns text[] language sql stable as\r\n      $$ select string_to_array(path, '/') $$;\r\n  ",
  );
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  await db.query("insert into auth.users values ($1,$2),($3,$4)", [
    a,
    "audit-a@example.test",
    b,
    "audit-b@example.test",
  ]);
  await as(
    a,
    "insert into courier_accounts(user_id,enabled) values ($1,true)",
    [a],
  );
  platform = await value(
    a,
    "select id from courier_platforms where name='PedidosYa'",
  );
});
after(() => db.close());
async function as(id, sql, p = []) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
    return (await tx.query(sql, p)).rows;
  });
}
async function value(id, sql, p = []) {
  return Object.values((await as(id, sql, p))[0] ?? {})[0];
}
test("turno previsto no cuenta como trabajo, es privado e iniciar dos veces mantiene una sola jornada", async () => {
  const plan = await value(
    a,
    "insert into courier_shift_plans(user_id,platform_id,scheduled_start_at,scheduled_end_at) values ($1,$2,'2026-11-01T18:00:00-05:00','2026-11-01T22:00:00-05:00') returning id",
    [a, platform],
  );
  assert.equal(await value(a, "select count(*) from courier_shifts"), 0);
  assert.deepEqual(await as(b, "select * from courier_shift_plans"), []);
  const shift = await value(
    a,
    "select id from courier_start_planned_shift($1)",
    [plan],
  );
  assert.equal(
    await value(a, "select id from courier_start_planned_shift($1)", [plan]),
    shift,
  );
  assert.equal(await value(a, "select count(*) from courier_shifts"), 1);
  assert.notEqual(
    new Date(
      await value(a, "select started_at from courier_shifts where id=$1", [
        shift,
      ]),
    ).getTime(),
    new Date("2026-11-01T23:00:00Z").getTime(),
  );
  await assert.rejects(as(b, "select courier_start_planned_shift($1)", [plan]));
});
test("confirmar monto reemplaza el anterior, audita cambios y mantiene privacidad", async () => {
  const id = await value(
    a,
    "select id from courier_confirm_daily_earning($1,'2026-11-01',90)",
    [platform],
  );
  assert.equal(
    await value(
      a,
      "select id from courier_confirm_daily_earning($1,'2026-11-01',95)",
      [platform],
    ),
    id,
  );
  assert.equal(
    await value(a, "select count(*) from courier_daily_confirmations"),
    1,
  );
  assert.equal(
    Number(
      await value(
        a,
        "select confirmed_amount from courier_daily_confirmations",
      ),
    ),
    95,
  );
  assert.equal(
    await value(a, "select count(*) from courier_daily_confirmation_history"),
    2,
  );
  assert.deepEqual(
    await as(b, "select * from courier_daily_confirmations"),
    [],
  );
});
test("categoría personal archivada preserva registros y no se usa en movimientos nuevos", async () => {
  const cat = await value(
    a,
    "insert into expense_categories(owner_id,entry_kind,name) values ($1,'expense','Auditoria') returning id",
    [a],
  );
  assert.deepEqual(await as(b, "select * from expense_categories"), []);
  const insert =
    "insert into expenses(owner_id,paid_by,occurred_on,amount,category,description,entry_kind) values ($1,$1,'2026-11-01',5,$2,'Prueba aislada','expense')";
  await as(a, insert, [a, "custom:" + cat]);
  await as(a, "update expense_categories set active=false where id=$1", [cat]);
  assert.equal(await value(a, "select count(*) from expenses"), 1);
  await assert.rejects(as(a, insert, [a, "custom:" + cat]));
});
test("importación repetida no duplica el balance y otra cuenta no puede leerlo", async () => {
  const fp = "a".repeat(64);
  await as(
    a,
    "select courier_import_balance_screenshot($1,'2026-11-02',$2,80,false)",
    [platform, fp],
  );
  await assert.rejects(
    as(
      a,
      "select courier_import_balance_screenshot($1,'2026-11-02',$2,80,false)",
      [platform, fp],
    ),
  );
  assert.deepEqual(
    await as(b, "select * from courier_weekly_balance_snapshots"),
    [],
  );
});

test("ambos integrantes administran categorías compartidas sin acceder a las personales", async () => {
  const code = await value(a, "select issue_invitation()");
  assert.equal(await value(b, "select request_invitation($1)", [code]), true);
  assert.equal(
    await value(a, "select approve_partner($1)", ["audit-b@example.test"]),
    true,
  );
  const home = await value(a, "select id from spaces");
  const cat = await value(
    a,
    "insert into expense_categories(owner_id,space_id,entry_kind,name) values ($1,$2,'expense','Hogar prueba') returning id",
    [a, home],
  );
  assert.equal(
    await value(b, "select name from expense_categories where id=$1", [cat]),
    "Hogar prueba",
  );
  await as(
    b,
    "update expense_categories set name='Hogar renombrado' where id=$1",
    [cat],
  );
  assert.equal(
    await value(a, "select name from expense_categories where id=$1", [cat]),
    "Hogar renombrado",
  );
  await as(
    b,
    "insert into expenses(owner_id,space_id,paid_by,occurred_on,amount,category,description,entry_kind) values ($1,$2,$1,'2026-11-01',3,$3,'Compartido de prueba','expense')",
    [b, home, "custom:" + cat],
  );
  const personal = await value(
    a,
    "insert into expense_categories(owner_id,entry_kind,name) values ($1,'expense','Privada') returning id",
    [a],
  );
  await assert.rejects(
    as(
      b,
      "insert into expenses(owner_id,paid_by,occurred_on,amount,category,description,entry_kind) values ($1,$1,'2026-11-01',3,$2,'Referencia indebida','expense')",
      [b, "custom:" + personal],
    ),
  );
});

test("crear tarea con estado y hora desde el formulario respeta permisos", async () => {
  const id = await value(
    a,
    "insert into tasks(owner_id,space_id,title,priority,status,due_on,due_time,requirements) values ($1,null,'Agenda de prueba','medium','in_progress','2026-11-02','18:25','Materiales') returning id",
    [a],
  );
  assert.equal(
    await value(a, "select status from tasks where id=$1", [id]),
    "in_progress",
  );
  assert.deepEqual(await as(b, "select * from tasks where id=$1", [id]), []);
  const second = await value(
    a,
    "insert into tasks(owner_id,title,priority,status,due_on,due_time,requirements) values ($1,'Otra tarea del día','high','done','2026-11-02','20:00','') returning id",
    [a],
  );
  assert.ok(second);
  assert.equal(
    await value(a, "select count(*) from tasks where due_on='2026-11-02'"),
    2,
  );
  assert.ok(
    await value(a, "select completed_at from tasks where id=$1", [second]),
  );
});

test("compras privadas y compartidas protegen datos y no duplican el gasto", async () => {
  const personal = await value(a,
    "insert into shopping_plans(owner_id,cadence,starts_on,budget) values ($1,'fortnightly','2026-12-01',100) returning id", [a]);
  const item = await value(a,
    "insert into shopping_items(plan_id,title,estimated_amount) values ($1,'Mercado',30) returning id", [personal]);
  assert.deepEqual(await as(b, "select * from shopping_plans where id=$1", [personal]), []);
  assert.deepEqual(await as(b, "select * from shopping_items where id=$1", [item]), []);
  await assert.rejects(as(b, "select purchase_shopping_item($1,25,'food')", [item]));
  const expense = await value(a, "select purchase_shopping_item($1,25,'food')", [item]);
  assert.equal(await value(a, "select purchase_shopping_item($1,25,'food')", [item]), expense);
  assert.equal(await value(a, "select count(*) from expenses where id=$1", [expense]), 1);
  assert.equal(Number(await value(a, "select amount from expenses where id=$1", [expense])), 25);
  assert.deepEqual(await as(b, "select * from expenses where id=$1", [expense]), []);
  const home = await value(a, "select id from spaces");
  const shared = await value(a,
    "insert into shopping_plans(owner_id,space_id,cadence,starts_on,budget) values ($1,$2,'monthly','2026-12-01',80) returning id", [a, home]);
  assert.equal(await value(b, "select budget from shopping_plans where id=$1", [shared]), '80.00');
});

test("bloques, categorías y plantillas conservan los permisos personales y de pareja", async () => {
  const home = await value(a, "select id from spaces");
  const personalCategory = await value(a,
    "insert into planner_categories(owner_id,name) values ($1,'Privada') returning id", [a]);
  const sharedCategory = await value(a,
    "insert into planner_categories(owner_id,space_id,name) values ($1,$2,'Hogar') returning id", [a, home]);
  assert.deepEqual(await as(b, "select id from planner_categories where id=$1", [personalCategory]), []);
  assert.equal(await value(b, "select name from planner_categories where id=$1", [sharedCategory]), 'Hogar');
  const personal = await value(a,
    "insert into planner_entries(owner_id,category_id,title,starts_on,start_time,end_time,recurrence) values ($1,$2,'Estudio','2026-12-12','09:00','10:00','weekly') returning id",
    [a, personalCategory]);
  assert.deepEqual(await as(b, "select id from planner_entries where id=$1", [personal]), []);
  await assert.rejects(as(b,
    "insert into planner_entries(owner_id,category_id,title,starts_on,start_time,end_time) values ($1,$2,'No permitido','2026-12-12','09:00','10:00')",
    [b, personalCategory]));
  const shared = await value(a,
    "insert into planner_entries(owner_id,space_id,category_id,title,starts_on,start_time,end_time) values ($1,$2,$3,'Compras','2026-12-12','11:00','12:00') returning id",
    [a, home, sharedCategory]);
  assert.equal(await value(b, "select title from planner_entries where id=$1", [shared]), 'Compras');
  await as(b, "update planner_entries set title='Compras de ambos' where id=$1", [shared]);
  assert.equal(await value(a, "select title from planner_entries where id=$1", [shared]), 'Compras de ambos');
  await assert.rejects(as(b, "update planner_entries set owner_id=$1 where id=$2", [b, shared]));
  const template = await value(a,
    "insert into planner_entries(owner_id,title,start_time,end_time,is_template) values ($1,'Rutina','08:00','09:00',true) returning id", [a]);
  assert.equal(await value(a, "select starts_on is null from planner_entries where id=$1", [template]), true);
  await assert.rejects(as(a,
    "insert into planner_entries(owner_id,title,starts_on,start_time,end_time) values ($1,'Horas inválidas','2026-12-12','12:00','11:00')", [a]));
});

test("planes y presupuestos separan cuentas personales, pareja y reparto", async () => {
  const home = await value(a, "select id from spaces");
  const personal = await value(a,
    "insert into finance_plans(owner_id,scope,kind,variability,name,expected_amount,frequency,starts_on) values ($1,'personal','income','fixed','Sueldo',1200,'monthly','2026-12-01') returning id", [a]);
  const work = await value(a,
    "insert into finance_plans(owner_id,scope,kind,variability,name,expected_amount,frequency,starts_on) values ($1,'work','income','variable','Reparto',100,'weekly','2026-12-07') returning id", [a]);
  assert.deepEqual(await as(b, "select id from finance_plans where id in ($1,$2)", [personal, work]), []);
  const shared = await value(a,
    "insert into finance_plans(owner_id,space_id,scope,kind,variability,name,expected_amount,frequency,starts_on) values ($1,$2,'shared','expense','fixed','Internet',80,'monthly','2026-12-10') returning id", [a, home]);
  assert.equal(await value(b, "select name from finance_plans where id=$1", [shared]), 'Internet');
  await as(b, "update finance_plans set expected_amount=90 where id=$1", [shared]);
  assert.equal(Number(await value(a, "select expected_amount from finance_plans where id=$1", [shared])), 90);
  await assert.rejects(as(b, "update finance_plans set owner_id=$1 where id=$2", [b, shared]));
  await assert.rejects(as(b,
    "insert into finance_budgets(owner_id,scope,category_key,cadence,limit_amount) values ($1,'personal','food','month',200)", [a]));
  const budget = await value(a,
    "insert into finance_budgets(owner_id,scope,category_key,cadence,limit_amount) values ($1,'personal','food','month',200) returning id", [a]);
  assert.deepEqual(await as(b, "select id from finance_budgets where id=$1", [budget]), []);
  const coupleBudget = await value(a,
    "insert into finance_budgets(owner_id,space_id,scope,category_key,cadence,limit_amount) values ($1,$2,'shared','food','month',300) returning id", [a, home]);
  assert.equal(Number(await value(b, "select limit_amount from finance_budgets where id=$1", [coupleBudget])), 300);
  await assert.rejects(as(a,
    "insert into finance_budgets(owner_id,scope,category_key,cadence,limit_amount) values ($1,'personal','food','month',500)" , [a]));
});

test("pagos de deuda reutilizan gastos y los fondos impiden liberar más de lo apartado", async () => {
  const home = await value(a, "select id from spaces");
  const debt = await value(a,
    "insert into finance_debts(owner_id,scope,creditor,concept,principal_amount,installment_amount,installment_count,first_due_on) values ($1,'personal','Banco','Moto',200,100,2,'2026-12-31') returning id", [a]);
  assert.deepEqual(await as(b, "select id from finance_debts where id=$1", [debt]), []);
  const expense = await value(a,
    "insert into expenses(owner_id,paid_by,occurred_on,amount,category,description,entry_kind) values ($1,$1,'2026-12-11',100,'transport','Cuota moto','expense') returning id", [a]);
  const payment = await value(a,
    "insert into finance_debt_payments(debt_id,expense_id,author_id) values ($1,$2,$3) returning id", [debt, expense, a]);
  assert.deepEqual(await as(b, "select id from finance_debt_payments where id=$1", [payment]), []);
  await assert.rejects(as(a,
    "insert into finance_debt_payments(debt_id,expense_id,author_id) values ($1,$2,$3)", [debt, expense, a]));
  const sharedDebt = await value(a,
    "insert into finance_debts(owner_id,space_id,scope,creditor,concept,principal_amount,installment_amount,installment_count,first_due_on) values ($1,$2,'shared','Tienda','Hogar',100,100,1,'2026-12-31') returning id", [a, home]);
  assert.equal(await value(b, "select concept from finance_debts where id=$1", [sharedDebt]), 'Hogar');
  await assert.rejects(as(b,
    "insert into finance_debt_payments(debt_id,expense_id,author_id) values ($1,$2,$3)", [sharedDebt, expense, b]));
  const fund = await value(a,
    "insert into finance_funds(owner_id,scope,name,target_amount) values ($1,'personal','Mudanza',1000) returning id", [a]);
  assert.deepEqual(await as(b, "select id from finance_funds where id=$1", [fund]), []);
  await as(a, "insert into finance_fund_entries(fund_id,author_id,amount) values ($1,$2,100)", [fund, a]);
  await assert.rejects(as(a, "insert into finance_fund_entries(fund_id,author_id,amount) values ($1,$2,-120)", [fund, a]));
  await as(a, "insert into finance_fund_entries(fund_id,author_id,amount) values ($1,$2,-40)", [fund, a]);
  assert.equal(Number(await value(a, "select sum(amount) from finance_fund_entries where fund_id=$1", [fund])), 60);
  await assert.rejects(as(b, "insert into finance_fund_entries(fund_id,author_id,amount) values ($1,$2,10)", [fund, b]));
});

test("objetivos mensuales preservan la privacidad personal y la edición compartida", async () => {
  const home = await value(a, "select id from spaces");
  const personal = await value(a,
    "insert into finance_monthly_targets(owner_id,scope,month_start,savings_amount) values ($1,'personal','2026-12-01',500) returning id", [a]);
  assert.deepEqual(await as(b, "select id from finance_monthly_targets where id=$1", [personal]), []);
  assert.deepEqual(await as(b, "update finance_monthly_targets set savings_amount=600 where id=$1 returning id", [personal]), []);
  await assert.rejects(as(b,
    "insert into finance_monthly_targets(owner_id,scope,month_start) values ($1,'personal','2027-01-01')", [a]));
  const shared = await value(a,
    "insert into finance_monthly_targets(owner_id,space_id,scope,month_start,savings_amount) values ($1,$2,'shared','2026-12-01',300) returning id", [a, home]);
  assert.equal(Number(await value(b, "select savings_amount from finance_monthly_targets where id=$1", [shared])), 300);
  await as(b, "update finance_monthly_targets set savings_amount=350 where id=$1", [shared]);
  assert.equal(Number(await value(a, "select savings_amount from finance_monthly_targets where id=$1", [shared])), 350);
  await assert.rejects(as(b, "update finance_monthly_targets set owner_id=$1 where id=$2", [b, shared]));
  await assert.rejects(as(a,
    "insert into finance_monthly_targets(owner_id,scope,month_start) values ($1,'personal','2026-12-01')", [a]));
});

test("Metas personales y compartidas respetan el ámbito y el fondo registra cada aporte una sola vez", async () => {
  const home = await value(a, "select id from spaces");
  const fund = await value(a,
    "insert into finance_funds(owner_id,space_id,scope,name,target_amount) values ($1,$2,'shared','Viaje',1000) returning id",
    [a, home]);
  const goal = {
    id: crypto.randomUUID(), title: "Viaje", description: "", kind: "mixed", unit: "soles",
    target_value: 1000, current_value: 0, steps: [{ title: "Reservar", done: false }],
    space_id: home, fund_id: fund,
  };
  const personal = { ...goal, id: crypto.randomUUID(), space_id: null, fund_id: null, current_value: 50 };
  await value(a, "select save_goal($1,null)", [personal]);
  assert.deepEqual(await as(b, "select id from goal_list where id=$1", [personal.id]), []);
  await assert.rejects(as(b, "select save_goal($1,0)", [personal]), /Acceso denegado/);
  await value(a, "select save_goal($1,null)", [goal]);
  await value(b, "select save_goal($1,0,125)", [goal]);
  await assert.rejects(as(b, "select save_goal($1,0,125)", [goal]), /La meta cambió/);
  assert.equal(Number(await value(a, "select current_value from goal_list where id=$1", [goal.id])), 125);
  assert.deepEqual(await as(a, "select author_id from goal_history where goal_id=$1", [goal.id]), [{ author_id: b }]);
  assert.equal(Number(await value(a, "select count(*) from finance_fund_entries where fund_id=$1", [fund])), 1);
  assert.equal(Number(await value(a, "select count(*) from expenses where description='Viaje'")), 0);
  await as(a, "insert into finance_fund_entries(fund_id,author_id,amount) values ($1,$2,-25)", [fund, a]);
  assert.equal(Number(await value(b, "select current_value from goal_list where id=$1", [goal.id])), 100);
});

test("Compras por tienda, cantidades y gasto único, con inventario y menú de pareja", async () => {
  const home = await value(a, "select id from spaces");
  const receipt = crypto.randomUUID();
  const lines = [{ title: "Arroz", unit: "kg", quantity: "2", amount: "8.50" },
    { title: "Leche", unit: "l", quantity: "1", amount: "4.50" }];
  const args = [receipt, home, "Mercado", "2026-01-01", JSON.stringify(lines)];
  const purchase = "select record_purchase($1,$2,$3,$4,$5,'food')";
  await value(a, purchase, args);
  await value(a, purchase, args);
  assert.equal(Number(await value(b, "select amount from expenses where description='Compra · Mercado'")), 13);
  assert.equal(Number(await value(a, "select count(*) from expenses where description='Compra · Mercado'")), 1);
  assert.deepEqual(await value(b, "select lines from shopping_receipts where id=$1", [receipt]), lines);
  const personal = crypto.randomUUID();
  await value(a, purchase, [personal, null, "Tienda", "2026-01-01", JSON.stringify(lines)]);
  assert.deepEqual(await as(b, "select id from shopping_receipts where id=$1", [personal]), []);
  await as(a, "insert into pantry(space_id,owner_id,title,quantity,unit,minimum) values ($1,$2,'Arroz',2,'kg',1)", [home,a]);
  await as(b, "update pantry set quantity=1 where title='Arroz'");
  assert.equal(Number(await value(a, "select quantity from pantry where title='Arroz'")), 1);
  const recipe = await value(b, "insert into recipes(space_id,owner_id,title,ingredients,instructions) values ($1,$2,'Arroz con leche','Arroz','Cocinar') returning id", [home,b]);
  await as(a, "insert into meal_plan(space_id,owner_id,day,meal,recipe_id) values ($1,$2,'2026-01-05','Cena',$3)", [home,a,recipe]);
  assert.equal(await value(b, "select recipe_id from meal_plan where meal='Cena'"), recipe);
  await assert.rejects(as(b, "insert into pantry(space_id,owner_id,title,quantity,unit,minimum) values ($1,$2,'Pan',1,'unidad',0)", [home,a]));
});
