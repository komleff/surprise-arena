// Засеивание 900 фейковых игроков для тестирования
// Запуск: cd /opt/surprise-arena/server && DATABASE_URL=... node ../scripts/seed-production.js
const { Pool } = require("pg");
const crypto = require("crypto");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const prefixes = [
  "Шалтай","Болтай","Яйцеголов","Крепыш","Скорлупка",
  "Бамбук","Омлет","Глазунья","Пашот","Бенедикт",
  "Фаберже","Киндер","Варёный","Сырой","Всмятку",
  "Вкрутую","Хрупкий","Толстяк","Колобок","Снесла",
  "Курица","Страус","Перепёлка","Динозавр","Феникс",
  "Дракон","Грифон","Единорог","Цыплёнок","Петушок",
  "Скорлупа","Желток","Белок","Кокот","Мимоза",
  "Бризоль","Тортилья","Кальмар","Дональд","Гусь",
  "Утка","Индюк","Павлин","Орёл","Фламинго"
];

async function seed() {
  let created = 0;
  for (let i = 0; i < 900; i++) {
    const id = crypto.randomUUID();
    const weight = 100 + Math.floor(Math.random() * 900);
    const league = weight >= 500 ? "surprise" : "growth";
    const name = prefixes[i % prefixes.length] + "_" + String(i).padStart(3, "0");
    await pool.query(
      "INSERT INTO surprise_egg_profiles (id, platform_id, platform_type, display_name, weight, league) VALUES ($1, $2, 'standalone', $3, $4, $5)",
      [id, "bot_" + i, name, weight, league]
    );
    await pool.query("INSERT INTO surprise_ticket_wallets (profile_id) VALUES ($1)", [id]);
    await pool.query("INSERT INTO surprise_shard_wallets (profile_id) VALUES ($1)", [id]);
    created++;
    if (created % 100 === 0) process.stdout.write(created + ".. ");
  }
  console.log("\nСоздано: " + created);
  const { rows } = await pool.query("SELECT count(*) as c FROM surprise_egg_profiles");
  console.log("Всего в БД: " + rows[0].c);
  const { rows: dist } = await pool.query(
    "SELECT league, count(*) as c, min(weight) as min_w, max(weight) as max_w, round(avg(weight)) as avg_w FROM surprise_egg_profiles WHERE platform_id LIKE 'bot_%' GROUP BY league ORDER BY league"
  );
  dist.forEach(function(r) {
    console.log(r.league + ": " + r.c + " шт, масса " + r.min_w + "-" + r.max_w + ", avg " + r.avg_w);
  });
  await pool.end();
}
seed().catch(function(e) { console.error(e); process.exit(1); });
