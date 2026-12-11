-- Apply before enabling rich question explanations. No page data is modified.
begin;
do $migration$
declare
  definition text;
  old_part text := 'q.value - ''answer'' - ''explanation''';
  new_part text := 'q.value - ''answer'' - ''explanation'' - ''explanationRichText''';
begin
  select pg_catalog.pg_get_functiondef('public.get_page(text,boolean)'::pg_catalog.regprocedure) into definition;
  if position(new_part in definition)>0 then return; end if;
  if position(old_part in definition)=0 or
     (length(definition)-length(replace(definition,old_part,'')))/length(old_part)<>1 then
    raise exception 'get_page tidak cocok dengan aturan yang diharapkan; migrasi dibatalkan.';
  end if;
  execute replace(definition,old_part,new_part);
end;
$migration$;
commit;
