-- LookChat: API social sobre las tablas existentes. No borra datos ni crea cuentas.
begin;
create table if not exists public.lc_datos_privados (
  id_usuario uuid primary key references public.usuarios(id_usuario) on delete cascade,
  fecha_nacimiento date
);
alter table public.lc_datos_privados enable row level security;
alter table public.publicaciones add column if not exists texto_alternativo text;
alter table public.mensajes add column if not exists id_publicacion bigint references public.publicaciones(id_publicacion);

-- El cumpleaños permanece separado del perfil visible. La fecha se valida también en el servidor.
create or replace function public.lc_fecha(value text) returns date language plpgsql set search_path = '' as $$
declare d date;
begin
  if value is null or value = '' then return null; end if;
  d := value::date;
  if d > (current_date - interval '13 years')::date or d < (current_date - interval '120 years')::date then
    raise exception 'Revisa tu fecha de nacimiento. Edad permitida: 13 a 120 años.';
  end if;
  return d;
end $$;
create or replace function public.crear_usuario_nuevo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.usuarios(id_usuario,nombre_usuario,correo_electronico,nombre_completo)
  values(new.id,lower(coalesce(nullif(new.raw_user_meta_data->>'nombre_usuario',''),'usuario_'||substr(new.id::text,1,8))),nullif(new.email,''),new.raw_user_meta_data->>'nombre_completo');
  insert into public.lc_datos_privados values(new.id,public.lc_fecha(new.raw_user_meta_data->>'fecha_nacimiento'));
  return new;
end $$;
-- Recupera las fechas ya guardadas por el frontend sin fallar por metadata antigua inválida.
do $$ declare r record; begin
  for r in select u.id, u.raw_user_meta_data->>'fecha_nacimiento' birth from auth.users u join public.usuarios p on p.id_usuario=u.id loop
    begin
      insert into public.lc_datos_privados values(r.id,public.lc_fecha(r.birth)) on conflict do nothing;
    exception when others then
      insert into public.lc_datos_privados(id_usuario) values(r.id) on conflict do nothing;
    end;
  end loop;
end $$;
-- Helpers internos: no aceptan roles del navegador ni consultan user_metadata para permisos.
create or replace function public.lc_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select raw_app_meta_data->>'role'='admin' from auth.users where id=auth.uid()),false)
$$;
create or replace function public.lc_interact(a uuid,b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.usuarios where id_usuario=a and activo)
    and exists(select 1 from public.usuarios where id_usuario=b and activo)
    and not exists(select 1 from public.bloqueos where (id_bloqueador=a and id_bloqueado=b) or (id_bloqueador=b and id_bloqueado=a))
$$;
create or replace function public.lc_visible(owner_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.lc_admin() or (public.lc_interact(auth.uid(),owner_id) and
    (owner_id=auth.uid() or exists(select 1 from public.usuarios where id_usuario=owner_id and not es_privado)
     or exists(select 1 from public.seguidores where id_seguidor=auth.uid() and id_seguido=owner_id)))
$$;
create or replace function public.lc_notify(target uuid,kind text,body text,post_id bigint default null) returns void language plpgsql security definer set search_path = '' as $$
begin
 if target<>auth.uid() and public.lc_interact(auth.uid(),target) then
  insert into public.notificaciones(id_usuario,id_usuario_origen,tipo,mensaje,id_publicacion) values(target,auth.uid(),kind,left(body,255),post_id);
 end if;
end $$;

-- Devuelve únicamente datos que la sesión puede ver. Correos y cumpleaños ajenos no salen de la BD.
create or replace function public.lc_snapshot() returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); result jsonb;
begin
 if actor is null then raise exception 'Debes iniciar sesión.'; end if;
 if not exists(select 1 from public.usuarios where id_usuario=actor and activo) then raise exception 'Esta cuenta no está activa.'; end if;
 select jsonb_build_object(
 'users',coalesce((select jsonb_agg(jsonb_build_object(
  'id',u.id_usuario,'username',u.nombre_usuario,'name',coalesce(u.nombre_completo,u.nombre_usuario),'bio',coalesce(u.biografia,''),'avatar',coalesce(u.foto_perfil,''),
  'private',u.es_privado,'suspended',not u.activo,'role',case when u.id_usuario=actor and public.lc_admin() then 'admin' else 'user' end,
  'birth',case when u.id_usuario=actor then (select fecha_nacimiento::text from public.lc_datos_privados where id_usuario=actor) else '' end,
  'following',coalesce((select jsonb_agg(id_seguido) from public.seguidores where id_seguidor=u.id_usuario),'[]'::jsonb),
  'blocked',coalesce((select jsonb_agg(id_bloqueado) from public.bloqueos where id_bloqueador=u.id_usuario and (id_bloqueador=actor or id_bloqueado=actor)),'[]'::jsonb)
 )) from public.usuarios u),'[]'::jsonb),
 'posts',coalesce((select jsonb_agg(jsonb_build_object(
  'id',p.id_publicacion::text,'userId',p.id_usuario,'text',coalesce(p.descripcion,''),'type',case p.tipo when 'IMAGEN' then 'image' when 'VIDEO' then 'video' else 'text' end,
  'media',coalesce(p.media_url,''),'alt',coalesce(p.texto_alternativo,''),'location',coalesce(p.ubicacion,''),'date',p.fecha_creacion,
  'likes',coalesce((select jsonb_agg(id_usuario) from public.me_gusta where id_publicacion=p.id_publicacion),'[]'::jsonb),
  'saved',coalesce((select jsonb_agg(id_usuario) from public.guardados where id_publicacion=p.id_publicacion and id_usuario=actor),'[]'::jsonb),
  'comments',coalesce((select jsonb_agg(jsonb_build_object('id',c.id_comentario::text,'userId',c.id_usuario,'text',c.contenido) order by c.fecha_creacion) from public.comentarios c where c.id_publicacion=p.id_publicacion and public.lc_interact(actor,c.id_usuario)),'[]'::jsonb)
 ) order by p.fecha_creacion desc) from public.publicaciones p where not p.eliminada and public.lc_visible(p.id_usuario)),'[]'::jsonb),
 'messages',coalesce((select jsonb_agg(jsonb_build_object('id',id_mensaje::text,'from',id_emisor,'to',id_receptor,'text',contenido,'date',fecha_envio,'postId',id_publicacion::text) order by fecha_envio) from public.mensajes where (id_emisor=actor or id_receptor=actor) and public.lc_interact(id_emisor,id_receptor)),'[]'::jsonb),
 'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',id_notificacion::text,'from',id_usuario_origen,'to',id_usuario,'text',mensaje,'read',leida,'postId',id_publicacion::text) order by fecha_creacion desc) from public.notificaciones where id_usuario=actor and public.lc_interact(actor,id_usuario_origen)),'[]'::jsonb),
 'requests',coalesce((select jsonb_agg(jsonb_build_object('from',id_emisor,'to',id_receptor)) from public.solicitudes_seguimiento where estado='PENDIENTE' and (id_emisor=actor or id_receptor=actor) and public.lc_interact(id_emisor,id_receptor)),'[]'::jsonb),
 'reports',coalesce((select jsonb_agg(jsonb_build_object('id',id_reporte::text,'postId',id_publicacion::text,'by',id_usuario_reportante,'reason',coalesce(descripcion,tipo_reporte),'status',case estado when 'PENDIENTE' then 'Pendiente' when 'RECHAZADO' then 'Desestimado' else 'Contenido eliminado' end)) from public.reportes where id_usuario_reportante=actor or public.lc_admin()),'[]'::jsonb)
 ) into result;
 return result;
end $$;

-- Una transacción por interacción: la identidad proviene del JWT y cada operación valida su propietario.
create or replace function public.lc_mutate(operations jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); op jsonb; k text; target uuid; pid bigint; owner_id uuid; new_id bigint; tag text; tag_id bigint;
begin
 if actor is null or not exists(select 1 from public.usuarios where id_usuario=actor and activo) then raise exception 'Debes iniciar sesión con una cuenta activa.'; end if;
 if jsonb_typeof(operations)<>'array' or jsonb_array_length(operations)>100 then raise exception 'Operación inválida.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 for op in select value from jsonb_array_elements(operations) loop
  k:=op->>'kind'; target:=nullif(op->>'target','')::uuid; pid:=nullif(op->>'postId','')::bigint;
  if pid is not null then
    select id_usuario into owner_id from public.publicaciones where id_publicacion=pid and not eliminada;
    if owner_id is null or not public.lc_visible(owner_id) then raise exception 'Publicación no disponible.'; end if;
  end if;
  if k='profile' then
    if length(trim(op->>'name')) not between 1 and 80 or (op->>'username') !~ '^[a-z0-9._]{3,30}$' or length(op->>'bio')>150 then raise exception 'Revisa los datos del perfil.'; end if;
    if nullif(op->>'avatar','') is not null and op->>'avatar' not like actor::text||'/%' then raise exception 'Imagen de perfil no válida.'; end if;
    update public.usuarios set nombre_completo=op->>'name',nombre_usuario=op->>'username',biografia=op->>'bio',foto_perfil=nullif(op->>'avatar','') where id_usuario=actor;
    insert into public.lc_datos_privados values(actor,public.lc_fecha(op->>'birth')) on conflict(id_usuario) do update set fecha_nacimiento=excluded.fecha_nacimiento;
  elsif k='privacy' then
    update public.usuarios set es_privado=(op->>'value')::boolean where id_usuario=actor;
    if not (op->>'value')::boolean then
      insert into public.seguidores(id_seguidor,id_seguido) select id_emisor,actor from public.solicitudes_seguimiento where id_receptor=actor and estado='PENDIENTE' and public.lc_interact(actor,id_emisor) on conflict do nothing;
      update public.solicitudes_seguimiento set estado='ACEPTADA',fecha_respuesta=now() where id_receptor=actor and estado='PENDIENTE';
    end if;
  elsif k in ('block','unblock') then
    if target=actor then raise exception 'No puedes bloquearte.'; end if;
    if k='block' then
      insert into public.bloqueos(id_bloqueador,id_bloqueado) values(actor,target) on conflict do nothing;
      delete from public.seguidores where (id_seguidor=actor and id_seguido=target) or (id_seguidor=target and id_seguido=actor);
      update public.solicitudes_seguimiento set estado='CANCELADA',fecha_respuesta=now() where estado='PENDIENTE' and ((id_emisor=actor and id_receptor=target) or (id_emisor=target and id_receptor=actor));
    else delete from public.bloqueos where id_bloqueador=actor and id_bloqueado=target; end if;
  elsif k in ('follow','unfollow','request','cancel_request','accept','reject') then
    if target=actor or not public.lc_interact(actor,target) then raise exception 'No puedes interactuar con esta cuenta.'; end if;
    if k='unfollow' then delete from public.seguidores where id_seguidor=actor and id_seguido=target;
    elsif k='cancel_request' then update public.solicitudes_seguimiento set estado='CANCELADA',fecha_respuesta=now() where id_emisor=actor and id_receptor=target and estado='PENDIENTE';
    elsif k in ('accept','reject') then
      update public.solicitudes_seguimiento set estado=case k when 'accept' then 'ACEPTADA' else 'RECHAZADA' end,fecha_respuesta=now() where id_emisor=target and id_receptor=actor and estado='PENDIENTE';
      if found and k='accept' then
        insert into public.seguidores(id_seguidor,id_seguido) values(target,actor) on conflict do nothing;
        perform public.lc_notify(target,'SEGUIDOR','aceptó tu solicitud de seguimiento.');
      end if;
    elsif exists(select 1 from public.usuarios where id_usuario=target and es_privado) then
      if not exists(select 1 from public.solicitudes_seguimiento where id_emisor=actor and id_receptor=target and estado='PENDIENTE') then
        insert into public.solicitudes_seguimiento(id_emisor,id_receptor) values(actor,target);
        perform public.lc_notify(target,'SOLICITUD_SEGUIMIENTO','solicitó seguirte.');
      end if;
    else
      insert into public.seguidores(id_seguidor,id_seguido) values(actor,target) on conflict do nothing;
      if found then perform public.lc_notify(target,'SEGUIDOR','comenzó a seguirte.'); end if;
    end if;
  elsif k='post' then
    if length(coalesce(op->>'text',''))>2200 or (trim(coalesce(op->>'text',''))='' and coalesce(op->>'media','')='') then raise exception 'Añade contenido a la publicación.'; end if;
    if nullif(op->>'media','') is not null and op->>'media' not like actor::text||'/%' then raise exception 'Archivo no válido.'; end if;
    insert into public.publicaciones(id_usuario,tipo,media_url,descripcion,ubicacion,texto_alternativo) values(actor,case op->>'type' when 'image' then 'IMAGEN' when 'video' then 'VIDEO' else 'TEXTO' end,nullif(op->>'media',''),op->>'text',left(op->>'location',80),left(op->>'alt',250)) returning id_publicacion into new_id;
    for tag in select distinct lower(m[1]) from regexp_matches(op->>'text','#([[:alnum:]_]+)','g') m loop
      insert into public.hashtags(nombre) values(left(tag,100)) on conflict(nombre) do update set nombre=excluded.nombre returning id_hashtag into tag_id;
      insert into public.publicacion_hashtag values(new_id,tag_id) on conflict do nothing;
    end loop;
    for target in select u.id_usuario from public.usuarios u where lower(u.nombre_usuario) in (select lower(m[1]) from regexp_matches(op->>'text','@([a-zA-Z0-9._]+)','g') m) and public.lc_interact(actor,u.id_usuario) loop
      insert into public.etiquetas(id_publicacion,id_usuario) values(new_id,target) on conflict do nothing;
      perform public.lc_notify(target,'ETIQUETA','te etiquetó en una publicación.',new_id);
    end loop;
  elsif k='delete_post' then
    if owner_id<>actor and not public.lc_admin() then raise exception 'No puedes eliminar esta publicación.'; end if;
    update public.publicaciones set eliminada=true where id_publicacion=pid;
    if public.lc_admin() then update public.reportes set estado='RESUELTO',fecha_resolucion=now() where id_publicacion=pid; end if;
  elsif k in ('like','unlike','save','unsave','comment','delete_comment','report') then
    if pid is null then raise exception 'Falta la publicación.'; end if;
    if k='like' then
      insert into public.me_gusta(id_usuario,id_publicacion) values(actor,pid) on conflict do nothing;
      if found then perform public.lc_notify(owner_id,'ME_GUSTA','indicó que le gusta tu publicación.',pid); end if;
    elsif k='unlike' then delete from public.me_gusta where id_usuario=actor and id_publicacion=pid;
    elsif k='save' then insert into public.guardados(id_usuario,id_publicacion) values(actor,pid) on conflict do nothing;
    elsif k='unsave' then delete from public.guardados where id_usuario=actor and id_publicacion=pid;
    elsif k='comment' then
      if length(trim(op->>'text')) not between 1 and 500 then raise exception 'Comentario no válido.'; end if;
      insert into public.comentarios(id_usuario,id_publicacion,contenido) values(actor,pid,trim(op->>'text'));
      perform public.lc_notify(owner_id,'COMENTARIO','comentó tu publicación.',pid);
    elsif k='delete_comment' then
      delete from public.comentarios where id_comentario=(op->>'id')::bigint and id_publicacion=pid and (id_usuario=actor or owner_id=actor or public.lc_admin());
    else
      if not exists(select 1 from public.reportes where id_usuario_reportante=actor and id_publicacion=pid and estado='PENDIENTE') then
        insert into public.reportes(id_usuario_reportante,id_publicacion,tipo_reporte,descripcion) values(actor,pid,'OTRO',left(op->>'reason',500));
      end if;
    end if;
  elsif k='message' then
    if target=actor or not public.lc_interact(actor,target) then raise exception 'No puedes enviar mensajes a esta cuenta.'; end if;
    if length(trim(op->>'text')) not between 1 and 2000 then raise exception 'Mensaje no válido.'; end if;
    insert into public.mensajes(id_emisor,id_receptor,contenido,id_publicacion) values(actor,target,trim(op->>'text'),pid);
    if pid is not null then insert into public.compartidos(id_usuario,id_publicacion) values(actor,pid); end if;
    perform public.lc_notify(target,'MENSAJE','te envió un mensaje.',pid);
  elsif k='read' then update public.notificaciones set leida=true where id_usuario=actor and id_notificacion=(op->>'id')::bigint;
  elsif k='suspend' then
    if not public.lc_admin() or target=actor then raise exception 'Acción reservada para administración.'; end if;
    update public.usuarios set activo=not (op->>'value')::boolean where id_usuario=target;
  elsif k='dismiss_report' then
    if not public.lc_admin() then raise exception 'Acción reservada para administración.'; end if;
    update public.reportes set estado='RECHAZADO',fecha_resolucion=now() where id_reporte=(op->>'id')::bigint;
  else raise exception 'Operación desconocida: %',k;
  end if;
 end loop;
end $$;

-- Los clientes acceden mediante las funciones validadas; las tablas conservan RLS y sus datos.
revoke all on public.usuarios,public.publicaciones,public.comentarios,public.me_gusta,public.guardados,public.seguidores,public.solicitudes_seguimiento,public.bloqueos,public.mensajes,public.notificaciones,public.reportes,public.hashtags,public.publicacion_hashtag,public.etiquetas,public.compartidos,public.lc_datos_privados from anon,authenticated;
revoke all on function public.lc_fecha(text),public.lc_admin(),public.lc_interact(uuid,uuid),public.lc_visible(uuid),public.lc_notify(uuid,text,text,bigint),public.lc_snapshot(),public.lc_mutate(jsonb) from public,anon,authenticated;
grant execute on function public.lc_snapshot(),public.lc_mutate(jsonb) to authenticated;

-- Solo se firman archivos pertenecientes al usuario o asociados a contenido visible.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('lookchat-media','lookchat-media',false,2097152,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']) on conflict(id) do nothing;
create or replace function public.lc_media_allowed(path text) returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.usuarios where id_usuario=auth.uid() and activo) and
 (path like auth.uid()::text||'/%' or exists(select 1 from public.usuarios where foto_perfil=path and public.lc_interact(auth.uid(),id_usuario))
 or exists(select 1 from public.publicaciones where media_url=path and not eliminada and public.lc_visible(id_usuario)))
$$;
revoke all on function public.lc_media_allowed(text) from public,anon;
grant execute on function public.lc_media_allowed(text) to authenticated;
create policy "lc_media_read" on storage.objects for select to authenticated using(bucket_id='lookchat-media' and public.lc_media_allowed(name));
create policy "lc_media_upload" on storage.objects for insert to authenticated with check(bucket_id='lookchat-media' and (storage.foldername(name))[1]=auth.uid()::text);
commit;
