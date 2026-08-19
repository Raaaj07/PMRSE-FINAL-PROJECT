/**
 * One-time repair script.
 *
 * Fixes FileShare documents that were created by the old (buggy)
 * POST /share/requests/:id/accept route, which never set `shared_by`.
 * Those shares are fully active (the recipient can see/download them),
 * but they're invisible on the owner's "Files I've Shared" list because
 * that list is powered by FileShare.find({ shared_by: <owner id> }).
 *
 * This script finds every FileShare with a missing/null shared_by,
 * looks up the real owner via the linked File document, and fixes it.
 *
 * Usage (from pmrse-backend/):
 *   node fix-missing-shared-by.js
 *
 * Requires the same .env (MONGODB_URI, and DNS_SERVERS if you set one)
 * as the server.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });

// Same MongoDB Atlas SRV/DNS workaround used in server.js — without this,
// `mongodb+srv://...` lookups can fail locally with:
//   querySrv ECONNREFUSED _mongodb._tcp.<cluster>.mongodb.net
const dns = require('node:dns');
if (process.env.DNS_SERVERS) {
  dns.setServers(
    process.env.DNS_SERVERS.split(',').map((server) => server.trim())
  );
}

const mongoose = require('mongoose');
const File = require('./models/File');
const FileShare = require('./models/FileShare');

async function run() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set. Run this from pmrse-backend/ with your .env present.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB.');

  // Find shares with a missing or null shared_by
  const broken = await FileShare.find({
    $or: [{ shared_by: { $exists: false } }, { shared_by: null }],
  });

  console.log(`Found ${broken.length} FileShare document(s) missing shared_by.`);

  let fixed = 0;
  let skipped = 0;

  for (const share of broken) {
    const file = await File.findById(share.file_id).select('owner_id original_name');
    if (!file) {
      console.log(`  - Skipping share ${share._id}: linked file no longer exists.`);
      skipped++;
      continue;
    }

    share.shared_by = file.owner_id;
    await share.save();
    fixed++;
    console.log(`  - Fixed share ${share._id} for file "${file.original_name}" -> shared_by=${file.owner_id}`);
  }

  console.log(`\nDone. Fixed: ${fixed}, Skipped (orphaned): ${skipped}.`);
  await mongoose.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('Repair script failed:', err);
  process.exit(1);
});