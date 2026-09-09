import test from "node:test";
import assert from "node:assert/strict";
import {
  socialOperations,
  createSocialService,
} from "../src/api/socialService.js";

const base = () => ({
  users: [
    {
      id: "a",
      name: "Ana",
      username: "ana",
      bio: "",
      birth: "2000-01-01",
      avatar: "",
      following: [],
      blocked: [],
      private: false,
    },
    { id: "b", following: [], blocked: [], private: true },
  ],
  posts: [],
  requests: [],
  messages: [],
  notifications: [],
  reports: [],
});
test("aceptar solicitud genera una orden al destinatario, no suplanta al seguidor", () => {
  const before = base();
  before.requests = [{ from: "b", to: "a" }];
  const after = structuredClone(before);
  after.requests = [];
  after.users[1].following = ["a"];
  assert.deepEqual(socialOperations(before, after, "a"), [
    { kind: "accept", target: "b" },
  ]);
});
test("bloquear genera una sola operación atómica y omite cambios secundarios", () => {
  const before = base();
  before.users[0].following = ["b"];
  before.requests = [{ from: "b", to: "a" }];
  const after = structuredClone(before);
  after.users[0].blocked = ["b"];
  after.users[0].following = [];
  after.requests = [];
  assert.deepEqual(socialOperations(before, after, "a"), [
    { kind: "block", target: "b" },
  ]);
});
test("los avisos inventados por el cliente no se envían a Supabase", () => {
  const before = base(),
    after = base();
  after.notifications = [{ id: "fake", to: "b", from: "a", text: "falso" }];
  assert.deepEqual(socialOperations(before, after, "a"), []);
});
test("fallo remoto rechaza el guardado y no simula éxito", async () => {
  const client = {
    rpc: async () => ({
      error: {
        code: "P0001",
        message: "No puedes interactuar con esta cuenta.",
      },
    }),
  };
  const before = base(),
    after = base();
  after.users[0].following = ["b"];
  await assert.rejects(
    createSocialService(client).save(before, after, "a"),
    /No puedes interactuar/,
  );
});
