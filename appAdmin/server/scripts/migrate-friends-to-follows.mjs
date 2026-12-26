// One-time, safe-to-repeat migration: old friend requests -> follows.
//   accepted friends  -> both people follow each other
//   pending requests  -> the sender follows the receiver
// Old FriendRequest rows are NOT deleted (blocked rows are still used).
//
// Run from appAdmin/server:  node scripts/migrate-friends-to-follows.mjs
import 'dotenv/config';
import mongoose from 'mongoose';
import FriendRequest from '../models/FriendRequest.js';
import Follow from '../models/Follow.js';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI is not set.');
  process.exit(1);
}

await mongoose.connect(uri);
await Follow.init(); // make sure the unique index exists before upserting

const ops = [];
const upsert = (follower, following) => ops.push({
  updateOne: {
    filter: { follower, following },
    update: { $setOnInsert: { follower, following } },
    upsert: true,
  },
});

for await (const row of FriendRequest.find({ status: { $in: ['accepted', 'pending'] } }).lean()) {
  upsert(row.from, row.to);
  if (row.status === 'accepted') upsert(row.to, row.from);
}

let created = 0;
if (ops.length) {
  const result = await Follow.bulkWrite(ops, { ordered: false });
  created = result.upsertedCount;
}
console.log(`Checked ${ops.length} follow relations, created ${created} new.`);
await mongoose.disconnect();
