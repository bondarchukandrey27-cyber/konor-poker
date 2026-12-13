-- The quota RPC is called only by the server with the Supabase service role.
-- The original migration revoked PUBLIC execution, so explicitly grant the
-- least privilege required by the server. Apply only after reviewing the
-- existing production backup.
grant execute on function public.consume_konor_ai_quota(bigint, integer, integer) to service_role;
