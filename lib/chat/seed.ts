import type { ChatData } from "./types"

// Демо-дані. Пізніше їх замінить завантаження з БД через API.
const t = Date.UTC(2026, 11, 5, 9, 0)

export const seedData: ChatData = {
  users: [
    { id: "u1", name: "Олена Коваль", department: "Планування" },
    { id: "u2", name: "Андрій Шевчук", department: "Виробництво" },
    { id: "u3", name: "Ірина Бондар", department: "Продажі" },
    { id: "u4", name: "Дмитро Ткач", department: "IT" },
  ],
  projects: [
    {
      id: "p1",
      name: "Виробничий план Q1",
      ownerId: "u1",
      members: [
        { userId: "u2", role: "editor" },
        { userId: "u4", role: "viewer" },
      ],
      createdAt: t,
    },
  ],
  chats: [
    {
      id: "c1",
      title: "Завантаження екструдерів",
      ownerId: "u1",
      projectId: "p1",
      shares: [],
      model: "auto",
      createdAt: t,
      updatedAt: t + 60_000,
    },
    {
      id: "c2",
      title: "Залишки плівки ПЕ 50 мкм",
      ownerId: "u1",
      projectId: null,
      shares: [{ userId: "u3", role: "viewer" }],
      model: "claude-sonnet-5-5",
      createdAt: t,
      updatedAt: t + 30_000,
    },
    {
      id: "c3",
      title: "Чернетка листа клієнту",
      ownerId: "u3",
      projectId: null,
      shares: [],
      model: "auto",
      createdAt: t,
      updatedAt: t,
    },
  ],
  messages: [
    {
      id: "m1",
      chatId: "c1",
      role: "user",
      authorId: "u1",
      text: "Яке завантаження екструдерів на наступний тиждень?",
      createdAt: t,
    },
    {
      id: "m2",
      chatId: "c1",
      role: "assistant",
      authorId: "u1",
      model: "claude-sonnet-5-5",
      text: "Демо-відповідь: лінія 1 — 92%, лінія 2 — 78%, лінія 3 — на обслуговуванні.",
      createdAt: t + 5_000,
    },
    {
      id: "m3",
      chatId: "c1",
      role: "user",
      authorId: "u2",
      text: "Лінію 3 повертаємо в середу, врахуйте.",
      createdAt: t + 60_000,
    },
    {
      id: "m4",
      chatId: "c2",
      role: "user",
      authorId: "u1",
      text: "Скільки плівки ПЕ 50 мкм на складі?",
      createdAt: t + 20_000,
    },
    {
      id: "m5",
      chatId: "c2",
      role: "assistant",
      authorId: "u1",
      model: "claude-sonnet-5-5",
      text: "Демо-відповідь. Коли підключимо SAP, тут будуть реальні залишки.",
      createdAt: t + 30_000,
    },
  ],
}
