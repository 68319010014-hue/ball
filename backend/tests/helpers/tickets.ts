import { createLocation, createUser, firstCategoryId } from './db.js';
import { api, bearer, login } from './http.js';

/** สร้างผู้เล่นครบทุก role + ล็อกอินให้ พร้อมข้อมูลหลักขั้นต่ำสำหรับสร้าง ticket */
export async function setupWorld() {
  const [user, otherUser, tech, otherTech, admin] = await Promise.all([
    createUser('user'),
    createUser('user'),
    createUser('technician'),
    createUser('technician'),
    createUser('admin'),
  ]);
  const t = {
    user: (await login(user.email)).token,
    otherUser: (await login(otherUser.email)).token,
    tech: (await login(tech.email)).token,
    otherTech: (await login(otherTech.email)).token,
    admin: (await login(admin.email)).token,
  };
  return {
    users: { user, otherUser, tech, otherTech, admin },
    tokens: t,
    locationId: await createLocation(),
    categoryId: await firstCategoryId(),
  };
}

export type World = Awaited<ReturnType<typeof setupWorld>>;

export async function createTicket(world: World, overrides: Record<string, unknown> = {}) {
  const res = await api()
    .post('/api/v1/tickets')
    .set(bearer(world.tokens.user))
    .send({
      title: 'เครื่องคอมพิวเตอร์เปิดไม่ติด',
      description: 'กดปุ่ม power แล้วไม่มีไฟขึ้น',
      categoryId: world.categoryId,
      locationId: world.locationId,
      impact: 'medium',
      urgency: 'high',
      ...overrides,
    });
  if (res.status !== 201)
    throw new Error(`createTicket failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: string; ticketNo: string; priority: string; status: string };
}

export const act = (token: string, id: string, action: string, body: object = {}) =>
  api().post(`/api/v1/tickets/${id}/${action}`).set(bearer(token)).send(body);
