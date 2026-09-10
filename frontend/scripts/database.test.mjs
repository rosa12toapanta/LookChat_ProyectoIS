import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Esquema mínimo equivalente al inspeccionado en Supabase. Todos los datos de esta prueba son efímeros.
const schema = `
create role anon; create role authenticated;
create schema auth; create schema storage;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}');
create table public.usuarios(id_usuario uuid primary key references auth.users(id),nombre_usuario varchar(30) unique not null,correo_electronico text unique,nombre_completo varchar(80),foto_perfil text,biografia varchar(150),es_privado boolean default false,activo boolean default true);
create table public.publicaciones(id_publicacion bigint generated always as identity primary key,id_usuario uuid references usuarios(id_usuario),tipo varchar(10),media_url text,descripcion text,ubicacion varchar(80),eliminada boolean default false,fecha_creacion timestamptz default now());
create table public.comentarios(id_comentario bigint generated always as identity primary key,id_publicacion bigint references publicaciones(id_publicacion),id_usuario uuid references usuarios(id_usuario),contenido text,fecha_creacion timestamptz default now());
create table public.me_gusta(id_reaccion bigint generated always as identity primary key,id_usuario uuid,id_publicacion bigint,unique(id_usuario,id_publicacion));
create table public.guardados(id_usuario uuid,id_publicacion bigint,primary key(id_usuario,id_publicacion));
create table public.seguidores(id_seguidor uuid,id_seguido uuid,primary key(id_seguidor,id_seguido));
create table public.bloqueos(id_bloqueador uuid,id_bloqueado uuid,primary key(id_bloqueador,id_bloqueado));
create table public.solicitudes_seguimiento(id_solicitud bigint generated always as identity primary key,id_emisor uuid,id_receptor uuid,estado text default 'PENDIENTE',fecha_respuesta timestamptz);
create table public.mensajes(id_mensaje bigint generated always as identity primary key,id_emisor uuid,id_receptor uuid,contenido text,fecha_envio timestamptz default now());
create table public.notificaciones(id_notificacion bigint generated always as identity primary key,id_usuario uuid,id_usuario_origen uuid,tipo varchar(30),mensaje varchar(255),id_publicacion bigint,leida boolean default false,fecha_creacion timestamptz default now());
create table public.reportes(id_reporte bigint generated always as identity primary key,id_usuario_reportante uuid,id_publicacion bigint,tipo_reporte text,descripcion text,estado text default 'PENDIENTE',fecha_resolucion timestamptz);
create table public.hashtags(id_hashtag bigint generated always as identity primary key,nombre varchar(100) unique);
create table public.publicacion_hashtag(id_publicacion bigint,id_hashtag bigint,primary key(id_publicacion,id_hashtag));
create table public.etiquetas(id_etiqueta bigint generated always as identity primary key,id_publicacion bigint,id_usuario uuid,unique(id_publicacion,id_usuario));
create table public.compartidos(id_compartido bigint generated always as identity primary key,id_usuario uuid,id_publicacion bigint);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid,name text,bucket_id text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1,'/') $$;
`;
test("BD: migración, privacidad, solicitudes, mensajes, roles y persistencia en PostgreSQL local", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema);
    await db.exec(
      await readFile(
        new URL("../../supabase/migrations/20260908_social.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      "create trigger nuevo after insert on auth.users for each row execute function public.crear_usuario_nuevo();",
    );
    await db.exec(await readFile(new URL('../../supabase/migrations/20260910_conversations.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../../supabase/migrations/20260910_conversations.sql', import.meta.url), 'utf8'));
    await db.exec("alter table public.mensajes add constraint mensajes_contenido_no_vacio check (length(trim(contenido)) > 0)");
    await db.exec(await readFile(new URL('../../supabase/migrations/20260910_unsend_constraint.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../../supabase/migrations/20260911_comment_threads.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../../supabase/migrations/20260911_comment_threads.sql', import.meta.url), 'utf8'));
    for(let i=0;i<2;i++) await db.exec(await readFile(new URL('../../supabase/migrations/20260912_message_media.sql', import.meta.url), 'utf8'));
    const a = "00000000-0000-4000-8000-000000000001",
      b = "00000000-0000-4000-8000-000000000002";
    for (const [id, username] of [
      [a, "ana"],
      [b, "bea"],
    ])
      await db.query(
        "insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)",
        [
          id,
          username + "@example.test",
          JSON.stringify({
            nombre_usuario: username,
            nombre_completo: username,
            fecha_nacimiento: "2000-01-01",
          }),
        ],
      );
    const as = async (id) => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id,
      ]);
      await db.exec("set role authenticated");
    };
    const mutate = async (ops) =>
      db.query("select public.lc_mutate($1::jsonb)", [JSON.stringify(ops)]);
    const snapshot = async () =>
      (await db.query("select public.lc_snapshot() as data")).rows[0].data;
    await as(b);
    await mutate([
      { kind: "privacy", value: true },
      {
        kind: "post",
        text: "#prueba @ana",
        type: "text",
        media: "",
        location: "",
      },
    ]);
    const postId = (await snapshot()).posts[0].id;
    await as(a);
    let state = await snapshot();
    assert.equal(state.posts.length, 0);
    assert.equal(state.users.find((u) => u.id === b).birth, "");
    assert.equal(state.users.find((u) => u.id === a).birth, "2000-01-01");
    await assert.rejects(
      db.query("select correo_electronico from public.usuarios"),
      /permission denied/,
    );
    await assert.rejects(mutate([{ kind: "like", postId }]), /no disponible/);
    await mutate([{ kind: "follow", target: b }]);
    assert.equal((await snapshot()).requests.length, 1);
    await as(b);
    await mutate([{ kind: "accept", target: a }]);
    await as(a);
    assert.equal((await snapshot()).posts.length, 1);
    await mutate([
      { kind: "like", postId },
      { kind: "save", postId },
      { kind: "comment", postId, text: "¡Hola!" },
      { kind: "message", target: b, text: "Compartida", postId },
      { kind: "report", postId, reason: "Prueba" },
    ]);
    state = await snapshot();
    assert.equal(state.posts[0].likes.length, 1);
    assert.equal(state.posts[0].saved.length, 1);
    assert.equal(state.posts[0].comments[0].text, "¡Hola!");
    const parentId=state.posts[0].comments[0].id;
    await mutate([{kind:'comment',postId,text:'Respuesta de prueba',parentId}]);
    await mutate([{kind:'comment_like',postId,id:parentId},{kind:'comment_like',postId,id:parentId}]);
    let thread=(await snapshot()).posts[0].comments;
    assert.equal(thread.at(-1).parentId,parentId);
    assert.deepEqual(thread[0].likes,[a]);
    await assert.rejects(mutate([{kind:'comment',postId,text:'Respuesta inválida',parentId:'999999'}]),/No puedes responder/);
    await mutate([{kind:'delete_comment',postId,id:parentId}]);
    thread=(await snapshot()).posts[0].comments;
    assert.equal(thread[0].parentId,null);
    assert.equal(state.messages.length, 1);
    const messageId = state.messages[0].id;
    await mutate([{kind:'message_react',id:messageId,emoji:'❤️'},{kind:'message_pin',id:messageId,value:true}]);
    assert.equal((await snapshot()).messages[0].reactions[a], '❤️');
    assert.equal((await snapshot()).messages[0].pinned, true);
    await as(b);
    await mutate([{kind:'message',target:a,text:'Respuesta',replyTo:messageId}]);
    assert.equal((await snapshot()).messages.at(-1).replyTo, messageId);
    await assert.rejects(mutate([{kind:'message_unsend',id:messageId}]), /Solo puedes/);
    await mutate([{kind:'privacy',value:false},{kind:'privacy',value:true}]);
    await as(a);
    assert.ok((await snapshot()).users.find(u=>u.id===a).following.includes(b));
    await mutate([{kind:'follow',target:b}]);
    assert.equal((await snapshot()).requests.length, 0);
    await mutate([{kind:'message_unsend',id:messageId}]);
    assert.equal((await snapshot()).messages.find(m=>m.id===messageId).text, 'Mensaje anulado');
    assert.equal((await snapshot()).messages.find(m=>m.id===messageId).unsent, true);
    await assert.rejects(
      mutate([{ kind: "suspend", target: b, value: true }]),
      /administración/,
    );
    await assert.rejects(
      mutate([{ kind: "delete_post", postId }]),
      /No puedes eliminar/,
    );
    await as(b);
    state = await snapshot();
    assert.equal(state.posts[0].saved.length, 0);
    assert.ok(state.notifications.length >= 3);
    // Adjuntos: persistencia, privacidad, reenvío validado y anulación.
    assert.equal(state.messageMedia,true);
    const mediaPath=`${a}/10000000-0000-4000-8000-000000000001.png`;
    await db.exec('reset role');
    await db.query("insert into storage.objects(name,bucket_id) values($1,'lookchat-media')",[mediaPath]);
    await as(a);
    await mutate([{kind:'message',target:b,text:'Imagen',media:mediaPath,mediaType:'image'}]);
    const imageMessage=(await snapshot()).messages.at(-1);
    assert.equal(imageMessage.media,mediaPath);
    const stranger='00000000-0000-4000-8000-000000000003';
    await db.exec('reset role');
    await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,'extra@example.test',$2)",[stranger,JSON.stringify({nombre_usuario:'extra',nombre_completo:'Extra'})]);
    await as(stranger);
    assert.equal((await db.query('select public.lc_media_allowed($1) as allowed',[mediaPath])).rows[0].allowed,false);
    await assert.rejects(mutate([{kind:'message',target:a,text:'Reenviado',forwardId:imageMessage.id}]),/No puedes reenviar/);
    await as(b);
    assert.equal((await db.query('select public.lc_media_allowed($1) as allowed',[mediaPath])).rows[0].allowed,true);
    await assert.rejects(mutate([{kind:'message',target:a,text:'Imagen',media:mediaPath,mediaType:'image'}]),/no te pertenece/);
    await mutate([{kind:'message',target:a,text:'Reenviado',forwardId:imageMessage.id}]);
    assert.equal((await snapshot()).messages.at(-1).media,mediaPath);
    const forwardMessage=(await snapshot()).messages.at(-1);
    await mutate([{kind:'message_unsend',id:forwardMessage.id}]);
    await assert.rejects(mutate([{kind:'message',target:a,text:'Reenviado',forwardId:forwardMessage.id}]),/No puedes reenviar/);
    await mutate([{kind:'message',target:a,text:'Sticker',media:'🥰',mediaType:'sticker'}]);
    assert.equal((await snapshot()).messages.at(-1).media,'🥰');
    await as(a);
    await mutate([{kind:'message_unsend',id:imageMessage.id}]);
    await as(b);
    assert.equal((await db.query('select public.lc_media_allowed($1) as allowed',[mediaPath])).rows[0].allowed,false);
    await mutate([{ kind: "block", target: a }]);
    await as(a);
    assert.equal((await snapshot()).posts.length, 0);
    await assert.rejects(
      mutate([{ kind: "message", target: b, text: "Prohibido" }]),
      /No puedes enviar/,
    );
    await db.exec("reset role");
    await db.query(
      'update auth.users set raw_app_meta_data=\'{"role":"admin"}\' where id=$1',
      [a],
    );
    await as(a);
    assert.equal(
      (await snapshot()).users.find((u) => u.id === a).role,
      "admin",
    );
    await mutate([{ kind: "delete_post", postId }]);
    assert.equal((await snapshot()).posts.length, 0);
  } finally {
    await db.close();
  }
});

