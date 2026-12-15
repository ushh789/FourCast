/**
 * Demo data for presentations: realistic people, categories, events around "today",
 * registrations and a believable activity history for the admin charts.
 *
 *   npm run db:seed:demo            re-creates the demo users and everything they own
 *   npm run db:seed:demo -- --reset ALSO wipes every other event, category and registration
 *
 * Every demo account uses the password below, e.g. admin@fourcast-demo.com (admin).
 */
import { PrismaClient } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as dotenv from 'dotenv';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';

dotenv.config();

// Joi only accepts real TLDs, so `.demo` would not be able to log in.
const DEMO_DOMAIN = '@fourcast-demo.com';
const LEGACY_DOMAINS = ['@fourcast.demo'];
const DEMO_PASSWORD = 'Demo123!';
const DAY = 24 * 60 * 60 * 1000;

const adapter = new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` });
const prisma = new PrismaClient({ adapter });

// Deterministic PRNG so every run produces the same demo.
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(2026);
const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
const shuffle = <T>(arr: T[]) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1000&q=75`;
const BANNERS = [
  '1492684223066-81342ee5ff30', // 0 confetti party
  '1540575467063-178a50c2df87', // 1 conference crowd
  '1511578314322-379afb476865', // 2 event hall
  '1505373877841-8d25f7d46678', // 3 keynote
  '1514525253161-7a46d19cd819', // 4 festival lights
  '1531058020387-3be344556be6', // 5 meetup
  '1523580494863-6f3031224c94', // 6 workshop
  '1470229722913-7c0e2dbbafd3', // 7 live concert
  '1556761175-5973dc0f32e7', // 8 casual talk
  '1519671482749-fd09be7ccebf', // 9 networking
  '1475721027785-f74eccf877e2', // 10 speaker
  '1429962714451-bb934ecdc4ec', // 11 crowd
].map(photo);

const CITIES = {
  Kyiv: { lat: 50.4501, lng: 30.5234, country: 'Ukraine' },
  Lviv: { lat: 49.8397, lng: 24.0297, country: 'Ukraine' },
  Odesa: { lat: 46.4825, lng: 30.7233, country: 'Ukraine' },
  Kharkiv: { lat: 49.9935, lng: 36.2304, country: 'Ukraine' },
  Dnipro: { lat: 48.4647, lng: 35.0462, country: 'Ukraine' },
  Warsaw: { lat: 52.2297, lng: 21.0122, country: 'Poland' },
  Berlin: { lat: 52.52, lng: 13.405, country: 'Germany' },
  Prague: { lat: 50.0755, lng: 14.4378, country: 'Czechia' },
} as const;
type CityName = keyof typeof CITIES;

const PEOPLE: [string, string, number][] = [
  // first name, last name, days since sign-up
  ['Yurii', 'Flys', 58],
  ['Maria', 'Shevchenko', 47],
  ['Andrii', 'Bondarenko', 41],
  ['Olena', 'Tkachenko', 36],
  ['Dmytro', 'Melnyk', 29],
  ['Iryna', 'Kravchenko', 22],
  ['Taras', 'Moroz', 13],
  ['Sofiia', 'Lysenko', 12],
  ['Bohdan', 'Savchenko', 10],
  ['Kateryna', 'Polishchuk', 8],
  ['Yaroslav', 'Kovalenko', 6],
  ['Nadiia', 'Rudenko', 5],
  ['Vitalii', 'Hrytsenko', 3],
  ['Anna', 'Marchenko', 2],
  ['Maksym', 'Oliinyk', 1],
  ['Daryna', 'Zinchenko', 0],
];

const CATEGORIES = [
  ['Technology', 'Meetups, conferences and hackathons for builders'],
  ['Business', 'Networking, startups and growth'],
  ['Design', 'UX, product and visual design'],
  ['Music', 'Concerts, festivals and DJ nights'],
  ['Health & Wellness', 'Mindfulness, fitness and healthy living'],
  ['Education', 'Workshops, lectures and bootcamps'],
  ['Sports', 'Runs, tournaments and outdoor activities'],
  ['Food & Drink', 'Tastings, street food and chef evenings'],
] as const;
type CategoryName = (typeof CATEGORIES)[number][0];

// [title, category, city, venue, dayOffset, startHour, durationHours, banner, description]
type Row = [string, CategoryName, CityName, string, number, number, number, number, string];
const EVENTS: Row[] = [
  // --- already happened
  ['React Summit Kyiv 2026', 'Technology', 'Kyiv', 'UNIT.City, Dorohozhytska St 3', -52, 10, 9, 1, 'A full day of React, Next.js and frontend architecture talks with engineers from leading product companies.'],
  ['Startup Pitch Night', 'Business', 'Lviv', 'Lviv IT Park, Zamarstynivska St 170', -45, 18, 4, 9, 'Ten early-stage teams pitch to angels and VCs. Networking drinks afterwards.'],
  ['Design Systems Workshop', 'Design', 'Warsaw', 'Hub:Raum, Pl. Europejski 1', -38, 11, 6, 6, 'Hands-on workshop: build a token-driven design system in Figma and ship it to code.'],
  ['Indie Rock Open Air', 'Music', 'Kharkiv', 'Gorky Park, Sumska St 81', -33, 17, 6, 7, 'Local indie bands under the open sky. Food trucks and craft lemonade on site.'],
  ['Mindfulness Morning', 'Health & Wellness', 'Odesa', 'Arcadia Beach Club, Genuezka St 1', -27, 8, 3, 8, 'Breathing practice, light yoga and a healthy brunch by the sea.'],
  ['Data Engineering Meetup', 'Technology', 'Dnipro', 'Dnipro Tech Hub, Hrushevskoho St 2', -21, 18, 3, 5, 'Streaming pipelines, lakehouse patterns and lessons learned from production incidents.'],
  ['Street Food Festival', 'Food & Drink', 'Kyiv', 'Parkovy Exhibition Center, Parkova Rd 16A', -14, 12, 9, 4, 'Forty food stands, live cooking shows and a craft beer corner.'],
  ['Product Management Bootcamp', 'Education', 'Kyiv', 'Kooperativ, Kyrylivska St 41', -9, 10, 8, 6, 'One intensive day: discovery, prioritization, roadmaps and stakeholder communication.'],
  ['City Charity Run 10K', 'Sports', 'Lviv', 'Stryiskyi Park, Stryiska St', -5, 9, 3, 11, 'A friendly 10K run through the city park. All proceeds support local volunteers.'],
  ['AI in Production Conference', 'Technology', 'Warsaw', 'EXPO XXI, Prądzyńskiego 12/14', -3, 9, 9, 3, 'Practical sessions about shipping LLM features: evaluation, cost and reliability.'],

  // --- happening right now / this week
  ['Founders & Coffee', 'Business', 'Kyiv', 'Kooperativ, Kyrylivska St 41', 0, 17, 3, 9, 'Casual evening for founders to swap stories, intros and honest advice.'],
  ['UX Research Lab', 'Design', 'Lviv', 'Dzyga Cultural Center, Virmenska St 35', 1, 18, 3, 8, 'Live usability testing session: watch real users break a real product, then fix it.'],
  ['Cloud Native Night', 'Technology', 'Kyiv', 'Hub 4.0, Kyrylivska St 69', 2, 19, 3, 5, 'Kubernetes, observability and platform engineering lightning talks with pizza.'],
  ['Jazz in the Courtyard', 'Music', 'Odesa', 'Odesa Philharmonic, Bunina St 15', 3, 20, 3, 7, 'An intimate jazz evening in a historic courtyard with local and guest musicians.'],
  ['Morning Yoga in the Park', 'Health & Wellness', 'Kharkiv', 'Shevchenko Garden, Sumska St', 4, 8, 2, 8, 'Open-air yoga for all levels. Bring a mat and a friend.'],
  ['Growth Marketing Masterclass', 'Business', 'Dnipro', 'Dnipro Tech Hub, Hrushevskoho St 2', 5, 11, 6, 2, 'Funnels, experimentation and retention loops explained with real case studies.'],
  ['Weekend Hackathon: GovTech', 'Technology', 'Kyiv', 'UNIT.City, Dorohozhytska St 3', 6, 10, 30, 1, 'Thirty hours to build tools that make public services simpler. Mentors and prizes included.'],

  // --- next weeks
  ['Photography Walk: Old Town', 'Design', 'Lviv', 'Market Square, Rynok Sq 1', 8, 16, 3, 11, 'Golden-hour photo walk with a professional mentor. Bring any camera, even a phone.'],
  ['Product Design Conf', 'Design', 'Berlin', 'Factory Berlin, Rheinsberger Str 76', 10, 9, 9, 3, 'Talks and portfolio reviews with design leaders from across Europe.'],
  ['Electronic Music Marathon', 'Music', 'Kyiv', 'Closer, Mykilsko-Slobidska St 2', 12, 22, 8, 4, 'Eight hours, three floors, one lineup of the best local electronic artists.'],
  ['Cooking Class: Ukrainian Classics', 'Food & Drink', 'Lviv', 'Kryivka Kitchen, Rynok Sq 14', 13, 15, 4, 4, 'Learn borscht, varenyky and honey cake from a chef, then eat everything you cooked.'],
  ['TypeScript Deep Dive', 'Technology', 'Prague', 'Node 5, Na Příkopě 19', 15, 18, 3, 5, 'Advanced types, inference tricks and real-world library design.'],
  ['Women in Tech Breakfast', 'Business', 'Warsaw', 'Google for Startups Campus, Plac Konstytucji 1', 16, 9, 3, 9, 'Breakfast, mentoring circles and career stories from leaders in the industry.'],
  ['Marathon Training Camp', 'Sports', 'Odesa', 'Stadium Chornomorets, Marazliyivska St 1', 18, 7, 5, 11, 'Training plans, nutrition and recovery workshops with certified coaches.'],
  ['Python for Data Analysts', 'Education', 'Kharkiv', 'IT Cluster, Nauky Ave 14', 19, 10, 7, 6, 'Pandas, plotting and automation. No experience required, laptop recommended.'],
  ['Wine & Cheese Evening', 'Food & Drink', 'Odesa', 'Vintage Cellar, Derybasivska St 12', 21, 19, 3, 8, 'A guided tasting of regional wines and handmade cheeses.'],
  ['Remote Work Summit', 'Business', 'Kyiv', 'Mystetskyi Arsenal, Lavrska St 10-12', 23, 10, 8, 2, 'How distributed teams hire, communicate and stay healthy.'],
  ['Open Source Contributor Day', 'Technology', 'Dnipro', 'Dnipro Tech Hub, Hrushevskoho St 2', 25, 11, 6, 5, 'Pair up with maintainers and land your first pull request in one day.'],
  ['Christmas Charity Concert', 'Music', 'Lviv', 'Lviv Opera House, Svobody Ave 28', 27, 19, 3, 7, 'A festive concert supporting local children’s hospitals.'],

  // --- further out
  ['New Year Tech Party', 'Technology', 'Kyiv', 'Parkovy Exhibition Center, Parkova Rd 16A', 31, 20, 6, 0, 'Close the year with demos, awards and a huge party for the tech community.'],
  ['Winter Wellness Retreat', 'Health & Wellness', 'Lviv', 'Carpathian Lodge, Slavske', 38, 9, 48, 8, 'A weekend of sauna, hiking and digital detox in the mountains.'],
  ['UX Writing Workshop', 'Design', 'Kharkiv', 'Kharkiv Creative Space, Sumska St 24', 41, 11, 5, 6, 'Make every button, error and email feel human. Bring a product you care about.'],
  ['Ski & Snowboard Open Cup', 'Sports', 'Lviv', 'Bukovel Resort, Polianytsia', 47, 9, 8, 11, 'Amateur cup with several categories, music and a big after-party.'],
  ['Cybersecurity Day', 'Technology', 'Warsaw', 'PGE Narodowy, Al. Ks. J. Poniatowskiego 1', 52, 9, 9, 1, 'Threat modeling, red teaming and incident response from practitioners.'],
  ['Product Leaders Forum', 'Business', 'Berlin', 'Station Berlin, Luckenwalder Str 4-6', 58, 9, 9, 3, 'Strategy, org design and decision making for heads of product.'],
  ['Spring Music Festival', 'Music', 'Kyiv', 'Natalka Park, Obolonskyi Ave', 66, 14, 10, 4, 'Two stages, thirty artists and a picnic-friendly lawn.'],
  ['Design Leadership Retreat', 'Design', 'Prague', 'Vinohrady Studio, Vinohradská 12', 72, 10, 8, 2, 'A small-group retreat for design managers: coaching, critique and strategy.'],
  ['Healthy Cooking Masterclass', 'Food & Drink', 'Dnipro', 'Gastro Hall, Yavornytskoho Ave 60', 79, 12, 4, 4, 'Balanced meals that actually taste good, cooked together with a nutritionist.'],
  ['Women’s Half Marathon', 'Sports', 'Kharkiv', 'Gorky Park, Sumska St 81', 86, 9, 3, 11, 'A celebration of running, open to all paces. Medals, music and a great atmosphere.'],
  ['Frontend Masters Kyiv', 'Technology', 'Kyiv', 'Creative State Arsenal, Lavrska St 10', 95, 10, 8, 1, 'Performance, accessibility and modern CSS from the people who write the specs.'],
  ['Lifelong Learning Fair', 'Education', 'Odesa', 'Odesa National Library, Hrecheska St 4', 104, 10, 7, 2, 'Meet teachers, mentors and platforms that help you keep growing at any age.'],
];

async function main() {
  const reset = process.argv.includes('--reset');
  const now = Date.now();

  console.log('Preparing database…');
  await prisma.user.deleteMany({
    where: { OR: [DEMO_DOMAIN, ...LEGACY_DOMAINS].map((d) => ({ email: { endsWith: d } })) },
  });
  if (reset) {
    await prisma.attendance.deleteMany();
    await prisma.event.deleteMany();
    await prisma.category.deleteMany();
    console.log('  --reset: removed all events, categories and registrations');
  }

  // ---- users
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const users = PEOPLE.map(([firstName, lastName, daysAgo], i) => ({
    id: randomUUID(),
    firstName,
    lastName,
    email:
      i === 0
        ? `admin${DEMO_DOMAIN}`
        : `${firstName}.${lastName}${DEMO_DOMAIN}`.toLowerCase(),
    password,
    role: i === 0 ? ('ADMIN' as const) : ('USER' as const),
    createdAt: new Date(now - daysAgo * DAY - between(0, 10) * 60 * 60 * 1000),
  }));
  await prisma.user.createMany({ data: users });
  const admin = users[0];

  // ---- categories
  const categories = CATEGORIES.map(([name, description]) => ({
    id: randomUUID(),
    name,
    description,
    createdById: admin.id,
  }));
  await prisma.category.createMany({ data: categories });
  const categoryId = new Map(categories.map((c) => [c.name, c.id]));

  // ---- events (the first six people organise)
  const organisers = users.slice(0, 6);
  const events = EVENTS.map((row, i) => {
    const [title, category, city, venue, offset, hour, hours, banner, description] = row;
    const c = CITIES[city];
    const start = new Date(now);
    start.setUTCHours(hour - 2, 0, 0, 0); // venue time ≈ UTC+2
    start.setTime(start.getTime() + offset * DAY);
    const createdAt =
      offset < 0
        ? new Date(start.getTime() - between(10, 35) * DAY)
        : new Date(now - between(0, 40) * DAY - between(0, 20) * 60 * 60 * 1000);
    return {
      id: randomUUID(),
      title,
      description,
      startDate: start,
      endDate: new Date(start.getTime() + hours * 60 * 60 * 1000),
      location: `${venue}, ${city}, ${c.country}`,
      latitude: c.lat + (rand() - 0.5) * 0.045,
      longitude: c.lng + (rand() - 0.5) * 0.06,
      bannerUrl: BANNERS[banner],
      categoryId: categoryId.get(category)!,
      createdById: organisers[i % organisers.length].id,
      createdAt,
    };
  });
  await prisma.event.createMany({ data: events });

  // ---- registrations: a few "hit" events plus a long tail
  const attendances: {
    userId: string;
    eventId: string;
    createdAt: Date;
  }[] = [];
  events.forEach((event, i) => {
    const past = event.startDate.getTime() < now;
    const hit = i % 7 === 0 || i % 11 === 0;
    const count = hit ? between(11, users.length - 1) : between(past ? 6 : 2, past ? 11 : 8);
    for (const user of shuffle(users).slice(0, count)) {
      const from = Math.max(event.createdAt.getTime(), user.createdAt.getTime());
      const to = Math.min(now, event.startDate.getTime());
      if (to <= from) continue;
      attendances.push({
        userId: user.id,
        eventId: event.id,
        createdAt: new Date(from + rand() * (to - from)),
      });
    }
  });
  await prisma.attendance.createMany({ data: attendances });

  console.log('\nDemo data is ready:');
  console.log(`  users         ${users.length}  (password for all: ${DEMO_PASSWORD})`);
  console.log(`  admin account ${admin.email}`);
  console.log(`  categories    ${categories.length}`);
  console.log(`  events        ${events.length}  (${events.filter((e) => e.startDate.getTime() >= now).length} upcoming)`);
  console.log(`  registrations ${attendances.length}`);
}

main()
  .catch((e) => {
    console.error('Demo seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
