-- Conserva la restricción de contenido no vacío al retirar el texto original.
begin;
do $migration$
declare definition text;
begin
 definition := pg_get_functiondef('public.lc_mutate(jsonb)'::regprocedure);
 if position('message_unsend' in definition)=0 then
   raise exception 'Primero aplica 20260910_conversations.sql';
 end if;
 definition := replace(definition, 'set contenido='''',id_publicacion=null,anulado=true', 'set contenido=''Mensaje anulado'',id_publicacion=null,anulado=true');
 execute definition;
end $migration$;
commit;
