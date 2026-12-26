import mongoose from "mongoose";
// City Empire players used to live in "users", which is also the main app's collection.
// Copy them once into their own collection. The originals are left untouched.
async function copyPlayers(){
  const db=mongoose.connection.db;
  if(await db.collection("cityempire_users").findOne({},{projection:{_id:1}}))return;
  const fields="username email mainUserId avatar rating gamesPlayed gamesWon achievements chatBanned createdAt updatedAt".split(" ");
  await db.collection("users").aggregate([
    {$match:{username:{$exists:true}}},
    {$project:Object.fromEntries(fields.map(f=>[f,1]))},
    {$merge:{into:"cityempire_users",whenMatched:"keepExisting"}}
  ]).toArray();
}
export async function connectDB(){
  const uri=process.env.MONGODB_URI;
  if(!uri)throw new Error("MONGODB_URI required");
  await mongoose.connect(uri);
  await copyPlayers();
  console.log("MongoDB connected");
}
