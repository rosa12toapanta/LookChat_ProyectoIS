-- Adjuntos privados, notas de voz y stickers; no elimina mensajes existentes.
begin;
alter table public.mensajes add column if not exists archivo_url text;
alter table public.mensajes add column if not exists tipo_archivo text not null default 'text' check(tipo_archivo in ('text','image','video','audio','sticker'));
create index if not exists mensajes_archivo_idx on public.mensajes(archivo_url) where archivo_url is not null;
update storage.buckets set allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','audio/webm','audio/mp4','audio/ogg'] where id='lookchat-media';
create or replace function public.lc_media_allowed(path text) returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.usuarios where id_usuario=auth.uid() and activo) and
 (path like auth.uid()::text||'/%' or exists(select 1 from public.usuarios where foto_perfil=path and public.lc_interact(auth.uid(),id_usuario))
 or exists(select 1 from public.publicaciones where media_url=path and not eliminada and public.lc_visible(id_usuario))
 or exists(select 1 from public.mensajes where archivo_url=path and not anulado and auth.uid() in (id_emisor,id_receptor) and public.lc_interact(id_emisor,id_receptor)))
$$;
revoke all on function public.lc_media_allowed(text) from public,anon;
grant execute on function public.lc_media_allowed(text) to authenticated;
do $migration$
declare source text; old text;
begin
 source:=pg_get_functiondef('public.lc_snapshot()'::regprocedure);
 if position('messageMedia' in source)=0 then
  old:=source;
  source:=replace(source,'''messages'',coalesce(','''messageMedia'',true,''messages'',coalesce(');
  source:=replace(source,'''unsent'',anulado)', '''unsent'',anulado,''media'',coalesce(archivo_url,''''),''mediaType'',tipo_archivo)');
  if source=old or position('''mediaType''' in source)=0 then raise exception 'Versión inesperada de lc_snapshot';end if;
  execute source;
 end if;
 source:=pg_get_functiondef('public.lc_mutate(jsonb)'::regprocedure);
 if position('archivo_url' in source)=0 then
  source:=replace(source,'anulado=true,reacciones=', 'anulado=true,archivo_url=null,tipo_archivo=''text'',reacciones=');
  old:='    insert into public.mensajes(id_emisor,id_receptor,contenido,id_publicacion,respuesta_a) values(actor,target,trim(op->>''text''),pid,nullif(op->>''replyTo'','''')::bigint);';
  if position(old in source)=0 then raise exception 'Versión inesperada de lc_mutate';end if;
  source:=replace(source,old,$insert$
    if nullif(op->>'forwardId','') is not null then
      if not exists(select 1 from public.mensajes where id_mensaje=(op->>'forwardId')::bigint and actor in(id_emisor,id_receptor) and not anulado and public.lc_interact(id_emisor,id_receptor)) then raise exception 'No puedes reenviar ese mensaje.';end if;
      select op || jsonb_build_object('text',contenido,'media',coalesce(archivo_url,''),'mediaType',tipo_archivo,'postId',id_publicacion::text) into op from public.mensajes where id_mensaje=(op->>'forwardId')::bigint;
      pid:=nullif(op->>'postId','')::bigint;
      if pid is not null and not exists(select 1 from public.publicaciones where id_publicacion=pid and not eliminada and public.lc_visible(id_usuario)) then raise exception 'Publicación no disponible.';end if;
    end if;
    if coalesce(op->>'mediaType','text') not in('text','image','video','audio','sticker') then raise exception 'Tipo de mensaje inválido.';end if;
    if coalesce(op->>'mediaType','text')='text' then
      if coalesce(op->>'media','')<>'' then raise exception 'Archivo inesperado.';end if;
    elsif op->>'mediaType'='sticker' then
      if coalesce(length(op->>'media'),0) not between 1 and 16 or op->>'media' ~ '[[:alnum:]]' then raise exception 'Sticker inválido.';end if;
    else
      if coalesce(op->>'media','') !~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}\.(jpg|png|webp|gif|mp4|webm|m4a|ogg)$' then raise exception 'Ruta de archivo inválida.';end if;
      if nullif(op->>'forwardId','') is null and op->>'media' not like actor::text||'/%' then raise exception 'El archivo no te pertenece.';end if;
      if not exists(select 1 from storage.objects where bucket_id='lookchat-media' and name=op->>'media') then raise exception 'Archivo no disponible.';end if;
    end if;
    insert into public.mensajes(id_emisor,id_receptor,contenido,id_publicacion,respuesta_a,archivo_url,tipo_archivo)
    values(actor,target,trim(op->>'text'),pid,nullif(op->>'replyTo','')::bigint,nullif(op->>'media',''),coalesce(op->>'mediaType','text'));
$insert$);
  execute source;
 end if;
end $migration$;
commit;
