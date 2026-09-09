-- Extensión aditiva: mantiene relaciones y añade acciones privadas de conversación.
begin;
alter table public.mensajes add column if not exists respuesta_a bigint references public.mensajes(id_mensaje) on delete set null;
alter table public.mensajes add column if not exists fijado boolean not null default false;
alter table public.mensajes add column if not exists anulado boolean not null default false;
alter table public.mensajes add column if not exists reacciones jsonb not null default '{}';
do $migration$
declare source text;
begin
 source := pg_get_functiondef('public.lc_snapshot()'::regprocedure);
 source := replace(source, '''postId'',id_publicacion::text) order by fecha_envio', '''postId'',id_publicacion::text,''replyTo'',respuesta_a::text,''pinned'',fijado,''reactions'',reacciones,''unsent'',anulado) order by fecha_envio');
 source := replace(source, '''text'',mensaje,''read''', '''type'',tipo,''text'',mensaje,''read''');
 execute source;
 source := pg_get_functiondef('public.lc_mutate(jsonb)'::regprocedure);
 if position('message_react' in source)=0 then
 source := replace(source, 'elsif exists(select 1 from public.usuarios where id_usuario=target and es_privado) then', 'elsif exists(select 1 from public.seguidores where id_seguidor=actor and id_seguido=target) then null; elsif exists(select 1 from public.usuarios where id_usuario=target and es_privado) then');
 source := replace(source, '  elsif k=''message'' then', $branch$
  elsif k in ('message_react','message_pin','message_unsend') then
    if not exists(select 1 from public.mensajes where id_mensaje=(op->>'id')::bigint and actor in (id_emisor,id_receptor) and public.lc_interact(id_emisor,id_receptor) and not anulado) then raise exception 'Mensaje no disponible.'; end if;
    if k='message_unsend' then
      update public.mensajes set contenido='',id_publicacion=null,anulado=true,reacciones='{}',fijado=false where id_mensaje=(op->>'id')::bigint and id_emisor=actor;
      if not found then raise exception 'Solo puedes anular tus mensajes.'; end if;
    elsif k='message_pin' then
      if jsonb_typeof(op->'value')<>'boolean' then raise exception 'Valor inválido.'; end if;
      update public.mensajes set fijado=(op->>'value')::boolean where id_mensaje=(op->>'id')::bigint;
    else
      if coalesce(op->>'emoji','') not in ('','❤️','😂','😮','😢','👏','🔥') then raise exception 'Reacción inválida.'; end if;
      update public.mensajes set reacciones=case when coalesce(op->>'emoji','')='' then reacciones-actor::text else jsonb_set(reacciones,array[actor::text],to_jsonb(op->>'emoji')) end where id_mensaje=(op->>'id')::bigint;
    end if;
  elsif k='message' then
$branch$);
 source := replace(source, '    insert into public.mensajes(id_emisor,id_receptor,contenido,id_publicacion) values(actor,target,trim(op->>''text''),pid);', $insert$
    if nullif(op->>'replyTo','') is not null and not exists(select 1 from public.mensajes where id_mensaje=(op->>'replyTo')::bigint and not anulado and ((id_emisor=actor and id_receptor=target) or (id_emisor=target and id_receptor=actor))) then raise exception 'No puedes responder a ese mensaje.'; end if;
    insert into public.mensajes(id_emisor,id_receptor,contenido,id_publicacion,respuesta_a) values(actor,target,trim(op->>'text'),pid,nullif(op->>'replyTo','')::bigint);
$insert$);
 execute source;
 end if;
end $migration$;
commit;
