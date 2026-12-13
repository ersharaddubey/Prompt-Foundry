// mongosh me chalao. Pehle count dekho:
const re = /(₹|loot|coupon|fkrt\.to|bittli\.in|amzn\.to|t\.ly|bit\.ly|% ?off|buy now)/i;
db.importedprompts.countDocuments({ promptRaw: re });

// Theek lage to delete (ImageKit ki images /whatsapp-prompts/<channel> folder se dashboard me hatao):
// db.importedprompts.deleteMany({ promptRaw: re });

// Is channel ko auto-fetch se hata do (warna roz deals aate rahenge):
// db.importchannels.updateMany({ channelUrl: /0029VbD2DbpDeON2qaQZHR2Q/ }, { $set: { autoFetch: false } });
