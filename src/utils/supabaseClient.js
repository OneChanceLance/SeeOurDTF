import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.REACT_APP_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.REACT_APP_SUPABASE_ANON_KEY;

let supabaseClientSingleton = null;
let supabaseWarningLogged = false;

export const getSupabaseClient = () => {
  if (supabaseClientSingleton) {
    return supabaseClientSingleton;
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    if (!supabaseWarningLogged) {
      console.warn(
        "Supabase client is not configured. Set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY in your environment."
      );
      supabaseWarningLogged = true;
    }
    return null;
  }

  supabaseClientSingleton = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });

  return supabaseClientSingleton;
};

export async function fetchSupabaseTable(tableName, options = {}) {
  if (typeof tableName !== "string" || tableName.trim() === "") {
    throw new Error("fetchSupabaseTable requires a non-empty table name string.");
  }

  const {
    select = "*",
    match,
    filters,
    order,
    limit,
  } = options;

  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      "Supabase client is not configured. Ensure REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY are set."
    );
  }

  let queryBuilder = client.from(tableName).select(select);

  if (match && typeof match === "object" && !Array.isArray(match)) {
    queryBuilder = queryBuilder.match(match);
  }

  if (Array.isArray(filters)) {
    filters.forEach((filterArgs) => {
      if (!Array.isArray(filterArgs) || filterArgs.length < 2) {
        return;
      }
      const [column, operator = "eq", value] = filterArgs;
      if (typeof queryBuilder[operator] === "function") {
        queryBuilder = queryBuilder[operator](column, value);
      }
    });
  }

  if (order && typeof order === "object" && order.column) {
    const { column, ascending = true, foreignTable } = order;
    queryBuilder = queryBuilder.order(column, { ascending, foreignTable });
  }

  if (Number.isInteger(limit) && limit > 0) {
    queryBuilder = queryBuilder.limit(limit);
  }

  const { data, error } = await queryBuilder;
  if (error) {
    console.error(`❌ Supabase query failed for '${tableName}':`, error);
    throw error;
  }

  return data || [];
}
