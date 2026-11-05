import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

export const ownerId = "11111111-1111-1111-1111-111111111111";
export const otherId = "22222222-2222-2222-2222-222222222222";

// Minimal Supabase query adapter over real PostgreSQL for deck integration tests.
// This exercises the production service and migrations, rather than reimplementing slot logic.
export async function createDeckTestDatabase() {
  const pg = new PGlite();
  await pg.exec(`
    CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY);
    INSERT INTO public.profiles VALUES ('${ownerId}'), ('${otherId}');
  `);
  for (const name of ["20261025_create_decks.sql", "20261025_deck_capacity.sql", "20261104_deck_drafts.sql"]) {
    await pg.exec(await readFile(new URL(`../../Supabase/migrations/${name}`, import.meta.url), "utf8"));
  }
  await pg.exec("GRANT USAGE ON SCHEMA public, auth TO authenticated; GRANT SELECT, INSERT ON public.decks TO authenticated;");

  const database = {
    from(table) {
      if (table !== "decks") throw new Error("Unexpected table");
      let operation = "select", values, columns = "*";
      const filters = [], ordering = [];
      const query = {
        select(value) { columns = value; return query; },
        insert(value) { operation = "insert"; values = value; return query; },
        update(value) { operation = "update"; values = value; return query; },
        delete() { operation = "delete"; return query; },
        eq(key, value) { filters.push([key, value]); return query; },
        order(key) { ordering.push(key); return query; },
        single() { return execute(true); },
        maybeSingle() { return execute(true); },
        then(resolve, reject) { return execute(false).then(resolve, reject); },
      };
      async function execute(single) {
        const params = [];
        const param = (key, value) => {
          params.push(key === "cards" ? JSON.stringify(value) : value);
          return `$${params.length}`;
        };
        let sql;
        if (operation === "insert") {
          const keys = Object.keys(values);
          sql = `INSERT INTO decks (${keys.join(",")}) VALUES (${keys.map((key) => param(key, values[key])).join(",")})`;
        } else {
          sql = operation === "update"
            ? `UPDATE decks SET ${Object.keys(values).map((key) => `${key} = ${param(key, values[key])}`).join(",")}`
            : operation === "delete" ? "DELETE FROM decks" : `SELECT ${columns} FROM decks`;
          if (filters.length) sql += " WHERE " + filters.map(([key, value]) => `${key} = ${param(key, value)}`).join(" AND ");
          if (operation === "select" && ordering.length) sql += " ORDER BY " + ordering.join(",");
        }
        if (operation !== "select") sql += ` RETURNING ${columns}`;
        try {
          const { rows } = await pg.query(sql, params);
          return { data: single ? rows[0] ?? null : rows, error: null };
        } catch (error) {
          return { data: null, error };
        }
      }
      return query;
    },
  };
  return { pg, database };
}
