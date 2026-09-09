-- Auth es la fuente de identidad. Replica únicamente el correo confirmado al perfil existente.
begin;
create or replace function public.lc_sync_confirmed_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and nullif(new.email, '') is not null then
    update public.usuarios set correo_electronico = new.email
    where id_usuario = new.id and correo_electronico is distinct from new.email;
  end if;
  return new;
end;
$$;
revoke all on function public.lc_sync_confirmed_email() from public, anon, authenticated;
create or replace trigger lc_sync_confirmed_email
after update of email, email_confirmed_at on auth.users
for each row execute function public.lc_sync_confirmed_email();
-- Corrige perfiles anteriores sin cambiar el correo ni la confirmación en Auth.
update public.usuarios u set correo_electronico = a.email
from auth.users a where u.id_usuario = a.id
and a.email_confirmed_at is not null and nullif(a.email, '') is not null
and u.correo_electronico is distinct from a.email;
commit;
