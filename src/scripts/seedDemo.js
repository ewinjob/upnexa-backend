import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { makeOrderNumber } from '../utils/orderNumber.js';
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE } from '../constants/catalog.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(currentDir, '../..');
const seedAssetsDir = path.join(serverRoot, 'seed-assets');
const uploadsDir = path.join(serverRoot, 'uploads');

const SELLER_PASSWORD = 'Seller@12345';
const CUSTOMER_PASSWORD = 'Customer@12345';

const DEMO_SELLERS = [
  {
    key: 'tidydesk',
    name: 'Riya Sharma',
    shopName: 'TidyDesk Co.',
    email: 'tidydesk@upnexa.com',
    phone: '9820011223',
  },
  {
    key: 'hearth',
    name: 'Arjun Mehta',
    shopName: 'Hearth & Harbour',
    email: 'hearthharbour@upnexa.com',
    phone: '9930044556',
  },
];

const DEMO_CUSTOMER = {
  name: 'Aarav Mehta',
  email: 'demo@upnexa.com',
  phone: '9876543210',
};

const DEMO_SHIPPING = {
  name: 'Aarav Mehta',
  phone: '9876543210',
  address: '14, Lake View Apartments, MG Road',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
};

const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000);

// Newest first: the first four approved listings appear under "New on the shelves" on Home.
const DEMO_PRODUCTS = [
  {
    asset: 'lumenrail-photo',
    slug: 'lumenrail-monitor-light-bar',
    seller: 'tidydesk',
    status: 'approved',
    title: 'LumenRail Monitor Light Bar',
    tagline: 'A screen-friendly light bar that lights your desk, not your eyes.',
    category: 'Tech & Gadgets',
    baseProduct: 'Plain clip-on LED strip',
    price: 1499,
    compareAtPrice: 1999,
    stock: 18,
    ageHours: 2,
    upgrades: [
      { title: 'Three colour temperatures with memory', detail: 'Warm, neutral and cool light for day or night, and it remembers the last setting you used.' },
      { title: 'Asymmetric zero-glare optics', detail: 'The beam falls only on the desk, so there is no glare on the screen or in your eyes.' },
      { title: 'USB-C pass-through', detail: 'Powers from your monitor or laptop without using up the only free port you have.' },
    ],
    description:
      'Most desk lamps bounce glare straight off your monitor, and most monitor strips are just rebadged book lights. LumenRail sits on top of the screen and throws a wide, even pool of light only downwards. Switch between warm, neutral and cool tones with one tap, dim it for late-night work, and let the pass-through USB-C port keep your setup to a single cable.',
  },
  {
    asset: 'harbour-backpack-photo',
    slug: 'harbour-22l-commuter-backpack',
    seller: 'hearth',
    status: 'approved',
    title: 'Harbour 22L Commuter Backpack',
    tagline: 'A daily backpack that protects your laptop and keeps valuables out of sight.',
    category: 'Travel & Carry',
    baseProduct: 'Basic 20L daypack',
    price: 1899,
    compareAtPrice: 2499,
    stock: 26,
    ageHours: 8,
    upgrades: [
      { title: 'Padded 16-inch laptop sleeve', detail: 'A suspended sleeve keeps your laptop off the ground even when the bag is set down.' },
      { title: 'Hidden RFID-safe pocket', detail: 'A slim back-panel pocket keeps cards and your passport out of reach in a crowd.' },
      { title: 'USB pass-through port', detail: 'Plug a power bank inside and charge your phone at the port near the shoulder strap.' },
      { title: 'Water-repellent base', detail: 'A coated bottom panel shrugs off wet platforms and café floors.' },
    ],
    description:
      'A basic daypack carries your things; it does not really look after them. Harbour keeps your laptop floating above the floor, hides your cards against your back, and routes charging to the outside so you are not digging around for a cable. The 22-litre main compartment swallows a lunch box, a jumper and a notebook without turning into a duffel bag.',
  },
  {
    asset: 'sipsteady-photo',
    slug: 'sipsteady-3-in-1-steel-tumbler',
    seller: 'hearth',
    status: 'approved',
    title: 'SipSteady 3-in-1 Steel Tumbler',
    tagline: 'One tumbler for hot coffee, cold water and everything in between.',
    category: 'Home & Kitchen',
    baseProduct: 'Plain 750 ml steel tumbler',
    price: 899,
    compareAtPrice: 1199,
    stock: 52,
    ageHours: 26,
    upgrades: [
      { title: 'Leak-proof sip lid with straw', detail: 'Sip hot or cold without swapping lids, and toss it in your bag without fear.' },
      { title: 'Double-wall vacuum insulation', detail: 'Keeps drinks hot for up to 8 hours and cold for up to 18.' },
      { title: 'Silicone base bumper', detail: 'A quiet, grippy base that protects desks and the tumbler from dents.' },
    ],
    description:
      'Plain steel tumblers sweat, clang on the desk and spill the moment they tip over. SipSteady adds a sealed lid you can sip from two ways, a vacuum wall that genuinely holds temperature all day, and a rubber bumper so it sits down quietly. It fits car cup holders and most bike bottle cages, and the whole lid comes apart for a proper wash.',
  },
  {
    asset: 'cable-nest-photo',
    slug: 'cable-nest-360-desk-organiser',
    seller: 'tidydesk',
    status: 'approved',
    title: 'Cable Nest 360 Weighted Desk Organiser',
    tagline: 'A tidy desk that stays put, with a weighted base and hidden cable channels.',
    category: 'Desk & Work',
    baseProduct: 'Basic plastic cable box',
    price: 549,
    compareAtPrice: 799,
    stock: 34,
    ageHours: 32,
    upgrades: [
      { title: 'Weighted non-slip base', detail: 'A steel-weighted bottom keeps the organiser exactly where you put it.' },
      { title: 'Six hidden cable channels', detail: 'Route chargers and monitor cables under the tray so nothing dangles off the desk.' },
      { title: 'Top tray for daily carry', detail: 'A shallow lip holds your phone, earbuds and keys so they do not slide off.' },
    ],
    description:
      'Most cable boxes slide around and tip over the moment you unplug something. Cable Nest 360 adds real weight, hidden routing channels and a grippy base so your desk stays clean and your cables stay where you left them. The top tray turns the lid into a home for the things that usually float around your keyboard.',
  },
  {
    asset: 'chopcatch-photo',
    slug: 'chop-catch-cutting-board',
    seller: 'hearth',
    status: 'approved',
    title: 'Chop & Catch Cutting Board',
    tagline: 'Chop, push, done — scraps land in a tray, not on your counter.',
    category: 'Home & Kitchen',
    baseProduct: 'Plain wooden chopping board',
    price: 1099,
    compareAtPrice: 1399,
    stock: 22,
    ageHours: 50,
    upgrades: [
      { title: 'Slide-out scrap tray', detail: 'Push peels and trimmings into the stainless tray underneath instead of across the counter.' },
      { title: 'Juice groove around the edge', detail: 'Catches tomato and fruit juice before it reaches your countertop.' },
      { title: 'Reversible cutting surface', detail: 'Use one side for vegetables and the other for bread or cooked foods.' },
    ],
    description:
      'A plain board means a second bowl for scraps and a wet counter when you cut tomatoes. Chop & Catch tucks a removable steel tray under the board, so you can sweep trimmings straight off the edge and carry them to the bin in one go. The groove around the top keeps juice contained, and the board is thick enough to flip over for a fresh surface.',
  },
  {
    asset: 'metrosling-photo',
    slug: 'metrosling-2l-everyday-sling',
    seller: 'hearth',
    status: 'approved',
    title: 'MetroSling 2L Everyday Sling',
    tagline: 'A small sling that already holds your cards, keys and phone in order.',
    category: 'Fashion & Accessories',
    baseProduct: 'Plain nylon sling bag',
    price: 999,
    compareAtPrice: 1299,
    stock: 30,
    ageHours: 72,
    upgrades: [
      { title: 'Magnetic quick-release buckle', detail: 'Take it on and off in one motion, even while wearing a jacket.' },
      { title: 'Built-in card slots and key leash', detail: 'Six card slots and a clip keep essentials from sinking to the bottom.' },
      { title: 'RFID-safe main compartment', detail: 'A shielded lining helps protect cards and your phone during commutes.' },
    ],
    description:
      'A plain sling is one open hole you have to dig through every time you pay for something. MetroSling organises the inside: cards sit in their own slots, keys clip to a leash, and your phone has a padded pocket with room for a power bank. The quick-release buckle means you can swing it around to the front without taking it off.',
  },
  {
    asset: 'cablecaddy-photo',
    slug: 'cablecaddy-travel-tech-pouch',
    seller: 'tidydesk',
    status: 'approved',
    title: 'CableCaddy Travel Tech Pouch',
    tagline: 'Open it wide and every charger, cable and card has a home.',
    category: 'Travel & Carry',
    baseProduct: 'Plain zipper pouch',
    price: 699,
    compareAtPrice: 899,
    stock: 40,
    ageHours: 96,
    upgrades: [
      { title: 'Elastic loop grid', detail: 'Loops hold rolled cables, a power bank and a charger plug in place.' },
      { title: 'Padded central pocket', detail: 'Keeps your power bank and wall plug from knocking against each other.' },
      { title: 'SIM and memory card slots', detail: 'Three narrow pockets keep tiny cards where you can actually find them.' },
    ],
    description:
      'A plain zipper pouch turns into a bag of tangled cables within a week. CableCaddy opens flat like a book, with elastic loops for everything you carry and a padded middle that stops plugs from scratching your devices. When you pack up, the whole thing zips into a compact case that slips into a backpack pocket.',
  },
  {
    asset: 'trailflex-photo',
    slug: 'trailflex-resistance-band-kit',
    seller: 'hearth',
    status: 'approved',
    title: 'TrailFlex Resistance Band Kit',
    tagline: 'Five resistance levels, one pouch, a workout anywhere.',
    category: 'Fitness & Outdoors',
    baseProduct: 'Plain single resistance loop',
    price: 749,
    compareAtPrice: 999,
    stock: 44,
    ageHours: 120,
    upgrades: [
      { title: 'Five colour-coded levels', detail: 'From light stretching to strength work, each resistance is easy to pick at a glance.' },
      { title: 'Door anchor and mesh pouch', detail: 'Clip a band to any door for rows and presses, then pack it all into the pouch.' },
      { title: 'Non-slip grip strips', detail: 'Textured inner edges stop bands rolling up during reps.' },
    ],
    description:
      'One plain resistance loop runs out of usefulness fast. TrailFlex gives you five graduated levels in different colours, so you can warm up, train and stretch with the same kit. The door anchor opens up rows, presses and pull-aparts, and the mesh pouch packs flat into a suitcase or gym bag.',
  },
  {
    asset: 'brewdesk-photo',
    slug: 'brewdesk-collapsible-pour-over-stand',
    seller: 'hearth',
    status: 'pending',
    title: 'BrewDock Collapsible Pour-Over Stand',
    tagline: 'A pour-over stand that folds flat and finishes the drip cleanly.',
    category: 'Home & Kitchen',
    baseProduct: 'Plain plastic funnel',
    price: 649,
    compareAtPrice: 849,
    stock: 15,
    ageHours: 1,
    upgrades: [
      { title: 'Folds flat for travel', detail: 'The hinged frame collapses to the size of a notebook for suitcase coffee.' },
      { title: 'Drip-stop valve', detail: 'Slide to stop the flow before lifting the dripper off your mug.' },
      { title: 'Fits mugs up to 400 ml', detail: 'A wide footprint sits over travel mugs and wide café cups.' },
    ],
    description:
      'A funnel balanced on a mug is a recipe for burnt fingers and coffee all over the counter. BrewDock is a hinged stand that holds the dripper steady over the cup, lets you stop the drip before lifting it off, and folds completely flat afterwards. It packs away as easily as a paperback and works with standard V60-style filters.',
  },
];

// Each order belongs to one demo seller so seller dashboards stay easy to read.
const DEMO_ORDERS = [
  { status: 'delivered', ageHours: 8 * 24 + 3, items: [{ slug: 'cablecaddy-travel-tech-pouch', qty: 1 }, { slug: 'cable-nest-360-desk-organiser', qty: 1 }] },
  { status: 'delivered', ageHours: 6 * 24 + 1, items: [{ slug: 'sipsteady-3-in-1-steel-tumbler', qty: 1 }, { slug: 'chop-catch-cutting-board', qty: 1 }] },
  { status: 'delivered', ageHours: 5 * 24 + 5, items: [{ slug: 'trailflex-resistance-band-kit', qty: 1 }] },
  { status: 'cancelled', ageHours: 3 * 24 + 4, items: [{ slug: 'metrosling-2l-everyday-sling', qty: 1 }] },
  { status: 'shipped', ageHours: 2 * 24 + 6, items: [{ slug: 'harbour-22l-commuter-backpack', qty: 1 }] },
  { status: 'packed', ageHours: 24 + 2, items: [{ slug: 'cable-nest-360-desk-organiser', qty: 2 }] },
  { status: 'placed', ageHours: 3, items: [{ slug: 'lumenrail-monitor-light-bar', qty: 1 }] },
];

async function seedDemo() {
  const connected = await connectDB();
  if (!connected) {
    throw new Error('Could not connect to MongoDB Atlas. Check MONGO_URI in server/.env.');
  }

  await fs.mkdir(uploadsDir, { recursive: true });

  const demoEmails = [...DEMO_SELLERS.map((seller) => seller.email), DEMO_CUSTOMER.email];
  const oldUsers = await User.find({ email: { $in: demoEmails } }).select('_id');
  const oldUserIds = oldUsers.map((user) => user._id);

  if (oldUserIds.length > 0) {
    await Order.deleteMany({
      $or: [{ customer: { $in: oldUserIds } }, { 'items.seller': { $in: oldUserIds } }],
    });
    await Product.deleteMany({ seller: { $in: oldUserIds } });
    await User.deleteMany({ _id: { $in: oldUserIds } });
  }

  const sellers = {};
  for (const seller of DEMO_SELLERS) {
    const created = await User.create({
      name: seller.name,
      email: seller.email,
      password: SELLER_PASSWORD,
      role: 'seller',
      shopName: seller.shopName,
      phone: seller.phone,
      status: 'active',
    });
    sellers[seller.key] = created;
  }

  const customer = await User.create({
    name: DEMO_CUSTOMER.name,
    email: DEMO_CUSTOMER.email,
    password: CUSTOMER_PASSWORD,
    role: 'customer',
    phone: DEMO_CUSTOMER.phone,
    status: 'active',
  });

  const productsBySlug = {};
  for (const seed of DEMO_PRODUCTS) {
    const uploadName = `seed-${seed.asset}.jpg`;
    await fs.copyFile(path.join(seedAssetsDir, `${seed.asset}.jpg`), path.join(uploadsDir, uploadName));

    const created = await Product.create({
      title: seed.title,
      slug: seed.slug,
      tagline: seed.tagline,
      description: seed.description,
      category: seed.category,
      baseProduct: seed.baseProduct,
      upgrades: seed.upgrades,
      price: seed.price,
      compareAtPrice: seed.compareAtPrice,
      stock: seed.stock,
      image: { url: `/uploads/${uploadName}`, publicId: `local:${uploadName}` },
      seller: sellers[seed.seller]._id,
      status: seed.status,
    });

    const when = hoursAgo(seed.ageHours);
    await Product.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt: when, updatedAt: when } }
    );

    productsBySlug[seed.slug] = created;
  }

  const activeUploads = new Set(DEMO_PRODUCTS.map((seed) => `seed-${seed.asset}.jpg`));
  for (const file of await fs.readdir(uploadsDir)) {
    if (file.startsWith('seed-') && file.endsWith('.jpg') && !activeUploads.has(file)) {
      await fs.unlink(path.join(uploadsDir, file)).catch(() => {});
    }
  }

  let orderTotal = 0;
  for (const seed of DEMO_ORDERS) {
    const items = seed.items.map(({ slug, qty }) => {
      const product = productsBySlug[slug];
      if (!product) throw new Error(`Order references unknown product: ${slug}`);
      return {
        product: product._id,
        seller: product.seller,
        title: product.title,
        imageUrl: product.image.url,
        unitPrice: product.price,
        quantity: qty,
      };
    });

    const itemsTotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const shippingFee = itemsTotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const total = itemsTotal + shippingFee;
    orderTotal += total;

    const created = await Order.create({
      orderNumber: makeOrderNumber(),
      customer: customer._id,
      shipping: DEMO_SHIPPING,
      items,
      itemsTotal,
      shippingFee,
      total,
      orderStatus: seed.status,
    });

    const when = hoursAgo(seed.ageHours);
    await Order.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt: when, updatedAt: when } }
    );
  }

  const approvedCount = DEMO_PRODUCTS.filter((product) => product.status === 'approved').length;
  console.log('[seed] Demo sellers:');
  for (const seller of DEMO_SELLERS) {
    console.log(`  - ${seller.email} / ${SELLER_PASSWORD} (${seller.shopName})`);
  }
  console.log(`[seed] Demo customer: ${DEMO_CUSTOMER.email} / ${CUSTOMER_PASSWORD}`);
  console.log(`[seed] Products: ${approvedCount} approved, ${DEMO_PRODUCTS.length - approvedCount} pending review`);
  console.log(`[seed] Orders: ${DEMO_ORDERS.length} (value ${orderTotal})`);
}

try {
  await seedDemo();
  await mongoose.connection.close();
  process.exit(0);
} catch (error) {
  console.error(`[seed] ${error.message}`);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
}
