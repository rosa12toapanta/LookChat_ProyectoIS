-- Respuestas y Me gusta de comentarios; mantiene las filas y permisos actuales.
begin;
alter table public.comentarios add column if not exists respuesta_a bigint references public.comentarios(id_comentario) on delete set null;
alter table public.comentarios add column if not exists me_gusta uuid[] not null default '{}';
create index if not exists lc_comentario_respuesta_idx on public.comentarios(respuesta_a);
do $migration$
declare source text;
begin
 source := pg_get_functiondef('public.lc_snapshot()'::regprocedure);
 if position('c.respuesta_a' in source)=0 then
   source := replace(source, '''text'',c.contenido)', '''text'',c.contenido,''parentId'',c.respuesta_a::text,''date'',c.fecha_creacion,''likes'',to_jsonb(c.me_gusta))');
   if position('c.respuesta_a' in source)=0 then raise exception 'Contrato snapshot inesperado'; end if;
   execute source;
 end if;
 source := pg_get_functiondef('public.lc_mutate(jsonb)'::regprocedure);
 if position('comment_like' in source)=0 then
   source := replace(source, '  elsif k=''message'' then', $branch$
  elsif k in ('comment_like','comment_unlike') then
    if pid is null or not exists(select 1 from public.comentarios where id_comentario=(op->>'id')::bigint and id_publicacion=pid and public.lc_interact(actor,id_usuario)) then raise exception 'Comentario no disponible.'; end if;
    update public.comentarios set me_gusta=case when k='comment_unlike' then array_remove(me_gusta,actor) when actor=any(me_gusta) then me_gusta else array_append(me_gusta,actor) end where id_comentario=(op->>'id')::bigint;
  elsif k='message' then
$branch$);
   source := replace(source, '      insert into public.comentarios(id_usuario,id_publicacion,contenido) values(actor,pid,trim(op->>''text''));', $insert$
      if nullif(op->>'parentId','') is not null and not exists(select 1 from public.comentarios where id_comentario=(op->>'parentId')::bigint and id_publicacion=pid and public.lc_interact(actor,id_usuario)) then raise exception 'No puedes responder a ese comentario.'; end if;
      insert into public.comentarios(id_usuario,id_publicacion,contenido,respuesta_a) values(actor,pid,trim(op->>'text'),nullif(op->>'parentId','')::bigint);
      if nullif(op->>'parentId','') is not null then
        select id_usuario into target from public.comentarios where id_comentario=(op->>'parentId')::bigint;
        if target<>owner_id then perform public.lc_notify(target,'COMENTARIO','respondió a tu comentario.',pid); end if;
      end if;
$insert$);
   if position('comment_like' in source)=0 or position('No puedes responder a ese comentario.' in source)=0 then raise exception 'Contrato mutate inesperado'; end if;
   execute source;
 end if;
end $migration$;
commit;
