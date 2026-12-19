import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { migrate, PgDatabase } from './db';

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Не задана обязательная переменная окружения ${name}`);
  }
  return value;
}

const categories = [
  ['Электроника', 'Смартфоны, ноутбуки, аудио- и видеотехника'],
  ['Коллекционные вещи', 'Монеты, марки, игрушки и другие коллекционные предметы'],
  ['Искусство', 'Картины, графика, скульптура и предметы декора'],
  ['Спорт и отдых', 'Спортивный инвентарь, велосипеды, туристическое снаряжение'],
  ['Дом и сад', 'Мебель, инструменты, техника для дома и дачи'],
] as const;

async function main() {
  const db = new PgDatabase(required('DATABASE_URL'));
  await migrate(db);

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    await db.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, 'ADMIN')
       ON CONFLICT (email) DO NOTHING`,
      [randomUUID(), process.env.ADMIN_EMAIL, passwordHash, process.env.ADMIN_NAME ?? 'Администратор платформы'],
    );
  }

  for (const [name, description] of categories) {
    await db.query(
      `INSERT INTO categories (id, name, description)
       VALUES ($1, $2, $3)
       ON CONFLICT (name) DO NOTHING`,
      [randomUUID(), name, description],
    );
  }

  console.log('Сидирование завершено');
  await db.close();
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
