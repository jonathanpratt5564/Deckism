import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

export const ownerId = "11111111-1111-1111-1111-111111111111";
export const otherId = "22222222-2222-2222-2222-222222222222";

// Minimal Supabase query adapter over real PostgreSQL for deck integration tests.
// This exercises the production service and migrations, rather than reimplementing slot logic.
export async function createDeckTestDatabase({ versions = false } = {}) {
  const pg = new PGlite();
  await pg.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE anon;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY);
    INSERT INTO public.profiles VALUES ('${ownerId}'), ('${otherId}');
  `);
  for (const name of ["20261025_create_decks.sql", "20261025_deck_capacity.sql", "20261104_deck_drafts.sql"]) {
    await pg.exec(await readFile(new URL(`../../../Supabase/migrations/${name}`, import.meta.url), "utf8"));
  }
  if (versions) {
    await pg.exec(await readFile(new URL("../../../Supabase/migrations/20261115_deck_versions.sql", import.meta.url), "utf8"));
    await pg.exec("GRANT SELECT ON public.deck_versions TO authenticated;");
  }
  await pg.exec(await readFile(new URL("../../../Supabase/migrations/20261122_deck_settings.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../Supabase/migrations/20261213_deck_slots.sql", import.meta.url), "utf8"));
  await pg.exec("GRANT USAGE ON SCHEMA public, auth TO authenticated; GRANT SELECT, INSERT ON public.decks TO authenticated;");

  const database = {
    async rpc(name, args) {
      if (name !== "restore_deck_version") throw new Error("Unexpected RPC");
      try {
        const { rows } = await pg.query("SELECT * FROM public.restore_deck_version($1, $2, $3)",
          [args.owner_id, args.target_deck_id, args.version_id]);
        return { data: JSON.parse(JSON.stringify(rows)), error: null };
      } catch (error) { return { data: null, error }; }
    },
    from(table) {
      if (table !== "decks" && !(versions && table === "deck_versions")) throw new Error("Unexpected table");
      let operation = "select", values, columns = "*";
      const filters = [], ordering = [];
      const query = {
        select(value) { columns = value; return query; },
        insert(value) { operation = "insert"; values = value; return query; },
        update(value) { operation = "update"; values = value; return query; },
        delete() { operation = "delete"; return query; },
        eq(key, value) { filters.push([key, value]); return query; },
        order(key, { ascending = true } = {}) { ordering.push(`${key} ${ascending ? "ASC" : "DESC"}`); return query; },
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
          sql = `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map((key) => param(key, values[key])).join(",")})`;
        } else {
          sql = operation === "update"
            ? `UPDATE ${table} SET ${Object.keys(values).map((key) => `${key} = ${param(key, values[key])}`).join(",")}`
            : operation === "delete" ? `DELETE FROM ${table}` : `SELECT ${columns} FROM ${table}`;
          if (filters.length) sql += " WHERE " + filters.map(([key, value]) => `${key} = ${param(key, value)}`).join(" AND ");
          if (operation === "select" && ordering.length) sql += " ORDER BY " + ordering.join(",");
        }
        if (operation !== "select") sql += ` RETURNING ${columns}`;
        try {
          const result = await pg.query(sql, params);
          // Supabase returns JSON timestamp strings, whereas PGlite returns Dates.
          const rows = JSON.parse(JSON.stringify(result.rows));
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
